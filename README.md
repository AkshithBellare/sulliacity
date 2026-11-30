# Sullia City

A bilingual (English and Kannada) guide to Sullia, with a homepage, an illustrated town map with the Adike Jeep game, and a taluk atlas. Pages use only data saved before publishing and never call a data API.

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist/`, and `npm run validate` checks the data. To fetch data locally, install `requirements.txt` in a virtual environment, activate it, then run `npm run fetch:all`. The scripts don't read `.env` automatically, so export any keys first.

## Turn on the twice-daily refresh

**Updates are not active** until all of these steps are done:

1. Push this repository and deploy it to Vercel with Git deployments on.
2. In Vercel, set `GITHUB_REPO`, `GITHUB_BRANCH`, `GITHUB_TOKEN` (this repository only, Contents: read and write) and `CRON_SECRET`. Redeploy.
3. In GitHub Actions secrets, add `VERCEL_REFRESH_URL` (`https://sulliacity.vercel.app/api/refresh`) and the same `CRON_SECRET`.
4. Run **Update Sullia City data** from the Actions tab. Check its warnings, and check that the published site shows the new data.

It's set to run at 6:47 am and 6:47 pm IST. Each data commit starts a new Vercel build. See `BUILD_REPORT.md` for the optional mandi key, sources and known gaps.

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
