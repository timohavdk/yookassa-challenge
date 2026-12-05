# Backend

API на NestJS и TypeORM: регистрация, подтверждение email, вход, сброс пароля, выход и заглушка `GET /onboarding/status`. Приложение и тесты подключаются только к PostgreSQL.

Postgres 16 из корня репозитория: `docker compose up -d`. Пользователь и пароль `postgres`, порт `5432`. Приложение читает `DATABASE_URL` (база `yookassa`).

Запуск API из папки `backend`:

```powershell
copy ..\.env.example .env
npm install
npm run start:dev
```

Сервис слушает http://localhost:3001. Схема применяется миграциями при старте, `synchronize` выключен. Откат последней миграции: `npm run migration:revert` — удаляет таблицы доступа вместе с данными; перед откатом базы с реальными аккаунтами снимите `pg_dump`. Не включайте `synchronize`, чтобы починить неудачную миграцию. Без `SMTP_HOST` письма печатаются в консоль; при `DEV_MAILBOX=1` и не production последнее письмо отдаёт `GET /dev/mailbox?email=`.

`npm run test:unit` не трогает базу. `npm run test:e2e` требует Postgres и базу `yookassa_test`. SQLite не используется. `npm test` запускает оба набора. E2E поднимает `docker compose`, если сервер не отвечает, создаёт `yookassa_test` и перед каждым тестом очищает таблицы.

## Чат-бот

Подключение — `GET/POST /bot`, `POST /bot/verify`, `DELETE /bot`. Токен проверяется через `getMe`, затем `setWebhook` с `secret_token`. В базе лежит шифротекст (`SECRETS_KEY`) и хеш секрета webhook, не сам токен.

Входящие обновления: `POST /telegram/webhook/:botId` с заголовком `X-Telegram-Bot-Api-Secret-Token`. Без верного секрета ответ `401`. На `/start` в личном чате бот отправляет приветствие. Polling нет.

`TELEGRAM_WEBHOOK_BASE_URL` — публичный HTTPS-адрес API. Как получить токен у @BotFather и проверить подключение, описано в корневом `README.md`. Не коммитьте `backend/.env` и сам токен.

## Диалоги с клиентами

Контракт — раздел «Работа с клиентами из чат-бота» в `src/bot/contract.ts`. Все запросы под сессией и только по своему бизнесу, чужой диалог отвечает `404`.

- `GET /dialogs` — диалоги по времени последнего сообщения, с последним сообщением и счётчиком непрочитанных.
- `GET /dialogs/:id` — клиент, история и счета диалога. `POST /dialogs/:id/read` сбрасывает непрочитанные.
- `POST /dialogs/:id/messages` `{ text }` — ответ клиенту. Текст длиннее 4096 символов уходит частями. У каждой части статус `delivered` или `failed` с причиной `blocked` (клиент заблокировал бота) или `unavailable`. Без подключённого бота — `409 bot_not_connected`.
- `GET /dialogs/events` — SSE: событие `dialog-changed` с `dialogId` при новом сообщении или смене статуса.

Webhook принимает только личные чаты и дедуплицирует обновления по `update_id`. Правки сообщений не подписаны и не отображаются. Фото, голосовые, файлы и стикеры хранятся как вид вложения (`media`) и подпись в `text`; заглушки вроде «[Фото]» собирает интерфейс. Счета диалога появятся с use-case 6, пока список пустой.
