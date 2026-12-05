"""Контракты агента.

Контекст бизнеса — зеркало backend/src/business/contract.ts.
Подключение ЮKassa — зеркало backend/src/yookassa/contract.ts.
Секретный ключ магазина в агент не передаётся.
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
RECEIPTS_NOTICE = (
    "Магазин отправляет чеки через ЮKassa. "
    "В счетах будут обязательны контакт покупателя и ставки НДС."
)


def agent_may_create_payments(status: str) -> bool:
    """Платежи от имени магазина доступны только при подключённой ЮKassa.

    Секретный ключ хранится на бэкенде и в агент не передаётся.
    """

    return status == YOOKASSA_CONNECTED


def receipts_notice(receipts_enabled: bool) -> str | None:
    return RECEIPTS_NOTICE if receipts_enabled else None


@dataclass(frozen=True)
class AgentRetrieval:
    version: int | None
    using_stale_context: bool
    catalog_empty: bool
    notices: tuple[str, ...]
    passages: tuple[str, ...]
