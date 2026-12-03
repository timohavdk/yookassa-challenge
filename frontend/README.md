# Frontend

Интерфейс предпринимателя: доступ, онбординг, контекст агента и подключение чат-бота.

## Запуск
npm install
npm run dev

Сайт: http://localhost:3000.
API: http://localhost:3001, запросы с credentials: include. Cookie сессии ставит бэкенд.

## Чат-бот

Раздел «Чат-бот» (`/connect/telegram`): инструкция по @BotFather, поле токена, проверка, приветствие на `/start` и кнопка «Подключить». Токен уходит только в API и после подключения показывается маской. Адрес webhook и ключ шифрования задаются в `backend/.env` (`TELEGRAM_WEBHOOK_BASE_URL`, `SECRETS_KEY`), не в интерфейсе. Подробности — в корневом `README.md`.

## Тесты
npx playwright install chromium
npm run test:e2e
Тесты перехватывают API и проходят без сервера на порту 3001.
