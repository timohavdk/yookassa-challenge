import { FakeTelegram, MemoryBots, MemoryDialogs } from '../../../test/bot-fakes';
import { expectCode } from '../../../test/expect-api-error';
import {
  DELIVERY_FAILURE_MESSAGES,
  DIALOG_CHANGED_EVENT,
  DialogChangedEvent,
  DialogInvoiceView,
  MEDIA_PLACEHOLDERS,
  TELEGRAM_TEXT_LIMIT,
  maskBotToken,
} from '../contract';
import { SecretBox } from '../domain/secret-box';
import { hashWebhookSecret } from '../domain/webhook-secret';
import { StoredBot } from './bot-repository';
import { DialogEvents } from './dialog-events';
import { DialogInvoices } from './dialog-invoices';
import { GetDialog } from './get-dialog';
import { ListDialogs } from './list-dialogs';
import { ReadDialog } from './read-dialog';
import { ReceiveTelegramUpdate } from './receive-update';
import { SendReply } from './send-reply';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';
const SECRET = 'hook-secret';
const ANNA = { id: 77, first_name: 'Анна', username: 'anna' };
const BORIS = { id: 88, first_name: 'Борис', last_name: 'Петров', username: 'boris' };

const INVOICE: DialogInvoiceView = {
  id: 'inv-1',
  dialogId: 'dialog-1',
  description: 'Торт Медовик',
  amount: '2500.00',
  status: 'pending',
  createdAt: '2026-12-05T10:00:00.000Z',
  checkedAt: null,
  expiresAt: null,
  confirmationUrl: null,
  deliveryFailure: null,
  doublePaid: false,
  stale: false,
  replacesInvoiceId: null,
};

