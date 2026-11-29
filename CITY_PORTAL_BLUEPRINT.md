# CITY PORTAL BLUEPRINT (India Edition — Autonomous One-Shot Spec)

> **Purpose:** Hand this file + a pair of coordinates (`lat, lon`) to an autonomous AI coding agent to research, design, build, populate, and verify a bespoke, production-grade civic portal for **any Indian town or city**—inspired by the craft, speed, and depth of **Puttur City**, without blindly cloning town-specific features.
>
> **Execution Mode:** **Fully autonomous, one-shot (no human-in-the-loop).** Do not pause to ask the user for section approval or design choices. Make informed, defensible decisions, verify everything yourself, and document your choices in `BUILD_REPORT.md`.

---

## 0. Input Parameters

Fill in before running (only `Coordinates` is strictly required):

```yaml
coordinates: "<LAT>, <LON>"        # e.g. "12.9716, 77.5946" or "26.9124, 75.7873"
city_name: "<OPTIONAL>"            # Auto-resolved from coordinates if omitted
domain: "<OPTIONAL>"               # e.g. "jaipurcity.vercel.app"
repo_url: "<OPTIONAL>"
available_keys: []                 # Optional list of env var NAMES already available (e.g. [DATA_GOV_API_KEY, TMDB_API_KEY])
```

---

## 1. Starter Template Repo Map (Save Tokens — Do Not Reinvent)

This blueprint runs inside the **City Portal Starter Template** (a stripped-down, city-agnostic extraction of the Puttur City architecture). **Reuse the template's shell and engines as-is**; spend your effort on city research, section curation, real data pipelines, visual identity, map/atlas data, and the custom Easter egg.

```text
.
├── site.config.json               # [CUSTOMIZE] City identity, coords, locale, enabledSections
├── index.html                     # [CUSTOMIZE] Title/meta, SVG crest, hero art, enabled section slots
├── map.html                       # [KEEP SHELL] Illustrated map page (plug in city data + easter egg)
├── atlas.html                     # [KEEP SHELL] Thematic Civic Data Atlas page (plug in boundaries + themes)
├── src/
│   ├── styles.css                 # [CUSTOMIZE TOKENS ONLY] Override palette & fonts at top; keep layout/grid
│   ├── main.js                    # [CUSTOMIZE] Wire enabled cards + city-specific wildcard renderers
│   ├── i18n.js                    # [CUSTOMIZE] EN + local Indic language dictionary
│   ├── map.js / map.css           # [KEEP ENGINE] Pan/zoom/pinch-touch/filter/bottom-sheet viewer
│   ├── atlas.js / atlas.css       # [KEEP ENGINE] Choropleth polygons + overlay toggles + GPS Locate Me
│   ├── easter-egg.js              # [CREATE/REPLACE] City-specific interactive map toy (mobile + desktop)
│   └── share.js / analytics.js    # [KEEP AS-IS]
├── data/
│   ├── city_profile.json          # [CREATE] Output of Phase 1 reconnaissance
│   ├── map_geo.json               # [GENERATE] Output of scripts/build_map_data.py (< 600 KB)
│   ├── map_places.json            # [CREATE] Curated landmarks or major neighborhoods (tier-scaled)
│   ├── atlas_snapshot.json        # [GENERATE] Admin polygons + overlays for atlas.html
│   ├── atlas_enrichment.json      # [GENERATE] Choropleth metrics (growth, groundwater, heat, etc.)
│   └── *.json                     # [GENERATE] One JSON per enabled card (weather, rates, news, etc.)
├── scripts/
│   ├── cloud_refresh.py           # [CUSTOMIZE LIST] Register only this city's enabled live fetchers
│   ├── build_map_data.py          # [CUSTOMIZE BBOX/FILTER] Tier-scaled OSM/Overpass map builder
│   ├── fetch_*.py                 # [CREATE/ADAPT] Live fetchers with graceful fallback
│   ├── validate_events.py         # [KEEP/ADAPT]
│   ├── validate_people.py         # [KEEP/ADAPT]
│   └── generate_share_pages.mjs   # [KEEP AS-IS]
└── public/assets/
    ├── hero-light.webp/.jpg       # [CREATE] City landmark watercolor/editorial art (light)
    └── hero-dark.webp/.jpg        # [CREATE] City landmark watercolor/editorial art (dark)
```

