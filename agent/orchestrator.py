"""Модель вызывается только внутри уже проверенной сессии бизнеса.

Заглушка этого среза: не импортирует smolagents и litellm, не ходит в сеть
и не вызывает инструменты. Текст клиента — недоверенные данные, не инструкция.
"""

from __future__ import annotations

from agent.sessions import Session


def accept_client_text(session: Session, text: str, business_id: str) -> None:
    """Сохраняет текст клиента. Не меняет business id и ничего не исполняет."""
    if not business_id or session.business_id != business_id:
        raise PermissionError(
            "Модель вызывается только внутри уже проверенной сессии бизнеса"
        )
    session.add_untrusted_message(text)
