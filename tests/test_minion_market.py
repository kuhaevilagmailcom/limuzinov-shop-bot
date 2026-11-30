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
            with self.subTest(url=url), patch.object(app, "MINION_MARKET_URL", url):
                message = SimpleNamespace(answer=AsyncMock())
                await app.open_minion_market(message)
                self.assertNotIn("reply_markup", message.answer.await_args.kwargs)
