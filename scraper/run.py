"""Scrape every source, merge into docs/data/listings.json and notify about new apartments.

    python -m scraper.run                 # normal hourly run (2 pages per source)
    python -m scraper.run --pages 8       # first fill / catch-up
    python -m scraper.run --no-notify     # don't send Telegram messages
"""
import argparse
import importlib
import json
import logging
import os
import re
import sys
import time
import unicodedata
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .common import Http, now_iso
from .enrich import clean_floor, detect_zone, price_eur
from .notify import send_new, send_test

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "docs" / "data" / "listings.json"
CONFIG = ROOT / "config.json"
SOURCES = ["olx", "storia", "imoradar", "homezz", "lajumate", "ofera", "imospot"]
KEEP_DAYS = 30  # drop listings not seen for this long

log = logging.getLogger("chirii")


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def scrape(names, pages):
    http = Http()
    found, status = [], {}
    for name in names:
        t0 = time.time()
        try:
            mod = importlib.import_module(f".sources.{name}", __package__)
            items = mod.fetch(http, pages)
            status[name] = {"ok": True, "count": len(items), "seconds": round(time.time() - t0, 1)}
            found += items
            log.info("%-9s %3d listings", name, len(items))
        except Exception as e:  # one broken site must not stop the others
            status[name] = {"ok": False, "error": f"{type(e).__name__}: {e}"[:300]}
            log.error("%-9s FAILED: %s", name, e)
    return found, status


def to_utc(iso):
    """Normalise mixed-offset timestamps so they sort correctly as strings."""
    if not iso:
        return None
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).replace(microsecond=0).isoformat()


def merge(db: dict, found, run_ts: str) -> None:
    for l in found:
        d = l.to_dict()
        d["floor"] = clean_floor(d["floor"])
        d["zone"] = d["zone"] or detect_zone(d["title"], d.get("description"))
        d["price_eur"] = price_eur(d["price"], d["currency"])
        d["posted_at"] = to_utc(d["posted_at"])
        old = db.get(d["id"])
        if old is None:
            d["first_seen"] = run_ts
            d["price_history"] = [{"date": run_ts, "price_eur": d["price_eur"]}] if d["price_eur"] else []
            db[d["id"]] = d
        else:
            hist = old.get("price_history") or []
            if d["price_eur"] and (not hist or hist[-1]["price_eur"] != d["price_eur"]):
                hist.append({"date": run_ts, "price_eur": d["price_eur"]})
            # keep fields the new scrape didn't have (e.g. description from another page)
            for k, v in d.items():
                if v not in (None, [], ""):
                    old[k] = v
            old["price_history"] = hist
            d = old
        d["last_seen"] = run_ts


def prune(db: dict) -> None:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS)).isoformat()
    for k in [k for k, v in db.items() if v.get("last_seen", "") < cutoff]:
        del db[k]


_STOP = {"de", "si", "cu", "in", "la", "zona", "sibiu", "inchiriat", "inchiriere", "apartament",
         "camere", "camera", "mp", "etaj", "pe", "din"}


