"""Клиент Yandex Cloud Responses API.

Ключ читается из окружения или локального .env и не попадает в аргументы вызова.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from openai import OpenAI
from smolagents.models import (
    ChatMessage,
    ChatMessageToolCall,
    ChatMessageToolCallFunction,
    MessageRole,
    Model,
)

API_BASE = "https://ai.api.cloud.yandex.net/v1"
DEFAULT_MODEL = "aliceai-llm-flash/latest"
TEMPERATURE = 0.3
MAX_OUTPUT_TOKENS = 1500

_ENV_LOADED = False


@dataclass(frozen=True)
class YandexConfig:
    folder: str
    model: str
    api_key: str
    base_url: str = API_BASE

    @property
    def model_id(self) -> str:
        return f"gpt://{self.folder}/{self.model}"


def _parse_env_file(path: Path) -> dict[str, str]:
    if not path.is_file():
        return {}
    values: dict[str, str] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        values[name.strip()] = value.strip().strip('"').strip("'")
    return values


def load_local_env() -> None:
    """Подмешивает .env, не перезаписывая уже заданные переменные и не печатая их."""
    global _ENV_LOADED
    if _ENV_LOADED:
        return
    _ENV_LOADED = True
    root = Path(__file__).resolve().parents[1]
    for path in (root / ".env", root / "agent" / ".env"):
        for name, value in _parse_env_file(path).items():
            os.environ.setdefault(name, value)


def resolve_yandex_config(environ: Mapping[str, str] | None = None) -> YandexConfig:
    if environ is None:
        load_local_env()
        source = os.environ
    else:
        source = environ
    return YandexConfig(
        folder=(source.get("YANDEX_CLOUD_FOLDER") or "").strip(),
        model=(source.get("YANDEX_CLOUD_MODEL") or DEFAULT_MODEL).strip(),
        api_key=(source.get("YANDEX_CLOUD_API_KEY") or "").strip(),
    )


def build_client(config: YandexConfig | None = None) -> OpenAI:
    cfg = config or resolve_yandex_config()
    if not cfg.api_key:
        raise RuntimeError("YANDEX_CLOUD_API_KEY is not set")
    return OpenAI(
        api_key=cfg.api_key,
        base_url=cfg.base_url,
        project=cfg.folder or None,
    )


def create_response(
    *,
    model: str,
    instructions: str,
    input: str,
    temperature: float = TEMPERATURE,
    max_output_tokens: int = MAX_OUTPUT_TOKENS,
    tools: list[dict] | None = None,
):
    """Живой вызов. Тесты подменяют эту функцию и не открывают сеть."""
    client = build_client()
    payload = {
        "model": model,
        "temperature": temperature,
        "instructions": instructions,
        "input": input,
        "max_output_tokens": max_output_tokens,
    }
    if tools:
        payload["tools"] = tools
    return client.responses.create(**payload)


class YandexResponsesModel(Model):
    """smolagents-модель поверх OpenAI-совместимого Responses API Yandex Cloud."""

    def __init__(self, config: YandexConfig | None = None) -> None:
        self.config = config or resolve_yandex_config()
        self.temperature = TEMPERATURE
        self.max_output_tokens = MAX_OUTPUT_TOKENS
        super().__init__(model_id=self.config.model_id)

    def generate(
        self,
        messages: list,
        stop_sequences: list[str] | None = None,
        response_format: dict | None = None,
        tools_to_call_from: list | None = None,
        **kwargs,
    ) -> ChatMessage:
        instructions, user_input = split_prompt(messages)
        response = create_response(
            model=self.model_id,
            instructions=instructions,
            input=user_input,
            temperature=self.temperature,
            max_output_tokens=self.max_output_tokens,
            tools=tool_specs(tools_to_call_from),
        )
        return chat_message(response)


def split_prompt(messages: list) -> tuple[str, str]:
    instructions: list[str] = []
    parts: list[str] = []
    for message in messages:
        role, content = message_parts(message)
        text = render_content(content)
        if not text:
            continue
        if role in ("system", "developer"):
            instructions.append(text)
        else:
            parts.append(text)
    return "\n\n".join(instructions), "\n\n".join(parts)


def message_parts(message) -> tuple[str, object]:
    if isinstance(message, dict):
        role = message.get("role", "")
        content = message.get("content")
    else:
        role = getattr(message, "role", "")
        content = getattr(message, "content", None)
    if hasattr(role, "value"):
        role = role.value
    return str(role), content


def render_content(content: object) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        chunks = []
        for item in content:
            if isinstance(item, dict):
                chunks.append(str(item.get("text") or item.get("content") or ""))
            else:
                chunks.append(str(item))
        return "\n".join(chunk for chunk in chunks if chunk)
    return str(content)


def tool_specs(tools: list | None) -> list[dict] | None:
    if not tools:
        return None
    specs = []
    for tool in tools:
        properties: dict[str, dict] = {}
        inputs = getattr(tool, "inputs", None) or {}
        if isinstance(inputs, dict):
            for name, spec in inputs.items():
                if isinstance(spec, dict):
                    properties[name] = {
                        "type": spec.get("type", "string"),
                        "description": spec.get("description", ""),
                    }
                else:
                    properties[name] = {"type": "string"}
        specs.append({
            "type": "function",
            "name": getattr(tool, "name", ""),
            "description": getattr(tool, "description", "") or "",
            "parameters": {"type": "object", "properties": properties},
        })
    return specs


def chat_message(response) -> ChatMessage:
    tool_calls = function_calls(response)
    text = getattr(response, "output_text", None) or ""
    if not tool_calls:
        tool_calls = [
            ChatMessageToolCall(
                id="final",
                type="function",
                function=ChatMessageToolCallFunction(
                    name="final_answer",
                    arguments={"answer": text},
                ),
            )
        ]
    return ChatMessage(
        role=MessageRole.ASSISTANT,
        content=text or None,
        tool_calls=tool_calls,
        raw=response,
    )


def function_calls(response) -> list[ChatMessageToolCall]:
    calls = []
    for item in getattr(response, "output", None) or []:
        item_type = getattr(item, "type", None)
        name = getattr(item, "name", None)
        arguments = getattr(item, "arguments", None)
        call_id = getattr(item, "call_id", None) or getattr(item, "id", None)
        if isinstance(item, dict):
            item_type = item.get("type")
            name = item.get("name")
            arguments = item.get("arguments")
            call_id = item.get("call_id") or item.get("id")
        if item_type != "function_call" or not name:
            continue
        calls.append(ChatMessageToolCall(
            id=str(call_id or "call"),
            type="function",
            function=ChatMessageToolCallFunction(name=str(name), arguments=arguments),
        ))
    return calls
