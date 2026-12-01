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

`cities/alicante-bus.json` is a derived snapshot of Vectalia Movilidad / UTE MIA's [Autobuses urbanos de Alicante](https://nap.transportes.gob.es/ConjuntoDato/Detail/1392), updated 2026-11-28, under the [NAP data licence](https://nap.transportes.gob.es/licencia-datos). The source ZIP is mirrored by [Mobility Database](https://files.mobilitydatabase.org/mdb-2822/latest.zip). Rebuild with `python scripts/build-bus.py feed.zip > cities/alicante-bus.json`. The extract retains the most common shape and a representative ordered stop sequence per headsign, with simplified map geometry. Check [Vectalia](https://alicante.vectalia.es/) for current schedules, operational exceptions and arrivals.

### Published stop times and metropolitan lines

The urban feed produces `alicante-bus-times.json.gz` with service dates through 2027-05-27. The [Generalitat Valenciana interurban GTFS](https://dadesobertes.gva.es/es/dataset/tra-hyr-atmv-horaris-i-rutes) adds 23 and 23N, with this snapshot covering 2026-11-29 through 2026-12-13. That feed is republished by Generalitat Valenciana, not operated by this app. The metro dataset identifiers are kept separate from urban operator stop codes.

Rebuild the datasets by downloading the current urban and interurban feed ZIPs and running these commands:

```sh
python scripts/build-bus.py urban.zip cities/alicante-bus-times.json.gz > cities/alicante-bus.json
python scripts/build-bus.py metro.zip cities/alicante-metro-times.json.gz metro > cities/alicante-metro.json
```

Times are scheduled estimates in Europe/Madrid, based on the service calendar and times at the selected stop. The [official 23 page](https://alicante.vectalia.es/linea/linea-23-alicante-hospital-de-sant-joan-sant-joan-mutxamel/?group-id=679) remains available for operator information. The operator website's live estimate endpoint did not advertise cross-origin access to the GitHub Pages origin.

The bus direction display uses GTFS headsigns and Vectalia's published stop order to tag Ida and Vuelta where the sequence matches. The 23 and 23N terminal headsigns are displayed as Alicante and Mutxamel. Known shared platforms in `bus-directions.js` combine urban and regional timetables. Unmatched directions show their GTFS destination and unmatched platform identifiers remain separate.

### Vectalia stop QR board links

Each stop page links to Vectalia's own stop board, `https://qr.vectalia.es/Alicante/consulta.aspx?p=CODE`, the page opened by the QR code on the stop pole. `CODE` is the 4-digit pole code. For urban stops it equals the Vectalia GTFS `stop_id`. The regional 23/23N stops only have 10-digit GVA identifiers, so `cities/alicante-vectalia-codes.json` links them to pole codes. The codes are derived from the stop list and per-line stop order published by the unofficial [AliBus](https://alibus.es/) app (snapshot 2026-12-01). Every independently verified shared platform in `bus-directions.js` received the same code, and stops further than 60 m from a candidate stay unlinked. Rebuild with the commands in `scripts/build-vectalia-codes.py`. The board is opened in the visitor's browser. The app does not read it, because Vectalia's CDN refuses automated requests.
