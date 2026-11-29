"""Regression tests for button-only moderator replies."""
import asyncio
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import main as app
from storage import Storage


def actions(markup):
    return [button.callback_data for row in markup.inline_keyboard for button in row]


class ReplyButtonKeyboardTests(unittest.TestCase):
    def test_pending_cards_keep_reply_button(self):
        for custom_icons in (True, False):
            with self.subTest(custom_icons=custom_icons):
                markup = app.buttons(42, custom_icons=custom_icons)
                self.assertIn("mod:reply:42", actions(markup))

    def test_processed_cards_keep_reply_button(self):
        for status in ("published", "rejected", "blocked", "publish_uncertain"):
            with self.subTest(status=status):
                for custom_icons in (True, False):
                    markup = app.status_buttons(42, status, custom_icons=custom_icons)
                    self.assertIn("mod:reply:42", actions(markup))
                    self.assertIn("mod:status:42", actions(markup))
                    self.assertNotIn("mod:yes:42", actions(markup))
                    self.assertNotIn("mod:no:42", actions(markup))


    def test_cleanup_version_resets_processed_cards_for_keyboard_refresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = Storage(str(Path(tmp) / "test.sqlite3"))
            try:
                sub_id, _ = db.add(
                    user_id=7, full_name="User", username=None,
                    message_id=88, album_key=None,
                )
                self.assertTrue(db.move(sub_id, "collecting", "notifying"))
                db.set_card_pending(sub_id, 321)
                self.assertTrue(db.move(sub_id, "pending", "rejected"))
                db.mark_keyboard_cleaned(sub_id)
                self.assertEqual(db.get(sub_id)["keyboard_cleaned"], 1)
                db.prepare_keyboard_cleanup_version("5")
                self.assertEqual(db.get(sub_id)["keyboard_cleaned"], 0)
                self.assertIn(sub_id, [row["id"] for row in db.cards_needing_keyboard_cleanup()])
            finally:
                db.close()


