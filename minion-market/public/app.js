const $ = (s) => document.querySelector(s),
  app = $("#app"),
  modal = $("#modal");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (v) => {
  if (v == null) return "—";
  let n = BigInt(v),
    s = n < 0n ? "-" : "";
  if (n < 0n) n = -n;
  return (
    s +
    n / 1000000000n +
    "." +
    String(n % 1000000000n)
      .padStart(9, "0")
      .replace(/0+$/, "")
      .padEnd(2, "0")
  );
};
const state = {
  page: "market",
  tab: "store",
  query: "",
  collection: "",
  model: "",
  backdrop: "",
  symbol: "",
  max: "",
  sort: "new",
  cart: new Map(),
  market: [],
  activity: [],
  orderbook: [],
  bundles: [],
  analytics: [],
  collectibles: [],
  giveaways: [],
  me: null,
  config: { demo: true },
  token: readSession(),
};
function readSession() {
  try { return sessionStorage.getItem("mm-session") || ""; } catch { return ""; }
}
function rememberSession(token) {
  state.token = token;
  try {
    if (token) sessionStorage.setItem("mm-session", token);
    else sessionStorage.removeItem("mm-session");
  } catch {}
}
const cur = () =>
  `${state.config.demo ? "TEST " : ""}${state.config.currency || "GRAM"}`;
let tonUI;
const icons = {
  market: '<path d="M3 9l2-5h14l2 5v12H3zM3 9h18M9 13v4m6-4v4"/>',
  activity: '<path d="M3 17l5-5 4 3 8-10M15 5h5v5"/>',
  inventory:
    '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M2 8h20M12 8C3 8 5 1 9 4l3 4c9 0 7-7 3-4z"/>',
  giveaways:
    '<path d="M4 10h16v11H4zM2 7h20v3H2zM12 7v14M12 7C5 7 6 2 9 3c2 1 3 4 3 4zm0 0c7 0 6-5 3-4-2 1-3 4-3 4z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0116 0v2"/>',
  cart: '<path d="M2 3h3l3 12h11l3-9H6M9 20h.01M19 20h.01"/>',
};
const icon = (n) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n] || ""}</svg>`;
const uiIcon = (name) =>
  ({
    plus: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg>',
    cart: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2 11h11l2-8H6M9 20h.01M18 20h.01"/></svg>',
    filter: '<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  })[name] || "";
const colors = {
  Mint: ["#87c9a2", "#326e59"],
  Indigo: ["#7790c4", "#414d88"],
  Rose: ["#e7a0b2", "#a04d69"],
  Violet: ["#b197dd", "#65478f"],
  Peach: ["#eeb78e", "#ac7455"],
  Slate: ["#92a5b5", "#4d647b"],
  Sky: ["#94c8e7", "#507da5"],
};
const artwork = {
  frog: '<ellipse cx="80" cy="106" rx="53" ry="37" fill="#56a94d"/><circle cx="46" cy="60" r="24" fill="#6cc358"/><circle cx="114" cy="60" r="24" fill="#6cc358"/><ellipse cx="80" cy="88" rx="56" ry="40" fill="#7bd361"/><ellipse cx="46" cy="61" rx="16" ry="18" fill="#fff9d5"/><ellipse cx="114" cy="61" rx="16" ry="18" fill="#fff9d5"/><circle cx="50" cy="63" r="8" fill="#23352a"/><circle cx="110" cy="63" r="8" fill="#23352a"/><path d="M46 91Q80 115 114 91" fill="none" stroke="#39672d" stroke-width="5" stroke-linecap="round"/><ellipse cx="80" cy="119" rx="31" ry="15" fill="#d6e7a2"/>',
  cap: '<path d="M20 91Q20 32 76 33q49 0 54 55l-7 15H31z" fill="#232841" stroke="#414c73" stroke-width="3"/><path d="M29 91Q98 75 148 105q8 14-27 18L31 109z" fill="#151c31"/><path d="M76 34v52" stroke="#4a5778" stroke-width="3"/><path d="M62 65l14-12 14 12-14 12z" fill="#e7bc64"/>',
  heart:
    '<path d="M80 136C66 122 20 92 20 61q0-28 29-29 20 0 31 21 11-21 31-21 29 0 29 29 0 31-60 75z" fill="#e9a3a0" stroke="#ffdcab" stroke-width="8"/><path d="M80 56v68" stroke="#ad6865" stroke-width="3"/><circle cx="80" cy="92" r="13" fill="#fce6b7"/><path d="M77 90h6v14h-6z" fill="#885a44"/>',
  crystal:
    '<path d="M80 11L132 51 114 115 80 150 38 116 22 51z" fill="#b3b5ff" stroke="#e3d9ff" stroke-width="3"/><path d="M80 11L55 61 80 150 106 61z" fill="#7762c9"/><path d="M22 51l33 10 25-50-58 40m110 0-26 10-26-50z" fill="#e0d7ff"/><path d="M55 61l25 89-42-34z" fill="#9b83e2"/><path d="M106 61l8 54-34 35z" fill="#5f50a9"/>',
  bunny:
    '<ellipse cx="53" cy="42" rx="18" ry="36" transform="rotate(-12 53 42)" fill="#f5ebdc"/><ellipse cx="107" cy="42" rx="18" ry="36" transform="rotate(12 107 42)" fill="#f5ebdc"/><ellipse cx="53" cy="42" rx="9" ry="26" fill="#f3b6bd"/><ellipse cx="107" cy="42" rx="9" ry="26" fill="#f3b6bd"/><ellipse cx="80" cy="114" rx="49" ry="36" fill="#f1e5d4"/><ellipse cx="80" cy="88" rx="52" ry="42" fill="#fff6e8"/><circle cx="61" cy="86" r="6" fill="#473838"/><circle cx="99" cy="86" r="6" fill="#473838"/><path d="M74 98q6-8 12 0l-6 6z" fill="#dd929a"/><ellipse cx="48" cy="127" rx="19" ry="12" fill="#fff8ef"/><ellipse cx="112" cy="127" rx="19" ry="12" fill="#fff8ef"/>',
  watch:
    '<rect x="59" y="3" width="42" height="154" rx="12" fill="#aab3b9"/><path d="M60 18h40m-40 15h40m-40 94h40m-40 15h40" stroke="#65727c" stroke-width="3"/><circle cx="80" cy="80" r="43" fill="#c7cdd3" stroke="#eff2f5" stroke-width="4"/><circle cx="80" cy="80" r="34" fill="#202e43"/><path d="M80 55v25l19 10" stroke="#e7dcb0" stroke-width="4" stroke-linecap="round"/><circle cx="80" cy="80" r="4" fill="#fff"/>',
  flower:
    '<g fill="#f5b5c8" stroke="#ffd9e4" stroke-width="2"><ellipse cx="80" cy="43" rx="25" ry="36"/><ellipse cx="116" cy="69" rx="25" ry="36" transform="rotate(72 116 69)"/><ellipse cx="103" cy="111" rx="25" ry="36" transform="rotate(144 103 111)"/><ellipse cx="57" cy="111" rx="25" ry="36" transform="rotate(-144 57 111)"/><ellipse cx="44" cy="69" rx="25" ry="36" transform="rotate(-72 44 69)"/></g><circle cx="80" cy="80" r="21" fill="#f7d27c"/><circle cx="80" cy="80" r="10" fill="#d69a42"/>',
  peach:
    '<path d="M80 41q-34-22-53 14-26 54 53 91 79-37 53-91-19-36-53-14z" fill="#f4a276" stroke="#ffd0a1" stroke-width="4"/><path d="M80 43q-9 50 0 96" fill="none" stroke="#dc745c" stroke-width="3"/><path d="M80 43Q78 9 114 12q0 26-34 31M80 43Q46 10 30 32q23 23 50 11" fill="#78b765"/>',
  candy:
    '<path d="M25 65L5 39v82l20-26m110-30 20-26v82l-20-26" fill="#fac785"/><circle cx="80" cy="80" r="59" fill="#f4a2d3" stroke="#ffe2e7" stroke-width="4"/><path d="M80 80c-40-40 48-61 46-4-2 55-90 49-95 0-4-44 44-65 78-39" fill="none" stroke="#fff4d5" stroke-width="12" stroke-linecap="round"/>',
};
function art(g, buttons = true) {
  const [a, b] = colors[g.backdrop] || colors.Slate;
  const heart = state.me?.favorites.includes(g.id)
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3 16 3 9a5 5 0 019-3 5 5 0 019 3c0 7-9 12-9 12z" fill="currentColor"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S3 16 3 9a5 5 0 019-3 5 5 0 019 3c0 7-9 12-9 12z"/></svg>';
  return `<div class="art" style="--c1:${a};--c2:${b}" ${buttons ? `data-action="detail" data-id="${esc(g.id)}"` : ""}><span class="serial">#${esc(g.number)}</span>${buttons ? `<button class="favorite ${state.me?.favorites.includes(g.id) ? "on" : ""}" data-action="favorite" data-id="${esc(g.id)}" aria-label="Избранное">${heart}</button>` : ""}<svg viewBox="0 0 160 160" aria-hidden="true">${artwork[g.art] || ""}</svg></div>`;
}
async function api(path, options = {}) {
  const res = await fetch("/api/v1/" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + state.token,
      ...options.headers,
    },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const error = Error(data?.error || "Сервис временно недоступен");
    error.status = res.status;
    throw error;
  }
  return data;
}
async function reload() {
  const resources = ["market", "activity", "orderbook", "bundles", "analytics"];
  const results = await Promise.allSettled(resources.map(name => api(name)));
  results.forEach((result, index) => {
    if (result.status === "fulfilled") state[resources[index]] = result.value;
  });
  if (state.token) {
    try {
      state.me = await api("state");
      state.accountError = "";
    } catch (e) {
      if (e.status === 401) {
        rememberSession("");
        state.me = null;
        state.accountError = "";
      } else if (!state.me) {
        state.accountError = e.message;
      }
    }
    if (state.token) {
      const accountResources = ["collectibles", "giveaways"];
      const accountResults = await Promise.allSettled(accountResources.map(name => api(name)));
      accountResults.forEach((result, index) => {
        if (result.status === "fulfilled") state[accountResources[index]] = result.value.items || [];
      });
    }
  }
}
let timer;
function toast(s) {
  $("#toast").textContent = s;
  $("#toast").style.display = "block";
  clearTimeout(timer);
  timer = setTimeout(() => ($("#toast").style.display = "none"), 3600);
}
function show(title, content) {
  modal.innerHTML = `<div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="Закрыть"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${content}`;
  if (!modal.open) modal.showModal();
}
const btn = (name, action, id = "", cls = "") =>
  `<button class="${cls}" data-action="${action}" data-id="${esc(id)}">${name}</button>`;
