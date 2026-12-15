/* Chirii Sibiu — front-end. Reads data/listings.json; favourites, hidden, seen and filters live in localStorage. */
(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plain = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec1 = (x) => x.toFixed(1).replace(".", ",");
  const mqDesktop = matchMedia("(min-width: 900px)");

  const SRC = {
    olx: { name: "OLX", dot: "#4F8C86" },
    storia: { name: "Storia", dot: "#7C6FAE" },
    imobiliare: { name: "Imobiliare", dot: "#B5684C" },
    homezz: { name: "Homezz", dot: "#6A8A52" },
    lajumate: { name: "Lajumate", dot: "#A68A46" },
    ofera: { name: "Ofera", dot: "#A0607A" },
    imospot: { name: "Imospot", dot: "#5B7FA6" },
    publi24: { name: "Publi24", dot: "#4F74A8" },
  };
  const src = (k) => SRC[k] || { name: k.charAt(0).toUpperCase() + k.slice(1), dot: "#8A8780" };

  const svg = (w, body, extra = "") =>
    `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;
  const IC = {
    heart: (w, on) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="fill:${on ? "currentColor" : "none"}"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
    eyeOff: (w) => svg(w, '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>'),
    ext: (w) => svg(w, '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
    pin: (w) => svg(w, '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
    trend: (w) => svg(w, '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>', 'stroke-width="2"'),
    x: (w) => svg(w, '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 'stroke-width="2"'),
    left: (w) => svg(w, '<path d="m15 18-6-6 6-6"/>', 'stroke-width="2"'),
    right: (w) => svg(w, '<path d="m9 18 6-6-6-6"/>', 'stroke-width="2"'),
    back: (w) => svg(w, '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>', 'stroke-width="2"'),
    share: (w) => svg(w, '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/>', 'stroke-width="2"'),
    restore: (w) => svg(w, '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', 'stroke-width="2"'),
    home: (w) => svg(w, '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M10 21v-6h4v6"/>', 'stroke-width="1.4"'),
    check: (w) => svg(w, '<path d="M20 6 9 17l-5-5"/>', 'stroke-width="2.4"'),
    upToDate: '<svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21 24 6l18 15"/><path d="M10 18v22a2 2 0 0 0 2 2h24a2 2 0 0 0 2-2V18"/><path d="m17 29 5 5 9-10" style="stroke:var(--accent)"/></svg>',
    noResults: '<svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="21" cy="21" r="13"/><path d="m31 31 10 10"/><path d="M16 21h10"/></svg>',
    clock: '<svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M24 14v10l7 4"/></svg>',
    heartBig: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
    eyeBig: '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>',
  };

  // ---------- persisted state ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem("cs:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("cs:" + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const fav = new Set(store.get("fav", []));
  const hidden = new Set(store.get("hidden", []));
  const seen = new Set(store.get("seen", []));
  const saveSets = () => {
    store.set("fav", [...fav]); store.set("hidden", [...hidden]); store.set("seen", [...seen].slice(-5000));
  };
  const prevVisit = store.get("lastVisit", null);

  const AREAS = [0, 25, 40, 60, 80];
  const ROOMS = [["g", "Garsonieră"], ["1", "1"], ["2", "2"], ["3", "3"], ["4", "4+"]];
  const DEF = { q: "", pmin: null, pmax: null, rooms: [], amin: 0, off: [], priv: false, sort: "new" };
  let f = Object.assign({}, DEF, store.get("filters2", {}));
  let tab = "toate";
  const PAGE = 24;
  let shown = PAGE;

  let data = null;
  let apts = [];
  let byId = new Map();
  let newSince = "";
  let priceCap = 1000;
  let current = []; // apartments in the order currently shown (for prev/next in the detail view)
  let openId = null;

  // ---------- data model ----------
  const TAGS = [
    ["Centrală proprie", /centrala (proprie|termica|pe gaz|individuala)/],
    ["Decomandat", /(^|[^i])decomandat/],
    ["Mobilat", /mobilat/],
    ["Utilat", /utilat/],
    ["Parcare", /parcare|garaj/],
    ["Balcon", /balcon|terasa/],
    ["Lift", /\blift\b/],
    ["Aer condiționat", /aer conditionat|climatizare/],
    ["Prima închiriere", /prima inchiriere/],
    ["Bloc nou", /bloc nou|constructie noua|imobil nou|ansamblu rezidential/],
    ["Animale acceptate", /pet friendly|animale (de companie )?(acceptate|permise|binevenite)|accept(a|am) animale/],
    ["Fără comision", /fara comision|comision 0|0% comision|comision zero/],
  ];
  const roomsTxt = (r, key) => r == null ? null : key === "g" ? "Garsonieră" : r === 1 ? "1 cameră" : `${r} camere`;
  const sellerTxt = (s) => s === "privat" ? "Persoană fizică" : s === "agentie" ? "Agenție" : null;

  function ago(iso) {
    if (!iso) return "";
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 3600) return `acum ${Math.max(1, Math.round(s / 60))} min`;
    const h = Math.round(s / 3600);
    if (s < 86400) return h === 1 ? "acum 1 oră" : `acum ${h} ore`;
    const d = Math.round(s / 86400);
    return d === 1 ? "ieri" : `acum ${d} zile`;
  }
  const shortDate = (iso) => {
    const d = new Date(iso);
    if (new Date().toDateString() === d.toDateString()) return "azi";
    return d.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
  };

  function build(listings, firstRunAt) {
    const groups = new Map();
    for (const l of listings) {
      if (!groups.has(l.group)) groups.set(l.group, []);
      groups.get(l.group).push(l);
    }
    const out = [];
    for (const [id, items] of groups) {
      items.sort((a, b) => ((a.posted_at || a.first_seen) + a.id).localeCompare((b.posted_at || b.first_seen) + b.id));
      const main = items.find((i) => i.id === id) || items[0];
      const pick = (k) => (main[k] != null && main[k] !== "") ? main[k] : items.map((i) => i[k]).find((v) => v != null && v !== "");
      const withPhotos = items.slice().sort((a, b) => (b.images?.length || 0) - (a.images?.length || 0))[0];
      const firstSeen = items.reduce((m, i) => (i.first_seen < m ? i.first_seen : m), items[0].first_seen);
      const posted = items.map((i) => i.posted_at).filter(Boolean).sort()[0] || (firstSeen > firstRunAt ? firstSeen : null);
      const descItem = items.filter((i) => i.description).sort((a, b) => b.description.length - a.description.length)[0];
      const hist = (main.price_history || []).filter((h) => h.price_eur);
      const drop = hist.length > 1 ? hist[0].price_eur - hist[hist.length - 1].price_eur : 0;
      const text = plain(items.map((i) => `${i.title} ${i.description || ""} ${i.zone || ""}`).join(" "));
      const rooms = pick("rooms");
      const rkey = rooms == null ? null : rooms >= 4 ? "4" : rooms === 1 ? (/garsonier|studio/.test(text) ? "g" : "1") : String(rooms);
      const seller = items.some((i) => i.seller_type === "privat") ? "privat" : items.some((i) => i.seller_type === "agentie") ? "agentie" : null;
      out.push({
        id, items, main,
        title: main.title,
        eur: pick("price_eur"),
        price: main.price ?? pick("price"),
        cur: (main.currency || "EUR").toUpperCase(),
        rooms, rkey, area: pick("area"), floor: pick("floor"), zone: pick("zone"),
        images: withPhotos?.images || [],
        description: descItem?.description || "",
        descSource: descItem,
        seller, firstSeen, posted, hist, drop, text,
        sources: [...new Set(items.map((i) => i.source))],
        tags: TAGS.filter(([, re]) => re.test(text)).map(([t]) => t),
        lastSeen: items.reduce((m, i) => (i.last_seen > m ? i.last_seen : m), ""),
      });
    }
    return out;
  }

  const isNew = (a) => a.firstSeen > newSince && !seen.has(a.id);

  function matches(a, skip) {
    if (skip !== "price") {
      if (f.pmin != null && !(a.eur >= f.pmin)) return false;
      if (f.pmax != null && !(a.eur <= f.pmax)) return false;
    }
    if (f.amin && !(a.area >= f.amin)) return false;
    if (f.rooms.length && !f.rooms.includes(a.rkey)) return false;
    if (f.off.length && !a.sources.some((s) => !f.off.includes(s))) return false;
    if (f.priv && a.seller === "agentie") return false;
    if (f.q.trim()) {
      const words = plain(f.q).split(/\s+/).filter(Boolean);
      if (!words.every((w) => a.text.includes(w))) return false;
    }
    return true;
  }

  const SORTS = {
    "new": (a, b) => (b.posted || "").localeCompare(a.posted || "") || b.firstSeen.localeCompare(a.firstSeen),
    "price-asc": (a, b) => (a.eur ?? 1e9) - (b.eur ?? 1e9),
    "price-desc": (a, b) => (b.eur ?? -1) - (a.eur ?? -1),
    "sqm": (a, b) => ((a.eur && a.area) ? a.eur / a.area : 1e9) - ((b.eur && b.area) ? b.eur / b.area : 1e9),
  };

  function tabLists() {
    const vis = apts.filter((a) => !hidden.has(a.id) && matches(a));
    return {
      toate: vis,
      noi: vis.filter(isNew),
      fav: apts.filter((a) => fav.has(a.id) && !hidden.has(a.id)),
      ascunse: apts.filter((a) => hidden.has(a.id)),
    };
  }

  // ---------- price / formatting ----------
  function priceHtml(a, big) {
    if (a.price == null) return `<b>Preț la cerere</b>`;
    const main = a.cur === "RON" ? `${fmt(a.price)} lei` : `${fmt(a.price)} €`;
    const note = a.cur === "RON" && a.eur ? `<span class="pm">≈ ${fmt(a.eur)} €</span>` : "";
    return `<b>${main}</b><span class="pm">/ lună</span>${note}`;
  }
  const ppm = (a) => (a.eur && a.area) ? `${dec1(a.eur / a.area)} €/m²` : "";
  const specs = (a) => [roomsTxt(a.rooms, a.rkey), a.area && `${fmt(a.area)} m²`, a.floor && `etaj ${a.floor}`].filter(Boolean).join(" · ");
  const metaLine = (a) => [a.zone, sellerTxt(a.seller)].filter(Boolean).join(" · ");
  const floorStat = (fl) => !fl ? null : /^\d+\/\d+$/.test(fl) ? fl.replace("/", " din ") : fl;

  // ---------- rendering: header, tabs, filters ----------
  function renderHeader() {
    const upd = data ? `Actualizat ${ago(data.updated_at)}` : "Se încarcă anunțurile…";
    $$("[data-upd]").forEach((el) => { el.textContent = upd; });
    const n = apts.filter((a) => isNew(a) && !hidden.has(a.id)).length;
    const nb = $("#newBadge");
    nb.hidden = !data || n === 0;
    nb.textContent = n === 1 ? "1 nou" : `${n} noi`;
  }

  function renderTabs(lists) {
    const defs = [["toate", "Toate"], ["noi", "Noi"], ["fav", "Favorite"], ["ascunse", "Ascunse"]];
    $("#tabs").innerHTML = defs.map(([k, l]) =>
      `<button role="tab" aria-selected="${tab === k}" data-tab="${k}">${l}<span>${lists[k].length}</span></button>`).join("");
  }

  function activeFilterCount() {
    return (f.pmin != null || f.pmax != null ? 1 : 0) + (f.rooms.length ? 1 : 0) + (f.amin ? 1 : 0)
      + (f.off.length ? 1 : 0) + (f.priv ? 1 : 0);
  }

  function filterChips() {
    const chips = [];
    if (f.pmin != null || f.pmax != null) {
      const t = f.pmin != null && f.pmax != null ? `${fmt(f.pmin)} – ${fmt(f.pmax)} €` : f.pmin != null ? `min. ${fmt(f.pmin)} €` : `max. ${fmt(f.pmax)} €`;
      chips.push(["price", t]);
    }
    if (f.rooms.length) {
      const names = ROOMS.filter(([k]) => f.rooms.includes(k)).map(([k, l]) => k === "g" ? "Garsonieră" : l);
      const t = names.length === 1 && names[0] === "Garsonieră" ? "Garsonieră" : `${names.join(", ")} ${names.includes("Garsonieră") ? "" : "camere"}`.trim();
      chips.push(["rooms", t]);
    }
    if (f.amin) chips.push(["amin", `min. ${f.amin} m²`]);
    if (f.off.length) {
      const on = allSources().filter((s) => !f.off.includes(s));
      chips.push(["off", on.length <= 2 ? on.map((s) => src(s).name).join(", ") : `fără ${f.off.map((s) => src(s).name).join(", ")}`]);
    }
    if (f.priv) chips.push(["priv", "Persoane fizice"]);
    if (f.q.trim()) chips.push(["q", `„${f.q.trim()}”`]);
    return chips;
  }
  const chipHtml = ([k, t]) => `<button class="fchip" data-act="clear" data-k="${k}" aria-label="Scoate filtrul ${esc(t)}">${esc(t)}${IC.x(14)}</button>`;

  function renderChips() {
    const chips = filterChips();
    let html = chips.map(chipHtml).join("");
    if (!f.rooms.length) html += `<button class="fchip add" data-act="openFilters">+ Camere</button>`;
    else if (f.pmin == null && f.pmax == null) html += `<button class="fchip add" data-act="openFilters">+ Preț</button>`;
    $("#chips").innerHTML = data && apts.length ? html : "";
    const n = activeFilterCount();
    const b = $("#fBadge");
    b.hidden = !n; b.textContent = n;
    $("#filterBtn").setAttribute("aria-label", n ? `Filtre, ${n} active` : "Filtre");
  }

  const allSources = () => Object.keys(SRC).filter((k) => apts.some((a) => a.sources.includes(k)))
    .concat([...new Set(apts.flatMap((a) => a.sources))].filter((k) => !SRC[k]));

  function renderFilterControls() {
    // price
    const rmin = $("#rmin"), rmax = $("#rmax");
    rmin.max = rmax.max = priceCap;
    rmin.value = f.pmin ?? 0;
    rmax.value = f.pmax ?? priceCap;
    if (document.activeElement !== $("#pmin")) $("#pmin").value = f.pmin ?? "";
    if (document.activeElement !== $("#pmax")) $("#pmax").value = f.pmax ?? "";
    paintRange();
    // histogram (prices of everything else that matches)
    const pool = apts.filter((a) => !hidden.has(a.id) && a.eur && matches(a, "price"));
    const bins = new Array(24).fill(0);
    pool.forEach((a) => { bins[Math.min(23, Math.floor((a.eur / priceCap) * 24))]++; });
    const top = Math.max(1, ...bins);
    const lo = f.pmin ?? 0, hi = f.pmax ?? priceCap;
    $("#hist").innerHTML = bins.map((c, i) => {
      const mid = ((i + 0.5) / 24) * priceCap;
      return `<span class="${mid >= lo && mid <= hi ? "in" : ""}" style="height:${Math.max(2, Math.round((c / top) * 34))}px"></span>`;
    }).join("");
    // rooms
    $("#roomChips").innerHTML = ROOMS.map(([k, l]) => `<button aria-pressed="${f.rooms.includes(k)}" data-room="${k}">${l}</button>`).join("");
    // area
    const areaLbl = (a) => a ? `${a} m²` : "Oricât";
    $("#areaSeg").innerHTML = AREAS.map((a) => `<button role="radio" aria-checked="${f.amin === a}" data-area="${a}">${areaLbl(a)}</button>`).join("");
    $("#areaSel").innerHTML = AREAS.map((a) => `<option value="${a}" ${f.amin === a ? "selected" : ""}>${areaLbl(a)}</option>`).join("");
    // sources
    const srcs = allSources();
    const counts = {};
    apts.forEach((a) => { if (!hidden.has(a.id)) a.sources.forEach((s) => { counts[s] = (counts[s] || 0) + 1; }); });
    $("#srcList").innerHTML = srcs.map((s) => `<label><input type="checkbox" data-src="${s}" ${f.off.includes(s) ? "" : "checked"}>
      <span class="sdot" style="background:${src(s).dot}"></span><span class="n">${esc(src(s).name)}</span><span class="c">${counts[s] || 0}</span></label>`).join("");
    $("#srcPills").innerHTML = srcs.map((s) => {
      const on = !f.off.includes(s);
      return `<button aria-pressed="${on}" data-src="${s}" style="--d:${src(s).dot}"><span class="sdot" style="background:${src(s).dot}"></span>${esc(src(s).name)}${on ? IC.check(14) : ""}</button>`;
    }).join("");
    $("#srcCount").textContent = `${srcs.length - f.off.filter((s) => srcs.includes(s)).length} din ${srcs.length}`;
    $("#priv").checked = f.priv;
    $("#sort").value = f.sort;
    $$("[data-q]").forEach((el) => { if (document.activeElement !== el) el.value = f.q; });
  }

  function paintRange() {
    const lo = +$("#rmin").value, hi = +$("#rmax").value;
    const fill = $("#rfill");
    fill.style.left = `${(lo / priceCap) * 100}%`;
    fill.style.right = `${100 - (hi / priceCap) * 100}%`;
  }

  // ---------- rendering: list ----------
  function card(a) {
    const n = isNew(a);
    const isFav = fav.has(a.id), isHid = hidden.has(a.id);
    const first = a.items[0];
    const others = a.items.slice(1).filter((i, idx, arr) => arr.findIndex((x) => x.source === i.source) === idx && i.source !== first.source);
    const img = a.images[0];
    return `<article class="card${isHid ? " is-hidden" : ""}" data-id="${esc(a.id)}">
      <div class="phwrap">
        <button class="ph" data-act="open" aria-label="Vezi detalii: ${esc(a.title)}">
          ${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback>
            <span class="pcount">1 / ${a.images.length}</span>`
                : `<span class="nophoto">${IC.home(28)}<span>Fără fotografii</span></span>`}
          ${n ? `<span class="badge-new">NOU</span>` : ""}
        </button>
        <button class="favbtn" data-act="fav" aria-pressed="${isFav}" aria-label="${isFav ? "Scoate de la favorite" : "Adaugă la favorite"}"><span>${IC.heart(17, isFav)}</span></button>
      </div>
      <div class="c-body">
        <div class="c-row"><div class="c-price">${priceHtml(a)}</div><span class="ppm">${ppm(a)}</span></div>
        ${a.drop > 0 ? `<span class="drop">${IC.trend(13)}Preț scăzut cu ${fmt(a.drop)} €</span>` : ""}
        ${specs(a) ? `<div class="specs">${esc(specs(a))}</div>` : ""}
        <button class="c-title" data-act="open">${esc(a.title)}</button>
        ${metaLine(a) ? `<div class="meta">${IC.pin(13)}${esc(metaLine(a))}</div>` : ""}
      </div>
      <div class="c-foot">
        <div class="c-src">
          <a class="spill" href="${esc(first.url)}" target="_blank" rel="noopener"><span class="sdot" style="width:6px;height:6px;background:${src(first.source).dot}"></span>${esc(src(first.source).name)}</a>
          ${others.length ? `<span><span class="d-only">+</span><span class="m-only">și pe</span></span>${others.map((o) => `<a class="also" href="${esc(o.url)}" target="_blank" rel="noopener">${esc(src(o.source).name)}</a>`).join(", ")}` : ""}
          ${a.posted ? `<span aria-hidden="true">·</span><span class="ago${n ? " new" : ""}">${ago(a.posted)}</span>` : ""}
        </div>
        <div class="c-act">
          ${isHid ? `<button class="restore" data-act="hide">${IC.restore(16)}Restaurează</button>`
                  : `<button class="iconbtn" data-act="hide" aria-label="Ascunde anunțul" title="Ascunde">${IC.eyeOff(18)}</button>`}
          <a class="iconbtn ink" href="${esc(first.url)}" target="_blank" rel="noopener" aria-label="Deschide pe ${esc(src(first.source).name)}" title="Deschide pe ${esc(src(first.source).name)}">${IC.ext(18)}</a>
        </div>
      </div>
    </article>`;
  }

  function nextCheck() {
    if (!data) return "";
    const next = new Date(data.updated_at).getTime() + 60 * 60e3;
    const m = Math.round((next - Date.now()) / 60e3);
    return m > 1 ? `Următoarea verificare în ${m} min` : "Următoarea verificare în curând";
  }

  function emptyState(lists) {
    let ico, title, text, cta = "", extra = "", note = "";
    if (!data || !apts.length) {
      ico = IC.clock; title = "Încă nu avem anunțuri";
      text = "Prima colectare de pe OLX, Storia, Imobiliare.ro, Homezz, Lajumate, Ofera și Imospot rulează acum. Durează câteva minute.";
      cta = `<button class="btn-pri" data-act="reload">Reîncarcă</button>`; note = "Datele se actualizează automat o dată pe oră";
    } else if (tab === "noi") {
      ico = IC.upToDate; title = "Ești la zi";
      text = "Nu a apărut niciun anunț nou de la ultima ta vizită. Te anunțăm pe Telegram când apare ceva.";
      cta = `<button class="btn-pri" data-act="tab" data-tab="toate">Vezi toate cele ${lists.toate.length} anunțuri</button>`; note = nextCheck();
    } else if (tab === "fav") {
      ico = IC.heartBig; title = "Încă nu ai favorite"; text = "Atinge inimioara de pe un anunț ca să-l păstrezi aici.";
    } else if (tab === "ascunse") {
      ico = IC.eyeBig; title = "Niciun anunț ascuns"; text = "Anunțurile ascunse apar aici și pot fi restaurate.";
    } else {
      ico = IC.noResults; title = "Niciun anunț pentru filtrele tale"; text = "Încearcă un preț maxim mai mare sau scoate unul dintre filtre.";
      extra = `<div class="fchips">${filterChips().map(chipHtml).join("")}</div>`;
      cta = `<button class="btn-pri" data-act="reset">Resetează filtrele</button>`;
    }
    return `<div class="empty"><div class="ico">${ico}</div><h2>${title}</h2><p>${text}</p>${extra}${cta}${note ? `<span class="note">${note}</span>` : ""}</div>`;
  }

  function render() {
    store.set("filters2", f);
    renderHeader();
    renderChips();
    if (!data) return;
    const lists = tabLists();
    renderTabs(lists);
    const list = lists[tab].slice().sort(SORTS[f.sort]);
    $("#count").textContent = list.length === 1 ? "1 anunț" : `${fmt(list.length)} anunțuri`;
    $("#applyBtn").textContent = list.length === 1 ? "Arată 1 anunț" : `Arată ${fmt(list.length)} de anunțuri`;

    let groups;
    if (tab === "toate") {
      const n = list.filter(isNew), o = list.filter((a) => !isNew(a));
      groups = [];
      if (n.length) groups.push({ head: "Noi de la ultima vizită", cls: "new", items: n, mark: true });
      if (o.length) groups.push({ head: n.length ? "Mai devreme" : null, items: o });
    } else {
      groups = list.length ? [{ head: null, items: list }] : [];
    }
    // paginate across groups
    let left = shown;
    current = groups.flatMap((g) => g.items);
    const html = groups.map((g) => {
      const items = g.items.slice(0, Math.max(0, left));
      left -= items.length;
      if (!items.length) return "";
      const head = g.head ? `<div class="grp-h"><span class="lbl ${g.cls || ""}">${g.head}</span><span class="ln"></span>
        ${g.mark ? `<button class="linkbtn" data-act="markSeen"><span class="d-only">Marchează toate ca văzute</span><span class="m-only">Marchează văzute</span></button>` : ""}</div>` : "";
      return `<section class="grp">${head}<div class="grid">${items.map(card).join("")}</div></section>`;
    }).join("");
    $("#list").innerHTML = list.length ? html : emptyState(lists);
    $("#more").hidden = list.length <= shown;
    $("#more").textContent = `Arată mai multe (${fmt(list.length - shown)})`;
    renderFilterControls();
  }

  function renderSkeleton() {
    const one = `<div class="skcard"><div class="sk sk-ph"></div><div class="sk-b">
      <div style="display:flex;justify-content:space-between;align-items:center"><div class="sk" style="width:120px;height:26px;border-radius:8px"></div><div class="sk skl" style="width:64px"></div></div>
      <div class="sk" style="width:60%;height:16px;border-radius:6px"></div><div class="sk skl" style="width:92%"></div><div class="sk skl" style="width:70%"></div></div></div>`;
    $("#list").innerHTML = `<div class="grid" aria-busy="true">${one.repeat(6)}</div>`;
  }

  // ---------- detail ----------
  function zoneStats(a) {
    if (!a.zone || !a.rkey) return null;
    const peers = apts.filter((b) => b.zone === a.zone && b.rkey === a.rkey && b.eur && !hidden.has(b.id));
    if (peers.length < 3) return null;
    const avg = peers.reduce((s, b) => s + b.eur, 0) / peers.length;
    return { avg: Math.round(avg / 5) * 5, n: peers.length };
  }

  function detailHtml(a) {
    const n = isNew(a);
    const isFav = fav.has(a.id), isHid = hidden.has(a.id);
    const idx = current.findIndex((x) => x.id === a.id);
    const first = a.items[0];
    const bySource = a.items.filter((i, k, arr) => arr.findIndex((x) => x.source === i.source) === k);
    const imgs = a.images;
    const gal = imgs.length
      ? `<div class="gal ${imgs.length === 1 ? "one" : imgs.length === 2 ? "two" : ""}">
          ${imgs.slice(0, 3).map((u, i) => `<button class="g${i}" data-act="lightbox" data-i="${i}" aria-label="Fotografia ${i + 1}"><img src="${esc(u)}" alt="" referrerpolicy="no-referrer" data-fallback></button>`).join("")}
          ${imgs.length > 1 ? `<button class="gal-all" data-act="lightbox" data-i="0">Toate cele ${imgs.length} fotografii</button>` : ""}
        </div>`
      : "";
    const hero = `<div class="d-hero">
        ${imgs.length ? `<div class="hero-strip" id="heroStrip">${imgs.map((u, i) => `<img src="${esc(u)}" alt="Fotografia ${i + 1}" referrerpolicy="no-referrer" ${i ? 'loading="lazy"' : ""} data-act="lightbox" data-i="${i}" data-fallback>`).join("")}</div>
          <span class="hcount" id="hcount">1 / ${imgs.length}</span>`
                      : `<span class="nophoto">${IC.home(30)}<span>Fără fotografii</span></span>`}
        <div class="hero-btns">
          <button class="hbtn" data-act="close" aria-label="Înapoi la listă">${IC.back(20)}</button>
          <div class="grp2">
            <button class="hbtn" data-act="share" aria-label="Distribuie">${IC.share(18)}</button>
            <button class="hbtn" data-act="fav" aria-pressed="${isFav}" aria-label="${isFav ? "Scoate de la favorite" : "Adaugă la favorite"}">${IC.heart(18, isFav)}</button>
          </div>
        </div>
      </div>
      ${imgs.length > 1 ? `<div class="thumbs" id="thumbs">${imgs.map((u, i) => `<button aria-label="Fotografia ${i + 1}" aria-current="${i === 0}" data-act="thumb" data-i="${i}"><img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer"></button>`).join("")}</div>` : ""}`;

    const firstSrc = src(first.source).name;
    const stats = [
      ["Camere", roomsTxt(a.rooms, a.rkey)],
      ["Suprafață", a.area && `${fmt(a.area)} m²`],
      ["Etaj", floorStat(a.floor)],
      ["Preț / m²", a.eur && a.area ? `${dec1(a.eur / a.area)} €` : null],
    ];
    const hist = a.hist.length > 1 ? (() => {
      const h0 = a.hist[0], h1 = a.hist[a.hist.length - 1];
      const diff = h1.price_eur - h0.price_eur;
      const days = Math.max(1, Math.round((new Date(h1.date) - new Date(h0.date)) / 864e5));
      return `<div class="box"><div class="hrow"><h2>Istoric preț</h2><span>${diff < 0 ? "−" : "+"}${fmt(Math.abs(diff))} € în ${days} ${days === 1 ? "zi" : "zile"}</span></div>
        <div class="ph-hist"><div class="col"><span class="old">${fmt(h0.price_eur)} €</span><small>${shortDate(h0.date)}</small></div><span class="line"></span>
        <div class="col r"><b>${fmt(h1.price_eur)} €</b><small>${shortDate(h1.date)}</small></div></div></div>`;
    })() : "";
    const z = zoneStats(a);
    const zone = z ? `<div class="box"><h2>În zonă</h2><span class="zl">Media pentru ${roomsTxt(a.rooms, a.rkey).toLowerCase()} în ${esc(a.zone)}: <strong>${fmt(z.avg)} €</strong></span>
      <span class="zn">Din ${z.n} anunțuri active</span></div>` : "";

    return `
      <div class="d-top">
        <div class="d-top-l">
          <button class="iconbtn" data-act="close" aria-label="Închide">${IC.x(20)}</button>
          ${idx >= 0 ? `<span class="muted" style="font-size:14px">Anunț ${idx + 1} din ${fmt(current.length)}</span>` : ""}
        </div>
        <div class="d-top-r">
          <button class="iconbtn" data-act="prev" aria-label="Anunțul anterior" ${idx <= 0 ? "disabled" : ""}>${IC.left(18)}</button>
          <button class="iconbtn" data-act="next" aria-label="Anunțul următor" ${idx < 0 || idx >= current.length - 1 ? "disabled" : ""}>${IC.right(18)}</button>
          <span class="d-sep"></span>
          <button class="iconbtn" data-act="fav" aria-pressed="${isFav}" aria-label="${isFav ? "Scoate de la favorite" : "Adaugă la favorite"}">${IC.heart(18, isFav)}</button>
          <button class="iconbtn" data-act="hide" aria-label="${isHid ? "Restaurează anunțul" : "Ascunde anunțul"}">${isHid ? IC.restore(18) : IC.eyeOff(18)}</button>
        </div>
      </div>
      <div class="d-scroll" id="dScroll">
        ${gal}${hero}
        <div class="d-head">
          ${a.posted || n ? `<div class="d-new">${n ? `<span class="badge-new">NOU</span>` : ""}${a.posted ? `<span class="${n ? "acc" : "muted"}">${ago(a.posted)}</span>` : ""}<span class="muted">· văzut prima dată pe ${esc(firstSrc)}</span></div>` : ""}
          <div class="d-price">${priceHtml(a)}${a.drop > 0 ? `<span class="drop">${IC.trend(14)}<span class="d-only">Preț scăzut cu&nbsp;</span>−${fmt(a.drop)} €</span>` : ""}</div>
          <h1>${esc(a.title)}</h1>
          <div class="d-loc">${IC.pin(15)}${esc(a.zone ? `${a.zone}, Sibiu` : "Sibiu")}${sellerTxt(a.seller) ? `<span class="muted">·</span>${sellerTxt(a.seller)}` : ""}</div>
        </div>
        <div class="stats">${stats.map(([k, v]) => `<div><small>${k}</small><b>${esc(v || "—")}</b></div>`).join("")}</div>
        ${a.description || a.tags.length ? `<div class="d-sec">
          ${a.description ? `<h2>Din descriere</h2><p class="d-desc">${esc(a.description)}</p>
            <a class="readmore" href="${esc(a.descSource.url)}" target="_blank" rel="noopener">Citește tot pe ${esc(src(a.descSource.source).name)}</a>` : ""}
          ${a.tags.length ? `<div class="tags">${a.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
        </div>` : ""}
        ${hist || zone ? `<div class="boxes">${hist}${zone}</div>` : ""}
        <div class="d-sec">
          <h2>${bySource.length === 1 ? "Apare pe 1 site" : `Apare pe ${bySource.length} site-uri`}</h2>
          <div class="srcrows">${bySource.map((i) => `<a class="srcrow" href="${esc(i.url)}" target="_blank" rel="noopener">
            <span class="sdot" style="background:${src(i.source).dot}"></span>
            <span class="nm"><b>${esc(src(i.source).name)}</b><span>${[i.posted_at ? ago(i.posted_at) : null, sellerTxt(i.seller_type)].filter(Boolean).join(" · ") || "&nbsp;"}</span></span>
            <span class="pr">${i.price_eur ? `${fmt(i.price_eur)} €` : ""}</span>${IC.ext(18)}</a>`).join("")}</div>
        </div>
      </div>
      <div class="d-foot">
        <button class="iconbtn hidebtn" data-act="hide" aria-label="${isHid ? "Restaurează anunțul" : "Ascunde anunțul"}">${isHid ? IC.restore(20) : IC.eyeOff(20)}</button>
        <a class="btn-pri" href="${esc(first.url)}" target="_blank" rel="noopener">Deschide pe ${esc(firstSrc)}${IC.ext(16)}</a>
        ${bySource[1] ? `<a class="btn-sec alt" href="${esc(bySource[1].url)}" target="_blank" rel="noopener">Pe ${esc(src(bySource[1].source).name)}</a>` : ""}
      </div>`;
  }

  function openDetail(id, push = true) {
    const a = byId.get(id);
    if (!a) return;
    const drawer = $("#drawer");
    drawer.innerHTML = detailHtml(a);
    drawer.hidden = false;
    $("#scrim").hidden = false;
    $("#scrim").classList.remove("sheet");
    document.body.classList.add("locked");
    if (push && openId === null) history.pushState({ d: id }, "", `#${encodeURIComponent(id)}`);
    else if (push) history.replaceState({ d: id }, "", `#${encodeURIComponent(id)}`);
    openId = id;
    wireHero();
    if (!seen.has(id)) { seen.add(id); saveSets(); }
    const scroller = $("#dScroll");
    if (scroller) scroller.scrollTop = 0;
    drawer.focus?.();
  }

  function closeDetail(fromPop = false) {
    if (openId === null) return;
    openId = null;
    $("#drawer").hidden = true;
    $("#scrim").hidden = true;
    document.body.classList.remove("locked");
    if (!fromPop && history.state && history.state.d) history.back();
    render();
  }

  function refreshDetail() { if (openId) { const st = $("#dScroll")?.scrollTop; openDetail(openId, false); if ($("#dScroll")) $("#dScroll").scrollTop = st || 0; } }

  function wireHero() {
    const strip = $("#heroStrip");
    if (!strip) return;
    strip.addEventListener("scroll", () => {
      const i = Math.round(strip.scrollLeft / strip.clientWidth);
      const c = $("#hcount");
      if (c) c.textContent = `${i + 1} / ${strip.children.length}`;
      $$("#thumbs button").forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
    }, { passive: true });
  }

  // ---------- lightbox ----------
  let lb = { imgs: [], i: 0 };
  function openLightbox(imgs, i) {
    lb = { imgs, i };
    drawLightbox();
    $("#lightbox").hidden = false;
  }
  function drawLightbox() {
    const { imgs, i } = lb;
    $("#lightbox").innerHTML = `<span class="lb-count">${i + 1} / ${imgs.length}</span>
      <div class="lb-stage"><img src="${esc(imgs[i])}" alt="Fotografia ${i + 1}" referrerpolicy="no-referrer"></div>
      <button class="lb-btn lb-close" data-lb="close" aria-label="Închide fotografiile">${IC.x(22)}</button>
      ${imgs.length > 1 ? `<button class="lb-btn lb-prev" data-lb="prev" aria-label="Fotografia anterioară">${IC.left(22)}</button>
      <button class="lb-btn lb-next" data-lb="next" aria-label="Fotografia următoare">${IC.right(22)}</button>` : ""}`;
  }
  const lbStep = (d) => { lb.i = (lb.i + d + lb.imgs.length) % lb.imgs.length; drawLightbox(); };
  $("#lightbox").addEventListener("click", (e) => {
    const act = e.target.closest("[data-lb]")?.dataset.lb;
    if (act === "prev") lbStep(-1);
    else if (act === "next") lbStep(1);
    else if (act === "close" || e.target.id === "lightbox" || e.target.classList.contains("lb-stage")) $("#lightbox").hidden = true;
  });

  // ---------- filters sheet (mobile) ----------
  function openSheet() {
    $("#filters").classList.add("open");
    const s = $("#scrim"); s.hidden = false; s.classList.add("sheet");
    document.body.classList.add("locked");
  }
  function closeSheet() {
    $("#filters").classList.remove("open");
    if (openId === null) { $("#scrim").hidden = true; document.body.classList.remove("locked"); }
    $("#scrim").classList.remove("sheet");
  }

  // ---------- actions ----------
  function toggleSet(set, id) { set.has(id) ? set.delete(id) : set.add(id); saveSets(); }
  const reset = () => { f = Object.assign({}, DEF, { sort: f.sort }); shown = PAGE; render(); };

  function act(name, el, e) {
    const cardEl = el.closest(".card");
    const id = cardEl?.dataset.id || openId;
    switch (name) {
      case "open": openDetail(cardEl.dataset.id); break;
      case "fav": toggleSet(fav, id); if (cardEl) render(); else refreshDetail(); break;
      case "hide":
        toggleSet(hidden, id);
        if (cardEl) render();
        else if (hidden.has(id)) { closeDetail(); } else refreshDetail();
        break;
      case "close": closeDetail(); break;
      case "prev": case "next": {
        const i = current.findIndex((x) => x.id === openId) + (name === "next" ? 1 : -1);
        if (current[i]) openDetail(current[i].id);
        break;
      }
      case "share": {
        const a = byId.get(openId);
        const url = a.items[0].url;
        if (navigator.share) navigator.share({ title: a.title, url }).catch(() => {});
        else navigator.clipboard?.writeText(url);
        break;
      }
      case "lightbox": openLightbox(byId.get(openId).images, +el.dataset.i || 0); break;
      case "thumb": { const s = $("#heroStrip"); s?.scrollTo({ left: s.clientWidth * +el.dataset.i, behavior: "smooth" }); break; }
      case "markSeen": apts.filter(isNew).forEach((a) => seen.add(a.id)); saveSets(); render(); break;
      case "tab": tab = el.dataset.tab; shown = PAGE; render(); break;
      case "reset": reset(); break;
      case "reload": location.reload(); break;
      case "openFilters": openSheet(); break;
      case "closeFilters": closeSheet(); break;
      case "theme": {
        const dark = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", dark);
        store.set("theme", dark ? "dark" : "light");
        break;
      }
      case "clear": {
        const k = el.dataset.k;
        if (k === "price") { f.pmin = null; f.pmax = null; }
        else if (k === "rooms") f.rooms = [];
        else if (k === "amin") f.amin = 0;
        else if (k === "off") f.off = [];
        else if (k === "priv") f.priv = false;
        else if (k === "q") f.q = "";
        shown = PAGE; render();
        break;
      }
      default: return false;
    }
    e.preventDefault();
    return true;
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el) { act(el.dataset.act, el, e); return; }
    const t = e.target.closest("[data-tab]");
    if (t && t.closest("#tabs")) { tab = t.dataset.tab; shown = PAGE; render(); return; }
    const r = e.target.closest("[data-room]");
    if (r) { const k = r.dataset.room; f.rooms = f.rooms.includes(k) ? f.rooms.filter((x) => x !== k) : [...f.rooms, k]; shown = PAGE; render(); return; }
    const ar = e.target.closest("[data-area]");
    if (ar) { f.amin = +ar.dataset.area; shown = PAGE; render(); return; }
    const sp = e.target.closest("#srcPills [data-src]");
    if (sp) { toggleSource(sp.dataset.src); return; }
    if (e.target.id === "scrim") { if ($("#filters").classList.contains("open")) closeSheet(); else closeDetail(); }
  });

  function toggleSource(s) {
    f.off = f.off.includes(s) ? f.off.filter((x) => x !== s) : [...f.off, s];
    if (allSources().every((x) => f.off.includes(x))) f.off = []; // never filter out everything
    shown = PAGE; render();
  }
  $("#srcList").addEventListener("change", (e) => { if (e.target.dataset.src) toggleSource(e.target.dataset.src); });

  // images that fail to load -> placeholder
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName !== "IMG" || !img.hasAttribute("data-fallback")) return;
    const ph = document.createElement("span");
    ph.className = "nophoto";
    ph.innerHTML = `${IC.home(28)}<span>Fotografie indisponibilă</span>`;
    img.replaceWith(ph);
  }, true);

  let qTimer;
  $$("[data-q]").forEach((inp) => inp.addEventListener("input", () => {
    f.q = inp.value;
    $$("[data-q]").forEach((o) => { if (o !== inp) o.value = inp.value; });
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { shown = PAGE; render(); }, 150);
  }));
  $("#sort").addEventListener("change", (e) => { f.sort = e.target.value; shown = PAGE; render(); });
  $("#areaSel").addEventListener("change", (e) => { f.amin = +e.target.value; shown = PAGE; render(); });
  $("#priv").addEventListener("change", (e) => { f.priv = e.target.checked; shown = PAGE; render(); });

  const numOrNull = (v) => { const n = parseInt(String(v).replace(/\D/g, ""), 10); return Number.isFinite(n) && n > 0 ? n : null; };
  $("#pmin").addEventListener("input", (e) => { f.pmin = numOrNull(e.target.value); shown = PAGE; render(); });
  $("#pmax").addEventListener("input", (e) => { f.pmax = numOrNull(e.target.value); shown = PAGE; render(); });
  ["rmin", "rmax"].forEach((id) => $("#" + id).addEventListener("input", () => {
    let lo = +$("#rmin").value, hi = +$("#rmax").value;
    if (lo > hi) { if (id === "rmin") lo = hi; else hi = lo; $("#rmin").value = lo; $("#rmax").value = hi; }
    f.pmin = lo > 0 ? lo : null;
    f.pmax = hi < priceCap ? hi : null;
    shown = PAGE; render();
  }));
  $("#more").addEventListener("click", () => { shown += PAGE; render(); });

  document.addEventListener("keydown", (e) => {
    if (!$("#lightbox").hidden) {
      if (e.key === "Escape") $("#lightbox").hidden = true;
      if (e.key === "ArrowLeft") lbStep(-1);
      if (e.key === "ArrowRight") lbStep(1);
      return;
    }
    if (openId) {
      if (e.key === "Escape") closeDetail();
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
      if (e.key === "ArrowLeft") act("prev", document.body, e);
      if (e.key === "ArrowRight") act("next", document.body, e);
    } else if (e.key === "Escape" && $("#filters").classList.contains("open")) closeSheet();
  });
  window.addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (id && byId.has(id)) openDetail(id, false);
    else closeDetail(true);
  });
  mqDesktop.addEventListener?.("change", () => { closeSheet(); });

  // refresh relative times once a minute
  setInterval(() => { if (data && openId === null) renderHeader(); }, 60e3);

  // ---------- boot ----------
  renderSkeleton();
  fetch("data/listings.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((json) => {
      data = json;
      const firstRunAt = json.first_run_at || "";
      newSince = prevVisit || new Date(Date.now() - 24 * 3600e3).toISOString();
      if (newSince < firstRunAt) newSince = firstRunAt; // the initial bulk import is not "new"
      apts = build(json.listings || [], firstRunAt);
      byId = new Map(apts.map((a) => [a.id, a]));
      const prices = apts.map((a) => a.eur).filter(Boolean).sort((a, b) => a - b);
      priceCap = prices.length ? Math.ceil(prices[Math.floor(prices.length * 0.97)] / 100) * 100 : 1000;
      if (apts.some(isNew)) tab = "toate";
      render();
      store.set("lastVisit", json.updated_at);
      const id = decodeURIComponent(location.hash.slice(1));
      if (id && byId.has(id)) { history.replaceState({ d: id }, "", location.hash); openId = null; openDetail(id, false); openId = id; }
    })
    .catch(() => {
      data = null;
      $("#list").innerHTML = emptyState({ toate: [] });
      $$("[data-upd]").forEach((el) => { el.textContent = "Nicio actualizare încă"; });
      $$(".upd .dot").forEach((d) => d.classList.add("off"));
    });
})();
