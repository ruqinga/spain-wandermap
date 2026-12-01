# Plan: landmarks across the province of Alicante

Status: ready. Branch: `province-transit` (transit work is committed at 1f6a323; area ids are in `cities/province/index.json`).
Repository root = the folder containing `index.html`, `app.js`, `cities/`. Paths are relative to it.

## Goal

Today the map's landmarks, introductions and photos cover central Alicante city (`cities/alicante.js`, 17 places) plus a short "海滩与周边 / excursions" list (`cities/alicante-excursions.js`: Santa Cruz, San Juan, Tabarca, Altea). Extend landmarks to the whole province of Alicante, with the same quality bar: verified location, original bilingual introduction, licensed photos, and how to get there by public transport using the province bus data built in the transit plan.

## Hard rules

- Same rules as the transit plan: no requests to any `vectalia.es` host, relative paths, dependency checks, `.cache/` for downloads, reproducible generated files, commit per phase, no push or merge, keep `npm test` green.
- **Locations**: each place has an OpenStreetMap reference (`node/…`, `way/…`, `relation/…`) checked against Nominatim or the OSM API, like `cities/alicante.js`. Use polite request rates and a User-Agent naming the app, no personal data.
- **Text**: write original introductions in Chinese and Spanish (2–4 sentences each, practical, same tone as `cities/alicante-intros.js` and `cities/alicante-excursions.js`). Do not copy sentences from sources. Each place keeps one source URL, preferably official tourism (`costablanca.org`, `comunitatvalenciana.com`, municipal tourism sites) or the operator/managing body. Do not state opening hours, prices or ticket rules as facts; point to the source instead.
- **Photos**: Wikimedia Commons only, licences CC0, CC BY or CC BY-SA, with file page, author, licence and licence URL recorded exactly like `cities/alicante-photos.js`. Resize to the size of the existing `assets/places/*.jpg` and keep each under ~150 KB. No photos of identifiable private individuals as the subject. If no suitable photo exists, leave the place without photos.
- **Artwork**: reuse the existing original illustration keys in `assets/illustrations.js` (castle, beach, church, museum, hill, park, street, promenade, market, fountain, theatre). Do not import third-party illustrations. Add at most a few new original drawings in the same style if a category is clearly missing (for example a palm grove or salt lagoon), and record them as project-original in `docs/sources.md`.
- Never invent facts. If a fact cannot be checked from a source, leave it out.

## Phase A: selection

Write `docs/province-places.md`: a table of candidate places with area/comarca, municipality, category (history, nature, leisure, art, food, shopping), OSM reference, source URL, Commons photo candidates, nearest stops/stations from the transit data. Target about 30–40 places spread across the province, not clustered on the coast. Starting list to verify (drop or replace any that fail verification):

- Elx/Elche: Palmeral (Hort del Cura), Basílica de Santa María, Museu Arqueològic i d'Història d'Elx (MAHE), Parc Municipal.
- Marina Baixa: Benidorm Balcó del Mediterrani and Platja de Llevant; Altea casco antiguo (move from excursions); Castell de Guadalest; Fonts de l'Algar (Callosa d'en Sarrià); La Vila Joiosa colourful houses.
- Marina Alta: Penyal d'Ifac (Calp); Castell de Dénia; Cap de la Nau (Xàbia); Montgó.
- L'Alacantí: Playa de San Juan, Tabarca (move from excursions); Cabo de las Huertas; Busot Cuevas del Canelobre.
- Alcoià / Comtat: Alcoi Pont de Sant Jordi and centre; Font Roja natural park.
- Vinalopó: Castell de la Atalaya (Villena); Castell de Biar; Santuari de la Magdalena (Novelda); Castell de Petrer.
- Baix Segura / Vega Baja: Orihuela Catedral and Colegio de Santo Domingo; Torrevieja salt lagoon (Laguna Rosa); Santa Pola castle and salinas.

Stop and commit after this phase.

## Phase B: data model

- New `cities/province-places.js` with the same tuple shape as `city.places` plus area id and municipality: `[es, zh, category, lon, lat, minDensity, art, osmRef, area, municipality]`. Keep central Alicante places in `cities/alicante.js` unchanged.
- Introductions in `cities/province-intros.js` (same structure as `cities/alicante-intros.js`), photos added to `cities/alicante-photos.js` or a new `cities/province-photos.js` (pick one and document it).
- Move Altea, Tabarca and San Juan from `cities/alicante-excursions.js` into the province places so they appear on the map; keep Barrio de Santa Cruz as a city excursion. Update `scripts/build-guide.mjs` and regenerate `guide.html`.
- Area ids must match the transit plan's `cities/province/index.json` where an area exists there, so the Bus and map selectors agree.

## Phase C: map and cards

- Map selector: the same area choice as the Bus page (default Alicante city; each area; whole province). Choosing an area fits the camera to its places. At province zoom, show places as a lighter marker layer and the full illustrated markers from the existing density rules when zoomed in. Province places are loaded lazily when an area other than the city is chosen.
- Place card: introduction, photos with attribution, source link, "在 Google 地图中打开" link, and a **Getting there** section: nearest bus/TRAM stops within 600 m from the province transit data (platform name, lines, walking distance), each opening the Bus stop page. Show a clear message when no stop is within 600 m.
- Walking route preview stays limited to the central Alicante graph. For places outside it, hide the in-app walking preview and keep the Google Maps link.
- Search finds places in both languages across all loaded areas. Favorites and the itinerary accept province places; the itinerary shows straight-line distance and a "different town" note instead of a walking route when stops are outside the walking graph.
- All new strings in `languages.js` (zh and es). `sw.js`: precache city files only; cache province place files and photos at runtime; bump `cacheName`.

## Phase D: docs, tests, report

- `docs/sources.md`: new place sources, photo attributions table, any new original artwork.
- `README.md` (zh section) and `CHANGELOG.md`: short user-facing notes.
- Tests: switching to an area shows its places; a province place card shows photo attribution and at least one nearby stop that opens the Bus stop page; a place outside the walking graph shows no walking preview; initial page load does not request province place files.
- Portability grep as in the transit plan.
- Append a "Landmarks" section to `docs/plans/province-transit-report.md` (or write `docs/plans/province-places-report.md`): places included and dropped with reasons, photo licence summary, open questions for a human reviewer (for example places whose introduction needs a local check).
