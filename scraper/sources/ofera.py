"""Ofera.ro — classic server-rendered HTML list (default order: newest)."""
import re
from typing import List
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from ..common import (Http, Listing, area_from_text, clean_text, currency_of,
                      relative_day_iso, rooms_from_text, to_float)

NAME = "ofera"
BASE = "https://www.ofera.ro"
URL = BASE + "/imobiliare/apartamente-de-inchiriat/sibiu?page={page}"


def parse(page: str) -> List[Listing]:
    soup = BeautifulSoup(page, "html.parser")
    out = []
    for card in soup.select("div.c-list-ad-container"):
        a = card.select_one("a[href*='/anunt/']")
        if not a:
            continue
        href = a["href"]
        m = re.search(r"ID(\d+)", href)
        if not m:
            continue
        title_el = card.select_one(".c-list-ad-container__title")
        title = title_el.get_text(" ", strip=True) if title_el else a.get("title", "")
        desc_el = card.select_one(".c-list-ad-container__description")
        desc = desc_el.get_text(" ", strip=True) if desc_el else None
        price_el = card.select_one(".c-list-ad-container__price")
        price_txt = price_el.get_text(" ", strip=True) if price_el else ""
        time_el = card.select_one(".c-list-ad-container__time-info")
        img = card.select_one("img")
        out.append(Listing(
            source=NAME,
            source_id=m.group(1),
            url=urljoin(BASE, href),
            title=title,
            price=to_float(price_txt),
            currency=currency_of(price_txt),
            rooms=rooms_from_text(title) or rooms_from_text(desc),
            area=area_from_text(title) or area_from_text(desc),
            images=[img["src"]] if img and img.get("src") else [],
            description=clean_text(desc),
            posted_at=relative_day_iso(time_el.get_text(" ", strip=True)) if time_el else None,
        ))
    return out


def fetch(http: Http, pages: int) -> List[Listing]:
    out, seen = [], set()
    for p in range(1, pages + 1):
        items = [i for i in parse(http.get(URL.format(page=p)).text) if i.source_id not in seen]
        seen.update(i.source_id for i in items)
        out += items
        if not items:
            break
    return out
