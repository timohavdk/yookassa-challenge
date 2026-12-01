# Сервис агента

Доступ к данным одного бизнеса: заголовок `Authorization: Bearer <AGENT_SERVICE_TOKEN>` и `X-Business-Id`. Чужая сессия — 404.

## Запуск

Из корня репозитория, порт 8000:

    python -m agent

Если токен не задан, в разработке берётся `dev-agent-token`. При `ENV=production` без токена сервер не стартует (см. `.env.example`). `smolagents` и `litellm` в `requirements.txt` на этом срезе не нужны.

## Тесты

    python -m unittest agent.tests.test_access -v
