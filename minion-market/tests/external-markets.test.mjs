import assert from "node:assert/strict";
import { test } from "node:test";
import { createExternalMarkets } from "../packages/external-markets.mjs";

const fixture = {
  id: "safe-id", name: "Mousse Cake", tg_id: "MousseCake-42",
  external_collection_number: 42, status: "listed", price: "28.980000001",
  attributes: [{ type: "model", value: "Angel Cake" }],
};

test("keeps prices exact and isolates unavailable sources", async () => {
  const load = createExternalMarkets({
    fetcher: async url => String(url).includes("portal-market")
      ? Response.json({ results: [fixture, { ...fixture, id: "bad?x=1" }, { ...fixture, status: "sold" }] })
      : new Response("blocked", { status: 403 }),
  });
  const { markets: [portals, mrkt, tonnel] } = await load();
  assert.equal(portals.status, "available");
  assert.deepEqual(portals.items.map(item => [item.nanoAmount, item.currency, item.attributes.model, item.image]),
    [["28980000001", "GRAM", "Angel Cake", "https://nft.fragment.com/gift/moussecake-42.large.jpg"]]);
  assert.equal(mrkt.status, "not_configured");
  assert.equal(tonnel.status, "unavailable");
});

test("keeps MRKT authorization server-side and skips sold and non-TON Tonnel rows", async () => {
  const load = createExternalMarkets({
    mrktToken: "test-credential",
    fetcher: async (url, options) => {
      if (String(url).includes("api.tgmrkt.io")) {
        assert.equal(options.headers.Authorization, "test-credential");
        assert.equal(options.redirect, "error");
        return Response.json({ gifts: [{ id: "x", title: "Candy Cane", number: 19, salePrice: "1000000001" }] });
      }
      if (String(url).includes("tonnel.network")) {
        const row = { gift_id: 9, gift_num: 3, name: "Candy Cane", asset: "TON", price: "3" };
        return Response.json([row, { ...row, buyer: "sold" }, { ...row, asset: "USDT" }]);
      }
      return Response.json({ results: [] });
    },
  });
  const result = await load();
  assert.equal(result.markets[1].items[0].nanoAmount, "1000000001");
  assert.equal(result.markets[2].items.length, 1);
  assert.equal(result.markets[2].items[0].nanoAmount, "3000000000");
  assert.ok(!JSON.stringify(result).includes("test-credential"));
});

test("Portals partner key is sent only to the documented partner path", async () => {
  const load = createExternalMarkets({
    portalsToken: "test-partner",
    fetcher: async (url, options) => {
      if (!String(url).includes("portal-market")) {
        assert.notEqual(options.headers?.Authorization, "partners test-partner");
        return Response.json([]);
      }
      assert.equal(new URL(url).pathname, "/partners/nfts/search");
      assert.equal(options.headers.Authorization, "partners test-partner");
      return Response.json({ results: [fixture] });
    },
  });
  const result = await load();
  assert.equal(result.markets[0].items.length, 1);
  assert.ok(!JSON.stringify(result).includes("test-partner"));
});

test("shares concurrent requests and refreshes expired snapshots", async () => {
  let time = 0;
  let requests = 0;
  const load = createExternalMarkets({
    now: () => time,
    fetcher: async url => {
      requests += 1;
      return Response.json(String(url).includes("portal-market") ? { results: [] } : []);
    },
  });
  await Promise.all([load(), load(), load()]);
  assert.equal(requests, 2);
  await load();
  assert.equal(requests, 2);
  time = 30000;
  await load();
  assert.equal(requests, 4);
});

test("retains a short-lived labelled snapshot across an outage and drops it when too old", async () => {
  let time = 0;
  let fail = false;
  const load = createExternalMarkets({
    now: () => time,
    fetcher: async url => {
      if (!String(url).includes("portal-market")) return Response.json([]);
      return fail ? new Response("down", { status: 503 }) : Response.json({ results: [fixture, fixture] });
    },
  });
  const read = async () => (await load()).markets[0];
  assert.equal((await read()).items.length, 1);
  fail = true;
  time = 31000;
  const stale = await read();
  assert.equal(stale.status, "stale");
  assert.equal(stale.checkedAt, 0);
  assert.equal(stale.items.length, 1);
  time = 16 * 60 * 1000;
  assert.equal((await read()).status, "unavailable");
  assert.equal((await read()).items.length, 0);
});
