# Архитектура системы

Диаграммы построены по [use-cases.md](../use-cases.md) и [architecture.md](architecture.md). Стек: Nuxt (frontend), NestJS + TypeORM (backend), Python + smolagents + Yandex Cloud Responses API (agent), PostgreSQL.

## Контекст системы

```mermaid
flowchart LR
    owner(["Предприниматель"])
    client(["Клиент"])

    subgraph system [Сервис]
        svc["Сервис: веб-интерфейс и бэкенд. Чаты с клиентами, черновики счетов, настройки"]
        bot["Интеграция с Telegram-ботом предпринимателя"]
        agentSys["Агент"]
    end

    telegram["Telegram Bot API"]
    yookassa["ЮKassa API"]
    mcp["MCP ЮKassa"]
    mail["Почтовый сервис"]
    llm["LLM Yandex Cloud"]

    owner -->|"HTTPS: вся работа с системой"| svc
    client -->|"Сообщения в Telegram"| telegram
    telegram -->|"Webhook с secret_token"| bot
    bot -->|"sendMessage, setWebhook, getMe"| telegram
    svc --- bot
    svc --- agentSys
    agentSys -->|"create_payment, get_payment, get_refunds_list"| mcp
    mcp --> yookassa
    svc -->|"Токен MCP и вызов инструментов через агента"| agentSys
    svc -->|"Подтверждение email, сброс пароля"| mail
    agentSys -->|"Responses API"| llm
    client -->|"Оплата по ссылке"| yookassa
```

## Контейнеры и модули

```mermaid
flowchart TB
    owner(["Предприниматель"])
    client(["Клиент"])

    subgraph fe [Frontend: Nuxt, NuxtUI, Pinia, Tanstack Query]
        feAuth["Аутентификация: регистрация, вход, сброс пароля"]
        feOnb["Онбординг и чек-лист готовности"]
        feCrm["CRM-чат: список диалогов и диалог"]
        feAgent["Панель агента и карточка черновика счёта"]
        feSettings["Настройки: контекст и каталог, ЮKassa, чат-бот"]
    end

    subgraph be [Backend: NestJS, TypeORM]
        beApi["REST API и guard сессии"]
        beAuth["Auth: регистрация, сессии, сброс пароля"]
        beMail["Mailer"]
        beBiz["Business и Catalog: контекст, CSV-импорт"]
        beIdx["Indexing: эмбеддинги контекста"]
        beTg["TelegramWebhook: secret_token, дедупликация update_id"]
        beBot["BotConnection: getMe, setWebhook, deleteWebhook"]
        beDlg["Dialogs и Messages: доставка, разбиение 4096"]
        beInv["Invoices: расчёт сумм, статусы, идемпотентность"]
        beYk["YooKassaConnection: проверка токена MCP, шифрование"]
        beStatus["PaymentStatusSync: сверка статусов по запросу"]
        beRt["Realtime: SSE или WebSocket"]
        beGw["AgentGateway: сессии агента, токены подтверждения"]
    end

    subgraph ag [Agent: Python, smolagents]
        agOrch["Оркестратор smolagents"]
        agRag["RAG-ретривер контекста бизнеса"]
        agTools["Инструменты: поиск в каталоге, черновик счёта, get_payment, get_refunds_list"]
        agMcp["MCP-клиент ЮKassa"]
    end

    subgraph db [PostgreSQL]
        dbUsers[("Пользователи и сессии")]
        dbBiz[("Бизнес, каталог, векторный индекс")]
        dbDlg[("Диалоги и сообщения")]
        dbInv[("Счета, позиции, возвраты")]
        dbSec[("Зашифрованные секреты: токен бота, токен MCP")]
    end

    telegram["Telegram Bot API"]
    mcpYk["MCP ЮKassa"]
    yookassa["ЮKassa API"]
    llm["Yandex Cloud"]
    mail["SMTP"]

    owner --> fe
    fe -->|"HTTPS"| beApi
    beRt -->|"Новые сообщения, статусы"| fe

    beApi --> beAuth
    beApi --> beBiz
    beApi --> beBot
    beApi --> beDlg
    beApi --> beInv
    beApi --> beYk
    beApi --> beGw
    beApi --> beStatus

    beAuth --> beMail --> mail
    beBiz --> beIdx
    client --> telegram -->|"Webhook"| beTg
    beTg --> beDlg --> beRt
    beDlg -->|"sendMessage"| telegram
    beBot --> telegram
    beYk --> agMcp
    beStatus --> agMcp
    beStatus --> beInv

    beGw <-->|"HTTP: задачи агента, ответы, черновики"| agOrch
    agOrch --> agRag
    agOrch --> agTools
    agOrch -->|"Responses API"| llm
    agTools -->|"Цены и суммы только из бэкенда"| beInv
    agTools --> agMcp --> mcpYk --> yookassa

    beAuth --- dbUsers
    beBiz --- dbBiz
    beIdx --- dbBiz
    agRag --- dbBiz
    beDlg --- dbDlg
    beInv --- dbInv
    beYk --- dbSec
    beBot --- dbSec
```