*(If running in an empty directory without the starter template, scaffold this exact structure from scratch following the invariants below.)*

---

## 2. Core Architectural Invariants (Never Compromise)

Every city portal built from this blueprint MUST preserve these engineering & UX invariants:

1. **Zero-Bloat Static Stack:** Vanilla HTML/CSS/ES Modules + Vite (`vite build`) + modular `data/*.json` files + Python 3 data fetchers (`scripts/fetch_*.py`). No heavy SPA frameworks unless genuinely needed.
2. **Zero-Fabrication Rule:** Never invent live numbers, phone numbers, elected officials, APMC/fuel rates, or fake news/events. Every factual datum must come from a live API/scrape or a verified web search with a stored `sourceUrl` and `fetchedAt`. If a live source cannot be reliably fetched, either use verified static civic data (for slow-changing info) or **cleanly omit the section**.
3. **Graceful Fallback Pipeline:** Every `scripts/fetch_*.py` must load the existing `data/<file>.json` first and preserve the last-known-good data if an upstream API times out, returns empty, or geo-blocks. Include a `scripts/cloud_refresh.py` entrypoint (designed for GCP `asia-south1` Mumbai or Vercel Mumbai, since Indian government sites often geo-block US runners).
4. **Universal UX Shell:**
   - **Bilingual Toggle:** English (`EN`) + the state's primary regional language (with the matching `Noto Sans <Script>` Google Font, e.g., Kannada, Devanagari, Tamil, Telugu, Malayalam, Bengali, Gujarati, Gurmukhi, Odia).
   - **Light & Dark Theme:** Instant toggle persisted in `localStorage` with zero flash-of-wrong-theme.
   - **Instant Search (`/`):** Keyboard-accessible search modal indexing all active sections (contacts, places, transit, rates, facts, people, etc.).
   - **Header Emergency SOS Drawer:** One-tap dialable local emergency numbers (Police, Ambulance, Fire, Women/Child Helpline, Local Hospitals, Disaster/Civic Helpline).
   - **Launch Splash (Optional/Subtle):** Once-per-session welcome splash with the city's custom SVG landmark crest and native-script greeting, auto-dismissing in ~1.8s (skip on tap/key).
   - **Shareable Metadata & OG Cards:** Clean Open Graph tags and generated share preview images.
5. **Mobile & Desktop First-Class Optimization:** Indian city portals receive 70%+ mobile traffic alongside desktop explorers. Both viewports are equal-priority citizens (see Section 7).

---

## 3. Phase 1 — Autonomous Reconnaissance (`data/city_profile.json`)

Start by reverse-geocoding the coordinates and researching the city. Write your findings to `data/city_profile.json`:

- **Identity:** City name (English + native script), District, State, primary PIN code(s), population estimate, timezone (`Asia/Kolkata`).
- **City Tier Classification** (drives section selection, map scale, and atlas design):
  - **Tier 1 — Town / Taluk HQ** (pop. < 200k, footprint ~5–8 km; e.g., Puttur, Udupi, Madikeri, Hampi)
  - **Tier 2 — Mid-Size City** (pop. 200k–1.5M, footprint ~12–20 km; e.g., Mysuru, Mangaluru, Udaipur, Kochi, Chandigarh)
  - **Tier 3 — Metro / Megacity** (pop. > 1.5M, footprint ~25–45 km; e.g., Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Kolkata, Pune, Jaipur)
- **Character Tags** (pick 2–4): `agricultural`, `coastal`, `tech-hub`, `heritage`, `pilgrimage`, `hill-station`, `industrial`, `education-hub`, `arid`, `riverfront`.
- **Visual Identity:**
  - **Iconic Landmark** (for the SVG crest + hero watercolor artwork)
  - **Color Palette:** 1 culturally grounded primary accent + complementary tint (avoid generic blue; e.g., Terracotta Pink for Jaipur, Botanical Green + Metro Purple for Bengaluru, Coastal Teal for Kochi/Mangaluru, Heritage Gold/Maroon for Mysuru, Tram Yellow/Sienna for Kolkata).
