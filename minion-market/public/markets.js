"use strict";

const $ = selector => document.querySelector(selector);
const directory = {
  portals: { name: "Portals", href: "https://t.me/portals_market_bot/market" },
  mrkt: { name: "MRKT", href: "https://t.me/mrkt" },
  tonnel: { name: "Tonnel", href: "https://t.me/tonnel_network_bot" },
};
const sourceStatus = {
  available: "Онлайн", stale: "Из кеша", unavailable: "Нет связи",
  not_configured: "Нужен доступ", loading: "Проверяем",
};
const label = { model: "Модель", backdrop: "Фон", symbol: "Узор" };
const filterKeys = ["collection", "model", "backdrop", "symbol", "currency"];
const pageSize = 24;
const webApp = window.Telegram?.WebApp;
const format = new Intl.NumberFormat("ru-RU");
const alphabet = new Intl.Collator("ru", { numeric: true });
const dialog = $("#lot");
const referrerData = new URLSearchParams(location.hash.slice(1));
let markets = Object.keys(directory).map(id => ({ id, status: "loading", items: [] }));
let picked = null;
let savedOnly = false;
let limit = pageSize;
let pending = false;
let failure = false;
let artworkKey = "";
let playerReady;
let stopAnimation;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const gridGifts = new Map();
const gridVisible = new Map();
const gridPlayers = new Map();
const gridObserver = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!gridGifts.has(entry.target)) continue;
    if (entry.intersectionRatio >= .55) gridVisible.set(entry.target, entry.intersectionRatio);
    else gridVisible.delete(entry.target);
  }
  syncGridAnimations();
}, { threshold: [.55, .85] }) : null;
let saved = new Set();
try {
  const value = JSON.parse(localStorage.getItem("minion:saved") || "[]");
  if (Array.isArray(value)) saved = new Set(value.filter(key => typeof key === "string").slice(0, 500));
} catch {}

