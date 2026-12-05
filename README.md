# Sullia City

A bilingual (English and Kannada) guide to Sullia, with a homepage, an illustrated town map with the Adike Jeep game, and a taluk atlas. Pages use only data saved before publishing and never call a data API.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist/`, and `npm run validate` checks the data. To fetch data locally, install `requirements.txt` in a virtual environment, activate it, then run `npm run fetch:all`. The scripts don't read `.env` automatically, so export any keys first.

## Turn on the twice-daily refresh

**Updates are not active** until this repository is pushed to GitHub (the refresh job
pushes its data commits back to `main`, which triggers the GitHub Pages rebuild).

1. Push this repository to GitHub. The site publishes from GitHub Pages.
2. Optional: in GitHub Actions secrets, add `GEMINI_API_KEY` (free tier; see below) so
   the events fetcher can enrich Suddi's posts. Without it, news and Amara Suddi events
   still work.
3. Run **Update Sullia City data** once from the Actions tab. Check its warnings, and
   check that the published site shows the new data.

It's set to run at 6:47 am and 6:47 pm IST. The refresh job runs the fetchers directly
in Actions — only `pdfplumber` is installed, everything else is the standard library —
and each data commit starts a new GitHub Pages build.

For exact IST timing (GitHub's own `on.schedule` can run hours late), deploy the
Cloudflare Worker in `cloudflare-cron/` — same pattern as Puttur City. Setup takes
about three minutes: see `docs/cloudflare-cron-setup.md`.
`api/refresh.py` and `scripts/cloud_refresh.py` are an unused Vercel-based alternative
and can be removed.

## Where news and events come from

- **News** combines Google News (English) with the RSS feed of **Suddi Sullia**
  (`https://sullia.suddinews.com/feed`), the Sullia edition of Suddi Bidugade (ಸುದ್ದಿ ಬಿಡುಗಡೆ),
  the same publisher Puttur City reads. Only the headline, publisher, time and link are saved.
- **Events** come from Amara Suddi's WordPress feed and from Suddi Sullia's public posts. Suddi's
  recent posts are sent in one batched free-tier Gemini Flash call that extracts the event date,
  venue and category; the call is skipped when `GEMINI_API_KEY` is unset, so the news pull and the
  Amara Suddi events keep working without a key. Only event fields and the article link are saved.
- Both publishers' pages sit behind Cloudflare; the fetchers use a normal browser-style user agent.
  Their robots.txt allows search and reference use (`ai-train=no`). Ask both publishers for
  permission before launch, as noted in `data/source_registry.json`.

## Rebuild the map, atlas or artwork

```bash
python3 scripts/build_map_data.py
python3 scripts/build_atlas_data.py    # also needs rasterio and numpy
node scripts/build_art.mjs <folder>    # then convert the PNGs to .webp and .jpg in public/assets/
```

## GitHub Pages copy

https://akshithbellare.github.io/sulliacity/ is a preview copy, published the same way as Mangaluru's. The `gh-pages` branch holds only the built site.

```bash
npm run build:pages
```

This puts the copy in `dist-pages/`, built for `/sulliacity/`. Search engines are told not to list it, and it has no analytics. The normal `npm run build` is for Vercel and isn't affected.

**This copy doesn't update itself.** To update it, run the build, replace everything in the `gh-pages` branch with the contents of `dist-pages/` (including `.nojekyll`), then push that branch. Its prices, weather, news and events stay as they were when it was built. The home page labels old data, and hides weather after 72 hours.
