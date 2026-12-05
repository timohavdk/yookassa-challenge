"""Агент выставляет платежи только от подключённого магазина."""

from __future__ import annotations

import unittest

from agent.contract import (
    YOOKASSA_DISCONNECTED_BANNER,
    agent_may_create_payments,
    receipts_notice,
)


class YooKassaAccessTests(unittest.TestCase):
    def test_agent_creates_payments_only_for_a_connected_shop(self) -> None:
        self.assertTrue(agent_may_create_payments("connected"))
        self.assertFalse(agent_may_create_payments("disconnected"))
        self.assertFalse(agent_may_create_payments("empty"))
        self.assertFalse(agent_may_create_payments(""))

    def test_receipts_require_contact_and_vat(self) -> None:
        notice = receipts_notice(True)
        self.assertIsNotNone(notice)
        assert notice is not None
        self.assertIn("контакт покупателя", notice)
        self.assertIn("НДС", notice)
        self.assertIsNone(receipts_notice(False))

    def test_revoked_key_is_announced_as_disconnected(self) -> None:
        self.assertEqual(YOOKASSA_DISCONNECTED_BANNER, "ЮKassa отключена")
        self.assertFalse(agent_may_create_payments("disconnected"))