try {
  webApp?.ready();
  webApp?.expand();
} catch {}
const accountLink = $("#account");
const initData = webApp?.initData || referrerData.get("tgWebAppData");
if (initData) {
  const url = new URL(accountLink.href);
  url.hash = new URLSearchParams({ tgWebAppData: initData }).toString();
  accountLink.href = url.href;
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function icon(name) {
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  const use = document.createElementNS(namespace, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "/market-icons.svg#" + name);
  svg.append(use);
  return svg;
}

function selectionFeedback() {
  try { webApp?.HapticFeedback?.selectionChanged(); } catch {}
}

function telegramLink(href, name, className) {
  const link = element("a", name, className);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (webApp?.initData && typeof webApp.openTelegramLink === "function") {
    link.addEventListener("click", event => {
      try {
        webApp.openTelegramLink(href);
        event.preventDefault();
      } catch {}
    });
  }
  return link;
}

function drawSources() {
  const container = $("#sources");
  const focused = container.contains(document.activeElement) ? document.activeElement.dataset.source : null;
  container.replaceChildren(...markets.map(market => {
    const venue = directory[market.id];
    const row = element("div", "", "source-controls");
    const button = element("button", "", "source");
    button.type = "button";
    button.dataset.source = market.id;
    button.setAttribute("aria-pressed", String(picked === market.id));
    const glyph = element("span", "", "source-symbol");
    glyph.dataset.state = market.status;
    glyph.setAttribute("aria-hidden", "true");
    const info = element("span", "", "source-info");
    info.append(element("strong", venue.name), element("small", sourceStatus[market.status]));
    button.append(glyph, info);
    button.addEventListener("click", () => {
      picked = picked === market.id ? null : market.id;
      selectionFeedback();
      drawSources();
      resetPage();
    });
    const link = telegramLink(venue.href, "", "source-direct");
    link.append(icon("external"));
    link.setAttribute("aria-label", "Открыть " + venue.name + " в Telegram");
    row.append(button, link);
    return row;
  }));
  if (focused) container.querySelector(`[data-source="${focused}"]`)?.focus();
}

function drawHero() {
  const art = $("#hero-art");
  const available = markets.flatMap(market => market.items).filter(gift => gift.image);
  const gift = available.find(item => item.animated) || available[0];
  const key = gift ? keyOf(gift) : "";
  if (key === artworkKey) return;
  artworkKey = key;
  art.querySelector(".hero-feature")?.remove();
  art.classList.remove("has-art");
  if (!gift) return;
  const feature = element("button", "", "hero-feature");
  feature.type = "button";
  feature.hidden = true;
  feature.setAttribute("aria-label", "Открыть подарок " + gift.collection + " #" + gift.serial);
  feature.addEventListener("click", () => lot(gift));
  const image = element("img", "", "hero-item");
  image.alt = "";
  image.addEventListener("load", () => {
    if (!image.isConnected) return;
    feature.hidden = false;
    art.classList.add("has-art");
  });
  image.addEventListener("error", () => feature.remove());
  const caption = element("span", "", "hero-caption");
  caption.append(element("strong", gift.collection), icon("arrow-right"));
  feature.append(image, caption);
  art.append(feature);
  image.src = gift.image;
}

function price(gift) {
  const amount = BigInt(gift.nanoAmount);
  const whole = format.format(amount / 1000000000n);
  const digits = String(amount % 1000000000n).padStart(9, "0").replace(/0+$/, "");
  return whole + (digits ? "," + digits : "") + " " + gift.currency;
}

const keyOf = gift => gift.market + ":" + gift.itemId;
const valueOf = (gift, key) => gift[key] ?? gift.attributes[key] ?? "";

function updateSaved(gift, button) {
  const key = keyOf(gift);
  if (saved.has(key)) saved.delete(key);
  else if (saved.size < 500) saved.add(key);
  selectionFeedback();
  try { localStorage.setItem("minion:saved", JSON.stringify([...saved])); } catch {}
  markSaved(gift, button);
  if (savedOnly) drawGifts();
}

function markSaved(gift, button) {
  const active = saved.has(keyOf(gift));
  button.setAttribute("aria-pressed", String(active));
  button.setAttribute("aria-label", active ? "Убрать из избранного" : "Добавить в избранное");
  button.replaceChildren(icon("heart"));
}

function artwork(gift, eager = false) {
  const art = element("span", "", "art");
  const fallback = element("span", "", "art-fallback");
  fallback.append(icon("gifts"));
  art.append(fallback,
    element("span", "#" + gift.serial, "serial"));
  if (gift.image) {
    const img = element("img");
    img.alt = "";
    img.loading = eager ? "eager" : "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => img.remove());
    art.append(img);
    img.src = gift.image;
  }
  return art;
}

function player() {
  playerReady ??= new Promise((resolve, reject) => {
    const script = element("script");
    script.src = "/gift-player.js";
    script.onload = () => window.lottie?.loadAnimation
      ? resolve(window.lottie) : reject(Error("Проигрыватель не загрузился"));
    script.onerror = () => reject(Error("Проигрыватель недоступен"));
    document.head.append(script);
  }).catch(error => {
    playerReady = null;
    throw error;
  });
  return playerReady;
}

async function vectorAnimation(slug, signal) {
  if (!/^[a-z][a-z0-9]*-\d{1,12}$/.test(slug)) throw Error();
  const response = await fetch(`https://nft.fragment.com/gift/${slug}.lottie.json`, {
    signal, credentials: "omit", redirect: "error",
  });
  if (!response.ok || !response.body) throw Error();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let source = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 768000) throw Error();
      source += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
  const data = JSON.parse(source + decoder.decode());
  const assets = data?.assets ?? [];
  const isVectorLayer = layer => layer && [0, 1, 3, 4].includes(layer.ty);
  if (!data || !Number.isFinite(data.w) || !Number.isFinite(data.h) ||
      data.w < 1 || data.h < 1 || data.w > 2048 || data.h > 2048 ||
      !Number.isFinite(data.fr) || data.fr < 1 || data.fr > 120 ||
      !Number.isFinite(data.ip) || !Number.isFinite(data.op) ||
      data.op <= data.ip || data.op - data.ip > data.fr * 12 ||
      !Array.isArray(data.layers) || !data.layers.every(isVectorLayer) ||
      !Array.isArray(assets) || assets.some(asset => !asset || "p" in asset ||
        "u" in asset || !Array.isArray(asset.layers) || !asset.layers.every(isVectorLayer))) throw Error();
  return data;
}