- **Signature Easter Egg Concept:** A locally iconic vehicle or cultural motif for the interactive map (see Section 6.3).

---

## 4. Phase 2 — Adaptive Section Selection & India Source Discovery

Do **not** blindly copy all sections from Puttur City. Evaluate each section against the city's Tier and Character:

### 4.1 Section Decision Matrix

| Section | Inclusion Rule | Adaptation Notes |
| :--- | :--- | :--- |
| **Today at a Glance Strip** | **Always On** | Compact top strip showing 3–5 highest-signal live metrics (Temp/Rain, AQI, Petrol, top alert/status). |
| **Weather & Alerts** | **Always On** | **Open-Meteo** (free, no API key, works globally by lat/lon) + IMD/rain/heat alerts. Add **AQI** prominently for Tier 2/3 cities (Open-Meteo Air Quality API / CPCB). |
| **Fuel & Gold Rates** | **Always On** | Daily Petrol, Diesel, LPG, and 22K/24K Gold rates for the city/state. |
| **Local News** | **Always On** | Curated headlines from Google News RSS (city-scoped) + 1–2 respected local outlets. **Always credit and link out; never host full article bodies.** |
| **Local Events** | **Always On** | Major civic, cultural, festival, and city events (filter out spam; validate dates with `validate_events.py`). |
| **Emergency & SOS** | **Always On** | Verified national + state + city-specific police, hospital, fire, municipal, and utility helplines. |
| **Transit** | **Always On** | **Tier 1:** Major train & bus stands/routes. **Tier 2/3:** Metro/suburban rail lines, airport connectivity, major bus terminals, intercity rail hubs. |
| **Civic & Elected Leaders** | **Always On** | Verified MP, MLA(s), Mayor/Municipal Commissioner/DC, plus official civic portals (e.g., BBMP/BMC/JMC/Panchayat). |
| **Know [City]: Facts & Notable People** | **Always On** | 8–12 crisp, verified trivia/heritage facts + 10–16 notable people (with Wikimedia/public-domain portraits verified by `validate_people.py`). |
| **Mandi / APMC Rates** | **Conditional** | **Include** for Tier 1/2 `agricultural` trade hubs (Agmarknet / `data.gov.in`). **Skip** for pure Tier 3 metros. |
| **Power Cuts / Utility Outages** | **Conditional** | **Include** only if the local DISCOM (MESCOM, BESCOM, MSEDCL, TANGEDCO, TSSPDCL, etc.) has a reliable, scrapeable outage feed. Otherwise omit cleanly. |
| **Movies / Showtimes** | **Conditional** | **Include** for Tier 1 towns (1–4 cinemas where showtimes are genuinely useful). **Skip** for Tier 3 metros (too noisy/fragmented). |
| **City Wildcard Card (0–2 max)** | **Agent's Choice** | Invent 1–2 high-value cards unique to the city if backed by real data—e.g., **Metro/Suburban Rail Live Guide** (Bengaluru/Mumbai), **Beach/Tide & Coastal Conditions** (Mangaluru/Goa/Kochi), **Temple Darshan / Ghat Aarti Timings** (Varanasi/Udupi/Tirupati), **Hill Pass / Weather Advisory** (Shimla/Ooty/Leh), **Lake & Reservoir Levels** (Chennai/Bengaluru). |

### 4.2 India Open-Data Ecosystem (Preferred Sources)