class ReplyButtonFlowTests(unittest.IsolatedAsyncioTestCase):
    async def asyncTearDown(self):
        for moderator_id in list(app.reply_sessions):
            app.clear_reply_session(moderator_id)

    async def test_keyboard_refresh_keeps_reply_button_on_processed_messages(self):
        sub = {
            "id": 42,
            "admin_card_id": 321,
            "admin_card_mode": "content",
        }
        edit = AsyncMock()
        fake_db = SimpleNamespace(moderation_message_ids=lambda _id: [321, 322])
        with (
            patch.object(app, "db", fake_db),
            patch.object(app, "moderation_chat_id", return_value=-100222),
            patch.object(app, "safe_edit_reply_markup", edit),
        ):
            for status in ("published", "rejected"):
                with self.subTest(status=status):
                    edit.reset_mock()
                    self.assertTrue(await app.refresh_submission_keyboards(object(), sub, status))
                    self.assertEqual(edit.await_count, 2)
                    for call in edit.await_args_list:
                        self.assertIn("mod:reply:42", actions(call.args[3]))

    async def test_reply_button_opens_plain_message_session_after_decision(self):
        fake_db = SimpleNamespace(
            get=lambda _id: {
                "id": 42,
                "user_id": 7,
                "admin_card_id": 321,
                "quote_text": "Test suggestion",
                "status": "published",
            },
            moderation_message_ids=lambda _id: [321],
        )
        callback = SimpleNamespace(
            data="mod:reply:42",
            message=SimpleNamespace(
                chat=SimpleNamespace(id=-100222),
                message_id=321,
            ),
            from_user=SimpleNamespace(id=999),
            answer=AsyncMock(),
        )
        prompt_send = AsyncMock(return_value=SimpleNamespace(message_id=555))

        with patch.object(app, "db", fake_db), \
             patch.object(app, "moderation_chat_id", return_value=-100222), \
             patch.object(app, "safe_bot_send_message", prompt_send):
            await app.moderate(callback, object())

        prompt_send.assert_awaited_once()
        self.assertNotIn("reply_parameters", prompt_send.await_args.kwargs)
        self.assertIn("нажми Reply на это сообщение", prompt_send.await_args.kwargs["text"])
        self.assertEqual(app.reply_sessions[999]["sub_id"], 42)
        self.assertEqual(app.reply_sessions[999]["user_id"], 7)
        self.assertIn("Reply на сообщение-подсказку", callback.answer.await_args.args[0])
        app.clear_reply_session(999)

    async def test_reply_to_bot_prompt_is_delivered_for_active_button_session(self):
        session = {
            "sub_id": 42,
            "user_id": 7,
            "prompt_message_id": 555,
            "deadline": asyncio.get_running_loop().time() + 100,
        }
        app.reply_sessions[999] = session
        message = SimpleNamespace(
            from_user=SimpleNamespace(id=999, is_bot=False),
            chat=SimpleNamespace(id=-100222),
            text="Ответ пользователю",
            is_automatic_forward=False,
            reply_to_message=SimpleNamespace(
                message_id=555,
                from_user=SimpleNamespace(id=123, is_bot=True),
            ),
        )
        deliver = AsyncMock()
        edit_prompt = AsyncMock()
        notify = AsyncMock()

        with (
            patch.object(app, "consume_admin_session", AsyncMock(return_value=False)),
            patch.object(app, "moderation_chat_id", return_value=-100222),
            patch.object(app, "deliver_group_reply", deliver),
            patch.object(app, "edit_reply_prompt", edit_prompt),
            patch.object(app, "safe_answer", notify),
        ):
            await app.group_reply_handler(message, object())

        deliver.assert_awaited_once()
        self.assertEqual(
            deliver.await_args.args[2],
            {"sub_id": 42, "user_id": 7},
        )
        self.assertNotIn(999, app.reply_sessions)
        edit_prompt.assert_awaited_once()
        self.assertIn("Ответ отправлен", edit_prompt.await_args.args[3])
        notify.assert_awaited_once()

    async def test_reply_to_other_message_or_plain_message_is_ignored(self):
        session = {
            "sub_id": 42,
            "user_id": 7,
            "prompt_message_id": 555,
            "deadline": asyncio.get_running_loop().time() + 100,
        }
        app.reply_sessions[999] = session
        for reply_fields in (
            {"reply_to_message": SimpleNamespace(message_id=321)},
            {"reply_to_message": None},
            {"external_reply": SimpleNamespace(message_id=321)},
        ):
            with self.subTest(reply_fields=reply_fields):
                message = SimpleNamespace(
                    from_user=SimpleNamespace(id=999, is_bot=False),
                    chat=SimpleNamespace(id=-100222),
                    text="Не отправляй это как ответ",
                    is_automatic_forward=False,
                    **reply_fields,
                )
                deliver = AsyncMock()
                notify = AsyncMock()
                with (
                    patch.object(app, "consume_admin_session", AsyncMock(return_value=False)),
                    patch.object(app, "moderation_chat_id", return_value=-100222),
                    patch.object(app, "deliver_group_reply", deliver),
                    patch.object(app, "safe_answer", notify),
                ):
                    await app.group_reply_handler(message, object())
                deliver.assert_not_awaited()
                notify.assert_awaited_once()
                self.assertIn("именно на сообщение-подсказку", notify.await_args.args[1])
                self.assertIn(999, app.reply_sessions)

    async def test_message_without_active_button_session_is_ignored(self):
        message = SimpleNamespace(
            from_user=SimpleNamespace(id=1000, is_bot=False),
            chat=SimpleNamespace(id=-100222),
            text="Обычное сообщение",
            is_automatic_forward=False,
        )
        deliver = AsyncMock()
        with patch.object(app, "consume_admin_session", AsyncMock(return_value=False)), \
             patch.object(app, "moderation_chat_id", return_value=-100222), \
             patch.object(app, "deliver_group_reply", deliver):
            await app.group_reply_handler(message, object())
        deliver.assert_not_awaited()

    async def test_expired_button_session_is_closed(self):
        app.reply_sessions[999] = {
            "sub_id": 42,
            "user_id": 7,
            "prompt_message_id": 555,
            "deadline": asyncio.get_running_loop().time() - 1,
        }
        message = SimpleNamespace(
            from_user=SimpleNamespace(id=999, is_bot=False),
            chat=SimpleNamespace(id=-100222),
            text="Слишком поздний ответ",
            is_automatic_forward=False,
        )
        deliver = AsyncMock()
        edit_prompt = AsyncMock()
        with patch.object(app, "consume_admin_session", AsyncMock(return_value=False)), \
             patch.object(app, "moderation_chat_id", return_value=-100222), \
             patch.object(app, "deliver_group_reply", deliver), \
             patch.object(app, "edit_reply_prompt", edit_prompt):
            await app.group_reply_handler(message, object())
        deliver.assert_not_awaited()
        self.assertNotIn(999, app.reply_sessions)
        edit_prompt.assert_awaited_once()
        self.assertIn("Время ответа истекло", edit_prompt.await_args.args[3])


    async def test_private_reply_falls_back_when_original_message_was_deleted(self):
        from aiogram.exceptions import TelegramBadRequest

        with tempfile.TemporaryDirectory() as tmp:
            storage = Storage(str(Path(tmp) / "reply-delivery.sqlite3"))
            try:
                sub_id, _ = storage.add(
                    user_id=731, full_name="Sender", username=None,
                    message_id=71, album_key=None, content_type="text",
                    content_text="Sample",
                )
                message = SimpleNamespace(
                    text="Привет",
                    chat=SimpleNamespace(id=-100222),
                    message_id=801,
                )
                bot = SimpleNamespace()
                send = AsyncMock(side_effect=[
                    TelegramBadRequest(
                        method=SimpleNamespace(__str__=lambda self: "sendMessage"),
                        message="Bad Request: message to be replied not found",
                    ),
                    SimpleNamespace(message_id=300),
                ])
                with (
                    patch.object(app, "db", storage),
                    patch.object(app, "safe_bot_send_message", send),
                ):
                    await app.deliver_group_reply(
                        bot, message, {"user_id": 731, "sub_id": sub_id},
                    )
                self.assertEqual(send.await_count, 2)
                self.assertIn("reply_parameters", send.await_args_list[0].kwargs)
                self.assertNotIn("reply_parameters", send.await_args_list[1].kwargs)
            finally:
                storage.close()


if __name__ == "__main__":
    unittest.main()
