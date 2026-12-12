# Data and artwork sources

| Source | Use | Terms |
| --- | --- | --- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) and [Nominatim](https://nominatim.org/) | Landmark coordinates and stored source geometries with OSM references in `cities/alicante.js`. Coordinates represent the feature or selected way segment. | © OpenStreetMap contributors, ODbL 1.0 |
| [OpenFreeMap Liberty](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/docs/terminology/attribution/) | Live vector tiles, base style, source fields, sprites and glyphs. Attribution appears on the map. | OSM-derived data under ODbL, OpenMapTiles schema CC BY 4.0 |
| [MapLibre GL JS 4.7.1](https://github.com/maplibre/maplibre-gl-js/tree/v4.7.1) | WebGL rendering and camera interaction. | BSD 3-Clause |
| `assets/illustrations.js` and `theme.js` | Project-original landmark artwork, sea texture and decorative palms. Townscape drawings are illustrative. The palms are decorative placements inside the mapped promenade. | Original project artwork. No third-party illustration pack. |
| [Map Styles](https://github.com/markmclaren/map-styles) | Reviewed as an example of reusable basemap styling. | No external style files or artwork imported. |

The promenade polygon, beach outline and highlighted street segments retain their source geometry. The selected landmark supplies the destination coordinate. Google Maps computes walking directions when opened.

The Santa Creu roof layer uses 250 building footprints from the [OpenStreetMap map API](https://api.openstreetmap.org/api/0.6/map?bbox=-0.4837,38.345,-0.4801,38.3485), selected within 165 m of the [mapped neighbourhood point](https://www.openstreetmap.org/node/245487748). Warm shades are illustrative. Each footprint retains its OSM way ID and is covered by the ODbL.

## Central Alicante walking graph

`cities/alicante-walk.json` derives from nine overlapping [OpenStreetMap map API](https://wiki.openstreetmap.org/wiki/API_v0.6#Retrieving_map_data_by_bounding_box:_GET_/api/0.6/map) XML extracts retrieved November 30, 2026. To rebuild the same coverage, request the bounding boxes below and run `python scripts/build-walk-graph.py extracts/*.osm > cities/alicante-walk.json`.

The extract grid uses west edges −0.499, −0.4885 and −0.478, and south edges 38.3360, 38.3437 and 38.3514. For each west and south pair, the east edge is west + 0.0107 and the north edge is south + 0.008. The graph retains walkable way segments and shared OSM nodes, excluding known prohibited access and conditional access tags as implemented in the build script. The graph and its derived route data are © OpenStreetMap contributors under ODbL 1.0.

Distance is along the mapped path between snapped points. This is a route preview and does not account for temporary closures or accessibility needs.

## Alicante urban bus

`cities/alicante-bus.json` is a derived snapshot of Vectalia Movilidad / UTE MIA's [Autobuses urbanos de Alicante](https://nap.transportes.gob.es/ConjuntoDato/Detail/1392), updated 2026-11-28, under the [NAP data licence](https://nap.transportes.gob.es/licencia-datos). [Powered by MITRAMS](https://www.transportes.gob.es/). The source ZIP is mirrored by [Mobility Database](https://files.mobilitydatabase.org/mdb-2822/latest.zip). The extract retains the most common shape and a representative ordered stop sequence per headsign, with simplified map geometry. Check [Vectalia](https://alicante.vectalia.es/) for current schedules, operational exceptions and arrivals.

### Published stop times and metropolitan lines

The urban feed produces `alicante-bus-times.json.gz` with service dates through 2027-05-27. The [Generalitat Valenciana interurban GTFS](https://dadesobertes.gva.es/es/dataset/tra-hyr-atmv-horaris-i-rutes) adds 23 and 23N, with this snapshot covering 2026-11-29 through 2026-12-13. That feed is republished by Generalitat Valenciana, not operated by this app. The metro dataset identifiers are kept separate from urban operator stop codes.

The legacy builders retain the city and `gva:` identifiers. The published URLs below serve current ZIPs. Use the archived urban and GVA snapshots for a byte-for-byte rebuild of the existing city files. Run the output redirections in a POSIX shell and keep raw archives under `.cache/`.

```sh
mkdir -p .cache
curl -fL 'https://files.mobilitydatabase.org/mdb-2822/latest.zip' -o .cache/urban.zip
curl -fL 'https://files.mobilitydatabase.org/mdb-1870/latest.zip' -o .cache/metro.zip
PYTHONIOENCODING=utf-8 python scripts/build-bus.py .cache/urban.zip cities/alicante-bus-times.json.gz > cities/alicante-bus.json
PYTHONIOENCODING=utf-8 python scripts/build-bus.py .cache/metro.zip cities/alicante-metro-times.json.gz metro > cities/alicante-metro.json
python scripts/build-bus-live.py
```

Times are scheduled estimates in Europe/Madrid, based on the service calendar and times at the selected stop. The [official 23 page](https://alicante.vectalia.es/linea/linea-23-alicante-hospital-de-sant-joan-sant-joan-mutxamel/?group-id=679) remains available for operator information. The operator website's live estimate endpoint did not advertise cross-origin access to the GitHub Pages origin.

The bus direction display uses a line badge and the GTFS destination. The 23 and 23N terminal headsigns are displayed as Alicante and Mutxamel. The platform build uses printed pole codes, reviewed overrides in `bus-directions.js` and shared official identifiers between subsets of the same GVA feed. It groups same-area stops within 80 m when their names match after removing the whole word `front` and normalizing case and whitespace. Reviewed exclusions take precedence. Same-name pairs beyond 80 m are logged for review. Each confirmed pole retains its own board link. The municipal stop builder downloads the [Ayuntamiento de Alicante stop catalogue](https://movilidad.alicante.es/asmpois) and checks its stop IDs against the Worker catalogue before rebuilding its exact links.

### Vectalia stop QR board links

Stops with a known Vectalia pole code link to the board opened by the QR code on the pole, for example `https://qr.vectalia.es/Alicante/consulta.aspx?p=3102`. For urban stops the pole code is the Vectalia GTFS `stop_id`. The regional 23/23N codes are in `cities/alicante-vectalia-codes.json`. Alicante metropolitano and Elx Rodalia codes are carried in their province area files. The codes come from the stop list and per-line stop order published by the unofficial [AliBus](https://alibus.es/) app, snapshot 2026-12-01. AliBus contributes only pole codes and stop order for matching. All displayed names, route geometries and schedules come from official GTFS. The matcher rejects candidates over 60 m. The visitor opens the board in their browser.

```sh
curl -fL 'https://alibus.es/data/stops-spatial/search-index.json' -o .cache/alibus-stops.json
curl -fL 'https://alibus.es/data/line-details/manifest.json' -o .cache/alibus-manifest.json
curl -fL 'https://alibus.es/data/line-details/alicante.958fc346ba4c.json' -o .cache/alicante.958fc346ba4c.json
curl -fL 'https://alibus.es/data/line-details/elxRodalia.9c390b711599.json' -o .cache/elxRodalia.9c390b711599.json
python scripts/build-vectalia-codes.py .cache/alibus-stops.json .cache/alicante.958fc346ba4c.json
```

For later snapshots, use the `alicante` and `elxRodalia` paths in the downloaded manifest and save each file under its manifest filename. Run `python scripts/build-platforms.py` after the city and province pole files are ready. It checks the reviewed overrides and writes `cities/alicante-platforms.json`. A platform can expose multiple confirmed pole codes for the corresponding boards. Different platforms may reuse four-digit numbers in different board networks, so those keys carry a board qualifier where needed.

## Alicante province boundary

`cities/province/boundary.json` derives from [OSM relation 349012](https://www.openstreetmap.org/relation/349012), downloaded on 2026-12-01. It is © OpenStreetMap contributors under [ODbL 1.0](https://www.openstreetmap.org/copyright). Nominatim returns the geometry simplified at 0.00005 degrees. Python 3.10+ and its standard library are sufficient for the build scripts. Run from the repository root.

```sh
python -c "from pathlib import Path; Path('.cache').mkdir(exist_ok=True)"
curl -fL -A 'Alicante-Wandermap/1.0' 'https://nominatim.openstreetmap.org/lookup?osm_ids=R349012&format=geojson&polygon_geojson=1&polygon_threshold=0.00005' -o .cache/alicante-province.geojson
python scripts/province_boundary.py .cache/alicante-province.geojson
```

## Alicante province schedules

| Archive | Attribution and reuse | Snapshot used |
| --- | --- | --- |
| Generalitat Valenciana interurban bus GTFS | Generalitat Valenciana, Dades Obertes. Derived subset of official routes, stops and timetables. The [GVA catalogue](https://dadesobertes.gva.es/es/dataset/tra-hyr-atmv-horaris-i-rutes) declares [Creative Commons Attribution](https://www.opendefinition.org/licenses/cc-by). | Downloaded 2026-12-12, active service dates 2026-12-12 through 2026-12-26. SHA-256 `8dc059c8d124daf8fecbb906f10b984c6c81faa4de906f3acc117de15605edc6`. The feed only covers about two weeks ahead, so it is rebuilt every Friday (see [weekly-events.md](weekly-events.md)). |
| FGV TRAM d’Alacant | Derived data from FGV via [NAP file 1167](https://nap.transportes.gob.es/api/Fichero/download/1167) under the [NAP open data licence](https://nap.transportes.gob.es/licencia-datos). [Powered by MITRAMS](https://www.transportes.gob.es/). | Mobility Database `mdb-2829` archive dated 2025-12-23, retrieved 2026-12-01 and again 2026-12-12 (unchanged). Active service dates 2025-12-22 through 2026-12-31. SHA-256 `6b71d19a70b109de820c9230f6a11bad308928bfc56eed78045df4cda7489295`. |

Download the inputs and build from the repository root with Python 3.10+ and `curl`. Keep dated raw snapshots outside Git if you need to reproduce a particular release. The upstream `latest.zip`, GVA ZIP, Nominatim result and AliBus manifest can change. Visit [Mobility Database dataset history](https://mobilitydatabase.org/feeds/gtfs/mdb-1870) for archived GVA inputs when available.

```sh
curl -fL 'https://dadesobertes.gva.es/dataset/2f380ffd-b389-4ff4-9f7c-be92b30fbf28/resource/3c8a2e6b-5b5e-49f5-872f-5f33fcd52547/download/gtfs.zip' -o .cache/interurban.zip
curl -fL 'https://files.mobilitydatabase.org/mdb-2829/latest.zip' -o .cache/tram.zip
python scripts/build-bus.py --area all --data-date 2026-12-12 .cache/interurban.zip .cache/tram.zip
python scripts/build-vectalia-codes.py --province .cache 2> .cache/pole-rejections.tsv
PYTHONIOENCODING=utf-8 python scripts/build-platforms.py
```

To reproduce the inventory row for the expired San Vicente del Raspeig feed, download its [Mobility Database mirror](https://files.mobilitydatabase.org/mdb-2815/latest.zip) to `.cache/san-vicente.zip` and run the [inventory audit](province-sources.md). The published app uses the GVA metropolitan data for the eligible services in that area.

`scripts/province-areas.json` defines the package names and agency assignments. The area build filters stops with the province polygon, retains scheduled stops from all trip variants, and produces the area index, line geometry and timetable files. The six TRAM services group the official route variants by line number. For building one licensed area, use `python scripts/build-bus.py --area AREA --prefix AREA: --data-date YYYY-MM-DD .cache/feed.zip` with `--name-zh` and `--name-es` for a new area. After a refresh, rerun pole matching and platform generation and bump `cacheName` in `sw.js` so previously cached schedules update.

## Alicante province landmarks

The 37 province places come from the Phase A selection in [province-places.md](province-places.md), which lists each OSM reference, official source and Commons photo. `scripts/province-places.json` is the committed source table. Rebuild the map modules from the repository root with `node scripts/build-province-places.mjs`. The script writes `cities/province-places.js`, `cities/province-intros.js` and `cities/province-photos.js`, and checks area ids, artwork keys, photo size and licences.

Province photos live in `cities/province-photos.js` and `assets/places/province/`, separate from the central city photos. Altea, Playa de San Juan and Tabarca moved from the city excursion list to the province places and keep their existing photos in `assets/places/`. Introductions are original text written for this app. Coordinates © OpenStreetMap contributors, ODbL.

## Calendar holidays and events

- Holidays: `cities/alicante-holidays.json`, edited by hand once a year. 2026 follows the Consell decree 100/2025 and Alicante's local holidays as published by the [Ayuntamiento de Alicante](https://www.alicante.es/es/noticias/calendario-laboral-2026-ciudad-alicante). 2027 follows the national BOE calendar and the July 2026 municipal plenary (Santa Faz 8 April, Hogueras 24 June); it is marked `pending` until the DOGV decree is published. Holidays that fall on a Sunday are left out, as in the decree. When the file changes, bump the service worker cache name, because it is cached with the app.
- Events: `cities/alicante-events.json`, built by `node scripts/build-events.mjs` from three agendas: the schema.org Event data on the [Alicante Turismo agenda](https://alicanteturismo.com/agenda/), the RSS feed of the province's [Agenda Cultural](https://www.agendacultural.org/es/rss/eventos.rss), and the RSS feed of the [Ayuntamiento's agenda](https://www.alicante.es/agenda.xml). A failing source is skipped. Listings whose naming words mostly match and whose dates overlap count as one event; the first source wins. Courses, staff training and similar listings for registered participants are dropped. Dates are kept up to 120 days ahead, and events running for more than 7 days are marked `long`. The Alicante Turismo `price` field is a default of 0, so free entry is not shown. Chinese titles and descriptions (`zh`) carry over while the Spanish title is unchanged; new ones are written each Friday by hand and merged with `scripts/add-chinese.mjs` (see `docs/weekly-events.md`).
