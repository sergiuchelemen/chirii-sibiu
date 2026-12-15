"""Telegram notifications for new listings (no-op when the bot isn't configured).

Never log a requests exception or URL here: the bot token is part of the API URL, and the
GitHub Actions logs of a public repository are public.
"""
import html
import logging
import os
from typing import List, Optional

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


def _config():
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    return (token, chat) if token and chat else (None, None)


def _post(token: str, method: str, data: dict) -> Optional[str]:
    """Call the Bot API. Returns None on success, otherwise Telegram's error text (token-free)."""
    try:
        r = requests.post(f"https://api.telegram.org/bot{token}/{method}", data=data, timeout=30)
    except requests.RequestException as e:
        return f"network error ({type(e).__name__})"
    if r.ok:
        return None
    try:
        return f"HTTP {r.status_code}: {r.json().get('description', '')}"
    except ValueError:
        return f"HTTP {r.status_code}"


def _send_item(token: str, chat: str, item: dict) -> Optional[str]:
    cap = _caption(item)
    if item.get("image"):
        if _post(token, "sendPhoto", {"chat_id": chat, "photo": item["image"], "caption": cap,
                                      "parse_mode": "HTML"}) is None:
            return None
    return _post(token, "sendMessage", {"chat_id": chat, "text": cap, "parse_mode": "HTML"})


def send_new(items: List[dict], site_url: str = "") -> None:
    token, chat = _config()
    if not token or not items:
        if items:
            log.info("Telegram not configured; %d new listing(s) not sent", len(items))
        return
    for item in items[:MAX_PER_RUN]:
        err = _send_item(token, chat, item)
        if err:
            log.warning("Telegram send failed: %s", err)
    rest = len(items) - MAX_PER_RUN
    if rest > 0:
        text = f"…și încă {rest} anunțuri noi."
        if site_url:
            text += f' <a href="{html.escape(site_url)}">Vezi toate</a>'
        _post(token, "sendMessage", {"chat_id": chat, "text": text, "parse_mode": "HTML"})


def send_test(items: List[dict], site_url: str = "") -> bool:
    """Send a test message plus a few sample listings. Returns False (and explains why) on failure."""
    token, chat = _config()
    if not token:
        log.error("Test failed: secrets TELEGRAM_BOT_TOKEN and/or TELEGRAM_CHAT_ID are not set "
                  "(Settings → Secrets and variables → Actions).")
        return False
    intro = "🧪 <b>Test Chirii Sibiu</b>\nDacă vezi mesajul ăsta, notificările merg. Mai jos, ultimele anunțuri:"
    if site_url:
        intro += f'\n<a href="{html.escape(site_url)}">Deschide site-ul</a>'
    err = _post(token, "sendMessage", {"chat_id": chat, "text": intro, "parse_mode": "HTML"})
    if err:
        hint = ""
        if "401" in err:
            hint = " → tokenul e greșit (verifică TELEGRAM_BOT_TOKEN)."
        elif "chat not found" in err.lower() or "400" in err:
            hint = " → chat ID greșit, sau nu ai apăsat Start / nu i-ai scris botului încă."
        elif "403" in err:
            hint = " → botul nu are voie să-ți scrie: deschide-l în Telegram și apasă Start."
        log.error("Test failed: %s%s", err, hint)
        return False
    for item in items:
        err = _send_item(token, chat, item)
        if err:
            log.warning("Sample listing failed: %s", err)
    log.info("Test sent: intro + %d sample listing(s)", len(items))
    return True