describe('работа с клиентами из чат-бота', () => {
  const box = new SecretBox(Buffer.alloc(32, 7));
  let bots: MemoryBots;
  let dialogs: MemoryDialogs;
  let telegram: FakeTelegram;
  let events: DialogEvents;
  let receive: ReceiveTelegramUpdate;
  let listDialogs: ListDialogs;
  let getDialog: GetDialog;
  let readDialog: ReadDialog;
  let sendReply: SendReply;
  let seen: DialogChangedEvent[];
  let updateSeq: number;

  beforeEach(() => {
    bots = new MemoryBots();
    dialogs = new MemoryDialogs();
    telegram = new FakeTelegram();
    events = new DialogEvents();
    const invoices: DialogInvoices = {
      listForDialog: async (businessId) => (businessId === 'biz-1' ? [INVOICE] : []),
    };
    receive = new ReceiveTelegramUpdate(bots, dialogs, telegram, box, events);
    listDialogs = new ListDialogs(dialogs);
    getDialog = new GetDialog(dialogs, invoices);
    readDialog = new ReadDialog(dialogs, events);
    sendReply = new SendReply(bots, dialogs, telegram, box, events);
    seen = [];
    events.subscribe('biz-1', (event) => seen.push(event));
    updateSeq = 100;
    seedBot();
  });

  function seedBot(businessId = 'biz-1', id = 'bot-1'): StoredBot {
    const bot: StoredBot = {
      id,
      businessId,
      telegramBotId: id === 'bot-1' ? '9001' : '9002',
      name: 'Север',
      username: 'sever_bot',
      tokenCiphertext: box.seal(TOKEN),
      tokenMask: maskBotToken(TOKEN),
      secretHash: hashWebhookSecret(SECRET),
      greeting: 'Здравствуйте',
      status: 'connected',
      connectedAt: new Date(),
      disconnectedAt: null,
    };
    bots.bots.push(bot);
    return bot;
  }

  function incoming(
    content: Record<string, unknown>,
    from: Record<string, unknown> = ANNA,
    chat: Record<string, unknown> = { id: from.id, type: 'private' },
  ) {
    updateSeq += 1;
    return {
      update_id: updateSeq,
      message: { message_id: updateSeq, date: 1_796_000_000, chat, from, ...content },
    };
  }

  async function clientWrites(content: Record<string, unknown>, from: Record<string, unknown> = ANNA) {
    await receive.execute('bot-1', SECRET, incoming(content, from));
  }

  function dialogOf(chatId: string) {
    const dialog = dialogs.dialogs.find((item) => item.chatId === chatId);
    if (!dialog) throw new Error(`no dialog for ${chatId}`);
    return dialog;
  }

  it('keeps media as a placeholder kind and only the caption as text', async () => {
    await clientWrites({ photo: [{ file_id: 'p1' }], caption: 'Вот такой торт' });
    await clientWrites({ voice: { file_id: 'v1' } });
    await clientWrites({ document: { file_id: 'd1' }, caption: 'Смета' });
    await clientWrites({ sticker: { file_id: 's1' } });
    await clientWrites({ video: { file_id: 'x1' } });
    await clientWrites({ location: { latitude: 55.7, longitude: 37.6 } });
    await clientWrites({ photo: [{ file_id: 'p2' }], caption: '/start' });

    const view = await getDialog.execute('biz-1', dialogOf('77').id);
    expect(view.messages.map((message) => [message.media, message.text])).toEqual([
      ['photo', 'Вот такой торт'],
      ['voice', ''],
      ['file', 'Смета'],
      ['sticker', ''],
      ['file', ''],
      ['other', ''],
      ['photo', '/start'],
    ]);
    expect(MEDIA_PLACEHOLDERS).toMatchObject({
      photo: '[Фото]',
      voice: '[Голосовое сообщение]',
      file: '[Файл]',
      sticker: '[Стикер]',
    });
    expect(view.messages.some((message) => message.text.includes('['))).toBe(false);
    expect(telegram.sent).toHaveLength(0);
  });

  it('raises the dialog with the newest message and counts unread messages', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-05T10:00:00Z'), doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
    try {
      await clientWrites({ text: 'Здравствуйте' }, ANNA);
      jest.setSystemTime(new Date('2026-12-05T10:01:00Z'));
      await clientWrites({ text: 'Добрый день' }, BORIS);

      let list = await listDialogs.execute('biz-1');
      expect(list.dialogs.map((dialog) => dialog.clientName)).toEqual(['Борис Петров', 'Анна']);

      jest.setSystemTime(new Date('2026-12-05T10:02:00Z'));
      await clientWrites({ text: 'Хочу торт' }, ANNA);
      list = await listDialogs.execute('biz-1');
      expect(list.dialogs.map((dialog) => [dialog.clientName, dialog.unreadCount])).toEqual([
        ['Анна', 2],
        ['Борис Петров', 1],
      ]);
      expect(list.dialogs[0]).toMatchObject({
        clientUsername: 'anna',
        lastMessageAt: '2026-12-05T10:02:00.000Z',
        lastMessage: { direction: 'in', text: 'Хочу торт', media: null, status: 'received' },
      });
      expect(await listDialogs.execute('biz-2')).toEqual({ dialogs: [] });
    } finally {
      jest.useRealTimers();
    }
  });

  it('identifies the client by chat id when the name and username change', async () => {
    await clientWrites({ text: 'Здравствуйте' }, ANNA);
    await clientWrites({ text: 'Это снова я' }, { ...ANNA, first_name: 'Анна Мария', username: 'anna_m' });
    expect(dialogs.dialogs).toHaveLength(1);
    const list = await listDialogs.execute('biz-1');
    expect(list.dialogs[0]).toMatchObject({ clientName: 'Анна Мария', clientUsername: 'anna_m', unreadCount: 2 });
  });

  it('deduplicates a repeated webhook delivery by update_id', async () => {
    const update = incoming({ text: 'Хочу торт' });
    await receive.execute('bot-1', SECRET, update);
    await receive.execute('bot-1', SECRET, update);
    expect(dialogs.messages).toHaveLength(1);
    expect(dialogOf('77').unreadCount).toBe(1);

    telegram.failSend = true;
    const start = incoming({ text: '/start' });
    await expectCode(receive.execute('bot-1', SECRET, start), 502, 'telegram_unavailable');
    telegram.failSend = false;
    await receive.execute('bot-1', SECRET, start);
    expect(dialogs.messages.map((message) => message.text)).toEqual(['Хочу торт', '/start', 'Здравствуйте']);
    expect(dialogOf('77').unreadCount).toBe(2);
  });

  it('ignores groups, channels and edits of a message', async () => {
    await receive.execute('bot-1', SECRET, incoming({ text: 'в группе' }, ANNA, { id: -100, type: 'group' }));
    await receive.execute('bot-1', SECRET, incoming({ text: 'в супергруппе' }, ANNA, { id: -101, type: 'supergroup' }));
    await receive.execute('bot-1', SECRET, {
      update_id: 900,
      channel_post: { message_id: 1, text: 'пост', chat: { id: -102, type: 'channel' } },
    });
    expect(dialogs.dialogs).toHaveLength(0);
    expect(seen).toEqual([]);

    await clientWrites({ text: 'Торт на 2 кг' });
    await receive.execute('bot-1', SECRET, {
      update_id: 901,
      edited_message: { message_id: 101, text: 'Торт на 3 кг', chat: { id: 77, type: 'private' }, from: ANNA },
    });
    const view = await getDialog.execute('biz-1', dialogOf('77').id);
    expect(view.messages.map((message) => message.text)).toEqual(['Торт на 2 кг']);
  });

  it('ignores Telegram service messages in a private chat', async () => {
    await clientWrites({ pinned_message: { message_id: 1, text: 'Хочу торт' } });
    await clientWrites({ write_access_allowed: { from_request: true } });
    expect(dialogs.dialogs).toHaveLength(0);
    expect(bots.updates).toHaveLength(2);
  });

  it('keeps the greeting as undelivered when the client blocked the bot right after /start', async () => {
    telegram.blockedChats.add('77');
    await clientWrites({ text: '/start' });
    expect(dialogs.messages.map((message) => [message.direction, message.status, message.failure])).toEqual([
      ['in', 'received', null],
      ['out', 'failed', 'blocked'],
    ]);
    expect(bots.updates).toHaveLength(1);
  });

  it('notifies only the owner business about a new client message', async () => {
    const other: DialogChangedEvent[] = [];
    events.subscribe('biz-2', (event) => other.push(event));
    await clientWrites({ text: 'Здравствуйте' });
    expect(seen).toEqual([{ dialogId: dialogOf('77').id }]);
    expect(other).toEqual([]);
  });

  it('streams dialog events as server-sent events until unsubscribed', () => {
    const received: unknown[] = [];
    const subscription = events.stream('biz-1').subscribe((event) => received.push(event));
    events.publish('biz-1', { dialogId: 'd-1' });
    events.publish('biz-2', { dialogId: 'd-2' });
    subscription.unsubscribe();
    events.publish('biz-1', { dialogId: 'd-3' });
    expect(received).toEqual([{ type: DIALOG_CHANGED_EVENT, data: { dialogId: 'd-1' } }]);
  });

  it('opens a dialog with history, client, invoices and marks it read', async () => {
    await clientWrites({ text: '/start' });
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;

    const view = await getDialog.execute('biz-1', id);
    expect(view.dialog).toMatchObject({ id, clientName: 'Анна', clientUsername: 'anna', unreadCount: 2 });
    expect(view.messages.map((message) => [message.direction, message.text, message.status])).toEqual([
      ['in', '/start', 'received'],
      ['out', 'Здравствуйте', 'delivered'],
      ['in', 'Хочу торт', 'received'],
    ]);
    expect(view.invoices).toEqual([INVOICE]);
    expect(Number.isNaN(Date.parse(view.messages[0]?.createdAt ?? ''))).toBe(false);

    seen = [];
    const read = await readDialog.execute('biz-1', id);
    expect(read).toMatchObject({ id, unreadCount: 0 });
    expect(dialogOf('77').unreadCount).toBe(0);
    expect(seen).toEqual([{ dialogId: id }]);

    seen = [];
    await readDialog.execute('biz-1', id);
    expect(seen).toEqual([]);
  });

  it('reports a message that arrived while the dialog was being marked read', async () => {
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;
    const markRead = dialogs.markRead.bind(dialogs);
    dialogs.markRead = async (dialogId) => {
      await markRead(dialogId);
      await clientWrites({ text: 'И ещё эклеры' });
    };
    const read = await readDialog.execute('biz-1', id);
    expect(read).toMatchObject({ unreadCount: 1, lastMessage: { text: 'И ещё эклеры' } });
  });

  it('hides a dialog of another business', async () => {
    seedBot('biz-2', 'bot-2');
    await clientWrites({ text: 'Здравствуйте' });
    const id = dialogOf('77').id;

    await expectCode(getDialog.execute('biz-2', id), 404, 'dialog_not_found');
    await expectCode(readDialog.execute('biz-2', id), 404, 'dialog_not_found');
    await expectCode(sendReply.execute('biz-2', id, { text: 'Привет' }), 404, 'dialog_not_found');
    await expectCode(getDialog.execute('biz-1', 'not-a-uuid'), 404, 'dialog_not_found');
    expect(telegram.sent).toHaveLength(0);
    expect(dialogOf('77').unreadCount).toBe(1);
  });

  it('delivers a reply to Telegram and shows the delivery status', async () => {
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;
    seen = [];

    const result = await sendReply.execute('biz-1', id, { text: '  Добрый день! Какой вес торта?  ' });

    expect(telegram.sent).toEqual([{ token: TOKEN, chatId: '77', text: 'Добрый день! Какой вес торта?' }]);
    expect(result.messages).toEqual([
      expect.objectContaining({
        direction: 'out',
        text: 'Добрый день! Какой вес торта?',
        media: null,
        status: 'delivered',
        failure: null,
      }),
    ]);
    expect(result.dialog).toMatchObject({ id, lastMessage: { text: 'Добрый день! Какой вес торта?' } });
    expect(dialogs.messages.at(-1)).toMatchObject({ direction: 'out', status: 'delivered', updateId: null });
    expect(seen).toEqual([{ dialogId: id }]);
  });

  it('splits a reply longer than the Telegram limit into several messages', async () => {
    await clientWrites({ text: 'Расскажите подробнее' });
    const id = dialogOf('77').id;
    const text = `${'а'.repeat(TELEGRAM_TEXT_LIMIT)}${'б'.repeat(10)}`;

    const result = await sendReply.execute('biz-1', id, { text });

    expect(result.messages.map((message) => [message.text.length, message.status])).toEqual([
      [TELEGRAM_TEXT_LIMIT, 'delivered'],
      [10, 'delivered'],
    ]);
    expect(telegram.sent.map((sent) => sent.text)).toEqual(['а'.repeat(TELEGRAM_TEXT_LIMIT), 'б'.repeat(10)]);
  });

  it('shows that delivery is impossible when the client blocked the bot', async () => {
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;
    telegram.blockedChats.add('77');

    const result = await sendReply.execute('biz-1', id, { text: 'x'.repeat(TELEGRAM_TEXT_LIMIT + 1) });

    expect(result.messages.map((message) => [message.status, message.failure])).toEqual([
      ['failed', 'blocked'],
      ['failed', 'blocked'],
    ]);
    expect(telegram.calls.filter((call) => call === 'sendMessage')).toHaveLength(1);
    expect(dialogs.messages.filter((message) => message.direction === 'out').map((message) => message.status))
      .toEqual(['failed', 'failed']);
    expect(DELIVERY_FAILURE_MESSAGES.blocked).toContain('доставка невозможна');
  });

  it('marks a reply undelivered when Telegram does not accept it', async () => {
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;
    telegram.failSend = true;
    const result = await sendReply.execute('biz-1', id, { text: 'Сейчас уточню' });
    expect(result.messages.map((message) => [message.status, message.failure])).toEqual([['failed', 'unavailable']]);

    telegram.failSend = false;
    telegram.crashSend = true;
    seen = [];
    const crashed = await sendReply.execute('biz-1', id, { text: 'Повторю' });
    expect(crashed.messages.map((message) => message.status)).toEqual(['failed']);
    expect(dialogs.messages.some((message) => message.status === 'sending')).toBe(false);
    expect(seen).toEqual([{ dialogId: id }]);
  });

  it('rejects an empty reply and a reply while the bot is not connected', async () => {
    await clientWrites({ text: 'Хочу торт' });
    const id = dialogOf('77').id;
    await expectCode(sendReply.execute('biz-1', id, { text: '   ' }), 422, 'message_empty');
    await expectCode(sendReply.execute('biz-1', id, {}), 422, 'message_empty');

    const bot = bots.bots[0];
    if (!bot) throw new Error('bot missing');
    bot.status = 'disconnected';
    bot.tokenCiphertext = null;
    await expectCode(sendReply.execute('biz-1', id, { text: 'Привет' }), 409, 'bot_not_connected');
    expect(telegram.sent).toHaveLength(0);
    expect(dialogs.messages.filter((message) => message.direction === 'out')).toHaveLength(0);
  });
});
