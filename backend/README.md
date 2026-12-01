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
