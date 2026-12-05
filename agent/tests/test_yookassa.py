"""Агент выставляет платежи только при подключённой ЮKassa и не светит токен."""

from __future__ import annotations

import unittest

from agent.contract import (
    YOOKASSA_CONNECTED,
    YOOKASSA_DISCONNECTED,
    YOOKASSA_DISCONNECTED_BANNER,
    YOOKASSA_EMPTY,
    VerifyYooKassaResponse,
    YooKassaView,
    agent_may_create_payments,
    has_payment_tools,
    mask_mcp_token,
)


class YooKassaAccessTests(unittest.TestCase):
    def test_agent_creates_payments_only_when_connected(self) -> None:
        self.assertTrue(agent_may_create_payments(YOOKASSA_CONNECTED))
        self.assertFalse(agent_may_create_payments(YOOKASSA_DISCONNECTED))
        self.assertFalse(agent_may_create_payments(YOOKASSA_EMPTY))
        self.assertFalse(agent_may_create_payments(""))

    def test_revoked_token_is_announced_as_disconnected(self) -> None:
        self.assertEqual(YOOKASSA_DISCONNECTED_BANNER, "ЮKassa отключена")
        self.assertFalse(agent_may_create_payments(YOOKASSA_DISCONNECTED))

    def test_token_mask_hides_the_middle(self) -> None:
        token = "test_SuperSecretKeyValue1234"
        masked = mask_mcp_token(token)
        self.assertEqual(masked, "test****1234")
        self.assertNotIn("SuperSecret", masked)
        view = YooKassaView(status=YOOKASSA_CONNECTED, tokenMask=masked)
        checked = VerifyYooKassaResponse(tokenMask=masked, tools=("create_payment", "get_payment"))
        self.assertNotIn(token, repr(view))
        self.assertTrue(has_payment_tools(checked.tools))
        self.assertFalse(has_payment_tools(("get_refund",)))
