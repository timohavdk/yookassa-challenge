import { randomUUID } from 'crypto';
import { ApiException } from '../../common/api.exception';
import { SecretBox } from '../domain/secret-box';
import { hashWebhookSecret } from '../domain/webhook-secret';
import {
  BOTFATHER_URL,
  isStartCommand,
  maskBotToken,
} from '../contract';
import {
  BotRepository,
  StoredBot,
  StoredDialog,
  StoredDialogMessage,
  UpsertDialogInput,
} from './bot-repository';
import { ConnectBot } from './connect-bot';
import { DisconnectBot } from './disconnect-bot';
import { ReceiveTelegramUpdate } from './receive-update';
import {
  TelegramCallFailed,
  TelegramClient,
  TelegramIdentity,
  WebhookRegistration,
} from './telegram-client';
import { VerifyBot } from './verify-bot';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';
const OTHER = '987654321:BBHci8qOtherTokenValue1234567890';
const SEVER: TelegramIdentity = { id: '9001', name: 'Север', username: 'sever_bot' };
const OTHER_BOT: TelegramIdentity = { id: '9002', name: 'Другой', username: 'other_bot' };

class MemoryBots implements BotRepository {
  bots: StoredBot[] = [];
  dialogs: StoredDialog[] = [];
  messages: StoredDialogMessage[] = [];
  updates: { botId: string; updateId: string }[] = [];
  failNextSave = false;

  async findByBusinessId(businessId: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.businessId === businessId) ?? null;
  }

  async findByTelegramBotId(telegramBotId: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.telegramBotId === telegramBotId) ?? null;
  }

  async findById(id: string): Promise<StoredBot | null> {
    return this.bots.find((bot) => bot.id === id) ?? null;
  }

  async saveBot(bot: StoredBot): Promise<void> {
    if (this.failNextSave) {
      this.failNextSave = false;
      const error = new Error('duplicate key value violates unique constraint') as Error & { code: string };
      error.code = '23505';
      throw error;
    }
    const index = this.bots.findIndex((item) => item.id === bot.id);
    if (index >= 0) this.bots[index] = bot;
    else this.bots.push(bot);
  }

  async deleteById(id: string): Promise<void> {
    this.bots = this.bots.filter((bot) => bot.id !== id);
  }

  async isUpdateProcessed(botId: string, updateId: string): Promise<boolean> {
    return this.updates.some((item) => item.botId === botId && item.updateId === updateId);
  }

  async markUpdateProcessed(botId: string, updateId: string): Promise<void> {
    if (await this.isUpdateProcessed(botId, updateId)) return;
    this.updates.push({ botId, updateId });
  }

  async upsertDialog(input: UpsertDialogInput): Promise<StoredDialog> {
    const existing = this.dialogs.find((item) => item.botId === input.botId && item.chatId === input.chatId);
    if (existing) {
      existing.clientName = input.clientName;
      existing.clientUsername = input.clientUsername;
      return existing;
    }
    const created = { id: randomUUID(), ...input };
    this.dialogs.push(created);
    return created;
  }

  async saveMessage(message: StoredDialogMessage): Promise<void> {
    const exists = this.messages.some((item) => (
      item.dialogId === message.dialogId
      && item.updateId === message.updateId
      && item.direction === message.direction
    ));
    if (!exists) this.messages.push(message);
  }

  async hasOutbound(dialogId: string, updateId: string): Promise<boolean> {
    return this.messages.some((item) => (
      item.dialogId === dialogId && item.updateId === updateId && item.direction === 'out'
    ));
  }
}

class FakeTelegram implements TelegramClient {
  calls: string[] = [];
  identities = new Map<string, TelegramIdentity>();
  webhooks = new Map<string, WebhookRegistration>();
  sent: { token: string; chatId: string; text: string }[] = [];
  failSet = false;
  failDelete = false;
  failSend = false;

