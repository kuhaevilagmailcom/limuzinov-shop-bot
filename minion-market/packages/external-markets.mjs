const TIMEOUT_MS = 4500;
const CACHE_MS = 30000;
const MAX_STALE_MS = 15 * 60 * 1000;
const MAX_RESPONSE = 2 * 1024 * 1024;

const portalsUrl = new URL("https://portal-market.com/api/nfts/search");
portalsUrl.search = new URLSearchParams({
  offset: "0", limit: "50", sort_by: "listed_at desc", status: "listed",
});

export const marketLinks = Object.freeze({
  portals: "https://t.me/portals_market_bot/market",
  mrkt: "https://t.me/mrkt",
  tonnel: "https://t.me/tonnel_network_bot",
});

function text(value) {
  return typeof value === "string" ? value.trim().slice(0, 120) : "";
}

function priceInNanoUnits(value, nano = false) {
  if (!["number", "string"].includes(typeof value)) return null;
  if (typeof value === "number" && (!Number.isFinite(value) ||
      (nano && !Number.isSafeInteger(value)))) return null;
  const match = String(value).match(/^(\d{1,15})(?:\.(\d{1,9}))?$/);
  if (!match || (nano && match[2])) return null;
  const amount = nano ? BigInt(match[1]) :
    BigInt(match[1]) * 1000000000n + BigInt((match[2] || "").padEnd(9, "0"));
  return amount > 0n ? String(amount) : null;
}

function gift(market, id, title, number, price, attributes, slug = "", listed = "", animated = false) {
  const itemId = String(id ?? "");
  const collection = text(title);
  const serial = Number(number);
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(itemId) || !collection || !price ||
      !Number.isSafeInteger(serial) || serial <= 0) return null;
  const safeSlug = /^[A-Za-z][A-Za-z0-9]*-\d{1,12}$/.test(slug) ? slug.toLowerCase() : "";
  const base = marketLinks[market];
  const date = typeof listed === "string" ? Date.parse(listed) : NaN;
  const href = market === "portals" ? `${base}?startapp=gift_${itemId}` :
    market === "tonnel" ? `${base}/gift?startapp=${itemId}` : base;
  return {
    market, itemId, collection, serial, nanoAmount: price,
    currency: market === "portals" ? "GRAM" : "TON", attributes, href,
    slug: safeSlug || null, listedAt: Number.isFinite(date) ? date : null,
    animated: Boolean(safeSlug && animated),
    image: safeSlug ? `https://nft.fragment.com/gift/${safeSlug}.large.jpg` : null,
  };
}

function portalsGift(row) {
  if (!row || row.status !== "listed" || row.bundle_id) return null;
  const attrs = Array.isArray(row.attributes) ? row.attributes : [];
  const attributes = Object.fromEntries(["model", "backdrop", "symbol"].map(
    type => [type, text(attrs.find(attr => attr?.type === type)?.value)],
  ));
  return gift("portals", row.id, row.name, row.external_collection_number,
    priceInNanoUnits(row.price), attributes, row.tg_id, row.listed_at, row.has_animation === true);
}

function mrktGift(row) {
  if (!row) return null;
  return gift("mrkt", row.id, row.collectionTitle || row.title || row.collectionName,
    row.number, priceInNanoUnits(row.salePrice, true), {
      model: text(row.modelTitle || row.modelName), backdrop: text(row.backdropName),
      symbol: text(row.symbolName),
    });
}

function tonnelGift(row) {
  if (!row || row.asset !== "TON" || row.buyer || ![undefined, null, "forsale"].includes(row.status)) return null;
  return gift("tonnel", row.gift_id, row.name, row.gift_num, priceInNanoUnits(row.price),
    { model: text(row.model), backdrop: text(row.backdrop), symbol: text(row.symbol) });
}

async function readJson(response) {
  if (!response.ok) {
    await response.body?.cancel();
    throw Error("Upstream refused request");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let result = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(result + decoder.decode());
      size += value.length;
      if (size > MAX_RESPONSE) throw Error("Upstream response too large");
      result += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export function createExternalMarkets({ portalsToken = "", mrktToken = "", fetcher = fetch, now = Date.now } = {}) {
  const request = (url, options = {}) => fetcher(url, {
    ...options, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS),
  }).then(readJson);
  const post = (url, body, headers = {}) => request(url, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const sources = [
    ["portals", async () => {
      if (!portalsToken) return (await request(portalsUrl)).results;
      const url = new URL(portalsUrl);
      url.pathname = "/partners/nfts/search";
      return (await request(url, { headers: { Authorization: `partners ${portalsToken}` } })).results;
    }, portalsGift],
    ["mrkt", mrktToken ? async () => (await post("https://api.tgmrkt.io/api/v1/gifts/saling", {
      count: 20, cursor: "", collectionNames: [], modelNames: [], backdropNames: [],
      symbolNames: [], minPrice: null, maxPrice: null, mintable: null, number: null,
      ordering: "None", lowToHigh: false, query: null,
    }, { Authorization: mrktToken })).gifts : null, mrktGift],
    ["tonnel", () => post("https://gifts2.tonnel.network/api/pageGifts", {
      page: 1, limit: 30, ref: 0, price_range: null, user_auth: "",
      sort: JSON.stringify({ message_post_time: -1, gift_id: -1 }),
      filter: JSON.stringify({ price: { $exists: true }, buyer: { $exists: false }, asset: "TON" }),
    }), tonnelGift],
  ];
  let cached;
  let inFlight;
  const recent = new Map();
  async function refresh() {
    const markets = await Promise.all(sources.map(async ([id, load, normalize]) => {
      const base = { id, href: marketLinks[id], items: [] };
      if (!load) return { ...base, status: "not_configured" };
      try {
        const rows = await load();
        if (!Array.isArray(rows)) throw Error("Invalid source schema");
        const normalized = rows.slice(0, 100).map(normalize).filter(Boolean);
        const items = [...new Map(normalized.map(item => [item.itemId, item])).values()];
        if (rows.length && !items.length) throw Error("No valid listings in upstream response");
        const snapshot = { ...base, status: "available", items, checkedAt: now() };
        recent.set(id, snapshot);
        return snapshot;
      } catch {
        const last = recent.get(id);
        if (last && now() - last.checkedAt <= MAX_STALE_MS)
          return { ...last, status: "stale" };
        recent.delete(id);
        return { ...base, status: "unavailable" };
      }
    }));
    cached = { markets, expiresAt: now() + CACHE_MS };
    return { markets };
  }
  return function getExternalMarkets() {
    if (cached && now() < cached.expiresAt) return Promise.resolve({ markets: cached.markets });
    inFlight ??= refresh().finally(() => { inFlight = null; });
    return inFlight;
  };
}
