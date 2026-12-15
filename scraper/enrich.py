"""Normalisation that applies to every source: zone detection, floor cleanup, EUR price."""
import re
import unicodedata
from typing import Optional

import requests

# Sibiu neighbourhoods / landmarks, as people write them in ads. Order matters: more
# specific names first ("Valea Aurie" before "Centru", "Hipodrom" before "Centru").
ZONES = [
    ("Centru Istoric", ["centrul istoric", "centru istoric", "piata mare", "piata mica", "orasul de jos", "orasul de sus"]),
    ("Valea Aurie", ["valea aurie"]),
    ("Calea Cisnădiei", ["calea cisnadiei", "cisnadiei"]),
    ("Calea Dumbrăvii", ["calea dumbravii", "dumbravii"]),
    ("Arhitecților", ["arhitectilor"]),
    ("Hipodrom", ["hipodrom", "cedonia", "rahovei"]),
    ("Mihai Viteazul", ["mihai viteazu", "mihai viteazul"]),
    ("Vasile Aaron", ["vasile aaron", "v aaron"]),
    ("Ștrand", ["strand", "strandului"]),
    ("Terezian", ["terezian"]),
    ("Turnișor", ["turnisor", "turnisorului"]),
    ("Lazaret", ["lazaret"]),
    ("Țiglari", ["tiglari"]),
    ("Gușterița", ["gusterita"]),
    ("Trei Stejari", ["trei stejari"]),
    ("Doamna Stanca", ["doamna stanca"]),
    ("Piața Cluj", ["piata cluj"]),
    ("Kogălniceanu", ["kogalniceanu"]),
    ("Bulevardul Victoriei", ["bd victoriei", "bulevardul victoriei", "b-dul victoriei"]),
    ("Ciresica", ["ciresica"]),
    ("Broscărie", ["broscarie"]),
    ("Calea Șurii Mari / Mici", ["surii mari", "surii mici", "calea surii"]),
    ("Șelimbăr", ["selimbar", "dedeman"]),
    ("Centru", ["ultracentral", "ultra central", "zona centrala", "central", "centru", "centrul"]),
]


def _plain(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def detect_zone(*texts: Optional[str]) -> Optional[str]:
    blob = " ".join(_plain(t) for t in texts if t)
    for name, needles in ZONES:
        for n in needles:
            if re.search(r"\b" + re.escape(n) + r"\b", blob):
                return name
    return None


def clean_floor(f: Optional[str]) -> Optional[str]:
    if not f:
        return None
    s = str(f).strip()
    s = re.sub(r"(?i)^etaj(ul)?\s*", "", s)
    low = _plain(s)
    if low.startswith("parter"):
        return "Parter"
    if low.startswith("demisol") or low.startswith("subsol"):
        return "Demisol"
    if low.startswith("mansard"):
        return "Mansardă"
    return s or None


_rate_cache = {}


def ron_per_eur() -> float:
    """Official BNR rate; falls back to a sane constant if the feed is unreachable."""
    if "v" in _rate_cache:
        return _rate_cache["v"]
    rate = 5.0
    try:
        xml = requests.get("https://www.bnr.ro/nbrfxrates.xml", timeout=15).text
        m = re.search(r'<Rate currency="EUR">([\d.]+)</Rate>', xml)
        if m:
            rate = float(m.group(1))
    except requests.RequestException:
        pass
    _rate_cache["v"] = rate
    return rate


def price_eur(price: Optional[float], currency: Optional[str]) -> Optional[float]:
    if price is None:
        return None
    if (currency or "EUR").upper() == "RON":
        return round(price / ron_per_eur())
    return round(price)
