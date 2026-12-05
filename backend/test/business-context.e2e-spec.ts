import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource, Repository } from 'typeorm';
import { AppModule } from '../src/app.module';
import { BusinessOrm } from '../src/auth/infrastructure/persistence/business.orm-entity';
import { IssuedInvoiceLineOrm } from '../src/business/infrastructure/persistence/issued-invoice-line.orm-entity';
import { CatalogItemOrm } from '../src/business/infrastructure/persistence/catalog-item.orm-entity';
import { ContextChunkOrm } from '../src/business/infrastructure/persistence/context-chunk.orm-entity';
import { CATALOG_TEMPLATE_PATH } from '../src/business/contract';
import { configureApp } from '../src/configure-app';

const PASSWORD = 'secret12';

describe('agent context', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  let businesses: Repository<BusinessOrm>;
  let invoiceLines: Repository<IssuedInvoiceLineOrm>;
  let items: Repository<CatalogItemOrm>;
  let chunks: Repository<ContextChunkOrm>;
  let seq = 0;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    businesses = app.get(getRepositoryToken(BusinessOrm));
    invoiceLines = app.get(getRepositoryToken(IssuedInvoiceLineOrm));
    items = app.get(getRepositoryToken(CatalogItemOrm));
    chunks = app.get(getRepositoryToken(ContextChunkOrm));
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(async () => {
    await app.get(DataSource).query(`
      TRUNCATE TABLE
        dialog_messages,
        telegram_updates,
        dialogs,
        telegram_bots,
        context_chunks,
        catalog_items,
        issued_invoice_lines,
        context_versions,
        email_tokens,
        sessions,
        businesses,
        users
      RESTART IDENTITY CASCADE
    `);
  });

  function nextEmail() {
    seq += 1;
    return `context${seq}@example.com`;
  }

  async function mailbox(email: string) {
    const res = await request(server).get('/dev/mailbox').query({ email });
    expect(res.status).toBe(200);
    return res.body as { text: string };
  }

  function tokenFrom(text: string) {
    const path = '/auth/verify?token=';
    const start = text.indexOf(path);
    if (start < 0) throw new Error(`token missing in ${text}`);
    return text.slice(start + path.length).split(/\s/)[0] ?? '';
  }

  function sessionCookie(res: request.Response): string {
    const raw = res.headers['set-cookie'];
    const header = Array.isArray(raw) ? raw.join('\n') : raw ?? '';
    return /session=([^;\s]+)/.exec(header)?.[1] ?? '';
  }

  async function openSession() {
    const email = nextEmail();
    await request(server).post('/auth/register').send({
      email,
      password: PASSWORD,
      passwordConfirmation: PASSWORD,
    });
    const token = tokenFrom((await mailbox(email)).text);
    const verified = await request(server).post('/auth/verify-email').send({ token });
    expect(verified.status).toBe(200);
    const cookie = sessionCookie(verified);
    const business = await businesses.findOneByOrFail({ userId: (await app.get(DataSource).query(
      'SELECT id FROM users WHERE email = $1',
      [email],
    ))[0].id });
    return { cookie, businessId: business.id };
  }

  function contextBody(price = '2500.00', name = 'Медовик') {
    return {
      name: 'Пекарня Север',
      activityField: 'выпечка',
      description: 'Торты на заказ',
      terms: { deadlines: '3 дня', prepayment: '50%', discounts: 'нет' },
      catalog: [
        {
          name,
          description: 'Торт',
          type: 'product',
          price,
          unit: 'шт',
          vatRate: '20',
        },
      ],
    };
  }

  async function waitReady(cookie: string) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const res = await request(server).get('/business/context').set('Cookie', `session=${cookie}`);
      if (res.body.status === 'ready') return res;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error('indexing did not finish');
  }

  it('saves context, indexes it, and does not rewrite an issued invoice line', async () => {
    const { cookie, businessId } = await openSession();
    const invoiceId = randomUUID();
    await invoiceLines.save({
      id: randomUUID(),
      businessId,
      invoiceId,
      name: 'Медовик',
      description: 'Старая копия',
      type: 'product',
      price: '1000.00',
      unit: 'шт',
      vatRate: '20',
    });

    const anonymous = await request(server).put('/business/context').send(contextBody());
    expect(anonymous.status).toBe(401);

    const saved = await request(server)
      .put('/business/context')
      .set('Cookie', `session=${cookie}`)
      .send(contextBody());
    expect(saved.status).toBe(202);
    expect(saved.body).toEqual({ status: 'indexing', version: 1 });

    const ready = await waitReady(cookie);
    expect(ready.body.status).toBe('ready');
    expect(ready.body.name).toBe('Пекарня Север');
    expect(ready.body.description).toBe('Торты на заказ');
    expect(ready.body).not.toHaveProperty('activityField');
    expect(ready.body).not.toHaveProperty('terms');
    expect(ready.body.catalog[0]).toMatchObject({ name: 'Медовик', price: '2500.00', vatRate: '20' });
    expect(ready.body.catalog[0]).not.toHaveProperty('unit');
    expect(await chunks.count()).toBeGreaterThan(0);
    const storedChunks = await chunks.find();
    expect(storedChunks[0]?.vector).toHaveLength(32);
    const storedText = storedChunks.map((chunk) => chunk.text).join('\n');
    expect(storedText).toContain('Пекарня Север');
    expect(storedText).not.toMatch(/Сфера:|Сроки:|Предоплата:|Скидки:/);

    const onboarding = await request(server)
      .get('/onboarding/status')
      .set('Cookie', `session=${cookie}`);
    expect(onboarding.body.steps[0]).toEqual({ id: 'context', done: true });

    const replaced = await request(server)
      .put('/business/context')
      .set('Cookie', `session=${cookie}`)
      .send(contextBody('2700.00', 'Наполеон'));
    expect(replaced.status).toBe(202);
    expect(replaced.body.status).toBe('indexing');

    const during = await request(server).get('/business/context').set('Cookie', `session=${cookie}`);
    if (during.body.status === 'indexing') {
      expect(during.body.readyVersion).toBe(1);
      expect(during.body.version).toBe(2);
    }

    await waitReady(cookie);
    const firstItems = await items.find({ order: { position: 'ASC' } });
    const prices = firstItems.map((item) => Number(item.price).toFixed(2)).sort();
    expect(prices).toEqual(['2500.00', '2700.00']);

    const invoice = await invoiceLines.findOneByOrFail({ invoiceId });
    expect(invoice.name).toBe('Медовик');
    expect(Number(invoice.price).toFixed(2)).toBe('1000.00');
    expect(invoice.description).toBe('Старая копия');
  });

  it('previews CSV row errors and rejects an unrecognized file', async () => {
    const { cookie } = await openSession();
    const csv = [
      'name,description,type,price,unit,vat',
      'Торт,Медовик,product,,шт,20',
      'Доставка,До двери,service,500,шт,none',
    ].join('\n');

    const preview = await request(server)
      .post('/catalog/import/preview')
      .set('Cookie', `session=${cookie}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'catalog.csv');
    expect(preview.status).toBe(200);
    expect(preview.body.rows[0].errors).toContain('Укажите цену');
    expect(preview.body.rows[1].errors).toEqual([]);
    expect(preview.body.rows[1]).toMatchObject({ name: 'Доставка', type: 'service', price: '500.00' });
    expect(preview.body.rows[1]).not.toHaveProperty('unit');

    const rejected = await request(server)
      .post('/catalog/import/preview')
      .set('Cookie', `session=${cookie}`)
      .attach('file', Buffer.from('это не каталог', 'utf8'), 'notes.txt');
    expect(rejected.status).toBe(422);
    expect(rejected.body).toEqual({
      code: 'file_unrecognized',
      message: 'Файл не распознан',
      templateUrl: CATALOG_TEMPLATE_PATH,
    });

    const template = await request(server).get(CATALOG_TEMPLATE_PATH);
    expect(template.status).toBe(200);
    expect(template.text).toContain('name,description,type,price,vat');
    expect(template.text).toContain('Доставка');

    const invalid = await request(server)
      .put('/business/context')
      .set('Cookie', `session=${cookie}`)
      .send(contextBody(''));
    expect(invalid.status).toBe(422);
    expect(invalid.body.code).toBe('catalog_invalid');
    expect(await items.count()).toBe(0);
  });
});
