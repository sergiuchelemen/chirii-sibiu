"""Storia.ro — Next.js page, listings in __NEXT_DATA__ props.pageProps.data.searchAds."""
import re
from typing import List

from ..common import Http, Listing, clean_text, next_data, to_float

NAME = "storia"
URL = ("https://www.storia.ro/ro/rezultate/inchiriere/apartament/sibiu/sibiu"
       "?by=LATEST&direction=DESC&limit=72&page={page}")

NUM = {"ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5, "SIX": 6, "SEVEN": 7,
       "EIGHT": 8, "NINE": 9, "TEN": 10, "MORE": 4}
FLOORS = {"CELLAR": "Demisol", "GROUND": "Parter", "GARRET": "Mansardă", "HIGHER_10": "10+",
          "FIRST": "1", "SECOND": "2", "THIRD": "3", "FOURTH": "4", "FIFTH": "5",
          "SIXTH": "6", "SEVENTH": "7", "EIGHTH": "8", "NINTH": "9", "TENTH": "10"}


def parse(page: str) -> List[Listing]:
    out = []
    items = next_data(page)["props"]["pageProps"]["data"]["searchAds"]["items"]
    for a in items:
        if not a.get("id") or not a.get("slug"):
            continue
        m = re.search(r"-(ID\w+)$", a["slug"])
        sid = m.group(1) if m else str(a["id"])
        price = a.get("totalPrice") or a.get("rentPrice") or {}
        locs = ((a.get("location") or {}).get("reverseGeocoding") or {}).get("locations") or []
        zone = None
        if locs and locs[-1].get("locationLevel") not in ("county", "county_capital", "city"):
            zone = locs[-1].get("name")
        if zone is None:
            street = (((a.get("location") or {}).get("address") or {}).get("street") or {}).get("name")
            zone = street
        out.append(Listing(
            source=NAME,
            source_id=sid,
            url=f"https://www.storia.ro/ro/oferta/{a['slug']}",
            title=a["title"].strip(),
            price=to_float(price.get("value")),
            currency=price.get("currency"),
            rooms=NUM.get(a.get("roomsNumber") or ""),
            area=to_float(a.get("areaInSquareMeters")),
            floor=FLOORS.get(a.get("floorNumber") or "", None),
            zone=zone,
            images=[i["url"] for i in a.get("images") or []][:10],
            description=clean_text(a.get("shortDescription")),
            seller_type="privat" if a.get("isPrivateOwner") else "agentie",
            posted_at=a.get("createdAtFirst") or a.get("dateCreated"),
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