function giftCard(g, mine = false) {
  return `<article class="gift">${art(g)}<div class="info"><div class="name">${esc(g.collection)}</div><div class="muted">${esc(g.model)}</div><div class="price">${g.price ? fmt(g.price) : g.best_offer ? fmt(g.best_offer) : "—"} <small>${cur()}</small></div><div class="cardbuttons">${mine && g.bundle ? '<span class="muted">В составе набора</span>' : mine ? btn(g.listing ? "Изменить" : "Продать", "sell", g.id, "accent") + (g.listing ? btn("Снять", "delist", g.id) : btn("•••", "detail", g.id)) : btn("Купить", "buy", g.id, "accent") + btn(uiIcon(state.cart.has(g.id) ? "check" : "plus"), "cart-add", g.id, "icon-button")}</div></div></article>`;
}
function collectibleCard(g) {
  const media = g.modelMediaUrl
    ? `<img src="${esc(g.modelMediaUrl)}" alt="${esc(g.collection)} #${esc(g.number)}" loading="lazy" onerror="this.remove();this.parentElement.classList.add('media-error')">`
    : "";
  return `<article class="gift real-gift"><div class="real-gift-art">${media}<span class="serial">#${esc(g.number)}</span><span class="verified-source">Telegram</span></div><div class="info"><div class="name">${esc(g.collection)}</div><div class="muted">${esc(g.model || "Модель не указана")}</div><div class="traits"><span>${esc(g.backdrop || "—")}</span><span>${esc(g.symbol || "—")}</span></div><a class="gift-link" href="https://t.me/nft/${encodeURIComponent(g.slug)}" target="_blank" rel="noopener noreferrer">Открыть в Telegram</a></div></article>`;
}
const empty = (title, sub = "") =>
  `<div class="empty"><img src="/logo.svg" alt=""><strong>${title}</strong>${sub}</div>`;
