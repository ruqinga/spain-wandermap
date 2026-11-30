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
