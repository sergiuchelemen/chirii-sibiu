"""Telegram notifications for new listings (no-op when the bot isn't configured)."""
import html
import logging
import os
from typing import List

import requests

log = logging.getLogger("chirii")

MAX_PER_RUN = 15
SOURCE_LABELS = {
    "olx": "OLX", "storia": "Storia", "imobiliare": "Imobiliare.ro", "homezz": "Homezz",
    "lajumate": "Lajumate", "ofera": "Ofera", "imospot": "Imospot", "publi24": "Publi24",
}


def label(source: str) -> str:
    return SOURCE_LABELS.get(source, source.capitalize())


def _caption(item: dict) -> str:
    bits = []
    if item.get("rooms"):
        bits.append("garsonieră" if item["rooms"] == 1 else f"{item['rooms']} camere")
    if item.get("area"):
        bits.append(f"{item['area']:g} m²")
    if item.get("floor"):
        bits.append(f"etaj {item['floor']}")
    price = f"{item['price_eur']:g} €" if item.get("price_eur") else "preț nespecificat"
    lines = [f"<b>{html.escape(price)}</b> · {html.escape(' · '.join(bits))}" if bits else f"<b>{price}</b>",
             html.escape(item["title"][:150])]
    if item.get("zone"):
        lines.append(f"📍 {html.escape(item['zone'])}")
    links = [f'<a href="{html.escape(u)}">{html.escape(label(s))}</a>' for s, u in item["links"]]
    seller = {"privat": " · proprietar", "agentie": " · agenție"}.get(item.get("seller_type") or "", "")
    lines.append("🔗 " + " | ".join(links) + seller)
    return "\n".join(lines)


def send_new(items: List[dict], site_url: str = "") -> None:
    token = os.environ.get("TELEGRAM_BOT_TOKEN")
    chat = os.environ.get("TELEGRAM_CHAT_ID")
    if not token or not chat or not items:
        if items:
            log.info("Telegram not configured; %d new listing(s) not sent", len(items))
        return
    api = f"https://api.telegram.org/bot{token}"
    for item in items[:MAX_PER_RUN]:
        cap = _caption(item)
        try:
            if item.get("image"):
                r = requests.post(f"{api}/sendPhoto", timeout=30, data={
                    "chat_id": chat, "photo": item["image"], "caption": cap, "parse_mode": "HTML"})
                if r.ok:
                    continue
            requests.post(f"{api}/sendMessage", timeout=30, data={
                "chat_id": chat, "text": cap, "parse_mode": "HTML",
                "disable_web_page_preview": "false"}).raise_for_status()
        except requests.RequestException as e:
            log.warning("Telegram send failed: %s", e)
    rest = len(items) - MAX_PER_RUN
    if rest > 0:
        text = f"…și încă {rest} anunțuri noi."
        if site_url:
            text += f' <a href="{html.escape(site_url)}">Vezi toate</a>'
        requests.post(f"{api}/sendMessage", timeout=30,
                      data={"chat_id": chat, "text": text, "parse_mode": "HTML"})
