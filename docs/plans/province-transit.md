# Plan: multi-line platforms and Alicante province transit

Status: ready for implementation. Branch: `province-transit` (based on `vectalia-stop-board`).
Repository root = the folder containing `index.html`, `bus.js`, `cities/`. All paths below are relative to it.

## Goals

1. **One stop, all lines.** A physical platform can appear in several feeds (Vectalia urban GTFS, GVA interurban GTFS, later other operators). The stop page, stop search, nearby list and favorites must treat it as one platform and list every line and direction that serves it.
2. **Alicante = the province, not only the city.** Extend the Bus page from Alicante city (urban + 23/23N) to public transport across the province of Alicante: lines, stops, published timetables and, where available, the operator's live board link.

Out of scope: landmarks, illustrations, walking network and trip planner stay limited to Alicante city.

## Hard rules

- Never send requests to `qr.vectalia.es`, `alicante.vectalia.es` or any other `vectalia.es` host from scripts, tests, the Worker or the app. Their CDN refuses automated clients. Do not try to get around that (no header spoofing, headless browsers, proxies or retries). The app only **links** to the board, which the visitor opens in their own browser.
- Lines, stops and timetables come from official open data (NAP `nap.transportes.gob.es`, Generalitat Valenciana `dadesobertes.gva.es`, or their Mobility Database mirrors). AliBus (`alibus.es`) data may be used **only** to obtain 4-digit pole codes and per-line stop order for matching, as `scripts/build-vectalia-codes.py` already does. Never copy AliBus timetables, line geometry or names into the app.
- Portability: relative paths only; scripts locate the repo via `Path(__file__).resolve().parents[1]`; check dependencies at start and name what is missing; no machine-specific paths in code or docs. Downloaded raw feeds go to `.cache/` (add it to `.gitignore`), never committed.
- Every generated file under `cities/` must be reproducible from a committed script plus documented download commands in `docs/sources.md`.
- Commit after each phase on `province-transit` with a clear message ending in a `Co-Authored-By` line naming your model. Do not push, do not merge into `main`.
- Keep `npm test` green after each phase (see Phase 0).

## Current state (read these first)

- `bus.js`: Bus page. `load()` fetches `cities/alicante-bus.json` (urban), `cities/alicante-metro.json` (GVA 23/23N, ids prefixed `gva:`), `cities/alicante-live-stops.json` (municipal live ids) and `cities/alicante-vectalia-codes.json` (`gva:` id → pole code). `liveId`, `poleCode`, `listed` decide what is shown.
- `bus-directions.js`: `sharedStops` hand-verified urban ↔ `gva:` platform pairs; `matchingStops(id)` returns the ids of one platform (max 2 today).
- `bus-times.js`: timetable loading per feed (`*-times.json.gz`).
- `scripts/build-bus.py`: GTFS ZIP → line/stop JSON + times. `scripts/build-vectalia-codes.py`: pole-code matching.
- `live-bus.js` + `realtime/worker.js`: municipal live arrivals (Alicante city only). Keep unchanged.
- `sw.js`: offline cache list; bump `cacheName` when cached files change.
- `docs/sources.md`: data provenance and rebuild commands.

## Phase 0: green baseline

`npm test` currently fails at `tests/browser.mjs` around line 99: it clicks `#themes [data-theme=...]`, but commit 04c73d9 moved map settings into the header, so those buttons are hidden until the settings menu opens. Update the test to open the settings control first (read `index.html` and `app.js` to find it). Do not change app behaviour to satisfy the test.