- **Weather & AQI:** Open-Meteo Forecast API + Open-Meteo Air Quality API (zero-key, reliable, JSON).
- **Boundaries & GIS:** DataMeet India (`github.com/datameet/Municipal_Spatial_Data`, `maps`), OpenCity.in (Bengaluru, Chennai, Mumbai, etc.), State GIS portals (e.g., KGIS for Karnataka), OSM / Overpass API.
- **Thematic Atlas Data:** CGWB (Central Ground Water Board), NASA VIIRS Night-Time Lights (urban growth), Google Open Buildings (built-up density), CPCB (air quality stations), eGramSwaraj (Tier 1 GP budgets), OpenCity / Smart Cities Open Data Portal (`smartcities.data.gov.in`).
- **Agri / Commodities:** `api.data.gov.in` (Agmarknet).
- **News:** Google News RSS (`news.google.com/rss/search?q=<City>+India&hl=en-IN&gl=IN&ceid=IN:en`) + reputable local RSS feeds.
- **People & Facts:** Wikipedia / Wikidata REST APIs + Wikimedia Commons (verify image licenses & HTTP 200).

### 4.3 API Key & Data Source Protocol (Keyless-First, Free-Key-Ready)

Because portals refresh only **twice a day**, free-tier APIs are practically unlimited. Follow this 3-tier priority for every live section so builds **never block** while still letting you wire up high-value APIs:

1. **Tier A — Keyless Public Sources First:** Prefer reliable zero-key sources whenever available so the site launches live on day one.
2. **Tier B — Already-Available Keys:** If a source requires an env var listed in `available_keys` (or already set in the environment), wire and run it immediately.
3. **Tier C — Newly Discovered Free-Tier Key-Gated APIs:** If you discover a great, documented API that has a **verified free tier** (easily covering 2 refreshes/day) but the key is not yet present:
   - **Research the official response schema** and **code the full fetcher (`scripts/fetch_<name>.py`) + frontend card anyway**.
   - **Never fabricate sample live data** and **never break the build**: when `os.getenv("<KEY>")` is missing, gracefully fall back to a keyless secondary source (if one exists) or leave the card cleanly hidden (`hidden`) until the first keyed refresh succeeds.
   - **Document it in `.env.example` and `BUILD_REPORT.md`** under **"Keys Needed to Activate Live Sources"** with:
     - Exact env var name
     - Direct free signup URL + confirmation that 2 refreshes/day fits the free tier
     - What section/upgrade it activates
     - Exact one-line verification command (e.g., `KEY=... python3 scripts/fetch_<name>.py --verbose`)

---

## 5. Phase 3 — Visual Identity & Asset Creation

Every city must feel handcrafted, never like a find-and-replace reskin:

1. **Design Tokens (`src/styles.css`):** Define semantic CSS custom properties (`--bg`, `--surface`, `--ink`, `--muted`, `--accent`, `--accent-soft`, `--border`) for both `:root` (light) and `[data-theme="dark"]`, tuned to the city's palette from `city_profile.json`. Ensure WCAG AA contrast (≥ 4.5:1) in both themes.
2. **Typography:** Pair an expressive display font (e.g., `Bricolage Grotesque`, `Fraunces`, or `Plus Jakarta Sans`) + clean UI sans (`Inter`) + the regional `Noto Sans <Script>`.
3. **Hero Artwork & Crest:**
   - Craft a clean, recognizable **SVG landmark crest** (64×64 viewBox) for the header, splash, and favicon.
   - Generate or craft **light and dark hero watercolor/editorial illustrations** of the city's signature landmark (saved as optimized `.webp` + `.jpg` fallbacks in `public/assets/`). If no image-generation tool is available, craft a layered, atmospheric editorial SVG illustration.
4. **Configuration (`site.config.json`):** Store `siteName`, `nativeName`, `domain`, `canonicalUrl`, `tagline`, `region`, `pinCode`, `locale`, `currency`, `coordinates`, and `enabledSections`.

---

## 6. Phase 4 — The Two-Map Architecture (Adaptive to City Scale)

Carry forward the **Two-Map Pattern** from Puttur City, adapting both maps to the city's scale and data reality:

### 6.1 Map 1: Interactive Illustrated City Map (`map.html`)
*Purpose: Playful, spatial, cultural exploration of the city.*

- **Static Build Script (`scripts/build_map_data.py`):** Project real OpenStreetMap geometry onto a fixed `2400 × 2350` canvas using aspect-corrected equirectangular projection into `data/map_geo.json`.
- **Strict Tier Scaling Budgets:**