  async getMe(token: string): Promise<TelegramIdentity | null> {
    this.calls.push('getMe');
    return this.identities.get(token) ?? null;
  }

  async setWebhook(token: string, webhook: WebhookRegistration): Promise<void> {
    this.calls.push('setWebhook');
    if (this.failSet) throw new TelegramCallFailed('setWebhook');
    this.webhooks.set(token, webhook);
  }

  async deleteWebhook(token: string): Promise<void> {
    this.calls.push('deleteWebhook');
    if (this.failDelete) throw new TelegramCallFailed('deleteWebhook');
    this.webhooks.delete(token);
  }

  async sendMessage(token: string, chatId: string, text: string): Promise<void> {
    this.calls.push('sendMessage');
    if (this.failSend) throw new TelegramCallFailed('sendMessage');
    this.sent.push({ token, chatId, text });
  }
}

function update(text: string, chatType = 'private', updateId = 17) {
  return {
    update_id: updateId,
    message: {
      message_id: updateId,
      text,
      chat: { id: 77, type: chatType },
      from: { id: 77, first_name: 'Анна', username: 'anna' },
    },
  };
}

async function expectCode(run: Promise<unknown>, status: number, code: string) {
  try {
    await run;
    throw new Error(`expected ${code}`);
  } catch (error) {
    if (error instanceof Error && error.message === `expected ${code}`) throw error;
    expect(error).toBeInstanceOf(ApiException);
    const api = error as ApiException;
    expect(api.getStatus()).toBe(status);
    expect(api.getResponse()).toMatchObject({ code });
  }
}