Run locally: `python -m http.server 8765` in the repo root, then `MAP_URL=http://localhost:8765/ npm test` (set `CHROMIUM_BIN` to a local Chromium or Edge if Playwright's browser is not installed).

## Phase 1: platforms (goal 1)

1. New script `scripts/build-platforms.py` → `cities/alicante-platforms.json`: `{ "<platform key>": ["<stop id>", ...] }` plus an inverse map is not needed (build it at load time).
   Group stop ids from all loaded feeds when **any** of these holds:
   - they share the same 4-digit pole code (urban `stop_id` is its own pole code; other feeds use the codes file);
   - they are listed together in `sharedStops` (keep that table as manual overrides; it must stay consistent: fail the build if a manual pair contradicts pole codes).
   Do **not** group by distance alone. Opposite sides of a street have different poles and must stay separate.
   Platform key = pole code when known, else the lowest stop id.
2. Replace `matchingStops` with a platform lookup from that file (keep the export name so callers keep working). It may now return more than 2 ids.
3. Stop page: header shows the pole code; schedule section merges all member stops (already grouped by `[line, headsign]`, check that it scales to N feeds); live section uses any member's municipal id; one Vectalia link per platform.
4. Stop search, nearby (top 5) and favorites list one row per platform. Favorites saved under an old member id must still resolve to the platform.
5. Line view: a line's stop list keeps its own ordered stop ids; clicking one opens the platform.

Acceptance (add to `tests/browser.mjs`):
- Pole 3102 (Ó. Esplá-Foglietti) shows urban lines and line 23 on the same stop page.
- Pole 2503 (Luceros-El Sabio) shows urban lines and 23N; searching `2503` returns one row.
- Pole 3410 (Av. Rambla, 34, regional only) still opens and links to `https://qr.vectalia.es/Alicante/consulta.aspx?p=3410`.
- Today 9 regional stops share a pole with an urban stop but are not in `sharedStops` (e.g. `gva:5025210240`→4359, `gva:5025230101`→3102, `gva:5025240105`→2503). All of them must now be merged.

## Phase 2: province data inventory (goal 2, research first)

Produce `docs/province-sources.md` before writing ingestion code. One row per candidate feed:
area, operator, feed URL, licence and attribution text, validity dates, number of routes and stops inside the province, whether `stop_code` (or `stop_id`) equals the printed 4-digit pole code, live board availability.

Candidates to check (verify each; drop any you cannot confirm):
- Vectalia Alicante urban (already used, NAP dataset 1392 / Mobility Database mdb-2822).
- Vectalia San Vicente del Raspeig urban (NAP / Mobility Database).
- GVA interurban bus GTFS (`dadesobertes.gva.es`, dataset `tra-hyr-atmv-horaris-i-rutes` and the wider interurban dataset): covers the whole Comunitat Valenciana, many operators (Vectalia/Subus, ALSA, Avanza, Costa Azul, Llorente, etc.). Keep only stops inside the province of Alicante.
- FGV TRAM d'Alacant (NAP dataset 1167 / Mobility Database mdb-2829).
- Urban buses of Elche, Benidorm, Torrevieja, Orihuela, Elda-Petrer, Alcoi, Dénia and other towns: search NAP and Mobility Database (`https://mobilitydatabase.org/feeds?q=alicante`, and the public catalogue CSV). Record "no open feed found" where that is the outcome. Do not fill gaps from AliBus.

Province boundary: fetch the province of Alicante administrative polygon from OpenStreetMap once (Nominatim or Overpass, polite User-Agent naming this app, no personal data), simplify it, store as `cities/province/boundary.json`, and document source and licence (ODbL). Use point-in-polygon to filter stops.

Stop after this phase and commit. Continue to Phase 3 only with feeds that have a confirmed licence allowing redistribution of derived data.

## Phase 3: province ingestion

1. Generalise `scripts/build-bus.py` to take an area id and namespace prefix, e.g. `python scripts/build-bus.py --area elche --prefix elche: feed.zip`. Outputs per area under `cities/province/`: `<area>.json` (lines, stops) and `<area>-times.json.gz`. Keep the existing Alicante files and ids unchanged so favorites and the municipal live mapping keep working.
2. `cities/province/index.json`: list of areas with display names (zh, es), bbox, file names, line and stop counts, data date, live board path (or null).
3. Generalise `scripts/build-vectalia-codes.py` to every area: match per line and direction against the AliBus area files listed in `https://alibus.es/data/line-details/manifest.json` plus `https://alibus.es/data/stops-spatial/search-index.json` (AliBus namespaces ids as `<area>__<id>`). Keep the same rules: choose the AliBus route of the same line with the smallest total distance, nearest stop on that route, reject above 60 m, report every rejection. Prefer an official `stop_code` when it already is the pole code, and log how many stops needed AliBus.
4. Vectalia board path per area (from AliBus' public front-end): Alicante city and metropolitan → `Alicante`; Elx rodalia → `cv211`; Alcoi → `alcoi`; Elda → `elda`; every other operator → no board link. Store it in `index.json`. These paths are unverified by us: list one sample URL per area in the final report for a human to open on a phone.
5. Rebuild `cities/alicante-platforms.json` across all areas.

## Phase 4: UI

- Bus page gets an area selector (chips or a select): "Alicante (ciudad)" default, each area from `index.json`, and "Toda la provincia". Remember the choice in `localStorage` (wrapped in try/catch).
- Load area data lazily when selected, or when nearby search needs an area whose bbox contains the user position. Initial load must not fetch province areas.
- Lines list grouped by area when "Toda la provincia" is selected; line badges show the area name. Search spans the selected scope.
- Map: selecting a line or stop outside the current view fits the camera to it.
- All new strings in `languages.js` in both zh and es. Rename the heading "Bus Alicante" to reflect the selected area.
- `sw.js`: cache Alicante city files at install as now; cache province area files at runtime when first loaded; bump `cacheName`.

## Phase 5: docs, tests, report

- `docs/sources.md`: every new feed with licence, attribution, snapshot date and rebuild commands. Keep the AliBus attribution paragraph and extend it to the new areas.
- `README.md` (zh section) and `CHANGELOG.md`: short user-facing notes.
- Tests: area switch loads one area; a province stop opens and shows its schedule; a stop in an area without a board shows no Vectalia link; payload check that the initial page load requests no `cities/province/` area files.
- Portability check from the repo root, expected to print nothing outside README "本机环境":
  `grep -rnE '[A-Za-z]:[\\]|/Users/|/home/' scripts docs bus.js bus-directions.js bus-times.js sw.js`
- Write `docs/plans/province-transit-report.md`: what was built per phase, feeds included and excluded with reasons, pole-code match counts and rejections per area, sample board URLs to verify by hand, remaining issues, and the exact test commands and results.
