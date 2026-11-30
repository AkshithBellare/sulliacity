# Sullia City: build report

Built on 30 November 2026. The source is in the `main` branch of `AkshithBellare/sulliacity`. The `gh-pages` branch has a preview copy for https://akshithbellare.github.io/sulliacity/ (see `README.md`). **It isn't deployed on Vercel, and the scheduled refresh isn't set up. The Pages copy doesn't update itself.**

## Action needed: API keys

**`DATA_GOV_API_KEY` (optional)** turns on Mandi rates for Sulya APMC. Without it, the card stays hidden.

1. Register at https://www.data.gov.in and find the API key in your account. The exact steps, cost, limits and licence **weren't confirmed**. Check them first, and stop if it needs a card or could charge you.
2. Add the key **only in Vercel's environment variables**, where the refresh runs. Redeploy, then run the refresh workflow.
3. It worked if the "DATA_GOV_API_KEY is not set" warning disappears, `data/mandi.json` has prices and the card appears after the rebuild. Each run makes 2 requests, or about 120 a month.

It has been tested only with sample responses, **not a real key**. Never put keys in this file, Git, website code or chat. The refresh setup values are in `README.md`.

## Not finished, or below the blueprint's targets

- **People: 29, facts: 44** (target: about 100 each). Searches covered 289 Wikipedia introductions, 137 saved articles and several rounds of web searches. The last round looked for athletes, scientists, doctors, entrepreneurs and artists, and found no one else with both a clear Sullia link and a usable source. `data/research_notes.json` says why the search stopped. Local books, school records and interviews are the best next sources. The People card now has a "Suggest a person" link to this repo's GitHub issues.
- **One source each:** most biographies rely on one Wikipedia article, and 11 of the 44 facts list more than one source. **Sport, medicine and business have no one listed. Please check the list fairly represents Sullia's communities.**
- **Photos:** 16 people have a credited photo under a free licence; 13 have initials. **Wikimedia Commons links a different person's photo to Jeevan Ram Sullia's name, so it isn't used.** A statue and two very small images were also left out. Check the original photographer's rights for Deraje Seetharamaiah's older photo.
- **Places: 47** (minimum: 45), including 5 food places. **32 English descriptions are still under 40 words** because verified details ran out. Every card has 2 or 3 tips. Many tips give the KGIS ward or village, or the straight-line distance from the KSRTC stand, worked out from map data. Some older tips are general advice without their own source.
- **Missing locations:** the town's mosques, Rangamane, MESCOM office, town panchayat office and Sneha school. **The mosques matter most for fair representation.** Wikivoyage names Mogarpane Masjid, and a PIN code directory lists Moideen Juma Masjid, but no open source gave either location. See `must_not_miss` in `data/city_profile.json`.
- **Approximate markers:** Aramburu's is at the bus stop. Samudra's is at the KSRTC stand because its exact spot inside wasn't confirmed. Both cards say so. On phones, Aramburu is off-screen when the map opens, so that the town stays readable.
- **Kannada text** is below the blueprint's word targets: all 29 biographies, all 47 place descriptions and 11 of the 44 facts. Kannada often uses fewer words, so it wasn't padded, but a Kannada speaker should check that nothing is missing.
- **Reference comparison:** Mangaluru's home page didn't finish loading on desktop in two tries, so its home, people and search were compared only on phones. Puttur's atlas area card wasn't compared. The games weren't played side by side.
- **Fonts and analytics need your approval:** pages request Google Fonts. Vercel Analytics runs only when deployed. The main features work with outside sites and `/api/*` blocked.

## Profile, sections and design

Tier 1 town (19,958 people in 2011). Areca orange and river green, with a hanging bridge logo and artwork.

Included: weather and air quality, fuel and gold, power cuts, news, events, contacts, transport, leaders, online services, atlas, facts and people. Mandi is built but hidden. Skipped: movies (not researched) and city-specific cards (none built).

**Atlas:** 34 village areas and 20 wards (KGIS). It shows average height, steep land, tree cover and built-up land, with 6 layers. Each level has its own colour scale. Hospital distance was skipped because too few hospitals are mapped.

## Updates

`data/source_registry.json` lists the sources checked, with results and reasons. It isn't an exhaustive search of every API.

