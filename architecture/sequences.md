# Диаграммы последовательностей

Диаграммы построены по [use-cases.md](../use-cases.md). Номера разделов совпадают с номерами use-case.

Участники:

- **Предприниматель** — вся работа с системой идёт через веб-интерфейс сервиса.
- **Frontend** — Nuxt-приложение.
- **Backend** — NestJS API, webhook Telegram, расчёт сумм, хранение статусов.
- **DB** — PostgreSQL.
- **Агент** — Python-сервис на smolagents с RAG и MCP-клиентом.
- **MCP ЮKassa** — MCP-сервер, через который агент создаёт платежи и возвраты и запрашивает статусы.
- **ЮKassa API** — прямые запросы бэкенда (проверка ключа, сверка статусов при открытии диалога).
- **Telegram** — Bot API.
- **Клиент** — пишет в бота.
- **Почта** — сервис отправки писем.

## Содержание

- [1.1 Регистрация](#11-регистрация)
- [1.2 Авторизация](#12-авторизация)
- [1.3 Сброс пароля](#13-сброс-пароля)
- [1.4 Выход](#14-выход)
- [Онбординг](#онбординг)
- [2. Заполнение контекста агента](#2-заполнение-контекста-агента)
- [3. Подключение ЮKassa](#3-подключение-юkassa)
- [4. Подключение чат-бота](#4-подключение-чат-бота)
- [5.1 Входящее сообщение клиента](#51-входящее-сообщение-клиента)
- [5.2 Ответ клиенту](#52-ответ-клиенту)
- [6.1 Выставление счёта](#61-выставление-счёта)
- [6.1a Замена счёта](#61a-замена-счёта)
- [6.2 Проверка статуса оплаты](#62-проверка-статуса-оплаты)
- [6.3 Возврат](#63-возврат)

---

## 1.1 Регистрация

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant M as Почта

    O->>FE: Открывает страницу регистрации
    O->>FE: Вводит email, пароль, подтверждение
    FE->>FE: Клиентская валидация (формат, совпадение паролей)
    FE->>BE: POST /auth/register
    BE->>BE: Валидация формата email и сложности пароля
    BE->>DB: Email уже занят?
    alt Email занят
        DB-->>BE: Да
        BE-->>FE: 409 Email уже зарегистрирован
        FE-->>O: Ошибка под полем email
    else Пароль не прошёл валидацию
        BE-->>FE: 422 Требования к паролю
        FE-->>O: Ошибка под полем пароля
    else Данные валидны
        BE->>DB: Создать аккаунт и бизнес (email_verified = false)
        BE->>DB: Сохранить токен подтверждения со сроком действия
        BE->>M: Письмо со ссылкой подтверждения
        BE-->>FE: 201, без сессии
        FE-->>O: Экран «Проверьте почту», кнопка повторной отправки
    end

    opt Письмо не пришло
        O->>FE: «Отправить письмо повторно»
        FE->>BE: POST /auth/verify-email/resend {email}
        BE->>BE: Проверка лимита частоты
        BE->>M: Новое письмо (одинаковый ответ, есть аккаунт или нет)
    end

    Note over O,M: Подтверждение email открывает доступ к сервису
    O->>FE: Переходит по ссылке из письма
    FE->>BE: POST /auth/verify-email {token}
    BE->>DB: Проверить токен
    alt Токен валиден
        BE->>DB: email_verified = true, токен использован
        BE->>DB: Создать сессию
        BE-->>FE: 200, cookie сессии
        FE-->>O: Онбординг
    else Ссылка просрочена или использована
        BE-->>FE: 410
        FE-->>O: «Ссылка недействительна», кнопка «Отправить письмо повторно»
    end
```

## 1.2 Авторизация

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB

    O->>FE: Вводит email и пароль
    FE->>BE: POST /auth/login
    BE->>DB: Счётчик неудачных попыток
    alt Слишком много попыток
        BE-->>FE: 429 Временная блокировка
        FE-->>O: «Попробуйте позже»
    else Неверный email или пароль
        BE->>DB: Увеличить счётчик попыток
        BE-->>FE: 401 Неверный email или пароль
        FE-->>O: Общая ошибка без уточнения поля
    else Данные верны, email не подтверждён
        BE->>DB: Сбросить счётчик
        BE-->>FE: 403 email_not_verified, без сессии
        FE-->>O: Экран «Проверьте почту», кнопка повторной отправки
    else Данные верны, email подтверждён
        BE->>DB: Сбросить счётчик, создать сессию
        BE-->>FE: 200, cookie сессии, onboarding_completed
        alt Онбординг не завершён
            FE-->>O: Онбординг
        else Онбординг завершён
            FE-->>O: Раздел чатов
        end
    end

    Note over O,DB: Сессия истекла во время работы
    O->>FE: Действие на странице
    FE->>FE: Сохранить черновики (сообщение, счёт) и текущий URL в localStorage
    FE->>BE: Запрос API
    BE-->>FE: 401 Сессия истекла
    FE-->>O: Форма входа
    O->>FE: Повторный вход
    FE->>BE: POST /auth/login
    BE-->>FE: 200
    FE->>FE: Восстановить URL и черновики
    FE-->>O: Та же страница с введёнными данными
```

## 1.3 Сброс пароля

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant M as Почта

    O->>FE: «Забыли пароль?», вводит email
    FE->>BE: POST /auth/password-reset
    BE->>BE: Проверка лимита частоты запросов
    alt Лимит превышен
        BE-->>FE: 429
        FE-->>O: «Слишком много запросов»
    else В пределах лимита
        BE->>DB: Найти пользователя по email
        opt Пользователь существует
            BE->>DB: Сохранить токен сброса со сроком действия
            BE->>M: Письмо со ссылкой сброса
        end
        BE-->>FE: 200 (одинаковый ответ в обоих случаях)
        FE-->>O: «Если email зарегистрирован, письмо отправлено»
    end

    O->>FE: Переходит по ссылке, вводит новый пароль
    FE->>BE: POST /auth/password-reset/confirm {token, password}
    BE->>DB: Проверить токен
    alt Токен просрочен или использован
        BE-->>FE: 410
        FE-->>O: «Ссылка недействительна», запросить новую
    else Токен валиден
        BE->>DB: Обновить хэш пароля, токен использован
        BE->>DB: email_verified = true (ссылка доказывает владение почтой)
        BE->>DB: Завершить остальные сессии
        BE->>DB: Создать новую сессию
        BE-->>FE: 200, cookie сессии
        FE-->>O: Авторизован, переход в приложение
    end
```

## 1.4 Выход

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant TG as Telegram
    actor C as Клиент

    O->>FE: «Выйти» в меню пользователя
    FE->>BE: POST /auth/logout
    BE->>DB: Удалить сессию
    BE-->>FE: 200, очистка cookie
    FE-->>O: Страница входа

    Note over BE,C: Бот продолжает работать без сессии
    C->>TG: Пишет в бота
    TG->>BE: Webhook
    BE->>DB: Сохранить сообщение, непрочитанное
    Note over O,DB: После входа сообщения ждут в списке диалогов
```

## Онбординг

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB

    O->>FE: Попадает на онбординг после подтверждения email
    FE->>BE: GET /onboarding/status
    BE->>DB: Контекст, бот, ЮKassa
    BE-->>FE: Статус шагов

    Note over O,FE: Шаг 1. Контекст бизнеса (use-case 2)
    alt Заполняет
        O->>FE: Данные о бизнесе и каталог
        FE->>BE: Сохранить
    else Пропускает
        O->>FE: «Пропустить»
    end

    Note over O,FE: Шаг 2. Чат-бот (use-case 4)
    alt Подключает
        O->>FE: Токен бота
        FE->>BE: Подключить бота
    else Пропускает
        O->>FE: «Пропустить»
    end

    Note over O,FE: Шаг 3. ЮKassa (use-case 3)
    alt Подключает
        O->>FE: shopId и секретный ключ
        FE->>BE: Подключить ЮKassa
    else Пропускает
        O->>FE: «Пропустить»
    end

    FE->>BE: POST /onboarding/complete
    BE->>DB: onboarding_completed = true
    FE-->>O: Главная с чек-листом готовности
    Note over FE: Без ЮKassa нельзя выставить счёт. Без бота нет диалогов. Без каталога агент не подставляет цены.
```

## 2. Заполнение контекста агента

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant AG as Агент

    O->>FE: Онбординг или «Настройки агента»
    O->>FE: Название, сфера, описание, условия работы

    alt Каталог вручную
        O->>FE: Добавляет позиции (название, тип, цена, единица, НДС)
        FE->>FE: Валидация полей (Zod)
    else Загрузка CSV
        O->>FE: Выбирает CSV по шаблону
        opt Каталог уже заполнен
            FE-->>O: «Файл заменит текущий каталог»
            O->>FE: Подтверждает замену
        end
        FE->>BE: POST /catalog/import/preview (файл)
        alt Файл не распознан
            BE-->>FE: 422
            FE-->>O: Ошибка и ссылка на шаблон CSV
        else Распознан
            BE->>BE: Разбор и валидация строк
            BE-->>FE: Позиции и ошибки по строкам
            FE-->>O: Таблица, строки с ошибками подсвечены
            loop Пока есть строки с ошибками
                O->>FE: Исправляет строку
                FE->>FE: Повторная валидация
            end
        end
    end

    O->>FE: «Сохранить»
    FE->>BE: PUT /business/context
    BE->>DB: Сохранить контекст и каталог (новая версия)
    Note over DB: Выставленные счета хранят копию позиций и не меняются
    BE->>BE: Поставить задачу индексации
    BE-->>FE: 202, статус «Индексируется»
    FE-->>O: «Индексируется»

    BE->>BE: Эмбеддинги изменённых данных
    BE->>DB: Записать векторы, пометить версию готовой
    BE-->>FE: Realtime: контекст готов
    FE-->>O: «Контекст агента готов»

    Note over AG,DB: Если индексация не завершена, агент работает с последней готовой версией и сообщает об этом
    Note over AG: Если каталог пуст, агент предупреждает, позиции и цены вводятся вручную
```

## 3. Подключение ЮKassa

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant YK as ЮKassa API

    O->>FE: Раздел «Платежи»
    FE-->>O: Инструкция: где взять shopId и секретный ключ
    O->>FE: Режим (тест или боевой), shopId, секретный ключ
    FE->>BE: POST /yookassa/verify
    BE->>YK: GET /me (Basic auth shopId:key)
    alt Неверный ключ
        YK-->>BE: 401
        BE-->>FE: Ошибка доступа
        FE-->>O: Ошибка и ссылка на инструкцию
    else Ключ верный
        YK-->>BE: Магазин, режим, настройки фискализации
        BE-->>FE: Название магазина, отправляет ли чеки
        FE-->>O: Название магазина
        opt Магазин отправляет чеки
            FE-->>O: В счетах будут обязательны контакт покупателя и НДС
        end
        O->>FE: «Сохранить»
        FE->>BE: POST /yookassa
        BE->>DB: Сохранить shopId и зашифрованный ключ
        Note over BE,YK: Настройки магазина и HTTP-уведомления не меняются
        BE-->>FE: 200
        FE-->>O: «ЮKassa подключена», ключ показан замаскированным
    end

    Note over O,YK: Ключ отозван
    BE->>YK: Любой запрос (статус, платёж)
    YK-->>BE: 401
    BE->>DB: yookassa_status = disconnected
    BE-->>FE: Realtime: ЮKassa отключена
    FE-->>O: Баннер «ЮKassa отключена», выставление счетов заблокировано
    O->>FE: Новый ключ того же магазина
    FE->>BE: POST /yookassa/verify
    BE->>YK: GET /me
    alt shopId совпадает
        BE->>DB: Обновить ключ, статус connected
        FE-->>O: Баннер скрыт
    else Другой магазин
        BE-->>FE: 409 Сменить магазин нельзя
    end
```

## 4. Подключение чат-бота

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant TG as Telegram

    O->>FE: Раздел «Чат-бот»
    FE-->>O: Инструкция по @BotFather
    O->>FE: Вставляет токен
    FE->>BE: POST /bot/verify {token}
    BE->>TG: getMe
    alt Токен невалиден
        TG-->>BE: 401
        BE-->>FE: Ошибка
        FE-->>O: Ошибка и ссылка на инструкцию
    else Токен валиден
        TG-->>BE: id, имя, username бота
        BE->>DB: Бот с таким id уже у другого аккаунта?
        alt Уже подключён к другому аккаунту
            BE-->>FE: 409
            FE-->>O: Отказ в подключении
        else Свободен
            BE-->>FE: Имя и username
            FE-->>O: Имя бота, поле приветствия, предупреждение о другом сервисе
            O->>FE: Текст приветствия на /start
            O->>FE: «Подключить»
            FE->>BE: POST /bot {token, greeting}
            BE->>BE: Сгенерировать secret_token
            BE->>TG: setWebhook(url, secret_token, allowed_updates)
            TG-->>BE: ok
            BE->>DB: Сохранить бота, зашифрованный токен, secret_token, приветствие
            BE-->>FE: 200
            FE-->>O: Ссылка t.me/username
        end
    end

    Note over O,TG: Отключение бота
    O->>FE: «Отключить бота»
    FE->>BE: DELETE /bot
    BE->>TG: deleteWebhook
    BE->>DB: Пометить бота отключённым, история диалогов сохраняется
    BE-->>FE: 200
```

## 5.1 Входящее сообщение клиента

```mermaid
sequenceDiagram
    autonumber
    actor C as Клиент
    participant TG as Telegram
    participant BE as Backend
    participant DB as DB
    participant FE as Frontend
    actor O as Предприниматель

    C->>TG: Сообщение боту
    TG->>BE: POST /telegram/webhook/{botId} + X-Telegram-Bot-Api-Secret-Token
    alt secret_token неверный или отсутствует
        BE-->>TG: 401
    else Верный
        BE->>DB: update_id уже обработан?
        alt Повторная доставка
            BE-->>TG: 200, без обработки
        else Тип чата group, supergroup или channel
            BE-->>TG: 200, игнорировать
        else Отредактированное сообщение
            BE-->>TG: 200, в MVP правки не отображаются
        else Личный чат, новое сообщение
            BE->>DB: Найти или создать диалог по chat_id, обновить имя и username
            alt Команда /start
                BE->>DB: Сохранить сообщение
                BE->>TG: sendMessage (приветствие)
            else Текст
                BE->>DB: Сохранить текст
            else Фото, голосовое, файл, стикер
                BE->>DB: Сохранить заглушку и подпись
            end
            BE->>DB: Время последнего сообщения, счётчик непрочитанных
            BE-->>TG: 200
            BE-->>FE: Realtime: новое сообщение
            FE-->>O: Диалог наверху списка, индикатор непрочитанного
            opt Открыт черновик счёта в этом диалоге
                FE-->>O: Черновик помечен как возможно устаревший
            end
        end
    end
```

## 5.2 Ответ клиенту

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant YK as ЮKassa API
    participant TG as Telegram
    actor C as Клиент

    O->>FE: Открывает диалог
    FE->>BE: GET /dialogs/{id}
    BE->>DB: История, клиент, счета
    BE-->>FE: Данные диалога
    FE->>BE: POST /dialogs/{id}/read
    par Сверка статусов неоплаченных счетов
        FE->>BE: POST /dialogs/{id}/invoices/sync
        BE->>YK: GET /payments/{id} по каждому неоплаченному
        BE->>DB: Обновить статусы и время проверки
        BE-->>FE: Статусы счетов
    end
    FE-->>O: Переписка, имя, username, счета со статусами, поле ввода, кнопка AI

    O->>FE: Пишет ответ
    FE->>BE: POST /dialogs/{id}/messages
    BE->>DB: Сохранить со статусом «отправляется»
    BE->>BE: Разбить на части, если длиннее 4096 символов
    loop Каждая часть
        BE->>TG: sendMessage
        alt Доставлено
            TG-->>BE: message_id
            BE->>DB: Статус «доставлено»
        else Клиент заблокировал бота
            TG-->>BE: 403 Forbidden
            BE->>DB: Статус «не доставлено»
        end
    end
    TG->>C: Сообщение
    BE-->>FE: Статус доставки
    FE-->>O: Отметка у сообщения
```

## 6.1 Выставление счёта

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant AG as Агент
    participant MCP as MCP ЮKassa
    participant TG as Telegram
    actor C as Клиент

    O->>FE: Нажимает AI в открытом диалоге
    FE->>BE: POST /dialogs/{id}/agent/session
    BE->>DB: ЮKassa подключена?
    alt ЮKassa не подключена
        BE-->>FE: 409
        FE-->>O: «Подключите ЮKassa», ссылка на раздел
    else Подключена
        BE->>DB: Сообщения с последнего выставленного счёта, счета диалога
        BE->>AG: Создать сессию (business_id, dialog_id, сообщения как недоверенные данные)
        AG->>AG: RAG: контекст бизнеса
        opt Есть неоплаченный счёт
            AG-->>FE: «Есть неоплаченный счёт. Выставить новый или заменить?»
            Note over O,AG: Замена описана в 6.1a
        end
        opt Расширить контекст
            O->>FE: Выделяет сообщения
            FE->>BE: Добавить сообщения в контекст
            BE->>AG: Дополнительные сообщения
        end

        O->>FE: «Выставить счёт» (быстрая команда или текст)
        FE->>BE: Сообщение агенту
        BE->>AG: Запрос
        AG->>AG: Извлечь позиции и количество из текста
        AG->>BE: Поиск в каталоге (tool)
        BE->>DB: Позиции каталога
        BE-->>AG: Кандидаты с ID
        AG->>BE: Создать черновик {item_id, qty} (tool)
        BE->>DB: Цены по ID, расчёт итога, сохранить черновик, ключ идемпотентности
        BE-->>AG: Черновик с суммами
        opt Условия бизнеса дают скидку
            AG-->>FE: Подсказка о скидке
            O->>FE: Вводит размер скидки в карточке
        end
        opt Не хватает данных (позиция, количество, контакт для чека)
            alt Вопрос предпринимателю
                AG-->>FE: Уточняющий вопрос
                O->>FE: Ответ
            else Вопрос клиенту
                AG-->>FE: Текст вопроса клиенту
                O->>FE: Редактирует, нажимает «Отправить клиенту»
                FE->>BE: POST /dialogs/{id}/messages
                BE->>TG: sendMessage
                TG->>C: Вопрос
                C->>TG: Ответ
                TG->>BE: Webhook
                BE->>AG: Новое сообщение клиента
            end
        end
        AG-->>FE: Черновик: позиции, цены, скидка, итог, описание до 128 символов, контакт, срок ссылки
        FE-->>O: Карточка, ручные позиции и цены подсвечены

        loop Правки
            alt Правка сообщением агенту
                O->>FE: «Убери доставку»
                FE->>BE: Сообщение агенту
                BE->>AG: Запрос
                AG->>BE: Обновить черновик (tool)
            else Правка в карточке
                O->>FE: Меняет количество, цену, скидку
                FE->>BE: PATCH /invoices/{draftId}
            end
            BE->>DB: Пересчитать итог
            BE-->>FE: Обновлённый черновик
        end

        opt Клиент написал, пока открыт черновик
            BE-->>FE: Realtime: новое сообщение
            FE-->>O: «Черновик мог устареть», предложение пересобрать
        end

        O->>FE: «Подтвердить и отправить»
        FE->>BE: POST /invoices/{draftId}/confirm
        BE->>DB: Черновик уже подтверждён?
        alt Повторное нажатие
            BE-->>FE: Существующий счёт, второй платёж не создаётся
        else Первое подтверждение
            BE->>BE: Выдать одноразовый токен подтверждения
            BE->>AG: Создать платёж (draftId, токен)
            AG->>BE: Проверить токен и получить итоговые данные
            BE-->>AG: Сумма, описание, чек, Idempotence-Key
            AG->>MCP: create_payment (amount, description, receipt, confirmation redirect, Idempotence-Key)
            alt Ошибка ЮKassa
                MCP-->>AG: Ошибка
                AG-->>BE: Причина
                BE->>DB: Черновик сохранён
                BE-->>FE: Ошибка
                FE-->>O: Причина ошибки, счёт не отправлен
            else Платёж создан
                MCP-->>AG: payment_id, confirmation_url, expires_at
                AG-->>BE: Данные платежа
                BE->>DB: Статус «Ожидает оплаты», payment_id, ссылка, срок
                BE->>TG: sendMessage (состав, сумма, inline-кнопка «Оплатить»)
                alt Доставлено
                    TG->>C: Счёт с кнопкой оплаты
                    BE-->>FE: Счёт отправлен
                    FE-->>O: «Ожидает оплаты до ...»
                else Клиент заблокировал бота
                    TG-->>BE: 403
                    BE-->>FE: Не доставлено
                    FE-->>O: Ссылка на оплату для передачи другим способом
                end
            end
        end
    end
```

## 6.1a Замена счёта

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant AG as Агент
    participant MCP as MCP ЮKassa
    participant TG as Telegram
    actor C as Клиент

    AG-->>FE: «Есть неоплаченный счёт. Выставить новый или заменить?»
    O->>FE: «Заменить»
    FE->>BE: Режим замены для счёта N
    BE->>DB: Позиции счёта N и сообщения после него
    BE->>AG: Состав старого счёта и новые сообщения
    AG->>BE: Черновик на основе счёта N с изменениями
    BE->>DB: Расчёт итога, черновик replaces = N
    AG-->>FE: Черновик замены
    O->>FE: «Подтвердить и отправить»
    FE->>BE: POST /invoices/{draftId}/confirm
    BE->>AG: Создать платёж (токен)
    AG->>MCP: create_payment
    MCP-->>AG: Новый payment_id и ссылка
    AG-->>BE: Данные платежа
    BE->>DB: Новый счёт «Ожидает оплаты», счёт N «Заменён»
    Note over BE,MCP: Старый платёж через API не отменяется, он истечёт сам
    BE->>TG: sendMessage (новый счёт, старая ссылка неактуальна)
    TG->>C: Новый счёт

    Note over O,C: Клиент всё же оплатил старую ссылку
    BE->>DB: При сверке статусов счёт N оказался оплачен
    BE-->>FE: Предупреждение о двойной оплате
    FE-->>O: «Клиент оплатил заменённый счёт», предложение оформить возврат (6.3)
```

## 6.2 Проверка статуса оплаты

```mermaid
sequenceDiagram
    autonumber
    actor C as Клиент
    participant TG as Telegram
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant AG as Агент
    participant MCP as MCP ЮKassa
    participant YK as ЮKassa API

    C->>YK: Оплачивает по ссылке
    C->>TG: «Оплатил»
    TG->>BE: Webhook, сообщение в диалог

    alt Проверка через агента
        O->>FE: «Клиент оплатил?» в панели агента
        FE->>BE: Сообщение агенту
        BE->>AG: Запрос
        AG->>BE: Счета диалога (tool)
        BE-->>AG: Неоплаченные счета с payment_id
        AG->>MCP: get_payment(payment_id)
        MCP-->>AG: status
        AG->>BE: Сохранить статус (tool)
        BE->>DB: Статус и время проверки
        AG-->>FE: Ответ со статусом
    else Проверка при открытии диалога или списка
        O->>FE: Открывает диалог или список диалогов
        FE->>BE: POST /invoices/sync
        BE->>DB: Неоплаченные и заменённые счета бизнеса
        loop Каждый счёт
            BE->>YK: GET /payments/{id}
            YK-->>BE: status
        end
        BE->>DB: Статусы и время проверки
        BE-->>FE: Обновлённые статусы
    else Кнопка «Обновить»
        O->>FE: «Обновить» рядом со статусом
        FE->>BE: POST /invoices/{id}/sync
        BE->>YK: GET /payments/{id}
        BE->>DB: Статус и время проверки
        BE-->>FE: Статус
    end

    alt succeeded
        FE-->>O: «Оплачен», время проверки
        opt Счёт был «Заменён»
            FE-->>O: Предупреждение о двойной оплате, предложение возврата
        end
        O->>FE: «Отправить "Оплата получена"»
        FE->>BE: POST /dialogs/{id}/templates/payment-received
        BE->>TG: sendMessage (шаблон предпринимателя)
        TG->>C: «Оплата получена»
    else canceled (истёк срок)
        FE-->>O: «Отменён»
        AG-->>FE: Предложение выставить счёт повторно
    else pending
        FE-->>O: «Ожидает оплаты», время проверки
    end
```

## 6.3 Возврат

```mermaid
sequenceDiagram
    autonumber
    actor O as Предприниматель
    participant FE as Frontend
    participant BE as Backend
    participant DB as DB
    participant AG as Агент
    participant MCP as MCP ЮKassa
    participant TG as Telegram
    actor C as Клиент

    O->>FE: «Оформи возврат по счёту N» (полный или по позициям)
    FE->>BE: Сообщение агенту
    BE->>AG: Запрос
    AG->>BE: Создать черновик возврата {invoice_id, items, reason} (tool)
    BE->>DB: Счёт оплачен? Остаток к возврату?
    alt Счёт не оплачен или возвращать нечего
        BE-->>AG: Отказ с причиной
        AG-->>FE: Объяснение
    else Можно вернуть
        BE->>DB: Сумма возврата по позициям, черновик
        BE-->>AG: Черновик с суммой
        AG-->>FE: Черновик: сумма, позиции, причина
        O->>FE: «Подтвердить возврат»
        FE->>BE: POST /refunds/{draftId}/confirm
        BE->>BE: Одноразовый токен подтверждения
        BE->>AG: Создать возврат (токен)
        AG->>BE: Проверить токен, получить данные
        BE-->>AG: payment_id, сумма, чек возврата, Idempotence-Key
        AG->>MCP: create_refund
        alt Ошибка
            MCP-->>AG: Ошибка
            AG-->>FE: Причина, черновик сохранён
        else Возврат создан
            MCP-->>AG: refund_id, status
            AG-->>BE: Данные возврата
            BE->>DB: Статус счёта «Возвращён» или «Частично возвращён»
            BE-->>FE: Обновлённый статус
            FE-->>O: Статус счёта, кнопка шаблона уведомления
            opt Предприниматель уведомляет клиента
                O->>FE: «Отправить уведомление о возврате»
                FE->>BE: POST /dialogs/{id}/templates/refund
                BE->>TG: sendMessage (шаблон)
                TG->>C: Уведомление о возврате
            end
        end
    end
```
