"""HTTP-граница сервиса агента.

Бэкенд вызывает /v1 только с токеном сервиса и X-Business-Id.
Идентификатор бизнеса из тела запроса не используется.
"""

from __future__ import annotations

import json
import os
import sys
import uuid
from collections.abc import Mapping
from hmac import compare_digest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from agent.catalog_search import match_payload, search_catalog
from agent.context import versions_from_payload
from agent.mcp_client import McpCallFailed, McpUnauthorized
from agent.mcp_tools import CONFIRMED_TOOLS, execute_confirmed_tool, mcp_token
from agent.orchestrator import Orchestrator
from agent.sessions import SessionStore

DEFAULT_DEV_TOKEN = "dev-agent-token"
MAX_BODY_BYTES = 1_048_576


class ServiceConfigError(RuntimeError):
    """Сервис нельзя запускать с текущим окружением."""


def resolve_service_token(environ: Mapping[str, str] | None = None) -> str:
    """Токен сервиса. В production без AGENT_SERVICE_TOKEN сервер не стартует."""
    env = os.environ if environ is None else environ
    token = (env.get("AGENT_SERVICE_TOKEN") or "").strip()
    if token:
        return token
    if (env.get("ENV") or "").strip() == "production":
        raise ServiceConfigError(
            "ENV=production требует переменную AGENT_SERVICE_TOKEN"
        )
    return DEFAULT_DEV_TOKEN


def canonical_uuid(value: str | None) -> str | None:
    if value is None:
        return None
    text = value.strip()
    if not text:
        return None
    try:
        return str(uuid.UUID(text))
    except (ValueError, AttributeError, TypeError):
        return None