| Tier | BBox Span | OSM Source & Road Filter | Water / Transit | Curated `map_places.json` |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1 (Town)** | 5–8 km | OSM 0.6 `/map.json` (fallback Overpass): `trunk\|primary\|secondary\|tertiary\|unclassified\|residential` | Rivers, ponds, rail | **20–30 granular landmarks** (temples, colleges, bus stand, market, cinema, parks) |
| **Tier 2 (Mid-Size)** | 12–20 km | Overpass QL: `trunk\|primary\|secondary\|tertiary` | Rivers, lakes, coastline, rail | **20–25 major hubs & iconic landmarks** |
| **Tier 3 (Metro)** | 25–45 km | Overpass QL: `motorway\|trunk\|primary` + major `secondary` only (NO residential streets) | Major lakes/rivers, **Metro & Suburban Rail lines** | **18–25 major neighborhoods/areas** (e.g., Indiranagar, Koramangala, Whitefield) + **8–10 signature landmarks** |

- **Hard Performance Ceiling:** Simplify polylines so `data/map_geo.json` stays **under 600 KB** and renders smoothly at 60fps on mobile.
- **Interactive Features:** Smooth pan/zoom (mouse drag + wheel on desktop; 1-finger pan + 2-finger pinch-zoom on mobile), category filters, clickable place cards, and an optional short guided tour route.

### 6.2 Map 2: Thematic Civic Data Atlas (`atlas.html`)
*Purpose: Analytical, polygon-based choropleth & civic overlay explorer.*

Do **not** call it "Taluk Atlas" unless the city actually is a Taluk HQ. Title it appropriately (e.g., **"[City] Data Atlas"**, **"Bengaluru Civic Atlas"**, **"Jaipur Urban Atlas"**) and adapt both geometry and data lenses:

- **Administrative Polygons:**
  - *Tier 1 (Town/Taluk):* Revenue Villages, Gram Panchayats, Hoblis/Blocks, Town Wards.
  - *Tier 2/3 (City/Metro):* Municipal Zones and/or Municipal Wards (e.g., BBMP Zones/Wards, BMC Wards, JMC Wards) or Assembly Constituencies.
- **2–4 High-Impact Choropleth Themes** (pick what genuinely matters to *this* city and is backed by real data):
  - *Urban Growth / Sprawl* (e.g., 10-yr satellite night-lights or population growth)
  - *Groundwater Levels / Water Stress* (high value for Bengaluru, Chennai, Jaipur, Pune, Delhi)
  - *Green Cover / Urban Heat Island / Lake Density*
  - *Air Quality (AQI) or Flood / Waterlogging Risk*
  - *Built-Up Density or Civic/GP Budget*
- **Toggleable Overlays:** 4–6 relevant point/line layers (e.g., Metro/Rail, Hospitals, Lakes/Parks, Flood Hotspots, Transit Hubs, Heritage Sites).
- **Interactions:** Click any polygon to inspect metrics & rankings in a drawer, search by area name, and a "Locate Me" GPS button.

### 6.3 City-Specific Map Easter Egg (`src/easter-egg.js`)
Invent a **lightweight, joyful interactive Easter egg** embedded on `map.html` that celebrates the city's local character—never reuse Puttur's auto-rickshaw blindly unless auto-rickshaws are genuinely the city's signature icon!

- **Examples of locally authentic choices:**
  - *Jaipur:* Camel cart / Pink City e-rickshaw navigating heritage gates
  - *Mumbai:* Kaali-Peeli (yellow-black taxi) or Local Train dash
  - *Kolkata:* Iconic heritage Tram gliding along tracks
  - *Bengaluru:* Namma Metro / BMTC Volvo weave or Silk Board traffic dodge
  - *Srinagar / Kochi:* Shikara on Dal Lake / Backwater Ferry
  - *Puttur / Tier 1 towns:* Auto-rickshaw tour
- **Constraints:** Toggleable via a subtle button on `map.html`, zero external heavy assets (procedural SVG/Canvas + optional synthesized Web Audio sound), works seamlessly with **both touch controls (mobile) and keyboard/mouse (desktop)**, and maintains 60fps.

