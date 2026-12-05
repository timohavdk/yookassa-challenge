"""Сервер для Playwright: та же граница доступа, модель заменена заглушкой."""

from __future__ import annotations


def main() -> None:
    import os

    from agent.tests.fake_completion import install_fake_completion

    # Не занимаем 8000: там может уже слушать обычный `python -m agent`.
    os.environ["AGENT_PORT"] = "8010"
    install_fake_completion()
    from agent.server import main as serve

    serve()


if __name__ == "__main__":
    main()