def make_handler(
    store: SessionStore,
    token: str,
    orchestrator: Orchestrator,
) -> type[BaseHTTPRequestHandler]:
    class AgentHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def __init__(self, request, client_address, server) -> None:
            self.store = store
            self.service_token = token
            self.orchestrator = orchestrator
            super().__init__(request, client_address, server)

        def log_message(self, fmt: str, *args) -> None:
            return

        def do_GET(self) -> None:
            self._dispatch("GET")

        def do_POST(self) -> None:
            self._dispatch("POST")

        def do_PUT(self) -> None:
            self._dispatch("PUT")

        def do_PATCH(self) -> None:
            self._dispatch("PATCH")

        def do_DELETE(self) -> None:
            self._dispatch("DELETE")

        def do_HEAD(self) -> None:
            self._dispatch("HEAD")

        def do_OPTIONS(self) -> None:
            self._dispatch("OPTIONS")

        def _dispatch(self, method: str) -> None:
            path = urlparse(self.path).path
            if method == "GET" and path == "/health":
                self._send(200, {"status": "ok"})
                return
            if path.startswith("/v1/mcp/"):
                if not self._service_authorized():
                    return
                self._mcp(method, path)
                return
            if not path.startswith("/v1/") and path != "/v1":
                self._send(404, {"code": "not_found"})
                return

            business_id = self._authorized_business()
            if business_id is None:
                return

            if method == "PUT" and path == "/v1/context":
                self._replace_context(business_id)
                return

            if method == "POST" and path == "/v1/catalog/search":
                self._search_catalog(business_id)
                return

            if method == "POST" and path == "/v1/intent":
                self._intent(business_id)
                return

            if method == "POST" and path == "/v1/sessions":
                self._create_session(business_id)
                return

            session_id, kind = _parse_session_path(path)
            if session_id is None:
                self._send(404, {"code": "not_found"})
                return
            if method == "GET" and kind == "session":
                self._read_session(business_id, session_id)
                return
            if method == "POST" and kind == "messages":
                self._accept_message(business_id, session_id)
                return
            self._send(404, {"code": "not_found"})

        def _service_authorized(self) -> bool:
            presented = _bearer_token(self.headers.get("Authorization"))
            if presented is None or not _same_token(presented, self.service_token):
                self._send(401, {"code": "unauthorized"})
                return False
            return True

        def _mcp_token(self) -> str | None:
            token = (self.headers.get("X-YooKassa-Mcp-Token") or "").strip()
            if not token:
                self._send(400, {"code": "token_required"})
                return None
            return token

        def _mcp(self, method: str, path: str) -> None:
            if canonical_uuid(self.headers.get("X-Business-Id")) is None:
                self._send(400, {"code": "business_required"})
                return
            token = self._mcp_token()
            if token is None:
                return
            bound = mcp_token.set(token)
            try:
                if method == "POST" and path == "/v1/mcp/tools/list":
                    try:
                        tools = self.orchestrator.mcp.list_tools(token)
                    except McpUnauthorized:
                        self._send(401, {"code": "unauthorized"})
                        return
                    except McpCallFailed:
                        self._send(502, {"code": "yookassa_unavailable"})
                        return
                    self._send(200, {"tools": tools})
                    return
                if method == "POST" and path == "/v1/mcp/tools/call":
                    self._mcp_call(token)
                    return
                self._send(404, {"code": "not_found"})
            finally:
                mcp_token.reset(bound)

        def _mcp_call(self, token: str) -> None:
            body = self._read_json()
            if body is None or not isinstance(body.get("name"), str):
                self._send(400, {"code": "invalid_body"})
                return
            name = body["name"]
            if name not in CONFIRMED_TOOLS:
                self._send(422, {"code": "unknown_tool"})
                return
            try:
                data = execute_confirmed_tool(
                    self.orchestrator.mcp,
                    token,
                    name,
                    body.get("arguments"),
                )
            except ValueError:
                self._send(422, {"code": "invalid_arguments"})
                return
            except McpUnauthorized:
                self._send(401, {"code": "unauthorized"})
                return
            except McpCallFailed as error:
                message = str(error)
                if token in message:
                    self._send(502, {"code": "yookassa_unavailable"})
                    return
                self._send(502, {"code": "yookassa_unavailable", "message": message})
                return
            encoded = json.dumps({"data": data}, ensure_ascii=False)
            if token in encoded:
                self._send(502, {"code": "yookassa_unavailable"})
                return
            self._send(200, {"data": data})

        def _authorized_business(self) -> str | None:
            if not self._service_authorized():
                return None
            business_id = canonical_uuid(self.headers.get("X-Business-Id"))
            if business_id is None:
                self._send(400, {"code": "business_required"})
                return None
            return business_id

        def _replace_context(self, business_id: str) -> None:
            body = self._read_json()
            if body is None:
                self._send(400, {"code": "invalid_body"})
                return
            versions = versions_from_payload(body.get("versions"))
            if versions is None:
                self._send(400, {"code": "invalid_body"})
                return
            self.orchestrator.retriever.set_versions(business_id, versions)
            self._send(200, {"accepted": True})

        def _intent(self, business_id: str) -> None:
            del business_id
            body = self._read_json()
            if body is None:
                self._send(400, {"code": "invalid_body"})
                return
            try:
                from agent.intent import read_intent
                parsed = read_intent(body)
            except Exception:
                self._send(503, {"code": "intent_unavailable"})
                return
            if parsed is None:
                self._send(503, {"code": "intent_unavailable"})
                return
            self._send(200, parsed)

        def _search_catalog(self, business_id: str) -> None:
            body = self._read_json()
            if body is None or not isinstance(body.get("query"), str):
                self._send(400, {"code": "invalid_body"})
                return
            items = self.orchestrator.retriever.ready_catalog(business_id)
            found = search_catalog(items, body["query"])
            self._send(200, {"items": [match_payload(item) for item in found]})

        def _create_session(self, business_id: str) -> None:
            body = self._read_json()
            if body is None:
                self._send(400, {"code": "invalid_body"})
                return
            if "dialogId" not in body or body["dialogId"] is None:
                dialog_id = None
            elif isinstance(body["dialogId"], str):
                dialog_id = body["dialogId"]
            else:
                self._send(400, {"code": "invalid_body"})
                return
            session = self.store.create(business_id, dialog_id)
            self._send(
                201,
                {
                    "id": session.id,
                    "businessId": session.business_id,
                    "dialogId": session.dialog_id,
                },
            )

        def _read_session(self, business_id: str, session_id: str) -> None:
            session = self.store.get_for_business(session_id, business_id)
            if session is None:
                self._send(404, {"code": "not_found"})
                return
            self._send(200, session.to_dict())

        def _accept_message(self, business_id: str, session_id: str) -> None:
            session = self.store.get_for_business(session_id, business_id)
            if session is None:
                self._send(404, {"code": "not_found"})
                return
            body = self._read_json()
            if body is None or not isinstance(body.get("text"), str):
                self._send(400, {"code": "invalid_body"})
                return
            # Сессия уже отобрана get_for_business. Текст клиента — недоверенные данные.
            self.orchestrator.handle_client_text(session, body["text"])
            self._send(202, {"accepted": True})

        def _read_json(self) -> dict | None:
            try:
                length = int(self.headers.get("Content-Length", "0") or "0")
            except ValueError:
                return None
            if length < 0 or length > MAX_BODY_BYTES:
                return None
            raw = self.rfile.read(length) if length else b""
            if not raw.strip():
                return {}
            try:
                data = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                return None
            if not isinstance(data, dict):
                return None
            return data

        def _send(self, status: int, payload: dict) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(body)
            self.close_connection = True

    return AgentHandler


def _bearer_token(header: str | None) -> str | None:
    if not header:
        return None
    scheme, _, rest = header.strip().partition(" ")
    if scheme.lower() != "bearer":
        return None
    token = rest.strip()
    return token or None


def _same_token(presented: str, expected: str) -> bool:
    presented_bytes = presented.encode("utf-8")
    expected_bytes = expected.encode("utf-8")
    return compare_digest(presented_bytes, expected_bytes)


def _parse_session_path(path: str) -> tuple[str | None, str | None]:
    prefix = "/v1/sessions/"
    if not path.startswith(prefix):
        return None, None
    rest = path[len(prefix) :]
    kind = "session"
    if rest.endswith("/messages"):
        rest = rest[: -len("/messages")]
        kind = "messages"
    if not rest or "/" in rest:
        return None, None
    session_id = canonical_uuid(rest)
    if session_id is None:
        return None, None
    return session_id, kind


def create_server(
    host: str,
    port: int,
    token: str,
    store: SessionStore | None = None,
    orchestrator: Orchestrator | None = None,
) -> ThreadingHTTPServer:
    handler = make_handler(
        store or SessionStore(),
        token,
        orchestrator or Orchestrator(),
    )
    return ThreadingHTTPServer((host, port), handler)


def main() -> None:
    try:
        token = resolve_service_token()
    except ServiceConfigError as exc:
        print(str(exc), file=sys.stderr)
        raise SystemExit(1) from exc
    port = int(os.environ.get("AGENT_PORT", "8000"))
    server = create_server("127.0.0.1", port, token)
    print(f"agent service listening on http://127.0.0.1:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
