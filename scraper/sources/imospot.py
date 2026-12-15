"""Imospot.ro — listings exposed as schema.org ItemList JSON-LD (no posting date)."""
import json
import re
from typing import List

from ..common import Http, Listing, rooms_from_text, to_float, to_int

NAME = "imospot"
URL = "https://www.imospot.ro/anunturi/inchirieri/apartamente-de-inchiriat/sibiu?page={page}"


def parse(page: str) -> List[Listing]:
    out = []
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            d = json.loads(block)
        except ValueError:
            continue
        if d.get("@type") != "ItemList":
            continue
        for el in d.get("itemListElement") or []:
            it = el.get("item") or {}
            about = it.get("about") or {}
            offer = it.get("offers") or {}
            url = it.get("url") or offer.get("url")
            if not url:
                continue
            seller = ((offer.get("seller") or {}).get("@type") or "")
            img = it.get("image")
            out.append(Listing(
                source=NAME,
                source_id=url.rstrip("/").rsplit("/", 1)[-1],
                url=url,
                title=it.get("name") or about.get("name") or "",
                price=to_float(offer.get("price")),
                currency=offer.get("priceCurrency"),
                rooms=to_int(about.get("numberOfRooms")) or rooms_from_text(it.get("name")),
                area=to_float((about.get("floorSize") or {}).get("value")),
                images=[img] if isinstance(img, str) else list(img or [])[:10],
                seller_type="agentie" if "Agent" in seller or "Organization" in seller else None,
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