function playGift(gift, art, { loop, onComplete, onError }) {
  const controller = new AbortController();
  const canvas = element("span", "", "animation-canvas");
  canvas.setAttribute("aria-hidden", "true");
  art.append(canvas);
  let animation;
  let deadline;
  const visibility = () => {
    if (document.hidden) animation?.pause();
    else if (canvas.classList.contains("ready")) animation?.play();
  };
  const stop = () => {
    controller.abort();
    clearTimeout(deadline);
    document.removeEventListener("visibilitychange", visibility);
    animation?.destroy();
    canvas.remove();
  };
  const fail = () => {
    if (controller.signal.aborted) return;
    stop();
    onError();
  };
  deadline = setTimeout(fail, 8000);
  document.addEventListener("visibilitychange", visibility);
  (async () => {
    try {
      const [lottie, data] = await Promise.all([
        player(), vectorAnimation(gift.slug, controller.signal),
      ]);
      if (controller.signal.aborted || !art.isConnected) return;
      animation = lottie.loadAnimation({
        container: canvas, renderer: "canvas", loop, autoplay: false,
        animationData: data, rendererSettings: { dpr: 1 },
      });
      animation.addEventListener("DOMLoaded", () => {
        if (controller.signal.aborted) return;
        clearTimeout(deadline);
        canvas.classList.add("ready");
        animation.resize();
        visibility();
      });
      animation.addEventListener("complete", () => {
        stop();
        onComplete?.();
      });
      animation.addEventListener("data_failed", fail);
    } catch {
      fail();
    }
  })();
  return stop;
}

function syncGridAnimations() {
  const targets = !dialog.open && !document.hidden && !reducedMotion.matches
    ? [...gridVisible].filter(([art]) => !gridGifts.get(art)?.failed)
      .sort(([a, ratioA], [b, ratioB]) => ratioB - ratioA || a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .slice(0, 2).map(([art]) => art)
    : [];
  for (const [art, stop] of gridPlayers) {
    if (targets.includes(art)) continue;
    stop();
    gridPlayers.delete(art);
  }
  for (const art of targets) {
    if (gridPlayers.has(art)) continue;
    const item = gridGifts.get(art);
    gridPlayers.set(art, playGift(item.gift, art, {
      loop: true,
      onError: () => {
        item.failed = true;
        gridPlayers.delete(art);
        syncGridAnimations();
      },
    }));
  }
}

function resetGridAnimations() {
  gridObserver?.disconnect();
  gridVisible.clear();
  gridGifts.clear();
  syncGridAnimations();
}

function lotAnimation(gift, art, display) {
  const control = element("button", "", "animation-button");
  control.type = "button";
  const caption = (name, text) => control.replaceChildren(icon(name), document.createTextNode(text));
  const reset = () => {
    stopAnimation?.();
    stopAnimation = null;
    caption("play", "Воспроизвести анимацию");
  };
  const start = (automatic = false) => {
    control.hidden = automatic;
    caption("pause", "Остановить");
    stopAnimation = playGift(gift, art, {
      loop: !reducedMotion.matches,
      onComplete: () => {
        stopAnimation = null;
        caption("play", "Воспроизвести анимацию");
      },
      onError: () => {
        stopAnimation = null;
        control.hidden = false;
        caption("refresh", "Повторить анимацию");
      },
    });
  };
  caption("play", "Воспроизвести анимацию");
  control.addEventListener("click", () => stopAnimation ? reset() : start());
  display.append(control);
  if (!reducedMotion.matches) start(true);
}

function dragHandle() {
  const handle = element("button", "", "sheet-grabber");
  handle.type = "button";
  handle.setAttribute("aria-label", "Свернуть карточку");
  let gesture;
  handle.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture = { pointer: event.pointerId, start: event.clientY, time: performance.now(), offset: 0 };
    handle.setPointerCapture(event.pointerId);
    dialog.classList.add("is-dragging");
  });
  handle.addEventListener("pointermove", event => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    gesture.offset = Math.max(0, event.clientY - gesture.start);
    dialog.style.setProperty("--lot-shift", gesture.offset + "px");
  });
  const end = (event, cancelled = false) => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const { offset, time } = gesture;
    gesture = null;
    dialog.classList.remove("is-dragging");
    dialog.style.removeProperty("--lot-shift");
    if (!cancelled && (offset >= 70 || (offset >= 24 && offset / Math.max(1, performance.now() - time) > .55))) {
      dialog.close();
    }
  };
  handle.addEventListener("pointerup", event => end(event));
  handle.addEventListener("pointercancel", event => end(event, true));
  handle.addEventListener("lostpointercapture", event => end(event, true));
  handle.addEventListener("click", event => {
    if (event.detail === 0) dialog.close();
  });
  return handle;
}