function grouped() {
  const m = new Map();
  for (const g of state.market) {
    let c = m.get(g.collection);
    if (!c) m.set(g.collection, { g, floor: BigInt(g.price), count: 1 });
    else {
      c.count++;
      if (BigInt(g.price) < c.floor) c.floor = BigInt(g.price);
    }
  }
  return [...m.values()];
}
function marketContent() {
  let all = state.market.filter(
    (g) =>
      (!state.collection || g.collection === state.collection) &&
      (!state.model || g.model === state.model) &&
      (!state.backdrop || g.backdrop === state.backdrop) &&
      (!state.symbol || g.symbol === state.symbol) &&
      (!state.max || Number(fmt(g.price)) <= Number(state.max)) &&
      (!state.query ||
        `${g.collection} ${g.number} ${g.model}`
          .toLowerCase()
          .includes(state.query.toLowerCase())),
  );
  if (state.sort === "low")
    all.sort((a, b) => (BigInt(a.price) < BigInt(b.price) ? -1 : 1));
  if (state.sort === "high")
    all.sort((a, b) => (BigInt(a.price) > BigInt(b.price) ? -1 : 1));
  const groups = grouped();
  let content =
    state.tab === "collections"
      ? `<div class="sectionhead"><b>Проверенные метаданные Telegram</b><span class="muted">${state.collectibles.length}</span></div><div class="grid">${state.collectibles.map(collectibleCard).join("")}</div>${state.collectibles.length ? "" : empty("Каталог пока пуст", "Администратор может безопасно импортировать публичный slug. Импорт не подтверждает владение.")}<div class="panel">${groups.map((c) => `<div class="row"><div><b>${esc(c.g.collection)}</b><div class="muted">${c.count} в продаже</div></div>${btn(fmt(c.floor) + " " + cur(), "collection", c.g.collection)}${btn("Статистика", "collection-stats", c.g.collection)}</div>`).join("")}</div>`
      : state.tab === "offers"
        ? bookContent() + offersContent()
        : state.tab === "bundles"
          ? bundleContent()
          : `<div class="search"><input id="search" placeholder="Поиск подарков или номера" value="${esc(state.query)}">${btn(uiIcon("filter") + "Фильтры", "filters")}</div><div class="filters">${btn(state.collection || "Коллекция", "filters", "", "chip " + (state.collection ? "active" : ""))}${btn(state.model || "Модель", "filters", "", "chip " + (state.model ? "active" : ""))}${btn(state.backdrop || "Фон", "filters", "", "chip " + (state.backdrop ? "active" : ""))}${btn(state.symbol || "Символ", "filters", "", "chip " + (state.symbol ? "active" : ""))}${btn("Цена", "filters", "", "chip " + (state.max ? "active" : ""))}</div><div class="sectionhead"><b>Коллекции</b>${btn("Все", "tab", "collections")}</div><div class="collections">${groups.map((c) => `<button class="collection" data-action="collection" data-id="${esc(c.g.collection)}"><img class="collection-mark" src="/logo.svg" alt=""><span>${esc(c.g.collection)}<small>${fmt(c.floor)} ${cur()}</small></span></button>`).join("")}</div><div class="sectionhead"><b id="count">${all.length} подарков</b><select id="sort"><option value="new">Недавно добавлены</option><option value="low" ${state.sort === "low" ? "selected" : ""}>Сначала дешёвые</option><option value="high" ${state.sort === "high" ? "selected" : ""}>Сначала дорогие</option></select></div><div class="grid" id="gift-grid">${all.map((g) => giftCard(g)).join("")}</div>${all.length ? "" : empty("Ничего не найдено", "Измените фильтры или дождитесь новых объявлений")}`;
  return `<div class="hero"><div><h1>Маркет</h1><div class="muted">Найди свой следующий подарок</div></div>${btn("Sweep", "sweep")}</div><div class="tabs">${[
    ["store", "Маркет"],
    ["collections", "Коллекции"],
    ["offers", "Офферы"],
    ["bundles", "Наборы"],
  ]
    .map(([id, n]) => btn(n, "tab", id, state.tab === id ? "active" : ""))
    .join("")}</div>${content}`;
}
function bookContent() {
  const own = new Set((state.me?.collectionOffers || []).map((o) => o.id));
  return `<div class="panel"><div class="row"><h3>Заявки на коллекции</h3>${btn("+ Заявка", "book-new", "", "accent")}</div>${state.orderbook.map((o) => `<div class="row"><div><b>${esc(o.collection)}</b><div class="muted">${esc([o.model, o.backdrop, o.symbol].filter(Boolean).join(" · ") || "Любые атрибуты")} · осталось ${esc(o.remaining)}</div><b>${fmt(o.price)} ${cur()}</b></div>${own.has(o.id) ? btn("Отменить", "book-cancel", o.id) : btn("Продать", "book-fill", o.id)}</div>`).join("") || empty("Нет заявок на коллекции")}</div>`;
}
function bundleContent() {
  return `<div class="panel"><div class="row"><h3>Наборы подарков</h3>${btn("+ Создать", "bundle-new", "", "accent")}</div></div><div class="grid">${state.bundles
    .map(
      (b) =>
        `<article class="gift"><div class="bundle-art">${b.gifts
          .slice(0, 4)
          .map((g) => art(g, false))
          .join(
            "",
          )}</div><div class="info"><b>Набор · ${b.gifts.length} подарков</b><div class="muted">${esc(b.gifts.map((g) => g.collection).join(", "))}</div><div class="price">${fmt(b.price)} ${cur()}</div>${state.me?.ownBundles.includes(b.id) ? btn("Расформировать", "bundle-cancel", b.id) : btn("Купить набор", "bundle-detail", b.id, "accent")}</div></article>`,
    )
    .join(
      "",
    )}</div>${state.bundles.length ? "" : empty("Нет активных наборов")}`;
}
function matching(o) {
  return (state.me?.inventory || []).filter(
    (g) =>
      !g.bundle &&
      g.collection === o.collection &&
      ["model", "backdrop", "symbol"].every((k) => !o[k] || g[k] === o[k]),
  );
}
function quickSell(g) {
  if (!g || g.bundle) throw Error("Подарок недоступен");
  const own = new Set((state.me?.collectionOffers || []).map((o) => o.id));
  const o = state.orderbook.find(
    (o) => !own.has(o.id) && matching(o).some((x) => x.id === g.id),
  );
  quotedBook = o;
  const direct = (state.me?.offers || [])
    .filter(
      (x) =>
        x.gift === g.id &&
        x.status === "active" &&
        x.buyer !== state.me.user.id &&
        Number(x.expires) > Date.now(),
    )
    .sort((a, b) => (BigInt(a.price) > BigInt(b.price) ? -1 : 1))[0];
  if (direct && (!o || BigInt(direct.price) >= BigInt(o.price))) {
    show(
      "Quick Sell",
      `<div class="detail"><b>${esc(g.collection)} #${esc(g.number)}</b><div class="metric">${fmt(direct.price)} ${cur()}</div><p>К получению: ${fmt(BigInt(direct.price) - (BigInt(direct.price) * 2n) / 100n)} ${cur()}</p>${btn("Подтвердить продажу", "accept", direct.id, "accent")}</div>`,
    );
    return;
  }
  if (!o) {
    show("Quick Sell", empty("Нет обеспеченного спроса"));
    return;
  }
  show(
    "Quick Sell",
    `<div class="detail"><b>${esc(g.collection)} #${esc(g.number)}</b><div class="metric">${fmt(o.price)} ${cur()}</div><p>К получению: ${fmt(BigInt(o.price) - (BigInt(o.price) * 2n) / 100n)} ${cur()}</p><input id="book-gift" type="hidden" value="${esc(g.id)}">${btn("Подтвердить продажу", "book-confirm", o.id, "accent")}</div>`,
  );
}
let quotedBundle = null,
  quotedBook = null;