| Section | Source | Planned updates | Last successful check (30 Nov) | If it fails |
|---|---|---|---|---|
| Weather and air | Open-Meteo | Twice a day | 11:29 am | Keeps old data; labelled after 36 hours, hidden after 72 |
| Fuel and gold | Goodreturns (district fuel, Mangaluru gold) | Twice a day | 11:29 am | Keeps old data; labelled after 72 hours |
| News | Google News RSS (English only) | Twice a day | 11:29 am | Keeps old data; labelled after 72 hours |
| Events | Amara Suddi | Twice a day | Date only | Keeps old data; past events are hidden. Labelled after 4 days |
| Power cuts | MESCOM | Twice a day | 11:29 am | Keeps old data; labelled after 72 hours |
| Mandi | data.gov.in | Twice a day, with a key | Never | Hidden |
| Article changes | Wikipedia (61 articles) | Twice a day | 2:01 pm | Listed for review, never published automatically |
| Contacts, transport, leaders, services, people, facts, places | Linked on each card | By hand | 30 Nov | - |
| Map and atlas shapes | OpenStreetMap, KGIS, Copernicus, ESA | When rebuilt | 30 Nov | - |

These times are from the local build; the scheduled refresh has never run.

- **Events:** 300 real posts gave 19 accepted events, including one duplicate that's removed. Four are coming up, and their titles stay in Kannada. **Champa Shashti at Kukke** (Kadaba taluk) was added by hand. Sources agree on 15 December but not on the wider festival dates, so only that day is listed.
- **Suddi Sullia was rejected:** its `robots.txt` blocks Anthropic's crawlers. Only its homepage (403 response) and `robots.txt` were requested.
- **Power cuts:** MESCOM often times out. Its PDFs had no rows for the town. Rows must be in the Puttur division and name a taluk village. All 23 saved cuts are in the past.
- **Transport:** no official timetable we could republish was found, so there are only links. Sullia has no railway station or airport.
- **Contacts:** no hospital, fire station landline or tahsildar's office number is listed because none could be confirmed (the fire emergency number, 101, is listed). The district helpline page dates from 2021. **Recheck every number before launch.**

## Check before launch

- **Usage rules:** Amara Suddi (no terms page found; ask for permission), Goodreturns, MESCOM, KGIS, Google News RSS, Open-Meteo and Restaurant Guru. Also check the exact Copernicus credit. Data saved in Git can stay in its history.
- **Local speakers:** check all the Kannada, the 3 Arebhashe words and 8 Tulu phrases, ward names, and "Puttanna" or "Puttappa". The Tulu sources were taken from the Mangaluru build and weren't rechecked.
- **Sounds:** all 47 run and use different code, but **nobody has listened to them**. Each place's `sound_idea` and `sound_reason` are in `data/map_places.json`; other sounds are in `data/city_profile.json`. They replace a full table here.
- **Leaders:** the town panchayat president couldn't be confirmed.

Source conflicts are listed in `data/research_notes.json`.

## Map

- **Places by main category:** 11 education, 11 civic, 5 health, 5 nature, 5 food, 4 work, 3 transit, 3 heritage. Six are iconic. The private stand and APMC aren't, because they overlap other places.
- **Traffic:** 150 vehicles on desktop and 90 on mobile. OpenStreetMap has no signals here; **all 3 lights and all traffic are illustrative**.
- **Tours:** 12 stops. The Government First Grade College is left out because it's too far from a connected road.
- **Signs:** Puttur and Mangaluru open their maps. Madikeri and Subrahmanya signs don't open anything.
- **Game:** Adike Jeep, a 30-second delivery game on the real connected roads.

## Loading lists on demand

The people and facts lists are separate files on this site. Each loads when its card gets close to the screen, or when someone opens search. This cut the home page's main script from 202 KB to about 77 KB. Both counts are added during the build. If a list doesn't load, its card says so, and "Try again" reloads the page at that section.

## Differences from Puttur

Puttur's home, people, search, map and place card, plus its atlas, were compared on desktop and phone in dark mode. So were the matching Mangaluru pages, except its home, people and search on desktop. Puttur's atlas area card didn't open in the test, so it wasn't compared. Our game was checked separately. Three things changed as a result:

- Search now suggests searches.
- The People card has a "Suggest a person" link.
- On phones, the facts buttons no longer get squashed.

