# CITY PORTAL BLUEPRINT (India Edition — Autonomous One-Shot Spec)

> **Purpose:** Hand this file + a pair of coordinates (`lat, lon`) to an autonomous AI coding agent to research, design, build, populate, and verify a bespoke, production-grade civic portal for **any Indian town or city**—inspired by the craft, speed, and depth of **Puttur City**, without blindly cloning town-specific features. Match the reference sites' **quality, page structure and interactions by default**; make the **content, artwork, sounds, phrases and game** specific to the new city.
>
> **UI reference, open this first: [Puttur City](https://putturcity.vercel.app) and its [Interactive Map](https://putturcity.vercel.app/map.html).** Use it as the default for page structure, layout, components, **button and label wording**, interactions and mobile behaviour. Change only what's specific to the new city (Section 1.1).
>
> **Execution Mode:** **Fully autonomous, one-shot (no human-in-the-loop).** Do not pause to ask the user for section approval or design choices. Make informed, defensible decisions, verify everything yourself, and document your choices in `BUILD_REPORT.md`.

---

## 0. Input Parameters

Fill in before running (only `Coordinates` is strictly required):

```yaml
coordinates: "12.558159223615226, 75.39080634064011"        # e.g. "12.9716, 77.5946" or "26.9124, 75.7873"
city_name: "Sullia"            # Auto-resolved from coordinates if omitted
domain: "sulliacity.vercel.app"               # e.g. "jaipurcity.vercel.app"
repo_url: "https://github.com/AkshithBellare/sulliacity"
creator_name: "Akshith Bellare"    # Footer credit
creator_url: "https://akshithbellare.com"
creator_github: "https://github.com/AkshithBellare"
reference_sites:                   # The quality bar. Study before designing (Section 1.1)
  - url: "https://putturcity.vercel.app"         # PRIMARY UI reference: structure, wording, components and mobile layout
    repo: "https://github.com/AkshithBellare/putturcity"
  - url: "https://akshithbellare.github.io/mangalorecity/"      # Secondary reference for city-scale map features, if it's live
    repo: "https://github.com/AkshithBellare/mangalorecity"
sister_sites:                      # City sites to signpost from the map (Section 6.1.6)
  - { city: "Puttur", map_url: "https://putturcity.vercel.app/map.html" }
  - { city: "Mangaluru", map_url: "https://akshithbellare.github.io/mangalorecity/map.html" }
available_keys: []                 # Optional list of env var NAMES already available (e.g. [DATA_GOV_API_KEY, TMDB_API_KEY])
```

---

## 1. Starter Template Repo Map (Save Tokens — Do Not Reinvent)

This blueprint runs inside the **City Portal Starter Template** (a stripped-down, city-agnostic extraction of the Puttur City architecture). **Reuse its working parts, but treat the template as a starting point, not the finished standard.** Where it falls short of the reference sites, upgrade it; `[KEEP …]` labels never justify a weaker result. If you can read a reference repo, reuse its engine code (camera, clustering, routing, traffic, audio, event card, mobile filter menu) and replace all of its city content. Never edit a reference repo.

```text
.
├── site.config.json               # [CUSTOMIZE] City identity, coords, locale, enabledSections
├── index.html                     # [CUSTOMIZE] Title/meta, SVG crest, hero art, enabled section slots
├── map.html                       # [UPGRADE] Illustrated map page; must meet Section 6.1
├── atlas.html                     # [UPGRADE] Thematic Civic Data Atlas page (plug in boundaries + themes)
├── src/
│   ├── styles.css                 # [CUSTOMIZE] Palette & fonts; layout must match the reference homepage
│   ├── main.js                    # [CUSTOMIZE] Wire enabled cards + city-specific wildcard renderers
│   ├── i18n.js                    # [CUSTOMIZE] EN + local Indic language dictionary
│   ├── map.js / map.css           # [UPGRADE] Camera, clustering, cards, filters and tour (Section 6.1)
│   ├── atlas.js / atlas.css       # [UPGRADE] Test every control, including dragging from a polygon, pinch, layers and themes
│   ├── landmark-art.js            # [CREATE] One unique miniature per place
│   ├── map-audio.js               # [CREATE] One synthesized sound per place and vehicle type
│   ├── map-traffic.js             # [CREATE] Tier-scaled traffic and signals
│   ├── tour-router.js             # [CREATE] Routes the tour along connected roads
│   ├── easter-egg.js              # [CREATE/REPLACE] City-specific game played on the map (mobile + desktop)
│   └── share.js / analytics.js    # [KEEP AS-IS]
├── data/
│   ├── city_profile.json          # [CREATE] Output of Phase 1 reconnaissance
│   ├── map_geo.json               # [GENERATE] Output of scripts/build_map_data.py (< 600 KB)
│   ├── map_places.json            # [CREATE] Curated landmarks or major neighborhoods (tier-scaled)
│   ├── atlas_snapshot.json        # [GENERATE] Admin polygons + overlays for atlas.html
│   ├── atlas_enrichment.json      # [GENERATE] Choropleth metrics (growth, groundwater, heat, etc.)
│   ├── research_notes.json        # [CREATE] Research notes and source links (Section 3)
│   ├── source_registry.json       # [CREATE] Every data source tried, and the result (Section 4.3)
│   ├── content_review.json        # [GENERATE] Possible text updates for the owner to review (Section 8.2)
│   └── *.json                     # [GENERATE] One JSON per enabled card (weather, rates, news, etc.)
├── scripts/
│   ├── cloud_refresh.py           # [CUSTOMIZE LIST] Scheduled job only; visitors' pages never call it
│   ├── build_map_data.py          # [CUSTOMIZE BBOX/FILTER] Tier-scaled OSM/Overpass map builder
│   ├── fetch_*.py                 # [CREATE/ADAPT] Fetchers for the scheduled job, with graceful fallback, including events
│   ├── validate_events.py         # [KEEP/ADAPT]
│   ├── validate_people.py         # [KEEP/ADAPT]
│   └── generate_share_pages.mjs   # [KEEP/ADAPT] Wrap long titles; never cut them off
├── .github/workflows/
│   └── update-data.yml            # [CREATE] Runs the refresh twice a day (Section 8)
└── public/assets/
    ├── hero-light.webp/.jpg       # [CREATE] City landmark watercolor/editorial art (light)
    └── hero-dark.webp/.jpg        # [CREATE] City landmark watercolor/editorial art (dark)
```

*(If running in an empty directory without the starter template, scaffold this exact structure from scratch following the invariants below.)*

### 1.1 Study the Reference Sites First (Mandatory)

Do this **before** writing any UI, and repeat it in Section 9:

1. Capture every reference page at **both** `1440×900` and `390×844`, in light and dark mode. **Compare mobile separately; desktop parity doesn't prove mobile parity.**
2. Use the page as well as looking at it: open menus, filters, place cards, tabs and drawers; drag, pinch and tap vehicles; take the tour; play the game and leave mid-round.
3. Read the matching source code if you can. If a site can't be reached, record that, use the other one, and still follow every rule here.
4. Make a parity list for each page and viewport: layout order, card structure, controls, collapsed mobile controls, **visible wording**, motion, sound, and empty and open states.
5. For each item, **match it, improve on it, or record in `BUILD_REPORT.md` why it doesn't suit this city.** Never drop one silently. If the reference sites differ, follow Puttur, unless this blueprint asks for something else. If this blueprint and a reference site conflict, follow the blueprint; its accessibility, data-source and no-fabrication rules always win.

6. **Keep shared wording the same.** Don't rename shared buttons, tabs or headings. Use Puttur's exact English and Kannada text, and an accurate translation for other languages. Change only the city's name and type, e.g. "Puttur Town Map" becomes "Mangaluru City Map". Always use:
   - **Map button (desktop header and floating mobile button):** "**Interactive Map**" (Kannada: "ಸಂವಾದಾತ್ಮಕ ನಕ್ಷೆ"), never "City map", "Map" or "Explore map"
   - **Explore card:** "Interactive 2.5D Map", "[City] Town Map" or "[City] City Map", and "Open Map"
   - **Map page:** a "Town Map" or "City Map" badge, and the title "Interactive Town Map — [Site]" or "Interactive City Map — [Site]"

   **Check the text on the loaded page in both languages, not just in the HTML.** Translation code can replace it after the page loads.

---

## 2. Core Architectural Invariants (Never Compromise)

Every city portal built from this blueprint MUST preserve these engineering & UX invariants:

1. **Zero-Bloat Static Stack:** Vanilla HTML/CSS/ES Modules + Vite (`vite build`) + modular `data/*.json` files + Python 3 data fetchers (`scripts/fetch_*.py`). No heavy SPA frameworks unless genuinely needed.

   **Completely static site:** visitors' pages must **never** call an API, whether it's a third party's or our own `/api/*`. That includes calls when the page loads, when someone taps something, in the background, or through a proxy, serverless or edge function. Everything shown must come from files created **before** the site is published. The flow is: **scheduled job (twice a day) → fetch from APIs → check the data → save JSON → rebuild the site → publish static files.**
   - **Only the scheduled refresh job may call data APIs.** It saves checked data, then the site is rebuilt and published. Before launch, the agent may also call APIs to research and test sources, run the fetchers, and build the first data, map and atlas files. `npm run build` must only use saved files. If it needs a protected endpoint such as `api/refresh.py`, website code must never call it. Only the scheduler and the owner (for manual runs) may use it, and it must never return data for pages to show.
   - **API keys are used only by the refresh job**, never by the website build, website code or published files.
   - Pages may load their own published files when needed, such as JavaScript, images or the full people list. Those files must be static and created before publishing.
   - Ordinary links to other websites are fine. Browser features such as location are also fine if they don't send data anywhere. Don't embed outside widgets or live content.
   - **Once published, the site must keep working if every data API, the refresh job and all `/api/*` endpoints are unavailable.** Show when the data was last updated, and never call it "live".
2. **Zero-Fabrication Rule:** Never invent data values, phone numbers, elected officials, APMC/fuel rates, or fake news/events. Every factual datum must come from an API or permitted scrape (run only by the refresh job, or during research and the initial data build) or a verified web search with a stored `sourceUrl` and `fetchedAt`. If a source cannot be reliably fetched, either use verified static civic data (for slow-changing info) or **cleanly omit the section**.
3. **Graceful Fallback Pipeline:** Every `scripts/fetch_*.py` must load the existing `data/<file>.json` first and preserve the last-known-good data if an upstream API times out, returns empty, or geo-blocks. Include a `scripts/cloud_refresh.py` entrypoint (designed for GCP `asia-south1` Mumbai or Vercel Mumbai, since Indian government sites often geo-block US runners).
4. **Universal UX Shell:**
   - **Bilingual Toggle:** English (`EN`) + the state's primary regional language (with the matching `Noto Sans <Script>` Google Font, e.g., Kannada, Devanagari, Tamil, Telugu, Malayalam, Bengali, Gujarati, Gurmukhi, Odia).
   - **Light & Dark Theme:** Instant toggle persisted in `localStorage` with zero flash-of-wrong-theme.
   - **Instant Search (`/`):** Keyboard-accessible search modal indexing all active sections (contacts, places, transit, rates, facts, people, etc.).
   - **Header Emergency SOS Drawer:** One-tap dialable local emergency numbers (Police, Ambulance, Fire, Women/Child Helpline, Local Hospitals, Disaster/Civic Helpline).
   - **Launch Splash (Optional/Subtle):** Once-per-session welcome splash with the city's custom SVG landmark crest and native-script greeting, auto-dismissing in ~1.8s (skip on tap/key).
   - **Shareable Metadata & OG Cards:** Clean Open Graph tags and generated share preview images. Wrap long titles and check the longest one by eye.
   - **Creator Credit:** End the footer with `Built with ♥ by <creator_name> · GitHub`, linked to `creator_url` and `creator_github`. Translate the label, but not the name.
5. **Visible Attribution in Every Section:** Storing `sourceUrl` isn't enough. Every section that shows sourced data, whether refreshed or researched by hand, must **name its source and link to it on the page**:
   - Credit each item when sources differ (events, news, people, facts, officials). Otherwise, put one credit at the bottom of the card. Place cards, the map and the atlas need credits too.
   - Use the publisher's real name ("Wikipedia", "MESCOM"), not just "Source". If an aggregator found the item, credit it as well as the publisher.
   - Follow any required wording, logo, link or referrer rules exactly. If data was added by hand, say so; don't imply it updates automatically.
   - Label links truthfully: use "Live" only for links to official live services, never for data shown on our site. Label estimates, models and illustrations (such as tides or map traffic) as such.
6. **Respect Source Rules:** Before using a source automatically, read its `robots.txt` **and** terms. Check rules on copying, AI use, storage, public display and commercial use. Never bypass a block, CAPTCHA or rate limit. If automated use isn't allowed, link to the source instead. If the rules are unclear, say so in `BUILD_REPORT.md`.
7. **Mobile & Desktop First-Class Optimization:** Indian city portals receive 70%+ mobile traffic alongside desktop explorers. Both viewports are equal-priority citizens (see Section 7).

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
- **Must-Not-Miss List (before choosing map places):** Research what locals actually use and talk about, including **local nicknames**. For example, a major bus stand may be known by the name of a nearby bank.
  - Cover every group in the Section 6.1.1 table. Check for **all** bus stands (government, private and city), rail stations, airports, seaports, fishing harbours and ferries. A city can have several of each.
  - Cross-check at least three kinds of source, such as OSM, Wikipedia or Wikivoyage, official sites and local news. Save the list, with sources, as `must_not_miss` in `city_profile.json`.
  - Mark 6–8 places as `iconic`. They rank first and stay visible when the map opens, never hidden in a `+N` group. Explain any omission in `BUILD_REPORT.md`.
- **Detailed content research (before writing any text):** Research every landmark, person, fact and ward atlas measure in depth. Don't write from memory or rely on one search result or summary. Save notes and source links in `data/research_notes.json`, covering its history, why it matters to this city, what makes it different and what locals know it for. Use official and local sources as well as Wikipedia, including sources in the local language. Use at least two independent sources where possible, and don't count copies of the same text as separate sources. Respect each source's rules (Section 2.6).

  **Aim for about 100 people and 100 facts.** Search widely before stopping:
  - **People:** cover history, the freedom movement, literature, music, theatre and film, art, sport, science, medicine, education, business, public service, social work, faith and local culture. Include women, different communities, and both past and living people. Each person needs a clear, sourced link to the city or a nearby area closely tied to it. Being famous isn't enough. For living people, use only public information relevant to their work, and leave out private details.
  - **Facts:** cover history, place names, architecture, food, language, festivals, nature, geography, industry, transport, education, sport and firsts. Don't repeat a fact or split one into several.
  - **If there aren't 100 good ones, include fewer.** Never add weak links, trivial facts or unverified claims to reach 100. List the final counts, what you searched and why you stopped in `BUILD_REPORT.md`.
- **Local Voice:** Find the everyday spoken language or dialect, even if it isn't the state language (e.g., Tulu in Mangaluru or Kodava in Kodagu). Collect 8–12 short, friendly, sourced phrases with their meanings. Never invent phrases or translations, and avoid anything insulting. List uncertain spellings for a local speaker to check.
- **Sound research:** While researching each place, work out what people would actually hear there or strongly link with it. Also cover vehicles, signs and anything else people can tap on the map. In `map_places.json`, give each place a `sound_idea` (what it sounds like) and a `sound_reason` (why it fits, based on the research). Keep the same notes for other tappable items in `city_profile.json`. Add a source for any claim specific to that place, such as a particular bell or ritual. If there isn't one, use a sound typical of that kind of place, and don't present it as something specific to that place.
- **Neighbouring Cities:** Note which main roads lead to nearby major cities and to each entry in `sister_sites`, and where those roads leave the map.
- **Signature Easter Egg Concept:** A locally iconic vehicle or cultural motif for the interactive map (see Section 6.3).

---

## 4. Phase 2 — Adaptive Section Selection & India Source Discovery

Do **not** blindly copy Puttur City's *choice of sections*, but **do** match the reference homepage's structure and card design for every section you include. Evaluate each section against the city's Tier and Character:

### 4.1 Section Decision Matrix

| Section | Inclusion Rule | Adaptation Notes |
| :--- | :--- | :--- |
| **Today at a Glance Strip** | **Always On** | Match the reference homepage's tiles: the most useful regularly refreshed figures (power cuts if included, temperature/rain, AQI, petrol, gold, city wildcard) **plus an event tile whenever a verified event is coming up** ("Event today" or "Next event · date", with "+N more"). Balance the rows on every screen size, with no lone tile. |
| **Weather & Alerts** | **Always On** | **Open-Meteo** (free, no API key, works globally by lat/lon) + IMD/rain/heat alerts. Add **AQI** prominently for Tier 2/3 cities (Open-Meteo Air Quality API / CPCB). |
| **Fuel & Gold Rates** | **Always On** | Daily Petrol, Diesel, LPG, and 22K/24K Gold rates for the city/state. |
| **Local News** | **Always On** | Curated headlines from Google News RSS (city-scoped) + 1–2 respected local outlets that allow it. **Always credit and link out; never host full article bodies.** Name the publisher on each headline, and credit Google News if it found the story. |
| **Local Events** | **Always On** | **Use the reference event card:** date column, title link, category, share button, venue map search, Google and Apple/Outlook calendar links, tabs, pager, and **a source on every event**. **Refresh events automatically** (Section 8.1); hand-picked events can add to the feed but not replace it. If sources disagree on a date, keep the event hidden until it's confirmed. |
| **Emergency & SOS** | **Always On** | Verified national + state + city-specific police, hospital, fire, municipal, and utility helplines. |
| **Transit** | **Always On** | Use **Trains / Buses / Air** tabs (add **Sea** where relevant, or combine it as **Air & sea**). Show only modes that serve the city, and cover **all** their hubs, including private bus stands, ports and ferries. Use the same place data as the map. **For each mode, look for a schedule or other data the refresh job can save** (Section 4.4). |
| **Civic & Elected Leaders** | **Always On** | Verified MP, MLA(s), Mayor/Municipal Commissioner/DC, plus official civic portals (e.g., BBMP/BMC/JMC/Panchayat). |
| **Know [City]: Facts & Notable People** | **Always On** | **About 100 verified facts and 100 notable people, or fewer if there aren't enough good ones** (Section 3), each with its source. **Follow Section 4.5** for the text and how to browse it. Explain each fact. For each person, cover who they are, **their link to the city** (birth, school, work, family or projects) and **what they contributed**, to the city where sources support it. Don't invent or overstate a link. Use freely licensed Wikimedia or public-domain portraits with credits, or initials if there isn't one. Check with `validate_people.py`. |
| **Mandi / APMC Rates** | **Conditional** | **Include** for Tier 1/2 `agricultural` trade hubs (Agmarknet / `data.gov.in`). **Skip** for pure Tier 3 metros. |
| **Power Cuts / Utility Outages** | **Conditional** | **Include** only if the local DISCOM (MESCOM, BESCOM, MSEDCL, TANGEDCO, TSSPDCL, etc.) has a reliable, scrapeable outage feed. Otherwise omit cleanly. |
| **Movies / Showtimes** | **Conditional** | **Include** for Tier 1 towns (1–4 cinemas where showtimes are genuinely useful). **Skip** for Tier 3 metros (too noisy/fragmented). |
| **City Wildcard Card (0–2 max)** | **Agent's Choice** | Invent 1–2 high-value cards unique to the city if backed by real data—e.g., **Metro/Suburban Rail Guide** (Bengaluru/Mumbai), **Beach/Tide & Coastal Conditions** (Mangaluru/Goa/Kochi), **Temple Darshan / Ghat Aarti Timings** (Varanasi/Udupi/Tirupati), **Hill Pass / Weather Advisory** (Shimla/Ooty/Leh), **Lake & Reservoir Levels** (Chennai/Bengaluru). |

### 4.2 India Open-Data Ecosystem (Preferred Sources)

- **Weather & AQI:** Open-Meteo Forecast API + Open-Meteo Air Quality API (zero-key, reliable, JSON).
- **Boundaries & GIS:** DataMeet India (`github.com/datameet/Municipal_Spatial_Data`, `maps`), OpenCity.in (Bengaluru, Chennai, Mumbai, etc.), State GIS portals (e.g., KGIS for Karnataka), OSM / Overpass API.
- **Thematic Atlas Data:** CGWB (Central Ground Water Board), NASA VIIRS Night-Time Lights (urban growth), Google Open Buildings (built-up density), CPCB (air quality stations), eGramSwaraj (Tier 1 GP budgets), OpenCity / Smart Cities Open Data Portal (`smartcities.data.gov.in`).
- **Agri / Commodities:** `api.data.gov.in` (Agmarknet).
- **News:** Google News RSS (`news.google.com/rss/search?q=<City>+India&hl=en-IN&gl=IN&ceid=IN:en`) + reputable local RSS feeds.
- **People & Facts:** Wikipedia / Wikidata REST APIs + Wikimedia Commons (verify image licenses & HTTP 200).

### 4.3 API Key & Data Source Protocol

**The goal is to refresh all changing data automatically, twice a day**, using only the scheduled job (Section 2.1). Before treating any of it as fixed, updated by hand, links only or unavailable:

1. **Search widely for every data section.** Check official national, state and city APIs and open-data sites (including `data.gov.in`), RSS, iCal, GTFS and GeoJSON feeds, public WordPress APIs and structured page data. Also check API directories, open-source projects and reputable third-party APIs. Look for both options that don't need a key and free plans that do. Keep searching until new searches stop finding suitable options.
2. **Test every suitable option.** If no key is needed, make a small real request using this city. Check that the data is correct, covers the city and is up to date. If a key is needed, check the official documentation and test with sample responses. If a key is already available (listed in `available_keys` or set in the environment), also make a small real request that stays within the free limit. If the rules don't allow automated use, record that **without making a request**. Never bypass blocks, use undocumented private APIs or sign up for the owner.
3. **Choose the best option** based on accuracy, how up to date it is, city coverage, reliability and whether its rules allow this use. Prefer a source that doesn't need a key if it's just as good, **but use a free API with a key if it's clearly better or the only option.** Add a reliable backup where possible.
4. **Fully build any free API that needs a key**, including its scheduled fetcher, page section, errors, backup and source credit, so it's ready to test once the owner adds the key. Until then, use the backup or hide the section; a missing key must never break the build or the other fetchers. Check usage for two runs a day, including retries and multiple requests, against the free limit. "Free" must mean an ongoing plan that allows this use. Flag any trial, required card, possible charges or unclear rules, and **never choose an option that could charge the owner without asking first.** If no one can answer, use another source, or leave it off and explain why in `BUILD_REPORT.md`.
   - **Never create accounts or keys, or accept terms, for the owner.** Say what hasn't been tested with a real key. Keep sample data out of the site, and never present it as real.
   - Add each key's name to `.env.example` with a blank value, and explain how to set it up in `BUILD_REPORT.md` (Section 9).
5. **Record every option** in `data/source_registry.json`: section, documentation link, what was tested and when, result, key and free limit, usage rules, how often it updates, and why it was chosen or rejected. Record only a key's name, never its value.
6. **Storage limits:** Data saved in Git can stay in its history permanently, and old deployments may keep copies too. Only use an API if its rules allow its data to be **stored, published and kept** this way. If they don't, **don't use it**, even if it's free. Try another source, or show a normal link to the official website. Never use a live endpoint, proxy or browser request to get around these limits. Record why the API was rejected.

### 4.4 Trains, Buses and Flights

Research each mode that serves the city. Use **schedules or data fetched by the twice-daily job**, showing when they were last updated. **Never show live status.** Use the best option its sources allow:

1. **A current schedule or timetable** from an official source, GTFS feed or licensed API whose rules allow it to be saved and published (Section 4.3). Show how long it's valid, or when it was checked if no dates are given. Hide past departures using the saved times and the visitor's clock, adjusted to the city's time zone.
2. **Ordinary links to official timetables, live boards or enquiry pages.** Always include these for live status, even if there's a schedule.

Don't show saved data that changes too quickly to be useful between refreshes, such as delays, gates or platforms. If a saved schedule includes cancellations, show when they were checked and link to the official live status. Never show expired, undated or unofficial times as current, and never copy a timetable or departure board whose terms don't allow it. If there's no usable schedule, say so on the card and list what you tried in `BUILD_REPORT.md`.

### 4.5 Detailed Text Where It Helps

**Give detailed explanations by default. The owner shouldn't have to ask.** These targets are for each language:

| Content | What to write |
| :--- | :--- |
| **Map landmarks and places** | 40–80 words on what it is, its story or role, and why it matters to the city, plus 2–3 specific, practical tips |
| **People** | 60–100 words on who they are, their link to the city, and what they contributed, to the city where sources support it |
| **Facts** | 30–60 words: the fact, its background and why it matters |
| **Ward atlas measures** | 30–60 words on what each measure shows, why it matters, how to read it and its limits. Wards don't need their own descriptions. |

**Keep everything else short.** Events, transit, officials, online services, phone numbers, weather, rates, power cuts, news, Today tiles and data-based city-specific cards don't need more text. Keep required source credits and short notes, such as "estimated".

- **Be specific:** use names, dates, uses and local details. If a sentence would fit any city, rewrite or remove it. Tips like "Check before you go" don't count as detail.
- **Never add filler or invent details to reach a word count.** If reliable information runs out, write less and explain why in `BUILD_REPORT.md`.
- **Write original text in plain language, and don't copy sources.** Give both languages the same detail, and make sure the local-language text reads naturally.

**Make 100 people and 100 facts easy to browse:**

- **People:** feature one person, show about 12 others, and let users search, filter by field and tap "Show more". Don't show all 100 at once, especially on mobile. Load photos only when needed, and show initials if there's no freely licensed photo.
- **Facts:** feature a different one each day, with Next, Previous and topic filters. Include every fact in site search, with its own share page and image. Remove any template limit, such as 20 share pages.
- Load the full lists only when needed, and **only from the site's own published files** (Section 2.1), so the homepage stays fast.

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

- **Static Build Script (`scripts/build_map_data.py`):** Project real OpenStreetMap geometry onto a `2400 × 2350` base canvas (extended with real mapped land where places need room) using aspect-corrected equirectangular projection into `data/map_geo.json`.
- **Strict Tier Scaling Budgets** (place counts are minimums when that many can be verified; never pad the map with weak or unverified places):

| Tier | BBox Span | OSM Source & Road Filter | Water / Transit | Curated `map_places.json` |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 1 (Town)** | 5–8 km | OSM 0.6 `/map.json` (fallback Overpass): `trunk\|primary\|secondary\|tertiary\|unclassified\|residential` | Rivers, ponds, rail | **45–60 places** |
| **Tier 2 (Mid-Size)** | 12–20 km | Overpass QL: `trunk\|primary\|secondary\|tertiary`; add faint side streets if the size limit allows | Rivers, lakes, coastline, rail | **60–75 places** |
| **Tier 3 (Metro)** | 25–45 km | Overpass QL: `motorway\|trunk\|primary` + major `secondary` only (NO residential streets) | Major lakes/rivers, **Metro & Suburban Rail lines** | **75–100 places**, including 18–25 major neighbourhoods |

- **Hard Performance Ceiling:** Keep `data/map_geo.json` **under 600 KB** by simplifying lines, and keep the map at 60fps on mobile with traffic, miniatures and the game running.
- **Room at the Edges:** No place should sit right at the edge or behind the controls. Extend the **real mapped area** past the outermost places, without blank filler. A selected place's drawing must be clear of the top bar and its card, even when zoomed in. Hide vehicles beyond the drawn map.

**All of the following is required by default, not optional polish.**

#### 6.1.1 Places to Cover

Include every `must_not_miss` place in the map area, plus the major places in each group below. Skip a group only if the city has none. Each place can be in several categories.

| Group | Include |
| :--- | :--- |
| **Transit** | Every major bus stand (government, private and city), rail and metro hub, airport, **seaport, fishing harbour and ferry** |
| **Food** | At least 5 well-known local restaurants, with sources |
| **Health** | Major government and private hospitals |
| **Police & civic** | Police headquarters and major stations, fire station, corporation, district office, courts, main post office, passport office, RTO |
| **Utilities** | Main electricity, water and other public utility offices |
| **Education** | Major universities and colleges, plus well-known schools |
| **Industry** | Industrial areas, major employers, IT parks and markets |
| **Heritage & faith** | Landmarks, museums and major places of worship, reflecting the city's different communities |
| **Nature & leisure** | Beaches, lakes, parks, stadiums, theatres, malls and viewpoints |

#### 6.1.2 Miniatures and Map Design

- **Give every place its own detailed 2.5D isometric miniature** that shows what makes it recognisable. Generic pins, emoji, recoloured copies or one drawing per category don't count.
- Match the reference map's depth and finish in roads, water, trees, lamps, moving details (such as trains, boats or birds), and day and night themes.
- Group nearby places under `+N` badges that zoom in when tapped. The camera needs momentum, pinch and wheel zoom, smooth fly-to, and miniatures that lean as you drag.

#### 6.1.3 Useful Place Cards

- A one-line card isn't enough. Include a 40–80 word description and 2–3 practical, sourced tips (Section 4.5) that help someone visit or use the place. Add the phone, hours and website if verified, plus 3 nearby places, a Share or Next action and the source.
- **Put a Directions button on every card**, always visible, uncovered and easy to read. **Check its contrast (≥ 4.5:1), not just that it exists and can be clicked:** text that matches its background still passes a click test.
- Leave out anything you can't verify, such as hours that may change. Remove time-sensitive tips automatically once they expire.

#### 6.1.4 Custom Sounds

**Every place and tappable item needs a sound that matches what it is.** Decide the sounds during research, before writing any audio code. Someone who knows the place should see why its sound fits. Generic clicks, chimes or random melodies don't count.

Use these as starting points, then adapt them to what you learn about each place:

| Place or item | Starting point |
| :--- | :--- |
| Police station | Short siren |
| Hospital | Steady heartbeat (never a flatline or alarm) |
| Fire station | Fire engine bell or horn |
| Railway station | Train horn, or wheels on the track |
| Bus stand | Bus horn, or doors opening |
| Airport | Plane taking off, or a boarding chime |
| Port, harbour or ferry | Ship's horn, boat engine or gulls |
| Temple, church, mosque or other place of worship | A respectful sound suited to that faith and place, such as a temple or church bell; never imitate or remix prayers or the call to prayer |
| School or college | School bell, or turning pages |
| Restaurant | Its best-known dish or drink, such as a sizzling dosa or coffee being poured |
| Market or mall | Shoppers, or a cash register |
| Beach, lake or park | Waves, water or local birds |
| Stadium | Crowd cheer or whistle |
| Factory or industrial area | Machinery that suits what it makes |
| Post, power or water office | Stamp, electric hum or running water |
| Vehicle | Its own horn or engine |
| Road sign or tour | Passing traffic, or a tour guide's bell |

- **Similar places still need different sounds.** They can share a theme, but each needs its own detail. Two hospitals could share a heartbeat, with a soft monitor beep at one and quiet footsteps at the other. Use research for these details where possible. Changing only the pitch, speed or volume doesn't count.
- **Keep them short and comfortable:** about 1–2 seconds, at similar volumes, with no sudden loud noises. Sirens should be brief and soft enough not to be mistaken for a real emergency.
- **Make them original:** don't copy songs, film music, brand jingles or recordings. Be respectful of faiths and communities.
- Give vehicle types, filters, signs, the tour and the game their own sounds. Include a mute button that remembers its setting. Make every sound in code with Web Audio, with no audio files. Don't play sound or vibrate before the user's first tap.

#### 6.1.5 Living Traffic

- **Scale traffic to the city**, so bigger cities look busier. Starting points on desktop / mobile are Tier 1: 150 / 90, Tier 2: 600 / 350, Tier 3: 900 / 450. Mix in local vehicles. Lower the count only if needed for 60fps.
- Vehicles keep to the correct side, follow each other, stop at **traffic lights** and never gridlock. Use OSM signal locations. If you add signals at other junctions, report how many are mapped and how many are illustrative. Never present simulated traffic or signal timing as live.
- **Keep places the focus.** Vehicles and lights are partly faded by default, and fade further when someone hovers over, selects or filters places. **Keep the same number of vehicles; only fade them.**
- **Tapping a vehicle** brings traffic back to full strength, then fades it again about 5 seconds after the last tap. Each tap also plays the vehicle's sound and shows a **local-language phrase** from `Local Voice`, with its meaning if sourced. Use a larger tap area on touchscreens (about 24px radius).

#### 6.1.6 Guided Tour and Signs

- **A 12-stop tour that changes each time:** always include the 6–8 `iconic` places, then fill the remaining stops at random from different categories. Order the stops sensibly. If fewer than 12 places can be reached by road, use as many as possible and record why.
- The tour vehicle follows real connected roads and never crosses water or open land. **Test the route between every possible pair of stops.** Leave out places too far from a connected road, especially across a river, and choose only road-reachable places as `iconic`. The tour needs Next and Stop buttons.
- **Signs to neighbouring cities:** put road signs on the correct highway, pointing the right way and showing the road number. If a city is in `sister_sites`, its sign opens **that city's map page** (`map_url`, not its homepage) in a new tab. Skip the city being built and any city with no road leaving this map.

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
Create a **joyful, replayable game, played directly on the live map,** that celebrates the city's local character—never reuse Puttur's auto-rickshaw blindly unless auto-rickshaws are genuinely the city's signature icon!

- **Examples of locally authentic choices:**
  - *Jaipur:* Camel cart / Pink City e-rickshaw navigating heritage gates
  - *Mumbai:* Kaali-Peeli (yellow-black taxi) or Local Train dash
  - *Kolkata:* Iconic heritage Tram gliding along tracks
  - *Bengaluru:* Namma Metro / BMTC Volvo weave or Silk Board traffic dodge
  - *Srinagar / Kochi:* Shikara on Dal Lake / Backwater Ferry
  - *Puttur / Tier 1 towns:* Auto-rickshaw tour
- **An original game:** Base it on local life. Don't recreate a specific existing game.
- **Part of the map, not a separate mini-game:** Use the map's real roads or water, places, colours, lighting, camera, panels and sounds. The player's vehicle must be **as detailed as the place miniatures**. Places should take part, for example by ordering a delivery, celebrating or playing their own sound.
- **Fun to replay:** Default to a fast **30-second round** with a clear goal, such as collecting and delivering. Include scoring, streaks, risks, rewards, a saved best score and quick replay. Cap bonus time so a round stays under about 35 seconds. Vary the destinations, but only use ones the player can reach.
- **Guidance that works:** Any arrow must lead **around obstacles**, never straight through them. Objects must appear only where the player can reach them.
- **Easy to leave:** Show a clearly labelled **Exit button at all times, including mid-round**, and let Esc exit too. Leaving must fully restore the map and its controls.
- **Controls designed for each device:** The player must be able to **steer and use every action at the same time**. On desktop, if the mouse steers, use a click or Space for actions; **never make the player move the pointer to an on-screen button**. Also support the arrow keys and WASD. On touch, drag to steer with a thumb or second finger for actions. Show only the instructions for the current device.
- **Constraints:** Open it with a clear button on `map.html`. Use procedural SVG/Canvas and Web Audio rather than heavy assets, and keep it at 60fps.
- **Test with a bot that follows the on-screen guidance**, on desktop and mobile. It should reach several goals per round without getting stuck or leaving the play area. Investigate any sharp drop in score or goals after a change.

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
4. **Collapse Crowded Controls on Mobile:**
   - **Map filters:** show category pills on desktop. Below 720px, replace them with **one compact button** showing the current category and place count, such as `☰ All places 67 ⌄`. It opens a two-column menu with a count for each category. Add a clear (×) button when a filter is on.
   - Options must be at least 44px tall and fit a 390×844 screen without scrolling where possible. Close the menu on selection, an outside tap or Esc. It must not change the top bar's height, and category links (`?category=`) must update its label.
   - Use the same approach for any other control row that won't fit. Don't leave map controls in a long sideways-scrolling strip. The homepage's section links can still scroll, as on the reference site.
5. **Performance:**
   - Lazy-load below-the-fold images (`loading="lazy" decoding="async"`), preload/prioritize the hero image (`fetchpriority="high"`), keep initial JS bundle lean, and ensure zero layout shift (explicit image `width`/`height`).

---

## 8. Phase 5 — Build, Data Pipelines & Validators

1. Write `scripts/fetch_*.py` for every data section enabled in Phase 2 that the scheduled job can refresh, adhering to the Graceful Fallback contract.
2. Write `scripts/validate_events.py` and `scripts/validate_people.py` to enforce schema integrity, valid dates, and non-broken image URLs.
3. Run all fetchers and validators so `data/*.json` is populated with fresh, real data before building.
4. Wire `scripts/cloud_refresh.py` and `api/refresh.py` to refresh only the enabled data sections. Website code must never call `api/refresh.py` (Section 2.1).
5. **Make sure something actually runs the refresh.** Scripts and an endpoint don't update anything on their own. Add `.github/workflows/update-data.yml` to call the protected refresh endpoint twice a day, with a manual run option and validation when curated data changes. It must warn, not fail, if its secrets are missing. List the Vercel variables, GitHub secrets and first-run steps in `README.md` and `BUILD_REPORT.md`. Say updates are **not active** until the owner deploys the site, adds the secrets and completes a successful test run.
6. Replace the template's `README.md` and `.env.example` with ones written for this city.
7. Run `npm run build` and verify clean production output in `dist/`.

### 8.1 Automatic Local Events

Puttur uses its local publisher, Suddi. **Find an equivalent for each city** and write `scripts/fetch_events.py`:

1. Look for a local publisher, official calendar or organiser with a public API, RSS/iCal feed or schema.org event data. Check its rules first (Section 2.6).
2. Prefer clear rules that don't need AI or an API key. Only accept **upcoming** events in the city with **one clear date**. Reject reports on past events, ads and deadlines. Use AI extraction only if the publisher's rules allow it and a key is available, and check every date against the source text.
3. Store only facts, the publisher's name and the link, never the article text. Leave unknown venues and times blank.
4. Mark fetched events `auto: true`. **Never overwrite or delete events added by hand.** Remove duplicates and old fetched events, and keep the last good data if a source fails.
5. Test against real posts, including ones that should be rejected, and register it in `cloud_refresh.py`.
6. Credit the publisher on every event, and say which events update automatically. If no source allows this, say so in `BUILD_REPORT.md`, list what you checked, and don't claim events update automatically.

### 8.2 Refresh the Data Twice a Day

- **Every section with changing data needs an automatic refresh** if a suitable source allows it. Add it to the twice-daily job. If the source updates less often, still check it twice a day when its limits and rules allow. If it can't be refreshed twice a day, use the closest schedule allowed and explain why.
- **Only save data whose source allows it to be stored, published and kept** (Section 4.3). Never use a live endpoint instead.
- **Rebuild and publish the site after new data is saved.** Check that the published site shows the new data; saving it in Git isn't enough.
- **People, facts and place descriptions are researched text, so never rewrite them automatically.** Where rules and limits allow, check their sources for changes twice a day, combining requests. Put possible updates in `data/content_review.json`, and never change the published text without review.
- **Stay within the server's time limit.** Measure a full run with every source switched on. If it's close to the limit, split it into smaller jobs or run some in GitHub Actions. One slow or failed source mustn't stop the others.
- **Show when data was last checked successfully.** A failed check must not change that time. Mark old data as out of date, hide it when it's no longer useful or safe, and make the workflow report failures clearly.

---

## 9. Phase 6 — Autonomous Self-Verification Gate (No Human-in-the-Loop)

Before finishing, you **MUST** verify the built site yourself across **both Desktop and Mobile**:

1. **Build & Pipeline Check:**
   - `npm run build` exits with code `0` and zero warnings/errors.
   - All `scripts/validate_*.py` scripts pass.
   - Zero placeholder strings (`Lorem ipsum`, `TBD`, `example.com`) and **no leftover content from another city** remain in `dist/`. Intentional mentions, such as `sister_sites` signs and links, are allowed, so check each match. Make sure the scan actually ran: a shell error isn't a clean result.
   - No API keys or secrets appear in `dist/`.
   - **Static site:** search the website and built files for `fetch`, XHR, WebSocket, EventSource, `sendBeacon` and `/api/`, and review each match. On desktop and mobile, record all network requests while using every page, tab, menu, search, map feature and the game. **There must be no API calls.** Pages may load only their own published files, plus any font or analytics requests the owner has approved. List those separately. Then block all outside websites and `/api/*`, and check that all content and features still work. Also serve the built site from a simple static file server with no backend.
2. **Dual-Viewport Runtime Check** (serve `dist/` via `vite preview` and inspect using browser tools or headless Playwright/Chrome):
   - **Desktop (`1440 × 900`):** Home page, `map.html`, and `atlas.html` load with **zero console errors** and **zero failed network requests** for local assets. Verify multi-column grid, search modal (`/`), SOS drawer, Light/Dark toggle, and Language toggle.
   - **Mobile (`390 × 844`):** Verify **zero horizontal overflow** (`document.documentElement.scrollWidth <= window.innerWidth`), readable typography, ≥44px tap targets, bottom-sheet drawers on `map.html` and `atlas.html`, working touch/zoom controls, and working Easter egg controls.
3. **Reference Comparison:** Repeat Section 1.1 on the finished site. Compare each page side by side with the reference at **desktop and mobile sizes**, including open menus, cards and the game. Fix every gap, or explain it in `BUILD_REPORT.md`.
4. **Automated Acceptance Checks** (run on both viewports unless noted):
   - **Places:** every `must_not_miss` place is present or explained, and `iconic` places are visible when the map opens. Each place has its own drawing and its own sound, and every sound plays without errors.
   - **Sound match:** every place and tappable item has a sound idea and reason, and its sound matches them. Tap each one to confirm that it plays its own sound and that mute works. Automated checks can show that sounds play and use different code, **but not that they're recognisable**. Listen to them if possible; otherwise, list them in `BUILD_REPORT.md` for the owner to check. Include a table of each item, its sound and the reason for it.
   - **Cards:** open **every** place card in both themes. Each must be complete, with its Directions button visible, uncovered and readable (contrast ≥ 4.5:1). The top and bottom places must have clear space around them.
   - **Traffic:** volume suits the tier, nothing gets stuck, and the map runs at 55–60fps. Traffic fades for places, wakes on a tap, then fades again. Try at least 20 real touch taps on moving vehicles.
   - **Tour:** generate at least 40 tours. Check the stop count, that every `iconic` place is included, that the other stops vary, and that no route between possible stops cuts across water or open land.
   - **Game:** the bot passes on desktop and mobile. Test steering, every action, Exit, Esc and replay with real input.
   - **Signs:** each is on the right road and points the right way, and each `sister_sites` link opens the correct map page.
   - **Mobile filters:** the desktop pills are hidden, and the menu's fit, 44px options, selection, clear button, outside tap, Esc and category links all work.
   - **Wording:** once the page has loaded, shared labels match Section 1.1 on both viewports and in both languages. The map button says "Interactive Map" (or its translation) and isn't cut off.
   - **Homepage:** the event tile appears when there's an upcoming event, no tile sits alone, and the event card has every required part. Every person has a full paragraph in both languages. **Every section with sourced data shows a working source link**, and the creator credit is correct.
   - **Data:** the events fetcher keeps events added by hand and survives a failed source.
   - **Data updates:** check that every data section is in `source_registry.json` and has an automatic refresh or a clear reason it can't. Run the full refresh twice and check that nothing is duplicated or lost. Test each source when it works, fails, returns nothing or reaches its limit, and test API keys when missing or invalid. Use sample responses where a real test would break the rules or use up the limit. Check that the run stays within the time limit, no keys are exposed, and the report's key names match the code and `.env.example`.
   - **Content depth:** Report how many people and facts there are, with a reason if either is well below 100. For landmarks, people, facts and atlas measures, report the shortest, typical (median) and longest text in both languages. Use word counts where they work for the language; otherwise, compare the details covered. Review everything below its target, and either research it further or explain why it's short. **Word counts don't prove quality:** read every entry to check that it's specific, supported by sources and not repeated. Check that each person's link to the city is clear. Test search, filters, "Show more", Next/Previous and homepage loading speed with the full lists, on desktop and mobile in both languages.
5. **Test Carefully:** Use real taps on mobile, and open a fresh page for separate touch tests so one can't affect another. If a test fails, find out whether the site or the test is wrong. Fix the cause; **never loosen a check just to make it pass.** Rerun the full suite after the last change, and report only results from that final build.
6. **Visual Polish Check:** Look at real screenshots; passing tests don't prove it looks good. Confirm hero artwork, SVG crest, map roads/pins, and atlas choropleth polygons are clearly visible and legible in **both Light and Dark modes**.
7. **Deliver `BUILD_REPORT.md`:** Write a clear summary listing:
   - **Action needed: add API keys.** Put this near the top, with the most useful keys first. If no keys are needed, say so. For each key, include:
     - what it turns on, what the site shows without it, and whether it's required or optional
     - the exact key name and official sign-up link, with step-by-step instructions for getting the key
     - **exactly where to add it, which must be only where the refresh job runs** (Vercel if it runs through `api/refresh.py`, GitHub Actions secrets if it runs there, or both if it's split). Say whether to redeploy, and whether the job must run again for new data to appear
     - the free limit and expected monthly use, plus any card, charges or rules to check first
     - how to test it without showing the key, what success looks like, and that it hasn't been tested live yet (unless it has)

     Tell the owner **never to put keys in `BUILD_REPORT.md`, Git, website code or chat.** `.env.example` must list the same key names with blank values.
   - **API results:** a table of every option tried for each section, with the result and reason
   - **Update schedule:** a table of every section, its source, how often it updates, its last successful check and its backup
   - Resolved city profile & tier
   - Sections included vs. intentionally skipped (with rationale)
   - Automatically refreshed vs. hand-researched data & any geo-blocking notes
   - Map & Atlas themes chosen + Easter egg created
   - The reference comparison for **desktop and mobile**, with a reason for each difference
   - The `must_not_miss` list, how each place was handled, and place counts by category
   - Every section's source, how it's credited, and **whether it updates automatically**, plus sources rejected because of their rules
   - What was tried for trains, buses, flights and events, and what's shown instead when no source worked
   - Setup steps for the owner, anything not tested live, and phrases or translations for a local speaker to check
   - Verification results for both Desktop and Mobile

---

## 10. Default Quality Checklist

These are gaps the owner had to point out on earlier builds. **Do all of them without being asked**, and don't call the site finished until each one is done or its exception is explained in `BUILD_REPORT.md`.

- [ ] The homepage, event card and map match the reference sites on **desktop and mobile** (1.1, 9)
- [ ] Shared buttons and labels use Puttur's wording in both languages, including "Interactive Map" (1.1)
- [ ] No iconic place, transport hub, port, industry or major institution is missing (3, 6.1.1)
- [ ] Every place has its own miniature, its own sound, useful researched information and readable Directions (6.1.2–6.1.4)
- [ ] Every place and tappable item has its own fitting sound, chosen during research (3, 6.1.4)
- [ ] The outermost places have room around them (6.1)
- [ ] Traffic suits the city's size, has signals, fades behind places and wakes when tapped, with local phrases (6.1.5)
- [ ] The 12-stop tour mixes iconic and random places and stays on roads (6.1.6)
- [ ] Signs to neighbouring cities are on the right roads, and sister-site signs open the **map** page (6.1.6)
- [ ] The game is fun, looks like part of the map, has sensible controls on each device, guides players around obstacles and can be left at any time (6.3)
- [ ] Map filters collapse into one menu on mobile (7)
- [ ] The Today row includes the next event, and events update from a credited local source (4.1, 8.1)
- [ ] Landmarks, people, facts and atlas measures have detailed, well-researched explanations in both languages, and other sections stay short (3, 4.5)
- [ ] There are about 100 people and 100 facts, or fewer with a clear reason, and they're easy to browse (3, 4.5)
- [ ] Train, bus and flight schedules the refresh job can save were researched, with ordinary links to official live information (4.4)
- [ ] Every section shows its source, and the footer credits the creator (2)
- [ ] A scheduled job is set up to run the refresh, with clear steps for turning it on (8)
- [ ] The site is completely static: pages never call an API, and only the scheduled job fetches data (2, 9)
- [ ] All suitable public APIs were researched and tested, including free ones that need a key, and the results are recorded (4.3)
- [ ] All changing data is set to refresh twice a day, or has a clear reason it can't (8)
- [ ] `BUILD_REPORT.md` explains how to get, add and test every API key (9)

When the owner gives feedback on a build, fix it there. If they ask for this blueprint to be updated, add it here as a **general rule with a matching check**, not a fix for one city.
