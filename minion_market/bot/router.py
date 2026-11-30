import os
from aiogram import Router
from aiogram.filters import Command
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

router = Router(name="minion_market")
WEBAPP_URL = os.getenv("MINION_MARKET_WEBAPP_URL", "").strip()


@router.message(Command("market"))
async def open_minion_market(message: Message) -> None:
    if not WEBAPP_URL.startswith("https://"):
        await message.answer(
            "MINION MARKET ещё не настроен: добавь MINION_MARKET_WEBAPP_URL "
            "с публичным HTTPS-адресом в .env и перезапусти бота."
        )
        return

    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[[
            InlineKeyboardButton(
                text="Открыть MINION MARKET",
                web_app=WebAppInfo(url=WEBAPP_URL),
            )
        ]]
    )
    await message.answer(
        "🟡 <b>MINION MARKET</b>\nМаркетплейс Telegram Gifts.",
        reply_markup=keyboard,
    )