function offersContent() {
  return `<div class="panel"><h3>Мои предложения</h3>${(state.me?.offers || []).map((o) => `<div class="row"><div><b>${esc(o.collection)} #${esc(o.number)}</b><div class="muted">${esc(o.status)} · ${fmt(o.price)} ${cur()}</div></div>${o.status === "active" ? (o.buyer === state.me.user.id ? btn("Отменить", "cancel", o.id) : btn("Принять", "accept", o.id, "accent")) : ""}</div>`).join("") || empty("Нет предложений", "Создайте оффер на понравившийся подарок")}</div>`;
}
function page() {
  if (!state.config.demo && state.page === "inventory") return liveInventory();
  if (state.page === "market") return marketContent();
  if (state.page === "activity")
    return `<div class="hero"><div><h1>Активность</h1><div class="muted">Последние операции маркета</div></div>${btn("Обновить", "refresh")}</div><div class="panel">${state.activity.map((a) => `<div class="row"><div><b>${esc(a.collection)} #${esc(a.number)}</b><div class="muted">${{ listed: "Выставлен", sold: "Продан", price_changed: "Цена изменена", delisted: "Снят" }[a.type] || esc(a.type)} · ${new Date(Number(a.created)).toLocaleString("ru")}</div></div><b>${fmt(a.price)} ${cur()}</b></div>`).join("") || empty("Нет операций")}</div>`;
  if (state.page === "inventory")
    return `<div class="hero"><div><h1>Мои подарки</h1><div class="muted">${state.me?.inventory.length || 0} в инвентаре</div></div><div>${btn("Обмены", "swaps")}${btn("Набор", "bundle-new")}${btn("+ Добавить", "deposit-gift", "", "accent")}</div></div><div class="panel"><span class="muted">Доступный баланс</span><div class="metric">${fmt(state.me?.balance.available || "0")} ${cur()}</div></div><div class="grid">${(state.me?.inventory || []).map((g) => giftCard(g, true)).join("")}</div>${state.me?.inventory.length ? "" : empty("Здесь появятся твои подарки")}${offersContent()}`;
  if (state.page === "giveaways")
    return `<div class="hero"><div><h1>Розыгрыши</h1><div class="muted">Только бесплатное участие</div></div>${btn("Создать", "giveaway-new", "", "accent")}</div><div class="giveaway-list">${state.giveaways
      .map(
        (g) =>
          `<article class="panel giveaway"><div class="giveaway-prize">${art({ ...g, id: g.gift }, false)}</div><div><div class="tag">БЕСПЛАТНО</div><h3>${esc(g.title)}</h3><div class="muted">${esc(g.collection)} #${esc(g.number)} · ${esc(g.participants)} участников</div><p class="muted">До ${new Date(Number(g.ends)).toLocaleString("ru")}</p>${g.status !== "active" ? `<b>Завершён${g.winner ? ` · победитель ${esc(g.winner)}` : ""}</b>` : g.organizer === state.me?.user.id ? (Number(g.ends) <= Date.now() ? btn("Определить победителя", "giveaway-settle", g.id, "accent") : '<span class="muted">Приз заблокирован</span>') : g.joined ? '<span class="positive">Вы участвуете</span>' : btn("Участвовать", "giveaway-join", g.id, "accent")}</div></article>`,
      )
      .join(
        "",
      )}</div>${state.giveaways.length ? "" : empty("Активных розыгрышей нет", "Создать бесплатный розыгрыш можно только из незанятого подарка в своём инвентаре.")}`;
  return `<div class="hero"><div><h1>Профиль</h1><div class="muted">${esc(state.me?.user.name || "Гость")}</div></div></div><div class="panel"><div class="muted">Торговый баланс</div><div class="metric">${fmt(state.me?.balance.available || "0")} ${cur()}</div><p class="muted">В резерве: ${fmt(state.me?.balance.reserved || "0")} ${cur()}</p>${btn("Управление балансом", "wallet", "", "accent")}</div><div class="panel">${state.config.demo ? `<div class="row"><b>Тестовый аккаунт</b>${btn("Сменить", "demo-switch")}</div>` : ""}<div class="row"><b>TON Connect</b>${btn("Кошелёк", "connect")}</div><div class="row"><b>Избранное</b>${btn("Открыть", "favorites")}</div><div class="row"><b>Поддержка</b>${btn("Написать", "support")}</div><div class="row"><b>Админ-панель</b><a href="/admin">Открыть →</a></div></div><div class="panel"><h3>Уведомления</h3>${(state.me?.notifications || []).map((n) => `<div class="row">${esc(n.message)}</div>`).join("") || '<div class="muted">Нет уведомлений</div>'}</div>`;
}
function liveInventory() {
  const recent = state.businessGifts?.previous || [];
  const gifts = state.businessGifts?.items || [];
  const account = state.me ? `<p class="muted">${esc(state.me.user.name)}</p>` : "";
  let content;
  if (!state.me && state.accountError) {
    content = empty("Не удалось загрузить профиль", esc(state.accountError));
  } else if (!state.me) {
    content = empty("Откройте Mini App через Telegram", "В личном чате с ботом отправьте /market, затем откройте «Мои подарки».");
  } else if (!state.businessGifts) {
    content = empty(state.businessGiftError ? "Инвентарь недоступен" : "Загрузка подарков…",
      state.businessGiftError ? esc(state.businessGiftError) : "");
  } else if (!gifts.length) {
    content = empty("В Telegram Business пока нет коллекционных подарков");
  } else {
    content = `<div class="grid">${gifts.map(gift => `<article class="gift live-item">
      <img src="https://nft.fragment.com/gift/${encodeURIComponent(gift.slug.toLowerCase())}.large.jpg" alt="" loading="lazy">
      <div class="info"><div class="name">${esc(gift.collection)} #${esc(gift.number)}</div>
      <a href="https://t.me/nft/${encodeURIComponent(gift.slug)}" target="_blank" rel="noopener noreferrer">Открыть подарок</a></div></article>`).join("")}</div>`;
  }
  return `<section class="account-hero"><div><h1>Мои подарки</h1>${account}</div>${state.me || state.accountError ? btn("Обновить", "business-refresh") : ""}</section>
  ${content}
  ${gifts.some(gift => gift.transferStars !== null) ? `<div class="account-actions">${btn("Передать подарок", "telegram-gifts", "", "accent")}</div>` : ""}
  ${recent.length ? `<div class="panel"><h2>Последние передачи</h2>${recent.map(item =>
    `<div class="row"><span>${esc(item.slug)} · ID ${esc(item.recipient)}</span><span>${telegramTransferStatus(item.status)}</span></div>`).join("")}</div>` : ""}`;
}
async function refreshBusinessGifts() {
  if (state.config.demo || !state.me || state.page !== "inventory") return;
  try {
    state.businessGifts = await api("telegram-gifts/inventory");
    state.businessGiftError = "";
  } catch (error) {
    state.businessGifts = null;
    state.businessGiftError = error.message;
  }
}
function render() {
  if (location.pathname === "/admin") return renderAdmin();
  app.innerHTML = `<div class="shell"><header class="top"><div class="brand"><img src="/logo.svg" alt=""><div>MINION<small>MARKET</small></div></div><div class="actions">${btn(fmt(state.me?.balance.available || "0") + " " + cur() + " " + uiIcon("plus"), "wallet", "", "balance")}${btn(uiIcon("cart") + `<span>${state.cart.size}</span>`, "cart", "", "balance cart-button")}</div></header><div class="banner"><span><b class="tag">${state.config.demo ? "DEMO" : "RESTRICTED"}</b> · ${state.config.demo ? "Тестовые подарки и средства. Не реальные NFT." : "Реальные операции отключены."}</span></div>${page()}</div><nav class="nav">${[
    ["market", "Маркет"],
    ["activity", "Активность"],
    ["inventory", "Подарки"],
    ["giveaways", "Розыгрыши"],
    ["profile", "Профиль"],
  ]
    .map(
      ([n, label]) =>
        `<button data-action="nav" data-id="${n}" class="${state.page === n ? "active" : ""}">${icon(n)}${label}</button>`,
    )
    .join("")}</nav>`;
  if (!state.config.demo) {
    app.classList.add("account-view");
    const banner = app.querySelector(".banner");
    banner.hidden = true;
    const top = app.querySelector(".top");
    top.querySelector(".brand").innerHTML = '<a class="account-brand" href="/markets"><img src="/logo.svg" alt=""> <span>Minion <strong>Market</strong></span></a>';
    top.querySelector(".actions").innerHTML = '<a class="account-market" href="/markets">К лотам</a>';
    const nav = app.querySelector(".nav");
    const actionIcon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="/market-icons.svg#${name}"/></svg>`;
    nav.querySelector('[data-id="market"]').outerHTML = '<a class="account-nav-link" href="/markets">' + actionIcon("market") + 'Маркет</a>';
    const accountIcons = { activity: "activity", inventory: "gifts", giveaways: "sparkle", profile: "profile" };
    for (const [page, name] of Object.entries(accountIcons)) {
      const control = nav.querySelector(`[data-id="${page}"]`);
      control.querySelector("svg").outerHTML = actionIcon(name);
      if (state.page === page) control.setAttribute("aria-current", "page");
    }
  }
  $("#search")?.addEventListener("input", (e) => {
    state.query = e.target.value;
    const pos = e.target.selectionStart;
    render();
    $("#search")?.focus();
    $("#search")?.setSelectionRange(pos, pos);
  });
  $("#sort")?.addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });
}
async function renderAdmin() {
  try {
    const a = await api("admin");
    app.innerHTML = `<div class="shell"><header class="top"><div class="brand"><img src="/logo.svg"> MINION ADMIN</div><a href="/">Маркет →</a></header><div class="banner">${state.config.demo ? "DEMO · тестовые данные" : "RESTRICTED"} · Только просмотр</div><div class="hero"><h1>Обзор</h1>${btn("Обновить", "refresh")}</div><div class="admin-grid">${[
      ["Пользователи", a.users.length],
      ["Подарки", a.gifts.length],
      ["Листинги", a.listings.length],
      ["Проводки", a.ledger.length],
      ["Тикеты", a.tickets.length],
      [
        "Доход",
        fmt(a.accounts.find((x) => x.id === "revenue")?.balance || 0) +
          " " +
          cur(),
      ],
    ]
      .map(
        ([k, v]) =>
          `<div class="panel"><div class="muted">${k}</div><div class="metric">${v}</div></div>`,
      )
      .join(
        "",
      )}</div><div class="panel"><div class="row"><h3>Диагностика интеграций</h3>${btn("Проверить", "admin-check")}${!state.config.demo ? btn("Импорт slug", "catalog-import") : ""}</div>${Object.entries(
      a.health || {},
    )
      .map(
        ([k, v]) =>
          `<div class="row"><span>${esc(k)}</span><b>${esc(k === "ledger" ? (v.ok ? "OK" : "ERROR") : v.status)}</b></div>${v.reason ? `<p class="muted">${esc(v.reason)}</p>` : ""}`,
      )
      .join(
        "",
      )}<p class="muted">Обнаружено обычных подарков: ${a.catalog?.length || 0}. Снимок custody: ${a.custody?.length || 0}. Проверка не зачисляет активы.</p></div><div class="panel"><h3>Ledger</h3><div class="tablewrap"><table><thead><tr><th>Тип</th><th>Откуда</th><th>Куда</th><th>Сумма</th></tr></thead><tbody>${a.ledger.map((r) => `<tr><td>${esc(r.kind)}</td><td>${esc(r.src)}</td><td>${esc(r.dst)}</td><td>${fmt(r.amount)}</td></tr>`).join("")}</tbody></table></div></div><div class="panel"><h3>Поддержка</h3>${a.tickets.map((t) => `<div class="row"><span>${esc(t.message)}</span><small>${esc(t.status)}</small></div>`).join("") || "Нет тикетов"}</div></div>`;
  } catch (e) {
    app.innerHTML =
      empty("Нет доступа", esc(e.message)) +
      '<a href="/">Вернуться в маркет</a>';
  }
}
const findGift = (id) =>
  state.market.find((g) => g.id === id) ||
  state.me?.inventory?.find((g) => g.id === id);