A problem with menu links to People was also fixed. Puttur's atlas (`/taluk.html`) also has gram panchayat and hobli views, which ours doesn't have. The featured person's photo is a tall rectangle here, but a circle on Puttur.

The section order and main wording match. There are fewer tiles because mandi has no prices. There's no movies section, and "Online services" replaces "Public works". Some menu labels are longer, such as "Weather & rain". The map opens further out on desktop to show all the iconic places. The game has a labelled button. Mobile buttons are at least 44px on the homepage.

## Tests on the final build

All results below are from the final builds, with each test run on its own. They used headless Chrome at desktop and phone sizes, **not real phones**. The local builds were tested before publishing.

- **156 of 156 browser checks passed:** 30 for the map and game, 43 for the homepage and atlas, 20 for lists loaded on demand, 11 for controls and out-of-date labels, 26 on a plain file server, and 26 for the GitHub Pages copy under `/sulliacity/`. There were no console errors in the map, homepage and atlas tests. Outside the file server tests, which made their own link checks, pages made no data requests.
- **No backend:** the two file server tests ran with outside sites and `/api/*` blocked. They checked the sections, photos, facts, calendar files, links, map cards, food filter, tour start, atlas and share pages. They didn't repeat every check; the game, search and some controls were tested only in the other runs. The Pages copy has 47 HTML pages, all marked `noindex`, and no Vercel Analytics script address was found in its scripts.
- **Cards and speed:** all 47 cards passed in both themes (Directions contrast at least 4.5:1). The map ran at about 60 frames a second, and so did the desktop game.
- **Tours:** 60 different mixes. All 1,980 routes between the 45 stops that came up stayed on roads.
- **Game bot:** 8 and 7 deliveries on desktop, 7 and 7 on mobile. It never left the road. Arrow keys and WASD also worked.
- **Controls:** pinch zoom works. Tilt was tested with simulated movement, both allowed and refused. Location was tested inside and outside the map, and when refused.
- **Vehicle taps:** 24 of 24 on mobile. Traffic faded again afterwards, and mute was remembered after a reload.
- **Old data:** with the clock moved 10 days ahead, events, prices, news and power cuts were labelled out of date, and weather was hidden.
- **Refresh, with a stand-in for GitHub:** two runs took 15.1 and 7.3 seconds, even though one MESCOM PDF timed out. All 5 events and 23 power cuts were kept, and event ids stayed unique. News went from 5 headlines to 4 because Google News no longer returned one. With every source down, no files changed. Wrong, missing and unset passwords were rejected, and the test token wasn't in the output.
- **Bad replies:** rate limits (429), blocks (403), empty replies, `{}`, `[]` and junk pages were tested on every source at once. No data files changed, and the test keys weren't in the output.
- **Entries:** every figure in the English biographies, facts and place descriptions that had a saved Wikipedia article was compared with it. 15 didn't match exactly, and all were explained by wording, rounding, a calculation or another source. Figures in both languages were also compared. **That checked figures, not every sentence. 41 entries had no saved article to compare this way; most are places that use maps or other websites.** Wikipedia's 61 cited articles had no changes to review.
- **Found and fixed:** "Try again" didn't work after a list failed to load. Menu links to People stopped in the wrong place. The phone facts buttons were squashed. A place at the same spot was shown as 100 m away. Earlier fixes included an invisible jeep, hidden phone numbers, thick atlas outlines, cut-off event text and tours crossing open land.
- **Test notes:** one earlier phone game round made only 2 deliveries, below the pass mark of 3, while another browser test was using the same computer. It passed when run on its own, with the same pass mark. Some test mistakes were also fixed: motion permission, the wrong calendar link, and the food check now counts grouped places. Two on-demand checks were made stricter.
- **Before publishing:** a pattern scan of the files found no keys, personal email or local folder paths.

The browser and refresh test scripts were temporary and aren't in this repository.

**Text length in words, shortest / median / longest:**

| Text | English | Kannada |
|---|---|---|
| People | 67 / 73 / 80 | 42 / 48 / 57 |
| Facts | 34 / 46 / 52 | 25 / 32 / 38 |
| Places | 19 / 37 / 50 | 12 / 24 / 36 |
| Atlas notes (unchanged) | 43 / 46.5 / 48 | 32 / 34 / 36 |
