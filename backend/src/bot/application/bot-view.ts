import { BotView, botLink, emptyBotView } from '../contract';
import { StoredBot } from './bot-repository';

export function presentBot(bot: StoredBot | null): BotView {
  if (!bot) return emptyBotView();
  const connected = bot.status === 'connected';
  return {
    status: bot.status,
    telegramBotId: bot.telegramBotId,
    name: bot.name,
    username: bot.username,
    link: botLink(bot.username),
    greeting: bot.greeting,
    tokenMask: connected ? bot.tokenMask : '',
  };
}