async function mutate(a, b) {
  const out = await api("action/" + a, {
    method: "POST",
    headers: {
      "Idempotency-Key":
        crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join(""),
    },
    body: JSON.stringify(b),
  });
  await reload();
  render();
  return out;
}
function detail(g) {
  if (!g) return;
  const mine = state.me?.inventory.some((x) => x.id === g.id);
  show(
    g.collection,
    `<div class="detail">${art(g, false)}<div class="metric">${fmt(g.price)} ${cur()}</div><div class="panel"><div class="row"><span>Модель</span><b>${esc(g.model)}</b></div><div class="row"><span>Фон</span><b>${esc(g.backdrop)}</b></div><div class="row"><span>Символ</span><b>${esc(g.symbol)}</b></div><div class="row"><span>Floor коллекции</span><b>${fmt(g.floor)} ${cur()}</b></div></div>${mine && g.bundle ? '<p class="muted">Подарок заблокирован в наборе.</p>' : mine ? btn("Quick Sell", "quick-sell", g.id) + btn("Выставить / изменить цену", "sell", g.id, "accent") + btn("Передать в тестовом маркете", "send", g.id) : btn("Купить", "buy", g.id, "accent") + btn("Сделать оффер", "offer", g.id)}</div>`,
  );
}
let purchaseQuote;
async function confirmBuy(g) {
  if (!g?.listing) throw Error("Объявление недоступно");
  purchaseQuote = await api("quote", {
    method: "POST",
    body: JSON.stringify({ id: g.listing, version: g.version }),
  });
  show(
    "Подтверждение покупки",
    `<div class="detail">${art(g, false)}<b>${esc(g.collection)} #${esc(g.number)}</b><div class="row"><span>Итого</span><b>${fmt(purchaseQuote.total)} ${cur()}</b></div><div class="row"><span>Комиссия продавца</span><b>${fmt(purchaseQuote.fee)} ${cur()}</b></div><div class="row"><span>Баланс</span><b>${fmt(state.me?.balance.available || 0)} ${cur()}</b></div><p class="muted">Котировка действует 2 минуты. Изменение цены требует нового подтверждения.</p>${btn("Подтвердить покупку", "buy-confirm", g.id, "accent")}</div>`,
  );
}
function cart() {
  const items = [...state.cart.values()];
  show(
    "Корзина",
    `<div class="detail">${items.map((g) => `<div class="row"><div><b>${esc(g.collection)}</b><div class="muted">${fmt(g.price)} ${cur()}</div></div>${btn("Убрать", "cart-remove", g.id)}</div>`).join("") || empty("Корзина пуста")}<div class="row"><b>Итого</b><b>${fmt(items.reduce((s, g) => s + BigInt(g.price), 0n))} ${cur()}</b></div>${items.length ? btn("Купить все", "cart-buy", "", "accent") + btn("Купить только доступные", "cart-partial") : ""}</div>`,
  );
}
function inputSheet(title, label, action, id, value = "") {
  show(
    title,
    `<div class="detail"><label>${label}<input id="value" value="${esc(value)}" placeholder="0.00" inputmode="decimal"></label>${btn("Подтвердить", action, id, "accent")}</div>`,
  );
}
let proofListener;
async function connect() {
  show(
    "TON-кошелёк",
    `<div class="detail"><div class="muted">Подтверждение владения кошельком в testnet. Средства не списываются.</div><div id="ton-proof-status" role="status">Проверка настроек…</div><div id="ton-root"></div>${btn("Отключить кошелёк", "disconnect")}</div>`,
  );
  const status = (t) => {
    const el = $("#ton-proof-status");
    if (el) el.textContent = t;
  };
  try {
    if (location.protocol !== "https:")
      throw Error("Для TON Proof настройте публичный HTTPS-домен.");
    const connection = await api("wallet/connection");
    if (!connection.enabled)
      throw Error("TON Proof отключён сервером. Требуется restricted/testnet.");
    if (!window.TON_CONNECT_UI)
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src =
          "https://unpkg.com/@tonconnect/ui@2.0.9/dist/tonconnect-ui.min.js";
        script.onload = resolve;
        script.onerror = () =>
          reject(Error("SDK не загрузился. Проверьте интернет."));
        document.head.append(script);
      });
    if (!tonUI)
      tonUI = new window.TON_CONNECT_UI.TonConnectUI({
        manifestUrl: location.origin + "/tonconnect-manifest.json",
      });
    if (proofListener) proofListener();
    if (connection.connection && tonUI.connected) {
      status(
        `Кошелёк подтверждён · testnet · ${connection.connection.address.slice(0, 8)}…${connection.connection.address.slice(-6)}`,
      );
      tonUI.buttonRootId = "ton-root";
      return;
    }
    const challenge = await api("wallet/proof/challenge", {
      method: "POST",
      body: "{}",
    });
    tonUI.setConnectRequestParameters({
      state: "ready",
      value: { tonProof: challenge.payload },
    });
    proofListener = tonUI.onStatusChange(async (wallet) => {
      if (!wallet) return;
      const item = wallet.connectItems?.tonProof;
      if (!item?.proof) {
        status("Кошелёк не предоставил TON Proof.");
        return;
      }
      try {
        const verified = await api("wallet/proof/verify", {
          method: "POST",
          body: JSON.stringify({
            address: wallet.account.address,
            network: wallet.account.chain,
            public_key: wallet.account.publicKey,
            proof: {
              ...item.proof,
              state_init: wallet.account.walletStateInit,
            },
          }),
        });
        status("Подпись проверена сервером: " + verified.address);
        toast("Кошелёк подтверждён");
      } catch (e) {
        status(e.message);
        toast(e.message);
      }
    });
    status("Ожидание подписи в кошельке…");
    tonUI.buttonRootId = "ton-root";
    await tonUI.openModal();
  } catch (e) {
    status(e.message);
    toast(e.message);
  }
}
let busy = false;
function telegramTransferStatus(status) {
  return {
    sent: "Telegram подтвердил передачу",
    sending: "Передача выполняется",
    rejected: "Telegram отклонил передачу",
    unknown: "Telegram не подтвердил результат. Проверьте историю подарков перед повторными действиями.",
  }[status] || "Статус недоступен";
}
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  e.stopPropagation();
  const a = el.dataset.action,
    id = el.dataset.id,
    g = findGift(id);
  if (busy) return;
  try {
    switch (a) {
      case "giveaway-new": {
        const gifts = (state.me?.inventory || []).filter(
          (item) => !item.listing && !item.bundle && !item.best_offer,
        );
        show(
          "Новый розыгрыш",
          `<div class="detail"><label>Приз<select id="giveaway-gift">${gifts.map((item) => `<option value="${esc(item.id)}">${esc(item.collection)} #${esc(item.number)}</option>`).join("")}</select></label><label>Название<input id="giveaway-title" maxlength="100" placeholder="Бесплатный розыгрыш"></label><label>Срок<select id="giveaway-hours"><option value="1">1 час</option><option value="6">6 часов</option><option value="24" selected>24 часа</option><option value="72">3 дня</option><option value="168">7 дней</option></select></label><p class="muted">После создания приз блокируется. Изменить его или выбрать победителя вручную нельзя.</p>${gifts.length ? btn("Создать и заблокировать приз", "giveaway-create", "", "accent") : empty("Нет доступного подарка")}</div>`,
        );
        break;
      }
      case "giveaway-create":
        busy = true;
        await api("giveaways", {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
          body: JSON.stringify({
            gift: $("#giveaway-gift").value,
            title: $("#giveaway-title").value,
            hours: Number($("#giveaway-hours").value),
          }),
        });
        modal.close();
        await reload();
        render();
        toast("Розыгрыш создан, приз заблокирован");
        break;
      case "giveaway-join":
      case "giveaway-settle":
        busy = true;
        await api(
          `giveaways/${id}/${a === "giveaway-join" ? "join" : "settle"}`,
          {
            method: "POST",
            body: "{}",
          },
        );
        await reload();
        render();
        toast(a === "giveaway-join" ? "Вы участвуете" : "Победитель определён");
        break;
      case "catalog-import":
        inputSheet(
          "Метаданные Telegram",
          "Slug, например PlushPepe-123",
          "catalog-confirm",
          "",
        );
        break;
      case "catalog-confirm": {
        const item = await api("admin/collectibles", {
          method: "POST",
          body: JSON.stringify({ slug: $("#value").value.trim() }),
        });
        show(
          "Метаданные сохранены",
          `<div class="detail"><b>${esc(item.collection)} #${esc(item.number)}</b><p>${esc(item.model)} · ${esc(item.backdrop)} · ${esc(item.symbol)}</p><p class="muted">Не является объявлением или активом MINION MARKET.</p></div>`,
        );
        break;
      }
      case "swaps":
        show(
          "Обмены",
          `<div class="detail">${btn("Предложить обмен", "swap-new", "", "accent")}${(state.me?.swaps || []).map((x) => `<div class="panel"><b>${esc(x.sender)} → ${esc(x.recipient)}</b><p>${esc(x.status)} · ${esc(JSON.parse(x.give).join(", "))} ↔ ${esc(JSON.parse(x.take).join(", "))}</p>${x.status === "pending" ? (x.recipient === state.me.user.id ? btn("Принять", "swap-confirm", x.id, "accent") : "") + btn("Отменить", "swap-cancel", x.id) : ""}</div>`).join("") || '<p class="muted">Нет предложений</p>'}</div>`,
        );
        break;
      case "swap-new": {
        const candidates = await api("swap-candidates");
        const mine = (state.me?.inventory || []).filter(
          (g) => !g.listing && !g.bundle,
        );
        show(
          "Предложить обмен",
          `<div class="detail"><label>Ваш подарок<select id="swap-give">${mine.map((g) => `<option value="${esc(g.id)}">${esc(g.collection)} #${esc(g.number)}</option>`).join("")}</select></label><label>Получаемый подарок<select id="swap-take">${candidates.map((g) => `<option value="${esc(g.id)}" data-owner="${esc(g.owner)}">${esc(g.collection)} #${esc(g.number)} · ${esc(g.owner)}</option>`).join("")}</select></label><p class="muted">Только тестовые подарки. Обмен завершится после согласия получателя.</p>${mine.length && candidates.length ? btn("Отправить предложение", "swap-create", "", "accent") : empty("Нет доступных подарков")}</div>`,
        );
        break;
      }
      case "swap-create": {
        busy = true;
        const t = $("#swap-take").selectedOptions[0];
        await mutate("swap-create", {
          to: t.dataset.owner,
          give: [$("#swap-give").value],
          take: [t.value],
        });
        modal.close();
        toast("Обмен предложен");
        break;
      }
      case "swap-confirm": {
        const x = state.me.swaps.find((x) => x.id === id);
        show(
          "Подтвердить обмен",
          `<p>Вы получите: ${esc(JSON.parse(x.give).join(", "))}</p><p>Вы отдаёте: ${esc(JSON.parse(x.take).join(", "))}</p>${btn("Подтвердить", "swap-accept", id, "accent")}`,
        );
        break;
      }
      case "swap-accept":
      case "swap-cancel":
        busy = true;
        await mutate(a, { id });
        modal.close();
        toast("Обмен обновлён");
        break;
      case "admin-check":
        busy = true;
        await api("admin/integrations", { method: "POST", body: "{}" });
        await renderAdmin();
        break;
      case "demo-switch":
        show(
          "Тестовые аккаунты",
          `<div class="detail"><p class="muted">Только локальный режим. Используйте разные роли для проверки сделок.</p>${btn("Демо-трейдер", "demo-login", "demo", "accent")}${btn("Продавец", "demo-login", "seller")}${btn("Покупатель", "demo-login", "buyer")}</div>`,
        );
        break;
      case "demo-login": {
        busy = true;
        const result = await api("auth", {
          method: "POST",
          body: JSON.stringify({ demo: true, account: id }),
        });
        state.token = result.token;
        sessionStorage.setItem("mm-session", state.token);
        state.cart.clear();
        await reload();
        modal.close();
        render();
        toast("Аккаунт переключён");
        break;
      }
      case "collection-stats": {
        const c = state.analytics.find((x) => x.collection === id);
        if (!c) throw Error("Нет данных");
        show(
          id,
          `<div class="detail"><div class="metric">${fmt(c.floor)} ${cur()}</div><p>Активных объявлений: ${esc(c.count)}</p>${[
            ["Модели", c.models, "model"],
            ["Фоны", c.backdrops, "backdrop"],
            ["Символы", c.symbols, "symbol"],
          ]
            .map(
              ([label, rows, k]) =>
                `<div class="panel"><h3>${label}</h3>${rows.map((r) => `<div class="row"><span>${esc(r[k])}</span><b>${fmt(r.floor)} ${cur()}</b></div>`).join("")}</div>`,
            )
            .join(
              "",
            )}<h3>Последние продажи</h3>${c.sales.map((r) => `<div class="row"><span>${new Date(Number(r.created)).toLocaleString("ru")}</span><b>${fmt(r.price)} ${cur()}</b></div>`).join("") || '<p class="muted">Нет продаж</p>'}</div>`,
        );
        break;
      }
      case "book-new": {
        const cs = [
          ...new Set(
            [...state.market, ...(state.me?.inventory || [])].map(
              (g) => g.collection,
            ),
          ),
        ];
        show(
          "Заявка на коллекцию",
          `<div class="detail"><label>Коллекция<select id="book-collection">${cs.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label><label>Модель (необязательно)<input id="book-model"></label><label>Фон (необязательно)<input id="book-backdrop"></label><label>Символ (необязательно)<input id="book-symbol"></label><label>Цена за подарок, ${cur()}<input id="book-price" inputmode="decimal"></label><label>Количество<input id="book-qty" type="number" min="1" max="30" value="1"></label><label>Срок<select id="book-hours"><option value="1">1 час</option><option value="6">6 часов</option><option value="24" selected>24 часа</option><option value="72">3 дня</option><option value="168">7 дней</option></select></label><p class="muted">Цена × количество будет зарезервирована до исполнения, отмены или истечения.</p>${btn("Создать и зарезервировать", "book-create", "", "accent")}</div>`,
        );
        break;
      }
      case "book-create":
        busy = true;
        await mutate("collection-offer", {
          collection: $("#book-collection").value,
          model: $("#book-model").value.trim(),
          backdrop: $("#book-backdrop").value.trim(),
          symbol: $("#book-symbol").value.trim(),
          price: $("#book-price").value,
          quantity: Number($("#book-qty").value),
          hours: Number($("#book-hours").value),
        });
        modal.close();
        toast("Заявка создана");
        break;
      case "book-cancel":
        show(
          "Отмена заявки",
          `<p>Неиспользованный резерв вернётся на баланс.</p>${btn("Отменить заявку", "book-cancel-confirm", id, "accent")}`,
        );
        break;
      case "book-cancel-confirm":
        busy = true;
        await mutate("collection-cancel", { id });
        modal.close();
        toast("Заявка отменена");
        break;
      case "book-fill": {
        const o = state.orderbook.find((x) => x.id === id);
        if (!o) throw Error("Заявка недоступна");
        quotedBook = o;
        const gs = matching(o);
        show(
          "Продать в заявку",
          `<div class="detail"><div class="metric">${fmt(o.price)} ${cur()}</div><p>К получению: ${fmt(BigInt(o.price) - (BigInt(o.price) * 2n) / 100n)} ${cur()}</p>${gs.length ? `<label>Выберите подарок<select id="book-gift">${gs.map((g) => `<option value="${esc(g.id)}">${esc(g.collection)} #${esc(g.number)}</option>`).join("")}</select></label>${btn("Подтвердить продажу", "book-confirm", id, "accent")}` : empty("Нет подходящих подарков")}</div>`,
        );
        break;
      }
      case "book-confirm":
        busy = true;
        if (!quotedBook || quotedBook.id !== id) throw Error("Обновите заявку");
        await mutate("collection-fill", {
          id,
          gift: $("#book-gift").value,
          price: quotedBook.price,
        });
        modal.close();
        toast("Подарок продан");
        break;
      case "quick-sell":
        quickSell(g);
        break;
      case "bundle-new": {
        const gs = (state.me?.inventory || []).filter(
          (g) => !g.bundle && !g.listing,
        );
        show(
          "Создать набор",
          `<div class="detail"><p class="muted">Выберите от 2 до 20 подарков без активных объявлений и офферов.</p>${gs.map((g) => `<label class="bundle-choice"><input type="checkbox" name="bundle-gift" value="${esc(g.id)}"> ${esc(g.collection)} #${esc(g.number)}</label>`).join("") || empty("Нет доступных подарков")}<label>Общая цена, ${cur()}<input id="bundle-price" inputmode="decimal"></label>${btn("Выставить набор", "bundle-create", "", "accent")}</div>`,
        );
        break;
      }
      case "bundle-create":
        busy = true;
        await mutate("bundle-create", {
          price: $("#bundle-price").value,
          gifts: [
            ...modal.querySelectorAll('[name="bundle-gift"]:checked'),
          ].map((x) => x.value),
        });
        modal.close();
        toast("Набор выставлен");
        break;
      case "bundle-detail": {
        const b = state.bundles.find((x) => x.id === id);
        if (!b) throw Error("Набор недоступен");
        quotedBundle = b;
        show(
          "Купить набор",
          `<div class="detail">${b.gifts.map((g) => `<div class="row">${esc(g.collection)} #${esc(g.number)}</div>`).join("")}<div class="metric">${fmt(b.price)} ${cur()}</div>${btn("Подтвердить покупку", "bundle-buy", b.id, "accent")}</div>`,
        );
        break;
      }
      case "bundle-buy":
        busy = true;
        if (quotedBundle?.id !== id) throw Error("Обновите набор");
        await mutate("bundle-buy", { id, version: quotedBundle.version });
        modal.close();
        toast("Набор куплен");
        break;
      case "bundle-cancel":
        show(
          "Расформировать набор",
          btn("Подтвердить", "bundle-cancel-confirm", id, "accent"),
        );
        break;
      case "bundle-cancel-confirm":
        busy = true;
        await mutate("bundle-cancel", { id });
        modal.close();
        toast("Набор расформирован");
        break;
      case "cart-partial":
        busy = true;
        {
          const r = await mutate("partial-buy", {
            items: [...state.cart.values()].map((x) => ({
              id: x.listing,
              version: x.version,
            })),
          });
          const rows = r.map((x) => {
            const g = [...state.cart.values()].find((g) => g.listing === x.id);
            if (x.ok && g) state.cart.delete(g.id);
            return `<div class="row"><span>${esc(g?.collection || x.id)}</span><b>${x.ok ? "Куплен" : esc(x.error)}</b></div>`;
          });
          render();
          show(
            "Результаты покупки",
            `<div class="detail">${rows.join("")}</div>`,
          );
          break;
        }
      case "nav":
        state.scrolls ??= {};
        state.scrolls[state.page] = scrollY;
        state.page = id;
        render();
        if (!state.config.demo && id === "inventory") {
          busy = true;
          await refreshBusinessGifts();
          render();
        }
        scrollTo(0, state.scrolls[id] || 0);
        break;
      case "tab":
        state.tab = id;
        render();
        break;
      case "collection":
        state.collection = id;
        state.tab = "store";
        render();
        break;
      case "close":
        modal.close();
        break;
      case "detail":
        detail(g);
        break;
      case "buy":
        busy = true;
        await confirmBuy(g);
        break;
      case "buy-confirm":
        busy = true;
        if (!purchaseQuote || purchaseQuote.gift !== id)
          throw Error("Обновите котировку");
        await mutate("quote-buy", { id: purchaseQuote.id });
        purchaseQuote = null;
        modal.close();
        state.cart.delete(id);
        render();
        toast("Подарок куплен");
        break;
      case "favorite":
        busy = true;
        await mutate("favorite", { gift: id });
        break;
      case "cart-add":
        if (state.cart.has(id)) state.cart.delete(id);
        else state.cart.set(id, g);
        render();
        break;
      case "cart":
        cart();
        break;
      case "cart-remove":
        state.cart.delete(id);
        render();
        cart();
        break;
      case "cart-buy":
        busy = true;
        await mutate("bulk-buy", {
          items: [...state.cart.values()].map((x) => ({
            id: x.listing,
            version: x.version,
          })),
        });
        state.cart.clear();
        modal.close();
        render();
        toast("Покупка завершена");
        break;
      case "sell":
        inputSheet(
          "Выставить подарок",
          "Цена в " + cur() + " · комиссия продавца 2%",
          "sell-confirm",
          id,
          g.price ? fmt(g.price) : "",
        );
        break;
      case "sell-confirm":
        busy = true;
        await mutate("list", { gift: id, price: $("#value").value });
        modal.close();
        toast("Объявление сохранено");
        break;
      case "delist":
        show(
          "Снять объявление",
          btn("Подтвердить", "delist-confirm", id, "accent"),
        );
        break;
      case "delist-confirm":
        busy = true;
        await mutate("delist", { gift: id });
        modal.close();
        toast("Объявление снято");
        break;
      case "offer":
        inputSheet(
          "Сделать оффер",
          "Цена в " + cur() + " · резерв на 24 часа",
          "offer-confirm",
          id,
        );
        break;
      case "offer-confirm":
        busy = true;
        await mutate("offer", { gift: id, price: $("#value").value });
        modal.close();
        toast("Оффер создан");
        break;
      case "accept":
        show(
          "Принять предложение",
          btn("Подтвердить", "accept-confirm", id, "accent"),
        );
        break;
      case "accept-confirm":
      case "cancel":
        busy = true;
        await mutate(a === "cancel" ? "cancel" : "accept", { id });
        modal.close();
        toast("Операция выполнена");
        break;
      case "send":
        show(
          "Передача подарка",
          `<div class="detail"><label>Тестовый получатель<select id="recipient"><option value="seller">Тестовый продавец</option><option value="buyer">Тестовый покупатель</option></select></label>${btn("Передать", "send-confirm", id, "accent")}</div>`,
        );
        break;
      case "send-confirm":
        busy = true;
        await mutate("send", { gift: id, to: $("#recipient").value });
        modal.close();
        toast("Подарок передан");
        break;
      case "wallet":
        show(
          "Торговый баланс",
          `<div class="detail"><div class="metric">${fmt(state.me?.balance.available || 0)} ${cur()}</div><p class="muted">Резерв: ${fmt(state.me?.balance.reserved || 0)} ${cur()}. Реальные депозиты и вывод отключены.</p>${btn("Подключить TON-кошелёк", "connect", "", "accent")}${btn("История операций", "history")}</div>`,
        );
        break;
      case "history":
        show(
          "История баланса",
          `<div class="panel">${(state.me?.history || []).map((x) => `<div class="row"><span>${esc(x.kind)}</span><b>${fmt(x.amount)} ${cur()}</b></div>`).join("")}</div>`,
        );
        break;
      case "connect":
        await connect();
        break;
      case "disconnect":
        if (proofListener) {
          proofListener();
          proofListener = null;
        }
        if (tonUI) await tonUI.disconnect();
        if (!state.config.demo)
          await api("wallet/connection", { method: "DELETE" });
        modal.close();
        break;
      case "deposit-gift":
        show(
          "Добавить подарок",
          `<div class="detail"><p>Хранилище ещё не прошло проверку. Не отправляйте реальные подарки.</p><p class="muted">${state.config.custody ? "Настроенный аккаунт: " + esc(state.config.custody) : "Аккаунт хранилища не настроен."}</p></div>`,
        );
        break;
      case "telegram-gifts": {
        const result = await api("telegram-gifts/inventory");
        const available = result.items.filter(item => item.transferStars !== null);
        const options = available.map(item =>
          `<option value="${esc(item.slug)}">${esc(item.collection)} #${esc(item.number)} · ${item.transferStars} Stars</option>`,
        ).join("");
        const history = result.previous.map(item =>
          `<p>${esc(item.slug)} → ${esc(item.recipient)} · ${telegramTransferStatus(item.status)}</p>`,
        ).join("");
        show("Передача в Telegram", `<div class="detail">${available.length
          ? `<label>Подарок<select id="transfer-item">${options}</select></label><label>Telegram ID получателя<input id="transfer-recipient" inputmode="numeric" maxlength="16" autocomplete="off"></label>${btn("Проверить получателя", "telegram-transfer-quote", "", "accent")}`
          : "<p>Telegram не разрешает передать ни один подарок этого аккаунта сейчас.</p>"}
          ${history ? "<h3>Последние передачи</h3>" + history : ""}</div>`);
        break;
      }
      case "business-refresh":
        busy = true;
        await reload();
        await refreshBusinessGifts();
        render();
        break;
      case "telegram-transfer-quote": {
        const quote = await api("telegram-gifts/quote", {
          method: "POST",
          body: JSON.stringify({
            slug: $("#transfer-item").value,
            recipient: $("#transfer-recipient").value.trim(),
          }),
        });
        show("Подтвердить передачу", `<div class="detail"><p>Подарок: ${esc(quote.slug)}</p>
          <p>Получатель: ${esc(quote.name)} ${quote.username ? "@" + esc(quote.username) : ""} (ID ${esc(quote.recipient)})</p>
          <p>Комиссия Telegram: ${quote.stars} Stars</p>
          <p>Проверьте получателя. Передачу нельзя отменить.</p>
          ${btn("Передать подарок", "telegram-transfer-send", quote.id, "accent")}
          ${btn("Назад", "telegram-gifts")}</div>`);
        break;
      }
      case "telegram-transfer-send": {
        el.disabled = true;
        busy = true;
        try {
          const result = await api("telegram-gifts/send", {
            method: "POST", body: JSON.stringify({ id }),
          });
          show("Статус передачи", `<div class="detail"><p>${telegramTransferStatus(result.status)}</p>${btn("К подаркам", "telegram-gifts")}</div>`);
          await refreshBusinessGifts();
          render();
        } finally {
          busy = false;
          el.disabled = false;
        }
        break;
      }
      case "filters": {
        const sel = (k, title) =>
          `<label>${title}<select id="f-${k}"><option value="">Все</option>${[...new Set(state.market.map((x) => x[k]))].map((v) => `<option ${state[k] === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
        show(
          "Фильтры",
          `<div class="detail">${sel("collection", "Коллекция")}${sel("model", "Модель")}${sel("backdrop", "Фон")}${sel("symbol", "Символ")}<label>Макс. цена<input id="f-max" value="${esc(state.max)}" type="number" min="0"></label>${btn("Применить", "filter-apply", "", "accent")}${btn("Сбросить", "filter-reset")}</div>`,
        );
        break;
      }
      case "filter-apply":
        for (const k of ["collection", "model", "backdrop", "symbol", "max"])
          state[k] = $("#f-" + k).value;
        modal.close();
        render();
        break;
      case "filter-reset":
        for (const k of ["collection", "model", "backdrop", "symbol", "max"])
          state[k] = "";
        modal.close();
        render();
        break;
      case "sweep":
        show(
          "Sweep",
          `<div class="detail"><label>Количество<input id="s-count" type="number" min="1" max="30" value="3"></label><label>Максимальная цена за подарок<input id="s-price" type="number" min="0" value="5"></label>${btn("Подобрать подарки", "sweep-apply", "", "accent")}</div>`,
        );
        break;
      case "sweep-apply": {
        const count = Number($("#s-count").value),
          price = Number($("#s-price").value);
        if (
          !Number.isInteger(count) ||
          count < 1 ||
          count > 30 ||
          !Number.isFinite(price) ||
          price <= 0
        )
          throw Error("Проверьте параметры");
        state.cart = new Map(
          state.market
            .filter(
              (g) =>
                (!state.collection || g.collection === state.collection) &&
                Number(fmt(g.price)) <= price &&
                !state.me?.inventory.some((x) => x.id === g.id),
            )
            .sort((a, b) => Number(a.price) - Number(b.price))
            .slice(0, count)
            .map((g) => [g.id, g]),
        );
        render();
        cart();
        break;
      }
      case "favorites":
        show(
          "Избранное",
          `<div class="grid">${state.market
            .filter((g) => state.me?.favorites.includes(g.id))
            .map((g) => giftCard(g))
            .join("")}</div>`,
        );
        break;
      case "support":
        show(
          "Поддержка",
          `<div class="detail"><textarea id="message" rows="4" placeholder="Опиши проблему"></textarea>${btn("Создать тикет", "ticket", "", "accent")}</div>`,
        );
        break;
      case "ticket":
        busy = true;
        await mutate("ticket", { message: $("#message").value });
        modal.close();
        toast("Тикет создан");
        break;
      case "refresh":
        await reload();
        render();
        break;
    }
  } catch (err) {
    toast(err.message);
  } finally {
    busy = false;
  }
});
async function init() {
  try {
    const startRoute = new URLSearchParams(location.search).get("startapp") ||
      (location.pathname === "/account" ? "inventory" : "market");
    if (["market", "inventory", "giveaways", "profile"].includes(startRoute))
      state.page = startRoute;
    for (let i = 0; i < 20 && !window.Telegram?.WebApp; i++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    window.Telegram?.WebApp?.ready();
    window.Telegram?.WebApp?.expand();
    state.config = await api("config");
    await reload();
    if (!state.token) {
      const initData =
        window.Telegram?.WebApp?.initData ||
        new URLSearchParams(location.hash.slice(1)).get("tgWebAppData");
      if (state.config.demo || initData) {
        const result = await api("auth", {
          method: "POST",
          body: JSON.stringify(
            state.config.demo ? { demo: true } : { initData },
          ),
        });
        rememberSession(result.token);
        await reload();
      }
    }
    await refreshBusinessGifts();
    render();
    return true;
  } catch (e) {
    app.innerHTML = `<div class="shell account-offline">${empty("Не удалось открыть Minion Market", esc(e.message))}<p><a href="/markets">Открыть каталог</a></p><button id="retry-start">Повторить</button></div>`;
    $("#retry-start").addEventListener("click", () => location.reload());
    return false;
  }
}
init().then(ready => {
  if (!ready || !state.config.demo) return;
  const feed = new EventSource("/api/v1/stream");
  let firstFeed = true;
  let updating = false;
  feed.addEventListener("market", async () => {
    if (firstFeed) {
      firstFeed = false;
      return;
    }
    if (updating || busy || modal.open || document.activeElement?.id === "search") return;
    updating = true;
    try {
      await reload();
      render();
    } catch {} finally { updating = false; }
  });
  window.addEventListener("pagehide", () => feed.close(), { once: true });
});
