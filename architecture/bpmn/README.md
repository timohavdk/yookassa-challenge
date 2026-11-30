# BPMN-диаграммы

BPMN 2.0 диаграммы по [use-cases.md](../../use-cases.md). Файлы содержат разметку диаграммы (BPMN DI), поэтому открываются с готовой раскладкой.

## Как открыть

- В браузере: [demo.bpmn.io](https://demo.bpmn.io) → «Open» → выбрать `.bpmn` файл.
- В десктопе: [Camunda Modeler](https://camunda.com/download/modeler/).
- В VS Code или Cursor: расширение «BPMN Editor» (bpmn-io).

Превью в PNG лежат в [png/](png/).

## Нотация

- Основной пул «Сервис» с дорожками: **Предприниматель**, **Сервис (веб-интерфейс и бэкенд)**, **Агент** (только в use-case 6).
- Внешние участники — свёрнутые пулы: Telegram Bot API, ЮKassa, MCP ЮKassa, почтовый сервис, клиент. Взаимодействие с ними — message flow (пунктир).
- Типы задач: пользовательская (действие предпринимателя), сервисная (бэкенд или агент), отправка сообщения.
- Ветвления и ошибки — исключающие шлюзы (XOR).
- Операции с деньгами (создание платежа и возврата) всегда идут после задачи «Подтвердить» в дорожке предпринимателя и задачи «Выдать агенту одноразовый токен подтверждения» в дорожке бэкенда.

## Файлы

| Файл | Use-case |
| --- | --- |
| [00-onboarding.bpmn](00-onboarding.bpmn) | Онбординг: порядок шагов и чек-лист готовности |
| [01-registration.bpmn](01-registration.bpmn) | 1.1 Регистрация и подтверждение email |
| [01-login.bpmn](01-login.bpmn) | 1.2 Авторизация |
| [01-password-reset.bpmn](01-password-reset.bpmn) | 1.3 Сброс пароля |
| [01-logout.bpmn](01-logout.bpmn) | 1.4 Выход |
| [02-agent-context.bpmn](02-agent-context.bpmn) | 2. Заполнение контекста агента (RAG) |
| [03-yookassa-connect.bpmn](03-yookassa-connect.bpmn) | 3. Подключение ЮKassa, отзыв ключа |
| [04-bot-connect.bpmn](04-bot-connect.bpmn) | 4. Подключение и отключение чат-бота |
| [05-client-messaging.bpmn](05-client-messaging.bpmn) | 5. Входящие сообщения и ответ клиенту |
| [06-1-invoice.bpmn](06-1-invoice.bpmn) | 6.1 Выставление счёта и замена счёта |
| [06-2-payment-status.bpmn](06-2-payment-status.bpmn) | 6.2 Проверка статуса оплаты |
| [06-3-refund.bpmn](06-3-refund.bpmn) | 6.3 Возврат |

## Превью

### Онбординг

![Онбординг](png/00-onboarding.png)

### 1.1 Регистрация

![Регистрация](png/01-registration.png)

### 1.2 Авторизация

![Авторизация](png/01-login.png)

### 1.3 Сброс пароля

![Сброс пароля](png/01-password-reset.png)

### 1.4 Выход

![Выход](png/01-logout.png)

### 2. Заполнение контекста агента

![Контекст агента](png/02-agent-context.png)

### 3. Подключение ЮKassa

![Подключение ЮKassa](png/03-yookassa-connect.png)

### 4. Подключение чат-бота

![Подключение чат-бота](png/04-bot-connect.png)

### 5. Работа с клиентами

![Работа с клиентами](png/05-client-messaging.png)

### 6.1 Выставление счёта

![Выставление счёта](png/06-1-invoice.png)

### 6.2 Проверка статуса оплаты

![Проверка статуса оплаты](png/06-2-payment-status.png)

### 6.3 Возврат

![Возврат](png/06-3-refund.png)
