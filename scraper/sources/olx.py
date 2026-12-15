"""OLX.ro — data comes from window.__PRERENDERED_STATE__ embedded in the search page."""
import json
import re
from typing import List

from ..common import Http, Listing, clean_text, to_float

NAME = "olx"
URL = ("https://www.olx.ro/imobiliare/apartamente-garsoniere-de-inchiriat/sibiu/"
       "?search%5Border%5D=created_at%3Adesc&page={page}")

ROOMS_BY_CATEGORY = {1155: 1, 1157: 2, 1159: 3, 1161: 4}


def _state(page: str) -> dict:
    m = re.search(r'window\.__PRERENDERED_STATE__\s*=\s*("(?:[^"\\]|\\.)*")', page)
    if not m:
        raise ValueError("OLX: __PRERENDERED_STATE__ not found")
    return json.loads(json.loads(m.group(1)))


def parse(page: str) -> List[Listing]:
    out = []
    for a in _state(page)["listing"]["listing"]["ads"]:
        params = {p["key"]: p for p in a.get("params", [])}
        price = (a.get("price") or {}).get("regularPrice") or {}
        alias = None
        ext = a.get("externalUrl") or ""
        m = re.search(r"storia\.ro/.*-(ID\w+)", ext)
        if m:
            alias = f"storia:{m.group(1)}"
        loc = a.get("location") or {}
        out.append(Listing(
            source=NAME,
            source_id=str(a["id"]),
            url=a["url"],
            title=a["title"],
            price=to_float(price.get("value")),
            currency=price.get("currencyCode"),
            rooms=ROOMS_BY_CATEGORY.get((a.get("category") or {}).get("id")),
            area=to_float((params.get("m") or {}).get("normalizedValue")),
            floor=(params.get("floor") or {}).get("value"),
            zone=loc.get("districtName"),
            images=[p.split(";")[0] + ";s=1000x700" for p in a.get("photos", [])][:10],
            description=clean_text(a.get("description")),
            seller_type="agentie" if a.get("isBusiness") else "privat",
            posted_at=a.get("createdTime"),
            alias_of=alias,
        ))
    return out


def fetch(http: Http, pages: int) -> List[Listing]:
    out = []
    for p in range(1, pages + 1):
        items = parse(http.get(URL.format(page=p)).text)
        out += items
        if not items:
            break
    return out
