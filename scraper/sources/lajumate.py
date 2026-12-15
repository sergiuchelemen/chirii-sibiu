"""Lajumate.ro — Next.js page, listings in props.pageProps.adsServer (whole Sibiu county)."""
from typing import List

from ..common import Http, Listing, clean_text, next_data, relative_day_iso, to_float, to_int

NAME = "lajumate"
URL = "https://lajumate.ro/anunturi/imobiliare/apartamente-de-inchiriat?county=sibiu&page={page}"
# Image CDN used by the lajumate.ro front-end itself.
MEDIA = "https://api-preprod.lajumate.ro/opt-image/"


def parse(page: str) -> List[Listing]:
    ads = next_data(page)["props"]["pageProps"].get("adsServer") or []
    out = []
    for a in ads:
        f = {x.get("name"): x.get("value") for x in a.get("ad_fields") or []}
        city = (a.get("city") or {}).get("name") if isinstance(a.get("city"), dict) else None
        imgs = []
        for i in a.get("images") or ([a["mainImage"]] if a.get("mainImage") else []):
            if isinstance(i, dict) and i.get("path"):
                imgs.append(MEDIA + i["path"].lstrip("/") + "?w=640")
        person = (f.get("person_type") or "").lower()
        rooms = to_int(f.get("rooms"))
        out.append(Listing(
            source=NAME,
            source_id=str(a["id"]),
            url=f"https://lajumate.ro/ad/{a['slug']}-{a['id']}",
            title=a["title"],
            price=to_float(a.get("price")),
            currency=(a.get("currency") or "").upper() or None,
            rooms=rooms if rooms else None,
            area=to_float(f.get("real_estate_dimensions")),
            floor=f.get("real_estate_floor"),
            zone=city if city and city.lower() != "sibiu" else None,
            images=imgs[:10],
            description=clean_text(a.get("description")),
            seller_type=("agentie" if "jurid" in person or "agen" in person
                         else "privat" if person else None),
            posted_at=relative_day_iso(a.get("listed_at") or ""),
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
