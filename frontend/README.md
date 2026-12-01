# Frontend

Интерфейс предпринимателя: доступ, онбординг и заглушка чатов.

## Запуск
npm install
npm run dev

Сайт: http://localhost:3000.
API: http://localhost:3001, запросы с credentials: include. Cookie сессии ставит бэкенд.

## Тесты
npx playwright install chromium
npm run test:e2e
Тесты перехватывают API и проходят без сервера на порту 3001.
