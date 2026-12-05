import json
import os

from agent.mcp_client import McpClient

token = os.environ.get("MCP_TOKEN", "")
client = McpClient()
result = client._exchange(
    token,
    "tools/call",
    {
        "name": "create_payment",
        "arguments": {
            "amount": {"value": "30000.00", "currency": "RUB"},
            "description": "Toyota Camry 2024 x 4",
        },
    },
)
raw = json.dumps(result, ensure_ascii=False)
if token:
    raw = raw.replace(token, "****")
print(raw[:2500])
