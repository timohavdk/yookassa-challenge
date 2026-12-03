"""Выбор готовой версии контекста для RAG.

Если более новая версия ещё индексируется, берётся последняя готовая.
Пустой каталог не блокирует агента: он предупреждает и оставляет цены предпринимателю.
"""

from __future__ import annotations

from collections.abc import Sequence

from agent.contract import (
    EMPTY_CATALOG_NOTICE,
    NO_READY_CONTEXT_NOTICE,
    STALE_CONTEXT_NOTICE,
    AgentRetrieval,
    CatalogItem,
    ContextVersion,
)


def resolve_versions(versions: Sequence[ContextVersion]) -> AgentRetrieval:
    ready = [version for version in versions if version.status == "ready"]
    indexing = [version for version in versions if version.status == "indexing"]
    latest_ready = max(ready, key=lambda version: version.version, default=None)
    ready_number = latest_ready.version if latest_ready else 0
    newer_indexing = any(version.version > ready_number for version in indexing)

    if latest_ready is None:
        return AgentRetrieval(
            version=None,
            using_stale_context=bool(indexing),
            catalog_empty=True,
            notices=(NO_READY_CONTEXT_NOTICE,),
            passages=(),
        )

    notices: list[str] = []
    if newer_indexing:
        notices.append(STALE_CONTEXT_NOTICE)
    catalog_empty = len(latest_ready.catalog) == 0
    if catalog_empty:
        notices.append(EMPTY_CATALOG_NOTICE)
    return AgentRetrieval(
        version=latest_ready.version,
        using_stale_context=newer_indexing,
        catalog_empty=catalog_empty,
        notices=tuple(notices),
        passages=passages_of(latest_ready),
    )


def passages_of(version: ContextVersion) -> tuple[str, ...]:
    profile = f"Бизнес: {version.name}. Описание: {version.description}"
    items = tuple(item_passage(item) for item in version.catalog)
    return (profile, *items)


def item_passage(item: CatalogItem) -> str:
    kind = "товар" if item.item_type == "product" else "услуга"
    vat = "без НДС" if item.vat_rate == "none" else f"{item.vat_rate}%"
    identity = f" ID: {item.item_id}." if item.item_id else ""
    return (
        f"Позиция: {item.name}.{identity} {item.description}. Тип: {kind}. "
        f"Цена: {item.price}. НДС: {vat}."
    )


def versions_from_payload(raw: object) -> list[ContextVersion] | None:
    """Собирает версии из тела PUT /v1/context. business id из тела не читается."""
    if not isinstance(raw, list):
        return None
    versions: list[ContextVersion] = []
    for entry in raw:
        parsed = _version_from_payload(entry)
        if parsed is None:
            return None
        versions.append(parsed)
    return versions


def _version_from_payload(entry: object) -> ContextVersion | None:
    if not isinstance(entry, dict):
        return None
    catalog_raw = entry.get("catalog", [])
    if not isinstance(catalog_raw, list):
        return None
    catalog: list[CatalogItem] = []
    for item in catalog_raw:
        if not isinstance(item, dict):
            return None
        catalog.append(
            CatalogItem(
                name=str(item.get("name") or ""),
                description=str(item.get("description") or ""),
                item_type=str(item.get("type") or item.get("item_type") or ""),
                price=str(item.get("price") or ""),
                vat_rate=str(item.get("vatRate") or item.get("vat_rate") or ""),
                item_id=str(item.get("id") or ""),
            )
        )
    try:
        number = int(entry["version"])
    except (KeyError, TypeError, ValueError):
        return None
    status = entry.get("status")
    if status not in ("indexing", "ready"):
        return None
    return ContextVersion(
        version=number,
        status=str(status),
        name=str(entry.get("name") or ""),
        description=str(entry.get("description") or ""),
        catalog=tuple(catalog),
    )
