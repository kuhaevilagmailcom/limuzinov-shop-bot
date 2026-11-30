"""Check the restricted catalog and account in Chromium with controlled upstream failures."""
import json
import os
import shutil
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("MARKET_SCREENSHOTS", ROOT / "artifacts" / "catalog"))
LIVE = os.environ.get("MARKET_CHECK_LIVE") == "1"
CHROME = os.environ.get("CHROMIUM_PATH")


def port():
    with socket.socket() as address:
        address.bind(("127.0.0.1", 0))
        return address.getsockname()[1]


def json_at(base, path, timeout=2):
    with urllib.request.urlopen(base + path, timeout=timeout) as response:
        return json.load(response)


def mock_gift(number, market="portals"):
    return {
        "market": market, "itemId": str(number), "collection": "Mousse Cake",
        "serial": number, "nanoAmount": str(number * 10**9),
        "currency": "GRAM" if market == "portals" else "TON",
        "attributes": {"model": "Angel Cake", "backdrop": "Grey", "symbol": "Nemes"},
        "href": f"https://t.me/portals_market_bot/market?startapp=gift_{number}",
        "slug": f"moussecake-{number}", "image": None, "listedAt": number,
    }


def exercises(browser, base):
    data = {"markets": [
        {"id": "portals", "status": "available", "items": [mock_gift(i) for i in range(1, 32)]},
        {"id": "mrkt", "status": "not_configured", "items": []},
        {"id": "tonnel", "status": "stale", "items": [mock_gift(2, "tonnel")]},
    ]}
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://telegram.org/**", lambda route: route.abort())
    offline = False

    def request(route):
        if offline:
            route.fulfill(status=503, body="offline")
        else:
            route.fulfill(json=data)

    page.route("**/api/v1/external-markets", request)
    page.goto(base)
    expect(page.locator("#catalog-title")).to_have_text("Все лоты")
    expect(page.locator(".gift")).to_have_count(24)
    expect(page.locator("#status")).to_contain_text("из кеша")
    page.get_by_role("button", name="Показать ещё").click()
    expect(page.locator(".gift")).to_have_count(32)
    page.get_by_role("searchbox").fill("mousse #31")
    expect(page.locator(".gift")).to_have_count(1)
    page.get_by_role("button", name="Подробнее: Mousse Cake #31").click()
    detail = page.get_by_role("dialog")
    expect(detail).to_be_visible()
    expect(detail.get_by_text("31 GRAM")).to_be_visible()
    expect(detail.get_by_role("link", name="Открыть лот в Portals")).to_have_attribute(
        "href", "https://t.me/portals_market_bot/market?startapp=gift_31"
    )
    page.keyboard.press("Escape")
    expect(detail).not_to_be_visible()
    page.get_by_role("button", name="Подробнее: Mousse Cake #31").click()
    handle = page.get_by_role("button", name="Свернуть карточку").bounding_box()
    assert handle is not None
    x, y = handle["x"] + handle["width"] / 2, handle["y"] + handle["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x, y + 90, steps=6)
    page.mouse.up()
    expect(detail).not_to_be_visible()
    page.get_by_role("button", name="Добавить в избранное").click()
    page.get_by_role("button", name="Избранное", exact=True).click()
    expect(page.locator(".gift")).to_have_count(1)
    page.reload()
    page.get_by_role("button", name="Избранное", exact=True).click()
    expect(page.locator(".gift")).to_have_count(1)
    page.get_by_role("link", name="Маркет", exact=True).click()
    page.get_by_role("button", name="Фильтры").click()
    page.get_by_label("Валюта").select_option("TON")
    expect(page.locator(".gift")).to_have_count(1)
    expect(page.locator(".gift .price")).to_have_text("2 TON")
    page.get_by_role("button", name="Сбросить").click()
    page.get_by_role("button", name="MRKT").click()
    expect(page.locator(".gift")).to_have_count(0)
    expect(page.get_by_role("link", name="Открыть MRKT в Telegram")).to_be_visible()
    page.get_by_role("button", name="MRKT").click()
    offline = True
    page.get_by_role("button", name="Обновить лоты").click()
    expect(page.locator("#status")).to_contain_text("Не удалось обновить")
    expect(page.locator(".gift")).to_have_count(24)
    page.get_by_role("link", name="Мои подарки").click()
    expect(page.get_by_role("heading", name="Мои подарки")).to_be_visible()
    expect(page.get_by_text("Откройте Mini App через Telegram")).to_be_visible()
    expect(page.get_by_role("link", name="К лотам")).to_have_attribute("href", "/markets")
    page.evaluate("sessionStorage.setItem('mm-session', 'local-test-session')")
    page.route("**/api/v1/state", lambda route: route.fulfill(status=503, body="temporary"))
    page.reload()
    expect(page.get_by_text("Не удалось загрузить профиль")).to_be_visible()
    assert page.evaluate("sessionStorage.getItem('mm-session')") == "local-test-session"
    page.unroute("**/api/v1/state")
    page.route("**/api/v1/state", lambda route: route.fulfill(status=401, json={"error": "expired"}))
    page.reload()
    expect(page.get_by_text("Откройте Mini App через Telegram")).to_be_visible()
    assert page.evaluate("sessionStorage.getItem('mm-session')") is None
    page.evaluate("sessionStorage.setItem('mm-session', 'local-owner-session')")
    page.unroute("**/api/v1/state")
    page.route("**/api/v1/state", lambda route: route.fulfill(json={
        "user": {"id": "42", "name": "Test Owner"}, "balance": {"available": "0"},
    }))
    page.route("https://nft.fragment.com/**", lambda route: route.abort())
    page.route("**/api/v1/telegram-gifts/inventory", lambda route: route.fulfill(json={
        "items": [{"collection": "Mousse Cake", "number": 31, "slug": "MousseCake-31", "transferStars": 25}],
        "previous": [],
    }))
    sent = []

    def quote(route):
        assert route.request.post_data_json == {"slug": "MousseCake-31", "recipient": "111"}
        route.fulfill(json={"id": "local-confirmation", "slug": "MousseCake-31",
                            "recipient": "111", "name": "Test Receiver", "stars": 25})

    def send(route):
        sent.append(route.request.post_data_json)
        route.fulfill(json={"status": "sent"})

    page.route("**/api/v1/telegram-gifts/quote", quote)
    page.route("**/api/v1/telegram-gifts/send", send)
    page.reload()
    expect(page.get_by_text("Test Owner")).to_be_visible()
    page.get_by_role("button", name="Передать подарок", exact=True).click()
    detail.get_by_label("Telegram ID получателя").fill("111")
    detail.get_by_role("button", name="Проверить получателя").click()
    expect(detail.get_by_text("Комиссия Telegram: 25 Stars")).to_be_visible()
    expect(detail.get_by_text("Получатель: Test Receiver")).to_be_visible()
    assert not sent
    detail.get_by_role("button", name="Передать подарок").click()
    expect(detail.get_by_text("Telegram подтвердил передачу")).to_be_visible()
    assert sent == [{"id": "local-confirmation"}]
    assert not errors, errors
    page.close()


def screenshots(browser, base):
    public = json_at(base, "/api/v1/external-markets", timeout=14)
    portals = next(source for source in public["markets"] if source["id"] == "portals")
    assert portals["status"] == "available" and portals["items"], portals["status"]
    print(f"Portals public feed returned {len(portals['items'])} real offers")
    OUT.mkdir(parents=True, exist_ok=True)
    errors = []
    for width, height in [(320, 640), (390, 844), (768, 1024), (1440, 1000)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://telegram.org/**", lambda route: route.abort())
        page.goto(base, wait_until="domcontentloaded")
        page.locator(".gift-main").first.wait_for()
        expect(page.locator(".hero-art")).to_have_class("hero-art has-art", timeout=20000)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        if width in (390, 1440):
            page.screenshot(path=OUT / f"minion-market-{width}.png")
        if width == 390:
            page.emulate_media(reduced_motion="no-preference")
            page.locator("#gifts .animation-canvas.ready canvas").first.wait_for(state="visible", timeout=12000)
            assert page.locator("#gifts .animation-canvas").count() <= 2
            animated = page.locator("#gifts .gift-main:has(.animation-canvas.ready)").first
            gift_name = animated.get_attribute("aria-label")
            assert gift_name
            page.get_by_role("button", name=gift_name, exact=True).click()
            expect(page.get_by_role("dialog")).to_be_visible()
            expect(page.get_by_role("dialog")).to_have_css("opacity", "1")
            expect(page.locator("#gifts .animation-canvas")).to_have_count(0)
            expect(page.get_by_role("button", name="Воспроизвести анимацию")).to_have_count(0)
            page.locator("#lot .animation-canvas.ready canvas").wait_for(state="visible", timeout=12000)
            page.wait_for_timeout(300)
            page.screenshot(path=OUT / "minion-lot-390.png")
            page.keyboard.press("Escape")
            expect(page.locator("#lot .animation-canvas")).to_have_count(0)
            page.locator("#gifts .animation-canvas.ready canvas").first.wait_for(state="visible", timeout=12000)
            page.emulate_media(reduced_motion="reduce")
            expect(page.locator("#gifts .animation-canvas")).to_have_count(0)
            page.get_by_role("button", name=gift_name, exact=True).click()
            play = page.get_by_role("button", name="Воспроизвести анимацию")
            expect(play).to_be_visible()
            expect(page.locator("#lot .animation-canvas")).to_have_count(0)
            play.click()
            page.locator("#lot .animation-canvas.ready canvas").wait_for(state="visible", timeout=12000)
            page.keyboard.press("Escape")
            expect(page.locator("#lot .animation-canvas")).to_have_count(0)
        page.close()
    assert not errors, errors


def main():
    assigned = port()
    base = f"http://127.0.0.1:{assigned}"
    env = {key: os.environ[key] for key in ("SystemRoot", "TEMP", "TMP") if key in os.environ}
    env.update(APP_ENV="restricted", APP_URL=base, PORT=str(assigned), DB_PATH=":memory:")
    server = subprocess.Popen(
        [shutil.which("node") or "node", "--experimental-sqlite", "server-async.mjs"],
        cwd=ROOT, env=env,
    )
    try:
        for _ in range(80):
            try:
                assert json_at(base, "/ready")["ready"]
                break
            except OSError:
                if server.poll() is not None:
                    raise
                time.sleep(0.1)
        else:
            raise RuntimeError("Mini App did not start")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=CHROME, headless=True)
            exercises(browser, base)
            if LIVE:
                screenshots(browser, base)
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=10)
    print("Chromium catalog, inventory and outage checks passed")


if __name__ == "__main__":
    main()
