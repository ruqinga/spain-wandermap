# Spain WanderMap

A walking map with a Chinese or Spanish display of Alicante with a Mediterranean illustration layer. MapLibre GL JS renders real OpenStreetMap geography via OpenFreeMap Liberty. The app runs as a static GitHub Pages site without an API key.

[Open the stable map](https://ruqinga.github.io/spain-wandermap/)

- Switch between 中文 and ES in the top bar. The map remembers your choice. OpenStreetMap labels use local names where a translation is missing.
- Explore four categories, change map detail, or search for a landmark in either language.
- Select an illustrated landmark for an introduction, or open its walking destination in Google Maps.
- Use the bottom **Bus** tab to search urban routes or stops and show a line on the map. Choose a stop to see the next scheduled arrivals for the selected direction. Vectalia links provide live information and service changes. Open the **收藏 / Favoritos** tab for saved places.
- Enable live location to see your position and movement direction when the device or GPS displacement can supply it. Select a landmark and choose **从定位处步行到此** to preview an estimated walking route.
- Use **行程 / Itinerario** to see favorites and arrange up to 12 stops. Add places from their cards or the itinerary selector, or start with the sample coastal itinerary. Favorites and stops stay in this browser.
- Route calculations use a bundled OpenStreetMap network for central Alicante. They run locally, including routes starting at your current position. The map displays a preview and estimated walking time. Opening the Google Maps link uses that separate service.

## Run locally

```sh
python -m http.server 8765
```

Open http://localhost:8765/. The map needs WebGL and network access to OpenFreeMap and unpkg.

## Run browser checks

```sh
npm ci
npx playwright install chromium
npm test
```

Keep the server running while testing. Set `MAP_URL` to test another deployment or `CHROMIUM_BIN` to use an existing browser. Screenshots default to `test-results/`. The test uses simulated coordinates and checks both permission outcomes. The Google Maps popup is intercepted to verify the destination without relying on the third-party application.

`theme.js` defines Mediterranean colors, scene layers and label density. `cities/alicante.js` holds OSM-backed features and camera presets. `assets/illustrations.js` holds original illustrations.

- [Pre-release visual review](docs/visual-review.md)
- [Data and artwork sources](docs/sources.md)
- [Changelog](CHANGELOG.md)

To capture a historical revision with the same default test camera, serve its checkout as a separate website and run the candidate's test script against it.

```sh
MAP_URL=http://localhost:8765/ CAPTURE_ONLY=v03 npm test
```