function lot(gift) {
  stopAnimation?.();
  stopAnimation = null;
  selectionFeedback();
  const head = element("div", "", "lot-head");
  const title = element("h2", gift.collection + " #" + gift.serial);
  title.id = "lot-title";
  const close = element("button", "", "lot-close");
  close.type = "button";
  close.append(icon("close"));
  close.setAttribute("aria-label", "Закрыть карточку");
  close.addEventListener("click", () => dialog.close());
  head.append(title, close);
  const body = element("div", "", "lot-body");
  const traits = element("dl", "", "lot-traits");
  for (const [key, title] of Object.entries(label)) {
    if (!gift.attributes[key]) continue;
    const trait = element("div");
    trait.append(element("dt", title), element("dd", gift.attributes[key]));
    traits.append(trait);
  }
  const actions = element("div", "", "lot-actions");
  const venue = directory[gift.market].name;
  const offer = telegramLink(gift.href, gift.market === "mrkt" ? "Открыть MRKT" : "Открыть лот в " + venue, "primary");
  offer.append(icon("external"));
  actions.append(offer);
  if (gift.slug) actions.append(telegramLink("https://t.me/nft/" + gift.slug, "Подарок", "primary secondary"));
  const note = gift.market === "mrkt"
    ? "Проверьте наличие и цену в MRKT. Для перехода доступна главная страница площадки."
    : "Актуальную цену и наличие подтвердит площадка. Оплата проходит там же.";
  body.append(element("strong", price(gift), "price"), traits, actions, element("p", note, "lot-note"));
  const art = artwork(gift, true);
  const display = element("div", "", "lot-art-wrap");
  display.append(art);
  dialog.replaceChildren(dragHandle(), head, display, body);
  if (!dialog.open) dialog.showModal();
  syncGridAnimations();
  if (gift.animated && gift.slug) lotAnimation(gift, art, display);
}

function card(gift) {
  const item = element("article", "", "gift");
  const open = element("button", "", "gift-main");
  open.type = "button";
  open.setAttribute("aria-label", "Подробнее: " + gift.collection + " #" + gift.serial);
  open.addEventListener("click", () => lot(gift));
  const copy = element("span", "", "gift-copy");
  const footer = element("span", "", "gift-footer");
  footer.append(element("strong", price(gift), "price"),
    element("span", directory[gift.market].name, "venue"));
  copy.append(element("strong", gift.collection, "gift-name"),
    element("span", gift.attributes.model || "Коллекционный подарок", "gift-model"), footer);
  const art = artwork(gift);
  open.append(art, copy);
  if (gridObserver && gift.animated && gift.slug) {
    gridGifts.set(art, { gift, failed: false });
    gridObserver.observe(art);
  }
  const heart = element("button", "", "heart");
  heart.type = "button";
  markSaved(gift, heart);
  heart.addEventListener("click", () => updateSaved(gift, heart));
  item.append(open, heart);
  return item;
}

function buildFilters() {
  const items = markets.flatMap(market => market.items);
  for (const key of filterKeys.filter(key => key !== "currency")) {
    const node = $("#" + key);
    const previous = node.value;
    const values = new Set(items.map(gift => valueOf(gift, key)).filter(Boolean));
    if (previous) values.add(previous);
    node.replaceChildren(new Option("Все", ""),
      ...[...values].sort(alphabet.compare).map(value => new Option(value, value)));
    node.value = previous;
  }
}

