# City Portal Starter Template (India Edition)

A clean, self-contained, city-agnostic starter template for building fast, bilingual, production-grade civic portals for any Indian town or city—built with vanilla HTML/CSS/ES Modules, Vite, Python 3 data fetchers, an illustrated interactive city map (`map.html`), and a thematic civic data atlas (`atlas.html`).

## Quick Start with an Autonomous AI Agent

1. Clone or copy this template repository.
2. Open `CITY_PORTAL_BLUEPRINT.md` and fill in your target coordinates (e.g., `coordinates: "26.9124, 75.7873"`).
3. Hand `CITY_PORTAL_BLUEPRINT.md` to your coding agent to autonomously research the city, select appropriate sections, build live data pipelines, craft the city's visual identity, generate map & atlas geometry, create a local map Easter egg, and verify both Desktop and Mobile viewports.

## Local Development

```bash
npm install
npm run dev
```

Build for production (bundles `index.html`, `map.html`, `atlas.html`, `.ics` calendars, and static OG share pages):

```bash
npm run build
npm run preview
```

## Data Pipelines & Validation

```bash
# Fetch live weather & AQI from Open-Meteo (keyless, reads site.config.json)
npm run fetch:weather

# Build tier-scaled OSM map geometry (< 600 KB) from data/city_profile.json
python3 scripts/build_map_data.py

# Validate structured civic datasets
npm run validate:events
npm run validate:people
```

## Architecture Highlights

- **Config-Driven (`site.config.json`):** Single source of truth for city identity, coordinates, regional language metadata, and `enabledSections`. Disabled or empty cards stay cleanly hidden.
- **Zero-Bloat Static Stack:** Vanilla ES Modules + Vite + modular `data/*.json` files.
- **Two-Map Architecture:**
  - `map.html`: Illustrated 2.5D interactive city map with pan/zoom/pinch-touch, category filters, GPS Locate Me, guided tour, and a plug-in `src/easter-egg.js` hook.
  - `atlas.html`: Boundary-agnostic, theme-agnostic Thematic Civic Data Atlas with multi-level polygon tabs, arbitrary choropleth lenses, toggleable point/line overlays, search, click-to-inspect drawer, and GPS Locate Me.
- **Mobile + Desktop First-Class:** Responsive asymmetric card grid on desktop (`>= 960px`), single-column stack + floating Map FAB + bottom-sheet drawers on mobile (`< 768px`), light/dark theme with zero flash, and bilingual `EN` + regional script support.
- **Mumbai-Pinned Refresh Harness:** `scripts/cloud_refresh.py` and `api/refresh.py` (Vercel `bom1` / GCP `asia-south1`) run registered fetchers in parallel with graceful fallback and commit only changed `data/*.json` files back to GitHub.
