# Chirii Sibiu

Toate anunțurile de apartamente de închiriat din Sibiu, într-un singur loc, cu notificări pe Telegram pentru anunțurile noi.

Rulează gratuit: **GitHub Actions** citește site-urile în fiecare oră, **GitHub Pages** servește pagina, iar **Telegram** trimite notificările.

## Surse

| Sursă | Cum e citită | Observații |
|---|---|---|
| OLX.ro | JSON încorporat în pagină | anunțurile importate din Storia sunt unite cu originalul |
| Storia.ro | `__NEXT_DATA__` (Next.js) | |
| Imobiliare.ro | prin **Imoradar24.ro** | imobiliare.ro blochează accesul automat (Cloudflare), Imoradar24 e agregatorul aceluiași grup |
| Homezz.ro | `__NEXT_DATA__` | |
| Lajumate.ro | `__NEXT_DATA__` | tot județul (include Șelimbăr și alte localități) |
| Ofera.ro | HTML | |
| Imospot.ro | JSON-LD | nu are dată de publicare |

**Nu sunt incluse** Publi24, Romimo, Okazii și Proprietati.ro: au protecție anti-bot (Cloudflare) și nu încercăm să o ocolim.

Același apartament postat pe mai multe site-uri apare o singură dată. Gruparea se face după camere, suprafață și preț identice, plus titlu asemănător sau aceeași zonă menționată în titlu.

## Structură

```
scraper/
  sources/*.py   un modul pentru fiecare site: fetch(http, pages) -> [Listing]
  run.py         combină datele, deduplică, ține istoricul de preț, trimite notificări
  enrich.py      detectează zona, normalizează etajul, convertește prețul în EUR (curs BNR)
  notify.py      Telegram
docs/            site-ul static (GitHub Pages) + data/listings.json
config.json      filtre pentru notificări
```

## Rulare locală

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m scraper.run --pages 3 --no-notify   # prima rulare: populează datele
python3 -m http.server 8765 --directory docs            # deschide http://localhost:8765
```

## Pornire pe GitHub (o singură dată)

1. **Botul de Telegram**
   - În Telegram, scrie-i lui **@BotFather**: `/newbot`, alege un nume și primești un **token**.
   - Trimite-i un mesaj oarecare botului tău nou.
   - Deschide `https://api.telegram.org/bot<TOKEN>/getUpdates` și notează `chat.id`.
2. **Repo-ul**: creează un repo **public** pe GitHub (minutele de Actions și Pages sunt gratuite) și urcă proiectul.
3. **Secrets**: Settings → Secrets and variables → Actions:
   - *Secrets*: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`
   - *Variables* (opțional): `SITE_URL` = adresa paginii de la pasul 4
4. **Pages**: Settings → Pages → Source: *Deploy from a branch*, branch `main`, folder `/docs`.
5. **Prima rulare**: Actions → *Scrape listings* → *Run workflow*, cu `pages = 5`. Prima rulare doar populează datele și nu trimite notificări. De acolo, workflow-ul rulează singur în fiecare oră.

## Filtre pentru notificări

Pagina arată tot. Pe Telegram primești doar anunțurile care trec de filtrele din `config.json`:

```json
{ "notify": { "max_price_eur": 450, "min_price_eur": null, "rooms": [2, 3], "only_private": false } }
```

Nu primești notificări pentru anunțuri publicate de peste 3 zile și doar repromovate. Le vezi însă în pagină.

## Când se strică un site

Fiecare sursă rulează separat: dacă una pică, celelalte merg mai departe. Sursa căzută apare în antetul paginii ca „indisponibil: …”, iar eroarea se vede în `docs/data/listings.json` → `sources`.

Ca să testezi o singură sursă:

```bash
.venv/bin/python -m scraper.run --sources olx --pages 1 --no-notify
```

GitHub dezactivează workflow-urile programate după 60 de zile fără activitate în repo. Commit-urile orare cu date noi îl țin activ.