function drawGifts() {
  const scope = markets.filter(market => !picked || market.id === picked);
  const words = $("#query").value.trim().toLocaleLowerCase("ru").replaceAll("#", "").split(/\s+/).filter(Boolean);
  const filters = filterKeys.map(key => [key, $("#" + key).value]).filter(([, value]) => value);
  const items = scope.flatMap(market => market.items).filter(gift => {
    if (savedOnly && !saved.has(keyOf(gift))) return false;
    if (!filters.every(([key, value]) => valueOf(gift, key) === value)) return false;
    const text = [gift.collection, gift.serial, ...Object.values(gift.attributes)].join(" ").toLocaleLowerCase("ru");
    return words.every(word => text.includes(word));
  });
  const sort = $("#sort").value;
  if (sort !== "recent") {
    items.sort((a, b) => {
      if (a.currency !== b.currency) return a.currency.localeCompare(b.currency);
      const diff = BigInt(a.nanoAmount) - BigInt(b.nanoAmount);
      return diff === 0n ? 0 : (diff < 0n ? -1 : 1) * (sort === "cheapest" ? 1 : -1);
    });
  } else if (items.some(gift => gift.listedAt)) {
    items.sort((a, b) => (b.listedAt || 0) - (a.listedAt || 0));
  }
  $("#catalog-title").textContent = savedOnly ? "Избранное" : picked ? directory[picked].name : "Все лоты";
  $("#count").textContent = items.length ? format.format(items.length) : "";
  resetGridAnimations();
  $("#gifts").replaceChildren(...items.slice(0, limit).map(card));
  const more = $("#more");
  more.hidden = limit >= items.length;
  const message = failure ? "Не удалось обновить лоты. Нажмите ↻, чтобы повторить." :
    pending ? "Обновляем лоты…" :
    scope.some(market => market.status === "stale") ? "Часть цен из кеша. Проверьте их на площадке." :
    items.length ? "" :
    savedOnly ? "Здесь появятся избранные лоты из текущей выдачи." :
    scope.some(market => market.status === "available") ? "Нет лотов по этим фильтрам." :
    "Не удалось получить лоты. Площадку можно открыть напрямую.";
  $("#status").textContent = message;
}

function resetPage() {
  limit = pageSize;
  drawGifts();
}

async function load() {
  if (pending) return;
  pending = true;
  failure = false;
  $("#refresh").disabled = true;
  $("#status").textContent = "Обновляем лоты…";
  try {
    const response = await fetch("/api/v1/external-markets", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error();
    const payload = await response.json();
    if (!Array.isArray(payload.markets)) throw Error();
    markets = Object.keys(directory).map(id => payload.markets.find(market => market.id === id) ||
      { id, status: "unavailable", items: [] });
    drawHero();
    buildFilters();
  } catch {
    failure = true;
    markets = markets.map(market => market.status === "loading" ? { ...market, status: "unavailable" } : market);
  } finally {
    pending = false;
    $("#refresh").disabled = false;
    drawSources();
    drawGifts();
  }
}

$("#catalog-tab").addEventListener("click", () => {
  savedOnly = false;
  $("#catalog-tab").setAttribute("aria-current", "page");
  $("#saved-tab").setAttribute("aria-pressed", "false");
  resetPage();
});
$("#saved-tab").addEventListener("click", () => {
  savedOnly = true;
  selectionFeedback();
  // Saved items can come from any source.
  picked = null;
  $("#catalog-tab").removeAttribute("aria-current");
  $("#saved-tab").setAttribute("aria-pressed", "true");
  drawSources();
  resetPage();
  $("#catalog").scrollIntoView();
});
$("#filters-toggle").addEventListener("click", event => {
  const panel = $("#filters");
  panel.hidden = !panel.hidden;
  selectionFeedback();
  event.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
});
$("#reset").addEventListener("click", () => {
  for (const key of filterKeys) $("#" + key).value = "";
  $("#query").value = "";
  resetPage();
});
$("#query").addEventListener("input", resetPage);
for (const key of [...filterKeys, "sort"]) $("#" + key).addEventListener("change", resetPage);
$("#more").addEventListener("click", () => { limit += pageSize; drawGifts(); });
$("#refresh").addEventListener("click", load);
for (const link of document.querySelectorAll('a[href="#catalog"]')) {
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    $("#catalog").scrollIntoView();
  });
}
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  stopAnimation?.();
  stopAnimation = null;
  syncGridAnimations();
});
document.addEventListener("visibilitychange", syncGridAnimations);
if (reducedMotion.addEventListener) reducedMotion.addEventListener("change", syncGridAnimations);
else reducedMotion.addListener?.(syncGridAnimations);
drawSources();
load();
