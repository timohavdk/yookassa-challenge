"""Граница модели для тестов: create_response не ходит в Yandex Cloud."""

from __future__ import annotations

from typing import Any

import agent.llm as llm

CALLS: list[dict[str, Any]] = []


class _Obj:
    def __init__(self, **kwargs: Any) -> None:
        self.__dict__.update(kwargs)


def fake_response(**kwargs: Any) -> _Obj:
    recorded = {key: value for key, value in kwargs.items() if key != "tools"}
    CALLS.append(recorded)
    return _Obj(output_text="принято", output=[])


def install_fake_completion(_module: Any = None) -> Any:
    original = llm.create_response
    llm.create_response = fake_response
    return original


def restore_completion(original: Any) -> None:
    llm.create_response = original
