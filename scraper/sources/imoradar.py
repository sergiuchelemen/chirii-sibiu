"""Imoradar24.ro — aggregator (same group as Imobiliare.ro, which itself blocks bots).

Gives us Imobiliare.ro listings (and occasionally other portals). Data lives in the
Inertia.js `data-page` attribute. Default ordering is newest first.
"""
import html as html_lib
import json
import re
from typing import List

from ..common import (Http, Listing, area_from_text, clean_text, currency_of,
                      relative_day_iso, rooms_from_text, to_float)

NAME = "imoradar"
URL = "https://www.imoradar24.ro/apartamente-de-inchiriat/judetul-sibiu/sibiu"

# Portals we already scrape directly; their copies here are skipped.
DIRECT = {"olx", "storia", "homezz", "lajumate", "ofera", "imospot"}


def _source_key(name: str) -> str:
    n = (name or "").lower()
    n = re.sub(r"\.(ro|com|net)$", "", n.strip())
    return re.sub(r"[^a-z0-9]+", "", n) or "imoradar"


def parse(page: str) -> List[Listing]:
    m = re.search(r'data-page="(\{&quot;[^"]+)"', page)
    if not m:
        raise ValueError("Imoradar: data-page not found")
    data = json.loads(html_lib.unescape(m.group(1)))
    sections = data["props"]["sections"]
    listings = next(s for s in sections if s["type"] == "results-list")["data"]["listings"]
    out = []
    for a in listings:
        srcs = a.get("sellerSources") or []
        src = next((s for s in srcs if _source_key(s.get("sourceName")) not in DIRECT), None)
        if src is None:
            continue  # only on portals we scrape directly
        hl = {h["key"]: h.get("label") for h in a.get("highlights") or []}
        loc = (a.get("location") or "").split(",")[0].strip()
        seller = (src.get("sellerType") or "").lower()
        out.append(Listing(
            source=_source_key(src.get("sourceName")),
            source_id=str(a["id"]),
            url=src.get("viewAdUrl") or a["url"],
            title=a.get("heading") or a.get("title"),
            price=to_float(src.get("price") or a.get("price")),
            currency=currency_of(src.get("price") or a.get("price")),
            rooms=rooms_from_text(hl.get("bedroom_count")) or rooms_from_text(a.get("title")),
            area=area_from_text(hl.get("usable_surface")),
            floor=hl.get("floor_number"),
            zone=loc if loc and loc.lower() != "sibiu" else None,
            images=[i["src"] for i in a.get("images") or []][:10],
            description=clean_text(a.get("descriptionPreview")),
            seller_type="agentie" if seller == "agency" else ("privat" if seller else None),
            posted_at=relative_day_iso(src.get("postedOn") or a.get("createdAt")),
        ))
    return out


def fetch(http: Http, pages: int) -> List[Listing]:
    out = []
    for p in range(1, pages + 1):
        items = parse(http.get(URL if p == 1 else f"{URL}?page={p}").text)
        out += items
        if not items and p > 1:
            break
    return out
