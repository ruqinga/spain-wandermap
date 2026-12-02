# Plan: map settings panel, Bus page restyle and stops on the map

Status: ready. Branch: `province-transit` (Phase C of `province-places.md` is committed at f33f26e and has not been browser-tested yet).
Repository root = the folder containing `index.html`, `app.js`, `bus.js`, `cities/`. Paths are relative to it.

## Goal

User feedback after Phase C, in seven points:

1. The map settings (area, categories, density) move from the header button to a floating panel in the map's top-right corner. It is **open by default** and collapses with a `«` button.
2. The map's default area stays **阿利坎特市区**. Remove the header **地图** button (`#home`).
3. The Bus page uses the same visual language as the map: icons, link style, cards, spacing, type.
4. Direction labels drop 去程/回程/环线 (Ida/Vuelta/Circular). Show the destination the standard way.
5. A stop served in both directions, such as `Av. Hospital, s.n front - Av. Alicante` and `Av. Hospital, s.n - Av. Alicante`, appears as **one** stop named `Av. Hospital, s.n - Av. Alicante`.
6. Bus stops on the map can be clicked directly. **在地图上显示站点** shows a visible stop icon at that stop.
7. The Bus page shows a pinned **收藏** box at the top. Below it, tabs for 线路 / 站点 / 附近站点. The separate 收藏 tab goes away.

## Hard rules

