# Spain WanderMap

A walking map with a Chinese or Spanish display of Alicante with a Mediterranean illustration layer. MapLibre GL JS renders real OpenStreetMap geography via OpenFreeMap Liberty. The app runs as a static GitHub Pages site without an API key.

[Open the stable map](https://ruqinga.github.io/spain-wandermap/)

- Switch between 中文 and ES in the top bar. The map remembers your choice. OpenStreetMap labels use local names where a translation is missing.
- Explore four categories, change map detail, or search for a landmark in either language.
- Select an illustrated landmark for an introduction, or open its walking destination in Google Maps.
- Use the bottom **Bus** tab to search urban routes or stops and show a line on the map. Choose a stop to see the next scheduled arrivals for the selected direction. Vectalia links provide live information and service changes. Find saved stops and routes in the **收藏 / Favoritos** card above the Bus tabs.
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

### 日常使用

- 地图默认打开阿利坎特市区。右上角的设置面板可切换区域、探索主题和信息密度，点「«」收起。顶部栏的「地图」按钮已移除，可从底部「地图」标签返回地图，在区域菜单切回市区。
- 公交页顶部的「收藏」卡片集中显示常用站点和线路。相邻的同名双向站合并显示，班次按「线路 → 目的地」区分。放大地图可点击蓝边站点，站点详情中的「在地图上显示站点」会突出显示该站。

- 公交页默认显示阿利坎特市区，可切换到全省、各城际区域或 TRAM 有轨电车。站点详情合并同一月台的线路与计划班次。有站牌代码的 Vectalia 站点可打开官方实时到站页面。
- 公交页的「附近站点」在授权定位后列出最近 5 站，按直线距离排序。有实时预估时显示实时信息，否则显示计划班次。站点和线路可点星标，并在公交页的「收藏」中打开。
- 在支持安装的手机浏览器中可将 WanderMap 加到主屏幕。市区交通数据随应用缓存。其他区域的线路与时刻表在首次查看时缓存。实时到站和在线地图需要网络。
- 在地图空白处长按，或用鼠标右键点击，可保存自己的地点。地点、收藏和行程保存在当前浏览器，步行路线覆盖现有 Alicante 市中心路网。
