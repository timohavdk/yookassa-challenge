"""Контракт контекста агента. Зеркало backend/src/business/contract.ts."""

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


@dataclass(frozen=True)
class AgentRetrieval:
    version: int | None
    using_stale_context: bool
    catalog_empty: bool
    notices: tuple[str, ...]
    passages: tuple[str, ...]