- Same as the earlier plans: no requests to any `vectalia.es` host, relative paths only, dependency checks in scripts, `.cache/` for downloads, reproducible generated files, all new strings in `languages.js` (zh and es), no push and no merge.
- Commit after each phase with a message ending in a `Co-Authored-By` line naming your model. If `.git` is read-only in your sandbox, leave the phase uncommitted, say so in the report and continue.
- Keep `npm test` green (`tests/browser.mjs`). Update its expectations where this plan changes behaviour on purpose: the header settings button, the default area and the 收藏 tab. Do not delete checks to make them pass.
- Visual check: run `node tests/screens.mjs <prefix>` with the local server running (`python -m http.server 8765`; set `CHROMIUM_BIN` to an installed Chromium or Edge if Playwright's browser is missing). It writes desktop (1280×800) and mobile (390×844) screenshots to `test-results/`. Look at them after each UI phase. If you cannot view images, report the screenshot paths and what each should show so a human can check them. Extend the script when a new state needs a screenshot.
- Phase C of `province-places.md` has never been run in a browser. Fix any bug you find in it, and list each fix in the report.

## Current state (read first)

- `index.html`: `<details id="mapOptions">` in `.masthead` holds `#mapArea`, `#themes` and `#densityButtons`. `#busPage` holds `#busArea`, `#busModes` (lines / stops / nearby / saved), `#busSearch`, `#busSources` and `#busResults`.
- `app.js`: `mapArea` defaults to `'alicante'`. `loadAreas()` and `loadProvince()` load the province index and places. `chooseArea()` fits the camera. Below `overviewZoom` (11.5), landmarks draw as the `place-dots` circle layer. `$('home')` returns to the city view (to be removed).
- `bus.js`: `render()` builds every Bus view. `star()` uses ☆/★ text. `openStop()` creates an unstyled MapLibre popup. `stopMap()` eases to a stop but draws nothing there. `showLine()` fills the `bus-network` source.
- `bus-directions.js`: `directionLabel()` with `operatorDirection` (Ida/Vuelta per line) and `directionNames` (23/23N headsigns → Mutxamel / Alicante).
- `scripts/build-platforms.py` builds `cities/alicante-platforms.json` (platform → member stop ids). `matchingStops()` and `platformKey()` use it everywhere: stop page, search, nearby, favorites. `scripts/build-province-places.mjs` also reads it for landmark nearby stops.
- `style.css`: map look = `--paper` cards, `--shadow`, 12–18 px radius, `.ui-icon` SVG sprite icons (`#icon-map`, `#icon-bus`, `#icon-star`, `#icon-search`, `#icon-route`, `#icon-locate`, `#icon-stop` in `index.html`), `.segments` buttons, blue pill link (`.welcome a`). The Bus page uses plain bordered buttons, text stars, browser-default popup buttons and underlined links.
- Screenshots of the state before this plan: `test-results/before-*.png` (regenerate with `node tests/screens.mjs before` on commit f33f26e if missing).

## Phase 1: map settings panel and default area

- Remove `#mapOptions` from the header. Add a floating panel `#mapPanel` inside the map area, anchored to the top-right corner below the masthead, using the same card style as `#filters` (paper background, shadow, radius). It contains, in order: 地图区域 select, 探索主题 chips, 地图信息密度 segments.
- The panel header has a collapse button showing `«` with an accessible label (收起地图设置 / Ocultar ajustes del mapa). Collapsed, the panel shrinks to a small button in the same corner, showing `»` or the existing sliders icon, that reopens it. Remember open/closed per browser in `localStorage` (try/catch). The default is open on both desktop and mobile.
- Mobile (≤650 px): the open panel must not cover the search box, the place card or the bottom navigation. Make it compact, with chips that scroll horizontally if needed. The MapLibre zoom control (currently moved to the bottom right by CSS) and `#locate` must stay usable.
- The `render()` collision list in `app.js` (`occupied`) must include the panel when open, so landmark labels avoid it.
- Default area stays 阿利坎特市区 (`alicante`). The panel is open on first load, so fill the area select at start: load the small province index and the place list then (`loadAreas()`), but keep the city camera. Introductions, photos and transit area files still load on demand. Update the "no province requests on load" test to allow only `cities/province/index.json` and `cities/province-places.js`.
- Remove the header **地图** button (`#home`), its handler, its `copy` strings and the test steps that click it. Choosing 阿利坎特市区 in the area select is the way back to the city view.
- Phase C categories: confirm that province places appear in all four category chips (history → art, nature → leisure, as `categoryGroup` maps them).

Commit: "Move map settings to a floating panel".

## Phase 2: one stop for both directions

- In `scripts/build-platforms.py`, add a merge rule for opposite-direction pairs. Two stops in the same area belong to one platform when all of these hold:
  - their names are equal after removing the word `front` (whole word, case-insensitive) and collapsing spaces and spaces before commas or dashes;
  - they are within 80 m of each other;
  - no existing reviewed override contradicts the merge.
  Use the existing `merge(..., source=...)` with a new source label. Print how many pairs were merged per area, and write any name match farther than 80 m to the build log for review.
- Rebuild `cities/alicante-platforms.json`. Then run `node scripts/build-province-places.mjs` so the landmark nearby stops use the merged platforms.
- Display: one helper `stopName(name)` in `bus.js` (built on `displayName`) removes `front` the same way. Use it everywhere a stop name is shown: lists, stop page heading, popups, map labels, landmark "怎么去" buttons in `app.js` and the line's stop list. Search matches both the cleaned name and the raw name.
- Stop page for a merged platform: show every line and direction from all members, one schedule group per line + destination as today. Show all pole codes when the members differ (`#3172 · #3173`). Show one Vectalia board link per distinct pole code.
- Favorites saved under either member id still resolve to the merged platform (`stopFavorites` already maps aliases; verify).
- Test: the `Av. Hospital, s.n` pair appears once in 站点 search, its page lists departures in both directions, and a favorite saved before the merge still shows.

Commit: "Merge opposite-direction stops into one platform".

## Phase 3: direction labels

- Remove the Ida/Vuelta/Circular labels: delete `operatorDirection` and the `busOutward`, `busReturn` and `busCircular` strings, and their uses.
- Label every direction with the line number and its destination, the way stop signs and operator timetables show it: `14 → Gran Vía Sur` (badge plus `→ destination`). In the line view's direction picker, use `→ destination`. Keep `directionNames` for 23/23N, because the GTFS headsign is a street, not a destination. Apply `displayName` to all-caps headsigns, as already done for line titles.
- Update `bus-directions.js` comments, `docs/bus-23-review.md` if it describes the Ida/Vuelta labels, and the tests that expect Ida/Vuelta or 23/23N labels.

Commit: "Label bus directions by destination".

## Phase 4: Bus page layout and style

Layout, top to bottom:

1. Heading row: `公共交通 · {area}` and the area select, styled like the map's `#mapArea`.
2. **收藏 box**: a card that is always visible when no line or stop is open. It lists saved stops (with their next departure, as the current saved view does) and saved lines. When empty, it shows one short hint line (`点击 ☆ 收藏常用站点和线路` / `Marca ☆ en paradas y líneas para tenerlas aquí`). If it holds more than 4 entries, show 4 and add a 显示全部 / Ver todo toggle.
3. Segmented tabs 线路 / 站点 / 附近站点, styled like the map density `.segments`, each with an icon from the sprite. Add icons for line and stop if missing, drawn in the same 24×24 stroke style.
4. Search field, styled like the map search box (`.searchbox`, with the search icon).
5. Results.
6. 数据来源 as a small footer link section, not a disclosure in the middle of the page.

Style, matching the map:

- Cards and rows: paper background, the map's border colour and radius, the same `--shadow` only on the floating or pinned cards (收藏 box, stop header). Rows use the type scale of `.placecard` (title 15–16 px, meta 12 px).
- Stars: the `#icon-star` SVG, filled when saved, not ☆/★ text. Same for the favorite button on landmark cards if it is text today.
- Buttons: primary actions use the blue pill of `.welcome a`. Secondary actions use the map's `.place-actions` button style. No browser-default buttons anywhere, including the map popups.
- Links: the map's link colour and weight, no underline except on hover, `↗` only for external links.
- Line badges: keep the blue chip, sized like the map labels.
- Stop page: the header card shows `站点 #code`, the name, a star and 在地图上显示站点. Live and scheduled sections use the same card style. Remove the empty bordered "正在加载公交线路…" pill look.
- Keep the bottom navigation as is.

Remove the `saved` mode from `#busModes`, the `browse === 'saved'` branches and their strings. Keep `savedArea()` for the 收藏 box. Saved favorites in `localStorage` keep working unchanged.

Commit: "Restyle the Bus page to match the map and pin favorites".

## Phase 5: stops on the map

- **All stops layer.** Add a `bus-all-stops` GeoJSON source and layer, drawn under the landmark markers, with a small white circle and blue ring, visible from zoom 15. Data comes from every Bus area already loaded. When the map loads, also load the Alicante city network: its files are already precached, so this costs no extra download on repeat visits. Draw one point per platform (use `platformKey`), at the first member's coordinates. Update the layer when the Bus page loads another area.
- **Clicking a stop** opens a styled popup: the stop name (`stopName`), pole code, the lines serving it as blue chips, and a 查看班次 button that opens the stop page. Reuse `openStop()` and restyle it. A click on a landmark marker still wins over a stop underneath it.
- **在地图上显示站点**: show a highlighted stop icon at the stop, a larger pin with the bus icon, as a MapLibre marker or a highlighted feature, and open the same popup. The highlight stays until the visitor clears it (`#clearBus`, with a label such as `站点 · 清除`) or selects another line or stop. It must also show when the all-stops layer is hidden at the current zoom.
- `showLine()` keeps its own line and stop drawing. Line stops use the same popup.
- Landmark card "怎么去" buttons (Phase C) open the stop page as now. Add a small map icon button next to each that runs 在地图上显示站点 for that stop.
- Tests: clicking a stop circle on the map opens the popup and then the stop page. 在地图上显示站点 leaves a visible highlight marker at the stop's coordinates, checked through the DOM marker or the source data.

Commit: "Show and select bus stops on the map".

## Phase 6: docs, tests, report

- `CHANGELOG.md` and the README zh section: short user-facing notes covering the settings panel, the removed 地图 header button, the merged stops, the destination labels, the 收藏 box and the stops on the map.
- `docs/sources.md`: describe the opposite-direction merge rule under the platform section.
- Run `npm test` and `node tests/screens.mjs after`. Note both commands and their results.
- Run the portability grep from earlier plans over `scripts docs bus.js bus-directions.js app.js trip.js sw.js`.
- Write `docs/plans/map-bus-ui-report.md`:
  - what changed per phase;
  - Phase C bugs found and fixed;
  - merge counts and any doubtful name pairs;
  - screenshot paths with a one-line description of each;
  - open questions for the human reviewer.
