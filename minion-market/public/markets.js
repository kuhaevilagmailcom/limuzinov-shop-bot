"use strict";

const names = { portals: "Portals", mrkt: "MRKT", tonnel: "Tonnel" };
const labels = { available: "Каталог доступен", unavailable: "Каталог недоступен", not_configured: "Требуется доступ" };
const sources = document.querySelector("#sources");
const grid = document.querySelector("#gifts");
const status = document.querySelector("#status");
const query = document.querySelector("#query");
const sort = document.querySelector("#sort");
const refresh = document.querySelector("#refresh");
const webApp = window.Telegram?.WebApp;
const formatter = new Intl.NumberFormat("ru-RU");
let markets = [];
let error = "";
let selected = null;

webApp?.ready();
webApp?.expand();

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function marketLink(href, label, className) {
  const link = element("a", label, className);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (webApp?.initData && typeof webApp.openTelegramLink === "function") {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      webApp.openTelegramLink(href);
    });
  }
  return link;
}

function renderSources() {
  sources.replaceChildren(...markets.map((market) => {
    const wrapper = element("div", "", "source-controls");
    const button = element("button", "", "source");
    button.type = "button";
    button.setAttribute("aria-pressed", String(selected === market.id));
    button.append(element("strong", names[market.id]), element("small", labels[market.status]));
    button.addEventListener("click", () => {
      selected = selected === market.id ? null : market.id;
      for (const [index, control] of [...sources.querySelectorAll("button")].entries()) {
        control.setAttribute("aria-pressed", String(selected === markets[index].id));
      }
      renderGifts();
    });
    wrapper.append(button, marketLink(market.href, "Открыть площадку", "source-direct"));
    return wrapper;
  }));
}

function formatPrice(value, currency) {
  const amount = BigInt(value);
  const whole = formatter.format(amount / 1000000000n);
  const fraction = String(amount % 1000000000n).padStart(9, "0").replace(/0+$/, "");
  return whole + (fraction ? "," + fraction : "") + " " + currency;
}

function card(gift) {
  const item = element("article", "", "gift");
  const art = element("figure", "", "art");
  const number = element("span", "#" + gift.serial);
  art.append(number);
  if (gift.image) {
    const img = element("img");
    img.alt = "";
    img.loading = "lazy";
    img.addEventListener("load", () => {
      img.hidden = false;
      art.replaceChildren(img);
    });
    img.addEventListener("error", () => img.remove());
    img.hidden = true;
    img.src = gift.image;
    art.append(img);
  }
  const attributes = Object.values(gift.attributes).filter(Boolean).join(" · ");
  const open = marketLink(gift.href, "", "open");
  open.append(element("span", formatPrice(gift.nanoAmount, gift.currency)),
    element("span", gift.market === "mrkt" ? "В MRKT" : names[gift.market]));
  item.append(art, element("h2", gift.collection + " #" + gift.serial),
    element("p", attributes, "attributes"), open);
  return item;
}

function renderGifts() {
  const matching = query.value.trim().toLocaleLowerCase("ru").replace(/^#/, "");
  const scope = markets.filter((market) => !selected || market.id === selected);
  const items = scope.flatMap((market) => market.items).filter(gift =>
    [gift.collection, String(gift.serial), ...Object.values(gift.attributes)]
      .some(value => value.toLocaleLowerCase("ru").includes(matching)),
  );
  if (sort.value !== "recent") {
    const direction = sort.value === "cheapest" ? 1 : -1;
    items.sort((a, b) => {
      if (a.currency !== b.currency) return a.currency.localeCompare(b.currency);
      const delta = BigInt(a.nanoAmount) - BigInt(b.nanoAmount);
      return delta === 0n ? 0 : (delta < 0n ? -1 : 1) * direction;
    });
  }
  grid.replaceChildren(...items.map(card));
  status.textContent = error || (items.length ? "Найдено предложений: " + items.length :
    scope.some(market => market.status === "available") ? "По текущим фильтрам лотов нет." :
    "Каталог недоступен. Попробуйте открыть площадку напрямую.");
}

async function load() {
  refresh.disabled = true;
  status.textContent = "Загружаем предложения…";
  try {
    const response = await fetch("/api/v1/external-markets", { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error();
    ({ markets } = await response.json());
    error = "";
  } catch {
    error = "Не удалось обновить витрину. Попробуйте ещё раз.";
    markets = [];
  } finally {
    renderSources();
    renderGifts();
    refresh.disabled = false;
  }
}

query.addEventListener("input", renderGifts);
sort.addEventListener("change", renderGifts);
refresh.addEventListener("click", load);
load();
