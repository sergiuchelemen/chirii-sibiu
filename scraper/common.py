"""Shared helpers: the Listing model, a polite HTTP session and parsing utilities."""
import html as html_lib
import json
import logging
import random
import re
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import requests

log = logging.getLogger("chirii")

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)

RO_TZ = timezone(timedelta(hours=2))  # good enough for "Azi"/"Ieri" style dates


@dataclass
class Listing:
    source: str                      # olx, storia, imobiliare, homezz, lajumate, ofera, imospot
    source_id: str
    url: str
    title: str
    price: Optional[float] = None
    currency: Optional[str] = None   # EUR / RON
    rooms: Optional[int] = None      # 1 = garsoniera / 1 camera
    area: Optional[float] = None     # m2
    floor: Optional[str] = None      # "Parter", "3", "3/4", "Mansarda" ...
    zone: Optional[str] = None       # cartier, cand e cunoscut
    images: List[str] = field(default_factory=list)
    description: Optional[str] = None
    seller_type: Optional[str] = None  # "privat" / "agentie"
    posted_at: Optional[str] = None    # ISO 8601
    # Some portals syndicate the same ad (OLX -> Storia). Key of the canonical copy, if known.
    alias_of: Optional[str] = None

    @property
    def key(self) -> str:
        return f"{self.source}:{self.source_id}"

    def to_dict(self) -> dict:
        d = asdict(self)
        d["id"] = self.key
        return d


class Http:
    """requests session with a browser UA, retries and a polite delay between calls."""

    def __init__(self, delay: float = 1.5):
        self.s = requests.Session()
        self.s.headers.update({
            "User-Agent": USER_AGENT,
            "Accept-Language": "ro-RO,ro;q=0.9,en;q=0.8",
            "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        })
        self.delay = delay
        self._last = 0.0

    def get(self, url: str, **kw) -> requests.Response:
        wait = self.delay + random.uniform(0, 0.8) - (time.time() - self._last)
        if wait > 0:
            time.sleep(wait)
        last_exc = None
        for attempt in range(3):
            try:
                r = self.s.get(url, timeout=30, **kw)
                self._last = time.time()
                if r.status_code in (429, 500, 502, 503, 504):
                    raise requests.HTTPError(f"HTTP {r.status_code}")
                r.raise_for_status()
                return r
            except requests.RequestException as e:
                last_exc = e
                time.sleep(3 * (attempt + 1))
        raise last_exc


# ---------- parsing helpers ----------

def next_data(page: str) -> dict:
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', page, re.S)
    if not m:
        raise ValueError("__NEXT_DATA__ not found")
    return json.loads(m.group(1))


def to_float(v) -> Optional[float]:
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).replace("\xa0", " ")
    m = re.search(r"\d[\d .]*(?:,\d+)?", s)
    if not m:
        return None
    num = m.group(0).replace(" ", "")
    # "1.200" -> 1200 ; "52,5" -> 52.5
    if "," in num:
        num = num.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", num):
        num = num.replace(".", "")
    try:
        return float(num)
    except ValueError:
        return None


def to_int(v) -> Optional[int]:
    f = to_float(v)
    return int(f) if f is not None else None


def currency_of(s: Optional[str]) -> Optional[str]:
    if not s:
        return None
    s = s.lower()
    if "€" in s or "eur" in s:
        return "EUR"
    if "lei" in s or "ron" in s:
        return "RON"
    return None


def clean_text(s: Optional[str], limit: int = 500) -> Optional[str]:
    if not s:
        return None
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html_lib.unescape(s)
    s = re.sub(r"[ \t\r\f\v]+", " ", s)
    s = re.sub(r"\n\s*\n+", "\n", s).strip()
    if len(s) > limit:
        s = s[:limit].rsplit(" ", 1)[0] + "…"
    return s or None


def rooms_from_text(s: Optional[str]) -> Optional[int]:
    if not s:
        return None
    t = s.lower()
    if "garsonier" in t or "studio" in t:
        return 1
    m = re.search(r"(\d)\s*(?:camere|cam\b|camera)", t)
    if m:
        return int(m.group(1))
    words = {"o camera": 1, "doua camere": 2, "două camere": 2, "trei camere": 3, "patru camere": 4}
    for w, n in words.items():
        if w in t:
            return n
    return None


def area_from_text(s: Optional[str]) -> Optional[float]:
    if not s:
        return None
    m = re.search(r"(\d{2,3}(?:[.,]\d+)?)\s*(?:mp|m²|m2|mpu)\b", s.lower())
    return to_float(m.group(1)) if m else None


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def relative_day_iso(label: str) -> Optional[str]:
    """'Azi' / 'Ieri' / '15-12-2026' / '07.12.2026 12:43' -> ISO date-time (UTC)."""
    if not label:
        return None
    label = label.strip()
    today = datetime.now(RO_TZ).replace(hour=12, minute=0, second=0, microsecond=0)
    low = label.lower()
    if low.startswith("azi"):
        dt = today
    elif low.startswith("ieri"):
        dt = today - timedelta(days=1)
    else:
        dt = None
        for fmt in ("%d-%m-%Y", "%d.%m.%Y %H:%M", "%d.%m.%Y", "%Y-%m-%d %H:%M:%S"):
            try:
                dt = datetime.strptime(label, fmt).replace(tzinfo=RO_TZ)
                break
            except ValueError:
                continue
        if dt is None:
            return None
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat()
