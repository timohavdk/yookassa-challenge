"""MCP-клиент ЮKassa: tools/list, create_payment, get_payment. Транспорт подменён."""

from __future__ import annotations

import json
import threading
import unittest
import urllib.request

from agent.mcp_client import McpCallFailed, McpClient, McpHttp, McpUnauthorized
from agent.mcp_tools import execute_confirmed_tool, mcp_token, read_only_tools
from agent.orchestrator import Orchestrator
from agent.server import create_server
from agent.sessions import SessionStore

TOKEN = "test_SuperSecretKeyValue1234"


class RecordingTransport:
    def __init__(self, responses: dict[str, McpHttp]) -> None:
        self.responses = responses
        self.calls: list[tuple[str, dict[str, str], dict]] = []

    def __call__(self, url: str, headers: dict[str, str], body: dict) -> McpHttp:
        self.calls.append((url, dict(headers), body))
        method = str(body.get("method"))
        if method not in self.responses:
            return McpHttp(500, {}, "")
        return self.responses[method]


class McpClientTests(unittest.TestCase):
    def test_lists_tools_and_creates_payment_without_leaking_the_token(self) -> None:
        transport = RecordingTransport(
            {
                "initialize": McpHttp(200, {"Mcp-Session-Id": "session-1"}, json.dumps({"jsonrpc": "2.0", "id": 1, "result": {}})),
                "notifications/initialized": McpHttp(202, {}, ""),
                "tools/list": McpHttp(
                    200,
                    {},
                    json.dumps({
                        "jsonrpc": "2.0",
                        "id": 2,
                        "result": {"tools": [{"name": "create_payment"}, {"name": "get_payment"}]},
                    }),
                ),
                "tools/call": McpHttp(
                    200,
                    {},
                    json.dumps({
                        "jsonrpc": "2.0",
                        "id": 3,
                        "result": {
                            "content": [{
                                "type": "text",
                                "text": json.dumps({
                                    "id": "pay_1",
                                    "status": "pending",
                                    "confirmation_url": "https://yookassa.ru/checkout/pay_1",
                                }),
                            }],
                        },
                    }),
                ),
            }
        )
        client = McpClient(url="https://mcp.yookassa.ru", transport=transport)
        self.assertEqual(client.list_tools(TOKEN), ["create_payment", "get_payment"])
        created = execute_confirmed_tool(
            client,
            TOKEN,
            "create_payment",
            {
                "amount": {"value": "10.00", "currency": "RUB"},
                "description": "Тест оплаты через MCP",
                "receipt": {"customer": {"email": "a@b.c"}},
            },
        )
        self.assertEqual(created["id"], "pay_1")
        call = next(body for _url, _headers, body in transport.calls if body.get("method") == "tools/call")
        self.assertEqual(call["params"]["name"], "create_payment")
        self.assertNotIn("receipt", call["params"]["arguments"])
        self.assertEqual(call["params"]["arguments"]["amount"], {"value": "10.00", "currency": "RUB"})
        auth_headers = [headers["Authorization"] for _url, headers, body in transport.calls if body.get("method") != "notifications/initialized"]
        self.assertTrue(all(header == f"Bearer {TOKEN}" for header in auth_headers))
        dumped = json.dumps(transport.calls)
        self.assertNotIn(TOKEN, json.dumps(created))
        self.assertIn(TOKEN, dumped)

    def test_unauthorized_error_does_not_include_the_token(self) -> None:
        transport = RecordingTransport(
            {
                "initialize": McpHttp(401, {}, json.dumps({"message": f"bad {TOKEN}"})),
            }
        )
        client = McpClient(transport=transport)
        with self.assertRaises(McpUnauthorized) as caught:
            client.list_tools(TOKEN)
        self.assertNotIn(TOKEN, str(caught.exception))

    def test_get_payment_tool_uses_the_context_token(self) -> None:
        transport = RecordingTransport(
            {
                "initialize": McpHttp(200, {"Mcp-Session-Id": "s"}, json.dumps({"jsonrpc": "2.0", "id": 1, "result": {}})),
                "notifications/initialized": McpHttp(202, {}, ""),
                "tools/call": McpHttp(
                    200,
                    {},
                    json.dumps({
                        "jsonrpc": "2.0",
                        "id": 2,
                        "result": {"content": [{"type": "text", "text": json.dumps({"id": "pay_1", "status": "succeeded"})}]},
                    }),
                ),
            }
        )
        client = McpClient(transport=transport)
        tool = read_only_tools(client)[0]
        self.assertEqual(tool.name, "get_payment")
        self.assertEqual([item.name for item in read_only_tools(client)], ["get_payment", "get_refunds_list"])
        bound = mcp_token.set(TOKEN)
        try:
            text = tool.forward(id="pay_1")
        finally:
            mcp_token.reset(bound)
        self.assertIn("succeeded", text)
        self.assertNotIn(TOKEN, text)
        self.assertEqual(tool.forward(id="pay_1"), "ЮKassa не подключена")

    def test_broken_payload_is_a_call_failure(self) -> None:
        transport = RecordingTransport({"initialize": McpHttp(200, {}, "not-json")})
        with self.assertRaises(McpCallFailed):
            McpClient(transport=transport).list_tools(TOKEN)

    def test_http_endpoint_calls_create_payment_and_hides_the_token(self) -> None:
        transport = RecordingTransport(
            {
                "initialize": McpHttp(200, {"Mcp-Session-Id": "s"}, json.dumps({"jsonrpc": "2.0", "id": 1, "result": {}})),
                "notifications/initialized": McpHttp(202, {}, ""),
                "tools/call": McpHttp(
                    200,
                    {},
                    json.dumps({
                        "jsonrpc": "2.0",
                        "id": 2,
                        "result": {"content": [{"type": "text", "text": json.dumps({"id": "pay_9", "status": "pending", "confirmation_url": "https://yookassa.ru/checkout/pay_9"})}]},
                    }),
                ),
            }
        )
        orchestrator = Orchestrator(mcp=McpClient(transport=transport))
        server = create_server("127.0.0.1", 0, "service-token", SessionStore(), orchestrator)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            port = server.server_address[1]
            body = json.dumps({
                "name": "create_payment",
                "arguments": {"amount": {"value": "10.00", "currency": "RUB"}, "description": "Тест"},
            }).encode("utf-8")
            request = urllib.request.Request(
                f"http://127.0.0.1:{port}/v1/mcp/tools/call",
                data=body,
                headers={
                    "Authorization": "Bearer service-token",
                    "Content-Type": "application/json",
                    "X-Business-Id": "11111111-1111-4111-8111-111111111111",
                    "X-YooKassa-Mcp-Token": TOKEN,
                },
                method="POST",
            )
            with urllib.request.urlopen(request) as response:
                payload = response.read().decode("utf-8")
            self.assertNotIn(TOKEN, payload)
            self.assertIn("pay_9", payload)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
