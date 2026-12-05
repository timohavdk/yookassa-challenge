# Архитектура

Основные компоненты:

- Frontend
  - Чат с пользователями
  - Панель персонализированных настроек агента
  - Аналитика расходов бизнеса
  - Панель расходов агента и сервиса
  - Аутентификация / Регистрация
- Backend
  - API для взаимодействия с Frontend
  - Интеграция с агентом
  - Интеграция с Telegram
  - Бизнес правила приложения
- Agent
  - Сконфигурированный пользователем агент для взаимодействия
- Database
  - Данные пользователя
  - Данные контекста агентов и бизнеса
  - Данные диалогов

## Стек

- Frontend: Vue, Nuxt, NuxtUI, Tanstack Query, VueUse, Zod, Pinia, Typescript, CSS modules
- Backend: Typescript, NestJS, TypeORM
- Agents: Python, smolagent, Yandex Cloud Responses API, RAG
- Database: Postgress

## Структура

Монорепозиторий с 3 папками:

- frontend
- backend
- agent

Глобальная конфигурация в root
Конфигурация каждого из 3 приложений в самом приложении

## Тестирование

Все важные use-case покрыты теститрованием в playwright

## Архитектура разработки

1. Проработка use-case
2. Фиксирование контрактов взаимодействия
3. Написание тестов по use-case
4. Разработка отдельных частей (frontend, backend, agent)
5. Проверка функционала тестами

## Основные skills

https://github.com/mattpocock/skills/tree/main