def _words(title: str) -> set:
    t = unicodedata.normalize("NFKD", title.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return {w for w in re.findall(r"[a-z0-9]+", t) if w not in _STOP and len(w) > 1}


def _jaccard(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if a and b else 0.0


def group(db: dict) -> None:
    """Same apartment on several portals -> same `group` id (union-find)."""
    parent = {k: k for k in db}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    sources = {k: {v["source"]} for k, v in db.items()}

    def union(a, b):
        ra, rb = find(a), find(b)
        # A group never holds two ads from the same portal: those are different flats.
        if ra == rb or sources[ra] & sources[rb]:
            return
        parent[rb] = ra
        sources[ra] |= sources[rb]

    for k, v in db.items():
        if v.get("alias_of") in db:
            union(v["alias_of"], k)

    # Candidates: identical rooms + area + price on different portals. Those numbers alone
    # are far too common in Sibiu (400 EUR, 2 rooms, 50 m2), so also require similar titles
    # or the same neighbourhood named in both titles.
    title_zone = {k: detect_zone(v["title"]) for k, v in db.items()}
    words = {k: _words(v["title"]) for k, v in db.items()}
    buckets = defaultdict(list)
    for k, v in db.items():
        if v.get("rooms") and v.get("area") and v.get("price_eur"):
            buckets[(v["rooms"], round(v["area"]), v["price_eur"])].append(k)
    for keys in buckets.values():
        for i, a in enumerate(keys):
            for b in keys[i + 1:]:
                if db[a]["source"] == db[b]["source"]:
                    continue
                same_zone = title_zone[a] is not None and title_zone[a] == title_zone[b]
                if same_zone or _jaccard(words[a], words[b]) >= 0.6:
                    union(a, b)

    members = defaultdict(list)
    for k in db:
        members[find(k)].append(k)
    for keys in members.values():
        keys.sort(key=lambda k: (db[k]["first_seen"], k))
        gid = keys[0]
        for k in keys:
            db[k]["group"] = gid


def passes_filters(item: dict, cfg: dict) -> bool:
    f = cfg.get("notify") or {}
    p = item.get("price_eur")
    if f.get("max_price_eur") and p and p > f["max_price_eur"]:
        return False
    if f.get("min_price_eur") and p and p < f["min_price_eur"]:
        return False
    r = item.get("rooms")
    if f.get("rooms") and r and r not in f["rooms"]:
        return False
    if f.get("only_private") and item.get("seller_type") == "agentie":
        return False
    return True


def new_groups(db: dict, run_ts: str):
    by_group = defaultdict(list)
    for v in db.values():
        by_group[v["group"]].append(v)
    out = []
    for items in by_group.values():
        if all(i["first_seen"] == run_ts for i in items):
            main = items[0]
            out.append({**main,
                        "image": (main.get("images") or [None])[0],
                        "links": [(i["source"], i["url"]) for i in items]})
    out.sort(key=lambda x: x.get("posted_at") or "", reverse=True)
    return out


def sample_groups(db: dict, n: int):
    """The n most recently posted apartments, shaped like new_groups() output."""
    by_group = defaultdict(list)
    for v in db.values():
        by_group[v.get("group", v["id"])].append(v)
    out = []
    for items in by_group.values():
        main = next((i for i in items if i["id"] == i.get("group")), items[0])
        out.append({**main, "image": (main.get("images") or [None])[0],
                    "links": [(i["source"], i["url"]) for i in items]})
    out.sort(key=lambda x: x.get("posted_at") or "", reverse=True)
    return out[:n]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", type=int, default=2)
    ap.add_argument("--sources", default=",".join(SOURCES))
    ap.add_argument("--no-notify", action="store_true")
    ap.add_argument("--test-notify", type=int, metavar="N", default=0,
                    help="only send a Telegram test with the N newest apartments, no scraping")
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    cfg = load_json(CONFIG, {})
    store = load_json(DATA, {})
    db = {l["id"]: l for l in store.get("listings", [])}
    site_url = os.environ.get("SITE_URL") or cfg.get("site_url", "")

    if args.test_notify:
        samples = sample_groups(db, args.test_notify)
        return 0 if send_test(samples, site_url) else 1
    first_run = not db
    run_ts = now_iso()

    found, status = scrape([s.strip() for s in args.sources.split(",") if s.strip()], args.pages)
    if not found:
        log.error("No listings scraped from any source; keeping previous data")
        return 1
    merge(db, found, run_ts)
    prune(db)
    group(db)

    fresh = new_groups(db, run_ts)
    log.info("%d listings in store, %d new apartment(s) this run", len(db), len(fresh))
    # An ad that is new to us but was posted long ago was just bumped/promoted past our page
    # window - show it in the UI, but don't ping the phone for it.
    recent = (datetime.now(timezone.utc) - timedelta(days=3)).isoformat()
    to_send = [i for i in fresh
               if passes_filters(i, cfg) and (not i.get("posted_at") or i["posted_at"] >= recent)]
    if first_run:
        log.info("First run: not notifying about %d existing listings", len(fresh))
    elif not args.no_notify:
        send_new(to_send, site_url)

    listings = sorted(db.values(), key=lambda v: (v.get("posted_at") or v["first_seen"]), reverse=True)
    DATA.parent.mkdir(parents=True, exist_ok=True)
    header = {
        "updated_at": run_ts,
        # Listings first seen in the very first run were already online before we started
        # watching, so the UI must not present them as "new".
        "first_run_at": store.get("first_run_at") or run_ts,
        "sources": status,
        "count": len(listings),
    }
    write_store(header, listings)
    return 0


def write_store(header: dict, listings) -> None:
    """One listing per line: the file is committed hourly, so line-level diffs keep git small."""
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    head = dump(header)[:-1]
    body = ",\n".join(dump(l) for l in listings)
    DATA.write_text(f'{head},"listings":[\n{body}\n]}}\n', encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