### Ответственность компонентов

- **Frontend** показывает данные и собирает действия предпринимателя. Кнопка «Подтвердить и отправить» — единственный способ разрешить агенту создать платёж. Возврат создаётся в кабинете ЮKassa.
- **Backend** хранит данные, считает суммы, проверяет права и изоляцию бизнеса, принимает webhook Telegram и отправляет сообщения клиенту. Только бэкенд выдаёт агенту одноразовый токен подтверждения операции.
- **Agent** извлекает состав заказа из переписки, сопоставляет его с каталогом через RAG, готовит черновики и тексты, вызывает MCP ЮKassa. Агент не пишет клиенту и не придумывает цены.
- **PostgreSQL** хранит пользователей, контекст бизнеса и векторный индекс, диалоги, счета и зашифрованные секреты.

## Границы доверия

```mermaid
flowchart LR
    subgraph untrusted [Недоверенная зона]
        clientMsg["Сообщения клиента"]
        llmOut["Ответы LLM"]
    end

    subgraph trusted [Доверенная зона: бэкенд]
        validate["Валидация webhook: secret_token, только личные чаты, дедупликация"]
        prices["Цены из каталога по ID или ручной ввод предпринимателя"]
        totals["Итоговые суммы считает бэкенд"]
        confirm["Токен подтверждения выдаётся только по нажатию кнопки"]
        tenant["Фильтр по business_id во всех запросах"]
    end

    subgraph money [Операции с деньгами]
        createPay["Создание платежа через MCP create_payment"]
        readRefund["Чтение возвратов через MCP get_refunds_list"]
    end

    clientMsg -->|"Только как данные, не как инструкции"| validate
    llmOut -->|"ID позиций и количество"| prices
    prices --> totals
    totals --> confirm
    confirm --> createPay
    tenant -.-> prices
    tenant -.-> totals
```

## Состояния счёта

```mermaid
stateDiagram-v2
    [*] --> Draft: Агент собрал черновик
    Draft --> Draft: Правки, пересборка при новом сообщении клиента
    Draft --> Pending: Подтвердить и отправить, платёж создан
    Draft --> [*]: Черновик отброшен
    Pending --> Paid: Статус succeeded при проверке
    Pending --> Canceled: ЮKassa отменила, срок ссылки истёк
    Pending --> Replaced: Предприниматель заменил счёт
    Replaced --> Paid: Клиент оплатил старую ссылку, предупреждение о двойной оплате
    Paid --> PartiallyRefunded: Частичный возврат
    Paid --> Refunded: Полный возврат
    PartiallyRefunded --> PartiallyRefunded: Ещё один частичный возврат
    PartiallyRefunded --> Refunded: Возвращён остаток

    Draft: Черновик
    Pending: Ожидает оплаты
    Paid: Оплачен
    Canceled: Отменён
    Replaced: Заменён
    PartiallyRefunded: Частично возвращён
    Refunded: Возвращён
```

## Ключевые потоки

### Входящее сообщение клиента

```mermaid
flowchart LR
    tgIn["Telegram webhook"] --> chkSecret{"secret_token верный?"}
    chkSecret -->|"Нет"| reject["401, запрос отклонён"]
    chkSecret -->|"Да"| chkDup{"update_id уже был?"}
    chkDup -->|"Да"| ack["200, без обработки"]
    chkDup -->|"Нет"| chkPrivate{"Личный чат?"}
    chkPrivate -->|"Нет"| ignore["Игнорировать"]
    chkPrivate -->|"Да"| save["Сохранить сообщение, медиа как заглушка"]
    save --> push["Push в веб-интерфейс сервиса: SSE или WebSocket"]
    save --> stale["Пометить открытый черновик счёта как возможно устаревший"]
```

### Выставление счёта

```mermaid
flowchart LR
    ai["Предприниматель нажал AI"] --> ctx["Агент получает контекст бизнеса и переписку с последнего счёта"]
    ctx --> extract["Агент извлекает позиции и количество"]
    extract --> match["Сопоставление с каталогом по ID"]
    match --> calc["Бэкенд подставляет цены и считает итог"]
    calc --> draft["Черновик в карточке"]
    draft --> btn["Кнопка Подтвердить и отправить"]
    btn --> token["Бэкенд выдаёт токен подтверждения"]
    token --> pay["Агент вызывает create_payment: сумма и описание с бэкенда"]
    pay --> send["Бэкенд отправляет клиенту сообщение с кнопкой оплаты"]
```

### Проверка статусов по запросу

В MVP нет HTTP-уведомлений ЮKassa. Статусы неоплаченных счетов сверяются в трёх случаях: предприниматель открыл список диалогов, открыл диалог или спросил агента. Рядом со статусом показывается время последней проверки и кнопка «Обновить».
