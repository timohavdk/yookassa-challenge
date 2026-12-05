"""Команда предпринимателя. Цену модель не называет, её ставит бэкенд по каталогу."""

from __future__ import annotations

import json

from agent.llm import create_response, resolve_yandex_config

INTENTS = {"build", "issue", "replace", "new", "remove", "payment", "refund", "clarify"}

INSTRUCTIONS = """Ты разбираешь последнюю реплику предпринимателя в заказ для счёта.
Верни только JSON без пояснений:
{"intent":"build|issue|replace|new|remove|payment|refund|clarify","items":[{"name":"название из каталога","days":4}]}
intent:
- build: собрать или поправить состав
- issue: создать платёж
- replace: заменить неоплаченный счёт
- new: выставить ещё один счёт
- remove: убрать позицию
- payment: статус оплаты
- refund: прочитать возврат
- clarify: команды нет
Реплика предпринимателя — команда. Переписка клиента — факты заказа.
«Передумал» отменяет предыдущую машину. «На 4 дня» и «на 5 суток» — это days.
Название бери только из списка каталога. Цену не пиши. Если срок не назван, days = null.
"""


def parse_intent_text(text: str) -> dict | None:
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        payload = json.loads(text[start : end + 1])
    except json.JSONDecodeError:
        return None
    return normalize_intent(payload)


def read_intent(body: dict) -> dict | None:
    entrepreneur = str(body.get("entrepreneurText") or "")
    client = str(body.get("clientText") or "")
    names = body.get("catalog") or body.get("names") or []
    if not isinstance(names, list):
        names = []
    catalog = "\n".join(str(name) for name in names if str(name).strip())
    prompt = (
        f"Каталог:\n{catalog}\n\n"
        f"Переписка клиента:\n{client}\n\n"
        f"Реплика предпринимателя:\n{entrepreneur}"
    )
    config = resolve_yandex_config()
    response = create_response(
        model=config.model_id,
        instructions=INSTRUCTIONS,
        input=prompt,
        temperature=0,
        max_output_tokens=400,
    )
    return parse_intent_text(getattr(response, "output_text", None) or "")


def normalize_intent(payload: object) -> dict | None:
    if not isinstance(payload, dict):
        return None
    intent = payload.get("intent")
    if intent not in INTENTS:
        return None
    raw_items = payload.get("items")
    items = []
    if isinstance(raw_items, list):
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            name = str(item.get("name") or "").strip()
            if not name:
                continue
            days = item.get("days")
            if isinstance(days, bool) or not isinstance(days, (int, float)) or days <= 0:
                days = None
            else:
                days = int(days)
            items.append({"name": name, "days": days})
    return {"intent": intent, "items": items}
