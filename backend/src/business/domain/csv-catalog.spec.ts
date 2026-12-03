import { ApiException } from '../../common/api.exception';
import { CATALOG_TEMPLATE_PATH } from '../contract';
import { PreviewCatalogImport } from '../application/preview-catalog-import';
import { parseCatalogCsv } from './csv-catalog';

describe('parseCatalogCsv', () => {
  it('returns row errors for a missing price and a bad price', () => {
    const parsed = parseCatalogCsv(
      [
        'name,description,type,price,unit,vat',
        'Торт,Медовик,product,,шт,20',
        'Букет,Цветы,service,нет,шт,none',
        'Доставка,До двери,услуга,500,шт,без НДС',
      ].join('\n'),
    );

    expect(parsed.recognized).toBe(true);
    expect(parsed.rows[0]?.errors).toContain('Укажите цену');
    expect(parsed.rows[1]?.errors).toContain('Неверный формат цены');
    expect(parsed.rows[2]).toMatchObject({
      name: 'Доставка',
      type: 'service',
      price: '500.00',
      vatRate: 'none',
      errors: [],
    });
    expect(parsed.rows[2]).not.toHaveProperty('unit');
  });

  it('recognizes a catalog that has no unit column', () => {
    const parsed = parseCatalogCsv('name,description,type,price,vat\nДоставка,До двери,service,500,none');
    expect(parsed.recognized).toBe(true);
    expect(parsed.rows[0]).toMatchObject({
      name: 'Доставка',
      price: '500.00',
      vatRate: 'none',
      errors: [],
    });
    expect(parsed.rows[0]).not.toHaveProperty('unit');
  });

  it('accepts a semicolon Russian header', () => {
    const parsed = parseCatalogCsv(
      'название;описание;тип;цена;единица;ндс\nТорт;Медовик;товар;1990,5;шт;20%',
    );
    expect(parsed.recognized).toBe(true);
    expect(parsed.rows).toEqual([
      expect.objectContaining({
        name: 'Торт',
        type: 'product',
        price: '1990.50',
        vatRate: '20',
        errors: [],
      }),
    ]);
  });

  it('rejects an unrecognized file and points at the template', () => {
    expect(parseCatalogCsv('просто текст').recognized).toBe(false);
    expect(parseCatalogCsv('').recognized).toBe(false);
    expect(parseCatalogCsv('PK\u0000xlsx').recognized).toBe(false);
    expect(parseCatalogCsv('просто текст').templateUrl).toBe(CATALOG_TEMPLATE_PATH);

    const preview = new PreviewCatalogImport();
    expect(() => preview.execute({ buffer: Buffer.from('hello', 'utf8') })).toThrow(ApiException);
    try {
      preview.execute(undefined);
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getStatus()).toBe(422);
      expect((error as ApiException).getResponse()).toEqual({
        code: 'file_unrecognized',
        message: 'Файл не распознан',
        templateUrl: CATALOG_TEMPLATE_PATH,
      });
    }
  });
});
