"""JSON-RPC клиент MCP ЮKassa. Транспорт подменяется в тестах и в сеть не ходит.

Токен передаётся только в заголовке Authorization исходящего запроса.
В текст ошибок он не попадает.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass

from agent.contract import YOOKASSA_MCP_URL

PROTOCOL_VERSION = "2025-03-26"


class McpError(Exception):
    """Сбой MCP без текста токена."""


class McpUnauthorized(McpError):
    def __init__(self) -> None:
        super().__init__("mcp unauthorized")


class McpCallFailed(McpError):
    def __init__(self) -> None:
        super().__init__("mcp call failed")


@dataclass(frozen=True)
class McpHttp:
    status: int
    headers: Mapping[str, str]
    text: str


McpTransport = Callable[[str, Mapping[str, str], dict], McpHttp]


def urllib_transport(url: str, headers: Mapping[str, str], body: dict) -> McpHttp:
    data = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(url, data=data, headers=dict(headers), method="POST")
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            raw = response.read().decode("utf-8", errors="replace")
            return McpHttp(response.status, dict(response.headers), raw)
    except urllib.error.HTTPError as error:
        raw = error.read().decode("utf-8", errors="replace")
        return McpHttp(error.code, dict(error.headers), raw)
    except urllib.error.URLError as error:
        raise McpCallFailed() from error


class McpClient:
    def __init__(
        self,
        url: str | None = None,
        transport: McpTransport | None = None,
    ) -> None:
        configured = url if url is not None else os.environ.get("YOOKASSA_MCP_URL", YOOKASSA_MCP_URL)
        self.url = configured.rstrip("/") or YOOKASSA_MCP_URL
        self.transport = transport or urllib_transport
        self._next_id = 1

    def list_tools(self, token: str) -> list[str]:
        result = self._exchange(token, "tools/list", {})
        tools = result.get("tools")
        if not isinstance(tools, list):
            raise McpCallFailed()
        names: list[str] = []
        for tool in tools:
            if isinstance(tool, dict) and isinstance(tool.get("name"), str):
                names.append(tool["name"])
        return names

    def call_tool(self, token: str, name: str, arguments: dict) -> dict:
        result = self._exchange(
            token,
            "tools/call",
            {"name": name, "arguments": arguments},
        )
        if result.get("isError") is True:
            raise McpCallFailed(_public_error(_error_text(result), token))
        parsed = _tool_payload(result)
        if parsed is None:
            raise McpCallFailed()
        return parsed

    def _exchange(self, token: str, method: str, params: dict) -> dict:
        session = self._open(token)
        return self._request(token, session, method, params)

    def _open(self, token: str) -> str:
        response = self._post(
            token,
            {
                "jsonrpc": "2.0",
                "id": self._id(),
                "method": "initialize",
                "params": {
                    "protocolVersion": PROTOCOL_VERSION,
                    "capabilities": {},
                    "clientInfo": {"name": "yookassa-challenge-agent", "version": "1"},
                },
            },
            "",
        )
        _raise_for_status(response)
        message = _message(response.text)
        if "error" in message:
            _raise_rpc(message["error"])
        self._post(
            token,
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            _session_id(response.headers),
        )
        return _session_id(response.headers)

    def _request(self, token: str, session: str, method: str, params: dict) -> dict:
        response = self._post(
            token,
            {
                "jsonrpc": "2.0",
                "id": self._id(),
                "method": method,
                "params": params,
            },
            session,
        )
        _raise_for_status(response)
        message = _message(response.text)
        if "error" in message:
            _raise_rpc(message["error"])
        result = message.get("result")
        if not isinstance(result, dict):
            raise McpCallFailed()
        return result

    def _post(self, token: str, body: dict, session: str) -> McpHttp:
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        if session:
            headers["Mcp-Session-Id"] = session
        try:
            return self.transport(self.url, headers, body)
        except McpError:
            raise
        except Exception as error:
            raise McpCallFailed() from error

    def _id(self) -> int:
        current = self._next_id
        self._next_id += 1
        return current


def _session_id(headers: Mapping[str, str]) -> str:
    for key, value in headers.items():
        if key.lower() == "mcp-session-id":
            return value
    return ""


def _raise_for_status(response: McpHttp) -> None:
    if response.status in (401, 403):
        raise McpUnauthorized()
    if response.status >= 400:
        raise McpCallFailed()


def _raise_rpc(error: object) -> None:
    if isinstance(error, dict):
        code = error.get("code")
        message = error.get("message")
        text = message.casefold() if isinstance(message, str) else ""
        if code in (-32001, 401, 403) or "unauthor" in text or "forbidden" in text or "invalid token" in text:
            raise McpUnauthorized()
    raise McpCallFailed()


def _message(text: str) -> dict:
    stripped = text.strip()
    if not stripped:
        return {}
    if stripped.startswith("{") or stripped.startswith("["):
        return _object(stripped)
    payload: dict = {}
    for line in stripped.splitlines():
        if not line.startswith("data:"):
            continue
        raw = line[5:].strip()
        if not raw or raw == "[DONE]":
            continue
        parsed = _object(raw)
        if parsed:
            payload = parsed
    if not payload:
        raise McpCallFailed()
    return payload


def _object(raw: str) -> dict:
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as error:
        raise McpCallFailed() from error
    if not isinstance(parsed, dict):
        raise McpCallFailed()
    return parsed


def _error_text(result: dict) -> str:
    content = result.get("content")
    if isinstance(content, list):
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                return item["text"].strip()
    return ""


def _public_error(text: str, token: str) -> str:
    cleaned = text.replace(token, "****") if token else text
    cleaned = " ".join(cleaned.split())
    if not cleaned or cleaned == "****":
        return "mcp call failed"
    return cleaned[:300]


def _tool_payload(result: dict) -> dict | None:
    content = result.get("content")
    if isinstance(content, list):
        for item in content:
            if isinstance(item, dict) and isinstance(item.get("text"), str):
                text = item["text"].strip()
                if text.startswith("{") or text.startswith("["):
                    try:
                        parsed = json.loads(text)
                    except json.JSONDecodeError:
                        return {"text": text}
                    if isinstance(parsed, dict):
                        return parsed
                    return {"items": parsed} if isinstance(parsed, list) else {"text": text}
                return {"text": text}
    if any(key in result for key in ("id", "status", "items")):
        return result
    return None
