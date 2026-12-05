# Сервис агента

Доступ к данным одного бизнеса: заголовок `Authorization: Bearer <AGENT_SERVICE_TOKEN>` и `X-Business-Id`. Чужая сессия — 404.

## Запуск

Из корня репозитория, порт 8000:

    python -m agent

Если токен не задан, в разработке берётся `dev-agent-token`. При `ENV=production` без токена сервер не стартует (см. `.env.example`). Модель — Yandex Cloud Responses API (`gpt://<folder>/<model>`), ключ `YANDEX_CLOUD_API_KEY` только в локальном `.env`. Оркестрация — smolagents, контекст бизнеса — RAG.

## Тесты

    python -m unittest agent.tests.test_access -v

Правило доступа к сессии бизнеса также покрыто Playwright из каталога `agent` (сервер теста на порту 8010):

    npx playwright test
