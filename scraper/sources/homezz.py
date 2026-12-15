"""Homezz.ro — Next.js page, listings in props.pageProps.descriptor.results.ads."""
import re
from datetime import datetime, timezone
from typing import List

from ..common import (Http, Listing, area_from_text, next_data, relative_day_iso,
                      rooms_from_text, to_float)

NAME = "homezz"
URL = "https://www.homezz.ro/inchiriere-apartamente/sibiu-sb?sort=data:descrescator&page={page}"


def _date(a) -> str:
    v = a.get("listed_at")
    if isinstance(v, (int, float)):
        return datetime.fromtimestamp(v, timezone.utc).isoformat()
    return relative_day_iso(str(a.get("created_at") or "")) or None


def parse(page: str) -> List[Listing]:
    ads = next_data(page)["props"]["pageProps"]["descriptor"]["results"]["ads"]
    out = []
    for a in ads:
        sub = a.get("subtitle") or ""
        floor = None
        m = re.search(r"etajul\s+([^•]+)", sub)
        if m:
            floor = m.group(1).strip()
        elif "parter" in sub.lower():
            floor = "Parter"
        imgs = []
        for i in a.get("images") or []:
            srcs = i.get("sources") or []
            imgs.append(srcs[-1]["url"] if srcs else i.get("url"))
        out.append(Listing(
            source=NAME,
            source_id=str(a["id"]),
            url="https://www.homezz.ro" + a["url"],
            title=a["title"],
            price=to_float(a.get("price")),
            currency=(a.get("currency") or "").upper() or None,
            rooms=rooms_from_text(sub) or rooms_from_text(a["title"]),
            area=area_from_text(sub),
            floor=floor,
            zone=None,
            images=[i for i in imgs if i][:10],
            posted_at=_date(a),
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
