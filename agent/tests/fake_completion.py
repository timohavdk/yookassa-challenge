"""Граница модели для тестов: litellm.completion не ходит в DeepSeek."""

from __future__ import annotations

from typing import Any

CALLS: list[dict[str, Any]] = []


class _Obj:
    def __init__(self, **kwargs: Any) -> None:
        self.__dict__.update(kwargs)


def fake_completion(**kwargs: Any) -> _Obj:
    CALLS.append(kwargs)
    message = _Obj(
        role="assistant",
        content=None,
        tool_calls=[
            {
                "id": "call-final",
                "type": "function",
                "function": {
                    "name": "final_answer",
                    "arguments": {"answer": "принято"},
                },
            }
        ],
    )
    return _Obj(
        choices=[_Obj(message=message)],
        usage=_Obj(prompt_tokens=1, completion_tokens=1),
    )


def install_fake_completion(litellm_module: Any) -> Any:
    original = litellm_module.completion
    litellm_module.completion = fake_completion
    return original
