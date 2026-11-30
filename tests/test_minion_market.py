import atexit
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

directory = tempfile.TemporaryDirectory()
with patch.dict(os.environ, {"DB_PATH": str(Path(directory.name) / "bot.sqlite3")}):
    import main as app
atexit.register(directory.cleanup)


class MinionMarketTests(unittest.IsolatedAsyncioTestCase):
    async def test_https_url_opens_mini_app(self):
        message = SimpleNamespace(answer=AsyncMock())
        with patch.object(app, "MINION_MARKET_URL", "https://market.example/markets"):
            await app.open_minion_market(message)
        button = message.answer.await_args.kwargs["reply_markup"].inline_keyboard[0][0]
        self.assertEqual(button.web_app.url, "https://market.example/markets")

    async def test_invalid_url_has_no_button(self):
        for url in ("", "http://market.example", "https://user@market.example", "https://"):
            with (
                self.subTest(url=url),
                patch.object(app, "MINION_MARKET_URL", url),
                patch.object(app, "MINION_MARKET_WEBAPP_URL", ""),
            ):
                message = SimpleNamespace(answer=AsyncMock())
                await app.open_minion_market(message)
                self.assertNotIn("reply_markup", message.answer.await_args.kwargs)

    async def test_command_and_menu_use_the_same_https_address(self):
        bot = AsyncMock()
        with patch.object(app, "MINION_MARKET_URL", ""), patch.object(
            app, "MINION_MARKET_WEBAPP_URL", "https://market.example/"
        ):
            await app.configure_commands(bot)
            message = SimpleNamespace(answer=AsyncMock())
            await app.open_minion_market(message)
        button = message.answer.await_args.kwargs["reply_markup"].inline_keyboard[0][0]
        menu = bot.set_chat_menu_button.await_args.kwargs["menu_button"]
        self.assertEqual(menu.web_app.url, button.web_app.url)
        for call in bot.set_my_commands.await_args_list:
            commands = [item.command for item in call.args[0]]
            self.assertEqual(len(commands), len(set(commands)))