describe('подключение чат-бота', () => {
  const box = new SecretBox(Buffer.alloc(32, 7));
  let bots: MemoryBots;
  let telegram: FakeTelegram;
  let verify: VerifyBot;
  let connectBot: ConnectBot;
  let disconnect: DisconnectBot;
  let receive: ReceiveTelegramUpdate;

  beforeEach(() => {
    bots = new MemoryBots();
    telegram = new FakeTelegram();
    telegram.identities.set(TOKEN, SEVER);
    telegram.identities.set(OTHER, OTHER_BOT);
    verify = new VerifyBot(bots, telegram);
    connectBot = new ConnectBot(bots, telegram, box, { webhookBaseUrl: 'https://hooks.example' });
    disconnect = new DisconnectBot(bots, telegram, box);
    receive = new ReceiveTelegramUpdate(bots, telegram, box);
  });

  it('masks the token and recognises /start', () => {
    expect(maskBotToken(TOKEN)).toBe('123456789:AA****7890');
    expect(maskBotToken(TOKEN)).not.toContain('FakeTokenValue');
    expect(isStartCommand('/start')).toBe(true);
    expect(isStartCommand('/start payload')).toBe(true);
    expect(isStartCommand('/start@sever_bot', 'sever_bot')).toBe(true);
    expect(isStartCommand('/start@other', 'sever_bot')).toBe(false);
    expect(isStartCommand('хочу торт')).toBe(false);
  });

  it('rejects an invalid token and points to the instruction', async () => {
    await expectCode(verify.execute('biz-1', { token: 'not-a-token' }), 422, 'invalid_token');
    expect(telegram.calls).not.toContain('getMe');
    const response = await rejected(verify.execute('biz-1', { token: TOKEN.replace('AAH', 'ZZZ') }));
    expect(response).toMatchObject({ code: 'invalid_token', instructionUrl: BOTFATHER_URL });
    expect(telegram.calls).toContain('getMe');
    expect(telegram.calls).not.toContain('setWebhook');
  });

  it('returns the bot name when the token is free', async () => {
    await expect(verify.execute('biz-1', { token: `  ${TOKEN}  ` })).resolves.toEqual({
      telegramBotId: '9001',
      name: 'Север',
      username: 'sever_bot',
      link: 'https://t.me/sever_bot',
    });
  });

  it('refuses a bot that another account already has', async () => {
    await connect();
    await expectCode(verify.execute('biz-2', { token: TOKEN }), 409, 'bot_taken');
    await expectCode(
      connectBot.execute('biz-2', { token: TOKEN, greeting: 'Привет' }),
      409,
      'bot_taken',
    );
    expect(bots.bots).toHaveLength(1);
  });

  it('refuses to replace the business bot with another one', async () => {
    await connect();
    await disconnect.execute('biz-1');
    await expectCode(verify.execute('biz-1', { token: OTHER }), 409, 'bot_replacement_forbidden');
    await expectCode(
      connectBot.execute('biz-1', { token: OTHER, greeting: 'Привет' }),
      409,
      'bot_replacement_forbidden',
    );
    expect(telegram.webhooks.size).toBe(0);
  });

  it('registers a webhook and stores only the encrypted token', async () => {
    const view = await connect();
    const saved = bots.bots[0];
    const hook = telegram.webhooks.get(TOKEN);
    expect(saved).toBeDefined();
    expect(hook).toBeDefined();
    expect(hook?.url).toBe(`https://hooks.example/telegram/webhook/${saved?.id}`);
    expect(saved?.secretHash).toBe(hashWebhookSecret(hook?.secretToken ?? ''));
    expect(saved?.secretHash).not.toBe(hook?.secretToken);
    expect(saved?.tokenCiphertext).not.toContain('FakeTokenValue');
    expect(box.open(saved?.tokenCiphertext ?? '')).toBe(TOKEN);
    expect(view).toMatchObject({
      status: 'connected',
      name: 'Север',
      username: 'sever_bot',
      link: 'https://t.me/sever_bot',
      greeting: 'Здравствуйте',
      tokenMask: '123456789:AA****7890',
    });
    expect(JSON.stringify(view)).not.toContain('FakeTokenValue');
    expect(JSON.stringify(view)).not.toContain(hook?.secretToken);
  });

  it('does not call Telegram when the greeting or webhook address is missing', async () => {
    await expectCode(
      connectBot.execute('biz-1', { token: TOKEN, greeting: '   ' }),
      422,
      'greeting_invalid',
    );
    const unconfigured = new ConnectBot(bots, telegram, box, { webhookBaseUrl: '  ' });
    await expectCode(
      unconfigured.execute('biz-1', { token: TOKEN, greeting: 'Здравствуйте' }),
      503,
      'webhook_not_configured',
    );
    expect(telegram.calls).not.toContain('setWebhook');
    expect(bots.bots).toHaveLength(0);
  });

  it('does not save the bot when setWebhook fails', async () => {
    telegram.failSet = true;
    await expectCode(
      connectBot.execute('biz-1', { token: TOKEN, greeting: 'Здравствуйте' }),
      502,
      'webhook_failed',
    );
    expect(bots.bots).toHaveLength(0);
    expect(telegram.webhooks.size).toBe(0);
  });

  it('refuses the bot id before calling Telegram when the row is already taken', async () => {
    bots.failNextSave = true;
    await expectCode(
      connectBot.execute('biz-1', { token: TOKEN, greeting: 'Здравствуйте' }),
      409,
      'bot_taken',
    );
    expect(telegram.calls).not.toContain('setWebhook');
    expect(telegram.calls).not.toContain('deleteWebhook');
  });

  it('rejects a webhook address that is not https', async () => {
    const http = new ConnectBot(bots, telegram, box, { webhookBaseUrl: 'http://hooks.example' });
    await expectCode(
      http.execute('biz-1', { token: TOKEN, greeting: 'Здравствуйте' }),
      503,
      'webhook_not_configured',
    );
    expect(telegram.calls).not.toContain('setWebhook');
    expect(bots.bots).toHaveLength(0);
  });

  it('rejects a second connect while the bot is still connected', async () => {
    await connect();
    await expectCode(
      connectBot.execute('biz-1', { token: TOKEN, greeting: 'Ещё раз' }),
      409,
      'bot_already_connected',
    );
    expect(telegram.calls.filter((call) => call === 'setWebhook')).toHaveLength(1);
    expect(bots.bots[0]?.greeting).toBe('Здравствуйте');
  });

  it('deletes the webhook and keeps the dialog', async () => {
    const savedId = (await connect()).telegramBotId;
    const hook = telegram.webhooks.get(TOKEN);
    await receive.execute(bots.bots[0]?.id ?? '', hook?.secretToken, update('/start'));
    expect(bots.dialogs).toHaveLength(1);

    const view = await disconnect.execute('biz-1');
    expect(view.status).toBe('disconnected');
    expect(view.tokenMask).toBe('');
    expect(telegram.webhooks.size).toBe(0);
    expect(bots.bots[0]?.tokenCiphertext).toBeNull();
    expect(bots.bots[0]?.secretHash).toBeNull();
    expect(bots.dialogs).toHaveLength(1);
    expect(bots.messages).toHaveLength(2);
    await expectCode(
      receive.execute(bots.bots[0]?.id ?? '', hook?.secretToken, update('/start hello')),
      401,
      'invalid_secret',
    );
    expect(savedId).toBe('9001');
  });

  it('stays connected when deleteWebhook fails', async () => {
    await connect();
    telegram.failDelete = true;
    await expectCode(disconnect.execute('biz-1'), 502, 'webhook_failed');
    expect(bots.bots[0]?.status).toBe('connected');
    expect(bots.bots[0]?.tokenCiphertext).toBeTruthy();
    expect(telegram.webhooks.has(TOKEN)).toBe(true);
  });

  it('rejects a webhook without the secret and deduplicates updates', async () => {
    await connect();
    const id = bots.bots[0]?.id ?? '';
    const secret = telegram.webhooks.get(TOKEN)?.secretToken;
    await expectCode(receive.execute(id, undefined, update('/start')), 401, 'invalid_secret');
    await expectCode(receive.execute(id, 'wrong-secret', update('/start')), 401, 'invalid_secret');
    expect(bots.dialogs).toHaveLength(0);

    await receive.execute(id, secret, {});
    expect(bots.dialogs).toHaveLength(0);

    await receive.execute(id, secret, update('/start ref', 'group', 1));
    expect(bots.dialogs).toHaveLength(0);

    await receive.execute(id, secret, update('хочу торт', 'private', 2));
    expect(bots.messages.map((message) => message.direction)).toEqual(['in']);
    expect(telegram.sent).toHaveLength(0);

    await receive.execute(id, secret, update('/start', 'private', 3));
    expect(telegram.sent).toEqual([{ token: TOKEN, chatId: '77', text: 'Здравствуйте' }]);
    expect(bots.messages.filter((message) => message.direction === 'out')).toHaveLength(1);
    expect(bots.dialogs[0]).toMatchObject({ clientName: 'Анна', clientUsername: 'anna', businessId: 'biz-1' });

    await receive.execute(id, secret, update('/start', 'private', 3));
    expect(telegram.sent).toHaveLength(1);
  });

  it('does not mark the update processed when the greeting fails to send', async () => {
    await connect();
    const id = bots.bots[0]?.id ?? '';
    const secret = telegram.webhooks.get(TOKEN)?.secretToken;
    telegram.failSend = true;
    await expectCode(receive.execute(id, secret, update('/start')), 502, 'telegram_unavailable');
    expect(bots.updates).toHaveLength(0);
    telegram.failSend = false;
    await receive.execute(id, secret, update('/start'));
    expect(telegram.sent).toHaveLength(1);
    expect(bots.updates).toHaveLength(1);
  });

  async function connect() {
    return connectBot.execute('biz-1', { token: TOKEN, greeting: 'Здравствуйте' });
  }
});

async function rejected(run: Promise<unknown>) {
  try {
    await run;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    return (error as ApiException).getResponse();
  }
  throw new Error('expected rejection');
}
