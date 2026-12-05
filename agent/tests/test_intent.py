"""Разбор команды предпринимателя без вызова модели."""

from __future__ import annotations

import unittest

from agent.intent import parse_intent_text


class IntentParseTests(unittest.TestCase):
    def test_reads_car_and_days_from_json(self) -> None:
        text = """Вот команда:
        {"intent":"build","items":[{"name":"Toyota Camry 2024","days":4}]}
        """
        parsed = parse_intent_text(text)
        self.assertEqual(parsed["intent"], "build")
        self.assertEqual(parsed["items"], [{"name": "Toyota Camry 2024", "days": 4}])

    def test_rejects_unknown_intent(self) -> None:
        self.assertIsNone(parse_intent_text('{"intent":"dance","items":[]}'))

    def test_drops_a_missing_term(self) -> None:
        parsed = parse_intent_text('{"intent":"issue","items":[{"name":"Kia Carnival 2024","days":null}]}')
        self.assertEqual(parsed["items"], [{"name": "Kia Carnival 2024", "days": None}])
