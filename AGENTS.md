# Контекст проекта

Проект для хакатона ЮKassa MCP: https://promo.yookassa.ru/mcphackaton

Целевая аудитория — малый и средний бизнес.

## Идея

Система из трёх частей:

1. **Telegram чат-бот** — канал, через который заказчики общаются с предпринимателем.
2. **Сервис (веб-интерфейс)** — единая точка работы предпринимателя с системой: сообщения из чат-бота, настройки агента, аналитика.
3. **Агент** — создаёт платежи (счета) через MCP ЮKassa на основе переписки заказчика и предпринимателя.

## Документация

- [use-cases.md](use-cases.md) — основные use-case, акторы, UX-паттерны
- [architecture/architecture.md](architecture/architecture.md) — компоненты, стек, структура монорепозитория, процесс разработки
- [frontend.md](frontend.md) — палитра, стек и skills фронтенда
- [backend.md](backend.md) — стек и skills бэкенда
- [agent.md](agent.md) — стек и системный промпт агента
- [architecture/](architecture/) — диаграммы по use-case: [система](architecture/system.md), [последовательности](architecture/sequences.md), [BPMN](architecture/bpmn/README.md)
