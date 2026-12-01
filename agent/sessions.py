"""Сессии агента в памяти. Каждая сессия навсегда привязана к одному business id."""

from __future__ import annotations

import threading
import uuid


class Session:
    def __init__(self, session_id: str, business_id: str, dialog_id: str | None) -> None:
        self.id = session_id
        self.business_id = business_id
        self.dialog_id = dialog_id
        self._messages: list[dict] = []
        self._lock = threading.Lock()

    def add_untrusted_message(self, text: str) -> None:
        with self._lock:
            self._messages.append({"text": text, "trusted": False})

    def to_dict(self) -> dict:
        with self._lock:
            messages = [dict(item) for item in self._messages]
        return {
            "id": self.id,
            "businessId": self.business_id,
            "dialogId": self.dialog_id,
            "messages": messages,
        }


class SessionStore:
    def __init__(self) -> None:
        self._items: dict[str, Session] = {}
        self._lock = threading.Lock()

    def create(self, business_id: str, dialog_id: str | None) -> Session:
        session = Session(str(uuid.uuid4()), business_id, dialog_id)
        with self._lock:
            self._items[session.id] = session
        return session

    def get_for_business(self, session_id: str, business_id: str) -> Session | None:
        with self._lock:
            session = self._items.get(session_id)
        if session is None or session.business_id != business_id:
            return None
        return session
