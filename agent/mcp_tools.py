"""Инструменты MCP, которые модель может выбрать сама.

create_payment сюда не входит: его вызывает только подтверждённый запрос бэкенда.
Токен читается из контекста вызова, а не из аргументов модели.
"""

from __future__ import annotations

import json
from contextvars import ContextVar

from smolagents import Tool

from agent.contract import CREATE_PAYMENT, GET_PAYMENT, GET_REFUNDS_LIST
from agent.mcp_client import McpCallFailed, McpClient, McpUnauthorized

mcp_token: ContextVar[str] = ContextVar("yookassa_mcp_token", default="")


class GetPaymentTool(Tool):
    name = GET_PAYMENT
    description = "Получить платёж ЮKassa по идентификатору через MCP."
    inputs = {
        "id": {
            "type": "string",
            "description": "Идентификатор платежа ЮKassa.",
        }
    }
    output_type = "string"

    def __init__(self, client: McpClient) -> None:
        super().__init__()
        self._client = client

    def forward(self, id: str) -> str:
        return _call(self._client, GET_PAYMENT, {"id": id})


class GetRefundsListTool(Tool):
    name = GET_REFUNDS_LIST
    description = (
        "Прочитать возвраты по платежу ЮKassa. Создать возврат через MCP нельзя: "
        "его оформляют в личном кабинете."
    )
    inputs = {
        "payment_id": {
            "type": "string",
            "description": "Идентификатор платежа, по которому нужны возвраты.",
        }
    }
    output_type = "string"

    def __init__(self, client: McpClient) -> None:
        super().__init__()
        self._client = client

    def forward(self, payment_id: str) -> str:
        return _call(
            self._client,
            GET_REFUNDS_LIST,
            {"payment_id": payment_id, "limit": 100},
        )


def read_only_tools(client: McpClient) -> list[Tool]:
    return [GetPaymentTool(client), GetRefundsListTool(client)]


CONFIRMED_TOOLS = {CREATE_PAYMENT, GET_PAYMENT, GET_REFUNDS_LIST}


def confirmed_arguments(name: str, raw: object) -> dict:
    """Оставляет только поля, которые принимает инструмент MCP. Чек отбрасывается."""

    if not isinstance(raw, dict):
        raise ValueError("arguments")
    if name == CREATE_PAYMENT:
        amount = raw.get("amount")
        if not isinstance(amount, dict):
            raise ValueError("amount")
        value = amount.get("value")
        currency = amount.get("currency")
        if not isinstance(value, str) or not value.strip():
            raise ValueError("amount")
        if currency != "RUB":
            raise ValueError("currency")
        arguments: dict = {"amount": {"value": value.strip(), "currency": "RUB"}}
        description = raw.get("description")
        if isinstance(description, str) and description.strip():
            arguments["description"] = description.strip()[:128]
        return arguments
    if name == GET_PAYMENT:
        payment_id = raw.get("id")
        if not isinstance(payment_id, str) or not payment_id.strip():
            raise ValueError("id")
        return {"id": payment_id.strip()}
    if name == GET_REFUNDS_LIST:
        payment_id = raw.get("payment_id")
        if not isinstance(payment_id, str) or not payment_id.strip():
            raise ValueError("payment_id")
        return {"payment_id": payment_id.strip(), "limit": 100}
    raise ValueError("tool")


def execute_confirmed_tool(client: McpClient, token: str, name: str, raw: object) -> dict:
    if name not in CONFIRMED_TOOLS:
        raise ValueError("tool")
    return client.call_tool(token, name, confirmed_arguments(name, raw))


def _call(client: McpClient, name: str, arguments: dict) -> str:
    token = mcp_token.get()
    if not token:
        return "ЮKassa не подключена"
    try:
        data = client.call_tool(token, name, arguments)
    except McpUnauthorized:
        return "ЮKassa отключена"
    except McpCallFailed:
        return "ЮKassa не ответила"
    return json.dumps(data, ensure_ascii=False)
