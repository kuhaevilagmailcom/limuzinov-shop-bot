import assert from "node:assert/strict";
import { test } from "node:test";
import { SQLiteRepository } from "../packages/database/repository.mjs";
import { TelegramTransfers } from "../packages/telegram-transfers.mjs";

async function setup(t) {
  const repo = await SQLiteRepository.open();
  t.after(() => repo.close());
  const gift = { ownedGiftId: "opaque", slug: "Cake-21", transferStars: 25,
    canTransfer: true, nextTransferDate: null };
  const snapshot = { items: [gift], transferAllowed: true, paidTransferAllowed: true };
  const calls = [];
  const api = {
    custody: async () => snapshot,
    call: async (method, data) => {
      if (method === "getChat") return { type: "private", id: data.chat_id, first_name: "Recipient" };
      calls.push(data);
      return true;
    },
  };
  let time = 1000000;
  const service = new TelegramTransfers(repo, api, { owner: "42", connection: "linked", now: () => time });
  await service.initialize();
  const quote = () => service.quote("42", { slug: "Cake-21", recipient: "111" });
  return { service, api, gift, calls, quote, advance: ms => { time += ms; } };
}

test("only the owner can inventory, quote or send; a public slug does not prove ownership", async t => {
  const { service, quote, calls } = await setup(t);
  await assert.rejects(service.inventory("43"), /Нет доступа/);
  await assert.rejects(service.quote("42", { slug: "Cake-999", recipient: "111" }), /не разрешает/);
  const { id } = await quote();
  await assert.rejects(service.send("43", id), /недоступно/);
  assert.equal(calls.length, 0);
});

test("checks fee again and expires confirmation", async t => {
  const { service, quote, gift, calls, advance } = await setup(t);
  const { id } = await quote();
  gift.transferStars = 50;
  await assert.rejects(service.send("42", id), /стоимость/);
  gift.transferStars = 25;
  advance(120000);
  await assert.rejects(service.send("42", id), /истекло/);
  assert.equal(calls.length, 0);
});

test("replayed and concurrent confirmations submit only one transfer", async t => {
  const { service, quote, calls } = await setup(t);
  const [{ id }, second] = await Promise.all([quote(), quote()]);
  await Promise.allSettled([service.send("42", id), service.send("42", id), service.send("42", second.id)]);
  assert.deepEqual(calls, [{ business_connection_id: "linked", owned_gift_id: "opaque", new_owner_chat_id: 111, star_count: 25 }]);
  const { previous } = await service.inventory("42");
  assert.equal(previous[0].status, "sent");
  assert.deepEqual(await service.send("42", previous[0].id), { status: "sent" });
  assert.equal(calls.length, 1);
});

test("ambiguous Telegram failure is persisted and cannot send again", async t => {
  const { service, quote, api } = await setup(t);
  const call = api.call;
  let sends = 0;
  api.call = async (method, data) => {
    if (method === "getChat") return call(method, data);
    sends++;
    throw Error("timeout");
  };
  const { id } = await quote();
  assert.deepEqual(await service.send("42", id), { status: "unknown" });
  assert.deepEqual(await service.send("42", id), { status: "unknown" });
  await assert.rejects(service.send("42", (await quote()).id), /уже есть передача/);
  assert.equal(sends, 1);
});
