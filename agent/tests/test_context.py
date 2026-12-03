"""RAG: готовая версия контекста, пустой каталог, незавершённая индексация."""

from __future__ import annotations

import json
import threading
import unittest
import urllib.request

import litellm

from agent.contract import CatalogItem, ContextVersion
from agent.orchestrator import Orchestrator
from agent.rag import BusinessContextRetriever, BusinessContextTool
from agent.server import create_server
from agent.sessions import Session, SessionStore
from agent.tests.fake_completion import CALLS, install_fake_completion

BUSINESS_A = "11111111-1111-4111-8111-111111111111"


def item(name: str, price: str) -> CatalogItem:
    return CatalogItem(name, "позиция", "product", price, "20")


def version(
    number: int,
    status: str,
    name: str,
    price: str,
    *,
    catalog: tuple[CatalogItem, ...] | None = None,
    business_name: str = "Пекарня Север",
) -> ContextVersion:
    rows = (item(name, price),) if catalog is None else catalog
    return ContextVersion(
        version=number,
        status=status,
        name=business_name,
        description="торты на заказ",
        catalog=rows,
    )


class ReadyContextTests(unittest.TestCase):
    def test_retrieval_uses_saved_business_context(self) -> None:
        retriever = BusinessContextRetriever()
        retriever.set_versions(
            BUSINESS_A,
            [version(1, "ready", "Медовик", "2500.00")],
        )
        tool = BusinessContextTool(retriever, BUSINESS_A)

        business = tool.forward("пекарня выпечка")
        self.assertIn("Пекарня Север", business)
        self.assertIn("торты на заказ", business)
        self.assertNotIn("Сфера", business)
        self.assertNotIn("Сроки", business)
        self.assertNotIn("Предоплата", business)
        self.assertNotIn("Скидки", business)

        found = tool.forward("медовик")
        self.assertIn("Медовик", found)
        self.assertIn("2500.00", found)
        self.assertNotIn("шт", found)

    def test_indexing_version_is_hidden_and_last_ready_is_reported(self) -> None:
        retriever = BusinessContextRetriever()
        retriever.set_versions(
            BUSINESS_A,
            [
                version(1, "ready", "Старый торт", "1000.00"),
                version(2, "indexing", "Секретный прайс", "9999.00"),
            ],
        )
        orchestrator = Orchestrator(retriever=retriever)
        session = Session("session-1", BUSINESS_A, "dialog-1")
        original = install_fake_completion(litellm)
        CALLS.clear()
        try:
            orchestrator.handle_client_text(session, "торт")
        finally:
            litellm.completion = original

        self.assertEqual(len(CALLS), 1)
        blob = json.dumps(CALLS[0]["messages"], ensure_ascii=False, default=str)
        self.assertIn("последнюю готовую версию", blob)
        self.assertIn("1000.00", blob)
        self.assertIn("Старый торт", blob)
        self.assertNotIn("9999.00", blob)
        self.assertNotIn("Секретный прайс", blob)

    def test_empty_catalog_warns_that_prices_are_manual(self) -> None:
        retriever = BusinessContextRetriever()
        retriever.set_versions(
            BUSINESS_A,
            [version(1, "ready", "", "", catalog=())],
        )
        text = BusinessContextTool(retriever, BUSINESS_A).forward("пекарня")
        self.assertIn("Каталог пуст", text)
        self.assertIn("вручную", text)
        self.assertIn("Пекарня Север", text)

    def test_without_ready_version_does_not_use_the_indexing_catalog(self) -> None:
        retriever = BusinessContextRetriever()
        retriever.set_versions(
            BUSINESS_A,
            [version(1, "indexing", "Секретный прайс", "9999.00")],
        )
        text = BusinessContextTool(retriever, BUSINESS_A).forward("прайс")
        self.assertIn("Готовой версии контекста ещё нет", text)
        self.assertIn("вручную", text)
        self.assertNotIn("9999.00", text)
        self.assertNotIn("Секретный прайс", text)


class PublishedContextTests(unittest.TestCase):
    def test_saved_context_is_retrieved_for_the_header_business(self) -> None:
        retriever = BusinessContextRetriever()
        orchestrator = Orchestrator(retriever=retriever)
        httpd = create_server(
            "127.0.0.1",
            0,
            "test-token",
            SessionStore(),
            orchestrator,
        )
        port = httpd.server_address[1]
        thread = threading.Thread(
            target=httpd.serve_forever,
            kwargs={"poll_interval": 0.05},
            daemon=True,
        )
        thread.start()
        try:
            payload = {
                "businessId": "22222222-2222-4222-8222-222222222222",
                "versions": [
                    {
                        "version": 1,
                        "status": "ready",
                        "name": "Пекарня Север",
                        "activityField": "выпечка",
                        "description": "торты на заказ",
                        "terms": {
                            "deadlines": "3 дня",
                            "prepayment": "50%",
                            "discounts": "нет",
                        },
                        "catalog": [
                            {
                                "id": "44444444-4444-4444-8444-444444444444",
                                "name": "Медовик",
                                "description": "торт",
                                "type": "product",
                                "price": "2500.00",
                                "unit": "шт",
                                "vatRate": "20",
                            }
                        ],
                    }
                ],
            }
            request = urllib.request.Request(
                f"http://127.0.0.1:{port}/v1/context",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": "Bearer test-token",
                    "X-Business-Id": BUSINESS_A,
                },
                method="PUT",
            )
            with urllib.request.urlopen(request, timeout=5) as response:
                self.assertEqual(response.status, 200)
            found = BusinessContextTool(retriever, BUSINESS_A).forward("медовик")
            self.assertIn("Медовик", found)
            self.assertIn("2500.00", found)
            self.assertIn("44444444-4444-4444-8444-444444444444", found)
            self.assertNotIn("шт", found)
            profile = BusinessContextTool(retriever, BUSINESS_A).forward("пекарня")
            self.assertIn("Пекарня Север", profile)
            self.assertNotIn("выпечка", profile)
            self.assertNotIn("Предоплата", profile)
            foreign = BusinessContextTool(
                retriever,
                "22222222-2222-4222-8222-222222222222",
            ).forward("медовик")
            self.assertNotIn("Медовик", foreign)
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join(timeout=3)
