"""Контракты агента.

Контекст бизнеса — зеркало backend/src/business/contract.ts.
Подключение ЮKassa — зеркало backend/src/yookassa/contract.ts.
Токен MCP в промпт и в ответы агента не подставляется.
"""

from __future__ import annotations

from dataclasses import dataclass

STALE_CONTEXT_NOTICE = (
    "Индексация не завершена. Использую последнюю готовую версию контекста."
)
EMPTY_CATALOG_NOTICE = "Каталог пуст. Позиции и цены вводятся вручную."
NO_READY_CONTEXT_NOTICE = (
    "Индексация не завершена. Готовой версии контекста ещё нет, "
    "позиции и цены вводятся вручную."
)


@dataclass(frozen=True)
class CatalogItem:
    """Позиция каталога. item_type — product или service, как поле type в API."""

    name: str
    description: str
    item_type: str
    price: str
    vat_rate: str
    item_id: str = ""


@dataclass(frozen=True)
class ContextVersion:
    version: int
    status: str
    name: str
    description: str
    catalog: tuple[CatalogItem, ...] = ()


YOOKASSA_CONNECTED = "connected"
YOOKASSA_DISCONNECTED = "disconnected"
YOOKASSA_EMPTY = "empty"
YOOKASSA_DISCONNECTED_BANNER = "ЮKassa отключена"
YOOKASSA_MCP_URL = "https://mcp.yookassa.ru"
YOOKASSA_INSTRUCTION_URL = (
    "https://yookassa.ru/developers/payment-acceptance/integration-scenarios/mcp-server/quick-start"
)
CREATE_PAYMENT = "create_payment"
GET_PAYMENT = "get_payment"
GET_REFUNDS_LIST = "get_refunds_list"
REQUIRED_MCP_TOOLS = (CREATE_PAYMENT, GET_PAYMENT)


@dataclass(frozen=True)
class VerifyYooKassaRequest:
    """JSON: mcpToken. Полный токен в ответ не возвращается."""

    mcpToken: str


@dataclass(frozen=True)
class VerifyYooKassaResponse:
    """JSON: tokenMask, tools."""

    tokenMask: str
    tools: tuple[str, ...]


@dataclass(frozen=True)
class YooKassaView:
    """JSON: status, tokenMask."""

    status: str
    tokenMask: str


def agent_may_create_payments(status: str) -> bool:
    """Платежи доступны только при подключённой ЮKassa.

    Токен MCP хранится на бэкенде. Агент получает его только на время вызова
    и не кладёт в промпт.
    """

    return status == YOOKASSA_CONNECTED


def mask_mcp_token(token: str) -> str:
    """Та же маска, что backend maskMcpToken и показ на фронтенде."""

    if len(token) <= 8:
        return "****"
    return f"{token[:4]}****{token[-4:]}"


def has_payment_tools(tools: tuple[str, ...] | list[str]) -> bool:
    return all(name in tools for name in REQUIRED_MCP_TOOLS)


@dataclass(frozen=True)
class AgentRetrieval:
    version: int | None
    using_stale_context: bool
    catalog_empty: bool
    notices: tuple[str, ...]
    passages: tuple[str, ...]