---

## 7. Mobile & Desktop Optimization Standards (Mandatory)

Both mobile (`~390×844` portrait) and desktop (`~1440×900` landscape) must feel native and intentional:

1. **Responsive Grid & Navigation:**
   - **Desktop (`≥ 960px`):** Multi-column asymmetric card grid, full header with inline Interactive Map pill, Language switch, Theme toggle, SOS button, and full-width Search bar with `/` hint.
   - **Mobile (`< 768px`):** Single-column card stack with generous breathing room, compact header, **floating Interactive Map pill/FAB** at the bottom corner (or clean bottom access), horizontally scrollable section nav chips with no page-level horizontal overflow (`overflow-x: hidden` never hiding real content).
2. **Drawers & Modals:**
   - Map place details, Atlas region inspectors, and SOS panels render as **side panels on desktop** and **swipeable/compact bottom sheets on mobile** so the map remains visible above.
3. **Touch & Pointer Ergonomics:**
   - All interactive buttons, chips, and map controls must have at least **44×44 px** hit targets on mobile.
   - Maps must support **touch pan + pinch-to-zoom** (`touch-action: none` on the map viewport) alongside desktop mouse drag + scroll wheel + `+ / - / Reset` buttons.
   - Inputs must use `font-size ≥ 16px` on mobile to prevent iOS Safari auto-zoom.
4. **Performance:**
   - Lazy-load below-the-fold images (`loading="lazy" decoding="async"`), preload/prioritize the hero image (`fetchpriority="high"`), keep initial JS bundle lean, and ensure zero layout shift (explicit image `width`/`height`).

---

## 8. Phase 5 — Build, Data Pipelines & Validators

1. Write `scripts/fetch_*.py` for every live section enabled in Phase 2, adhering to the Graceful Fallback contract.
2. Write `scripts/validate_events.py` and `scripts/validate_people.py` to enforce schema integrity, valid dates, and non-broken image URLs.
3. Run all fetchers and validators so `data/*.json` is populated with fresh, real data before building.
4. Wire `scripts/cloud_refresh.py` and `api/refresh.py` to refresh only the enabled live sections.
5. Run `npm run build` and verify clean production output in `dist/`.

---

## 9. Phase 6 — Autonomous Self-Verification Gate (No Human-in-the-Loop)

Before finishing, you **MUST** verify the built site yourself across **both Desktop and Mobile**:

1. **Build & Pipeline Check:**
   - `npm run build` exits with code `0` and zero warnings/errors.
   - All `scripts/validate_*.py` scripts pass.
   - Zero placeholder strings (`Puttur`, `Lorem ipsum`, `TBD`, `example.com`) remain anywhere in `dist/`.
2. **Dual-Viewport Runtime Check** (serve `dist/` via `vite preview` and inspect using browser tools or headless Playwright/Chrome):
   - **Desktop (`1440 × 900`):** Home page, `map.html`, and `atlas.html` load with **zero console errors** and **zero failed network requests** for local assets. Verify multi-column grid, search modal (`/`), SOS drawer, Light/Dark toggle, and Language toggle.
   - **Mobile (`390 × 844`):** Verify **zero horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`), readable typography, ≥44px tap targets, bottom-sheet drawers on `map.html` and `atlas.html`, working touch/zoom controls, and working Easter egg controls.
3. **Visual Polish Check:** Confirm hero artwork, SVG crest, map roads/pins, and atlas choropleth polygons are clearly visible and legible in **both Light and Dark modes**.
4. **Deliver `BUILD_REPORT.md`:** Write a concise summary listing:
   - Resolved city profile & tier
   - Sections included vs. intentionally skipped (with rationale)
   - Live vs. static data sources & any geo-blocking notes
   - **Keys Needed to Activate Live Sources** (if any free-tier APIs were pre-wired in Tier C: env var name, free signup URL, unlocked section, and one-line test command)
   - Map & Atlas themes chosen + Easter egg created
   - Verification results for both Desktop and Mobile
