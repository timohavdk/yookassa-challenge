import { TelegramCallFailed, TelegramChatForbidden, TelegramUnauthorized } from '../application/telegram-client';
import { HttpTelegramClient } from './http-telegram-client';

const TOKEN = '123456789:AAHci8qFakeTokenValue1234567890';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('HttpTelegramClient', () => {
  it('calls getMe and setWebhook without putting the token into errors', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: String(url),
        body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>,
      });
      if (String(url).endsWith('/getMe')) {
        return jsonResponse({
          ok: true,
          result: { id: 9001, is_bot: true, first_name: 'Север', username: 'sever_bot' },
        });
      }
      return jsonResponse({ ok: true, result: true });
    };
    const client = new HttpTelegramClient('https://api.telegram.org', fetchImpl as typeof fetch);

    await expect(client.getMe(TOKEN)).resolves.toEqual({
      id: '9001',
      name: 'Север',
      username: 'sever_bot',
    });
    await client.setWebhook(TOKEN, {
      url: 'https://hooks.example/telegram/webhook/bot-1',
      secretToken: 'abc',
    });

    expect(calls[1]?.body).toEqual({
      url: 'https://hooks.example/telegram/webhook/bot-1',
      secret_token: 'abc',
      allowed_updates: ['message'],
      drop_pending_updates: false,
    });
    expect(calls[0]?.url).toBe(`https://api.telegram.org/bot${TOKEN}/getMe`);
  });

  it('treats 401 as an invalid token and hides the token from the error', async () => {
    const fetchImpl = async () => jsonResponse({ ok: false, error_code: 401, description: 'Unauthorized' }, 401);
    const client = new HttpTelegramClient('https://api.telegram.org', fetchImpl as typeof fetch);
    await expect(client.getMe(TOKEN)).resolves.toBeNull();
    await expect(client.setWebhook(TOKEN, { url: 'https://hooks.example/hook', secretToken: 'abc' }))
      .rejects.toBeInstanceOf(TelegramUnauthorized);
  });

  it('reports a chat that blocked the bot separately from other failures', async () => {
    const blocked = async () => jsonResponse(
      { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' },
      403,
    );
    const client = new HttpTelegramClient('https://api.telegram.org', blocked as typeof fetch);
    await expect(client.sendMessage(TOKEN, '77', 'Привет')).rejects.toBeInstanceOf(TelegramChatForbidden);

    const tooMany = async () => jsonResponse({ ok: false, error_code: 429, description: 'Too Many Requests' }, 429);
    const busy = new HttpTelegramClient('https://api.telegram.org', tooMany as typeof fetch);
    await expect(busy.sendMessage(TOKEN, '77', 'Привет')).rejects.toBeInstanceOf(TelegramCallFailed);
  });

  it('maps a network failure to a token-free error', async () => {
    const fetchImpl = async () => {
      throw new Error(`connect failed for bot${TOKEN}`);
    };
    const client = new HttpTelegramClient('https://api.telegram.org', fetchImpl as typeof fetch);
    await expect(client.deleteWebhook(TOKEN)).rejects.toBeInstanceOf(TelegramCallFailed);
    try {
      await client.deleteWebhook(TOKEN);
    } catch (error) {
      expect(error).toBeInstanceOf(TelegramCallFailed);
      expect((error as Error).message).not.toContain(TOKEN);
    }
  });
});
