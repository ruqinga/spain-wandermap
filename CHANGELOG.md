# Changelog

## 地图设置与公交站点

- 地图右上角显示可收起的设置面板，仍默认进入阿利坎特市区。顶部栏的「地图」按钮已移除。
- 公交页采用地图的卡片和图标样式，顶部集中显示收藏。相邻的同名双向站合并，班次以线路和目的地标示。
- 放大地图可直接点击公交站点。站点详情和景点的交通信息都可在地图上突出显示站点。

## 阿利坎特全省公共交通

- 公交页支持按区域浏览和搜索阿利坎特省城际公交与 TRAM 有轨电车，首次打开区域时加载数据。
- 同一月台的线路和班次合并显示，搜索、附近站点和收藏各显示一条。匹配到站牌代码时可打开 Vectalia 官方实时到站页面。

## 日常出行更新

- 公交附近站点、站点与线路收藏、分批显示站点、实时与计划到站钟点。
- 手机主屏安装、离线计划班次、自定义地点和行程编号。
- 手机地图显示设置、可拖动景点卡片及独立定位和路线提示。
- 站点页增加「在 Vectalia 查看本站实时到站」，打开站牌二维码对应的官方页面；城市线与 23/23N 区域线站点均可用。

## 0.4.7

- Show destination-led directions across the Bus catalog, with operator-verified Ida/Vuelta labels where matched. Lines 23 and 23N use Alicante and Mutxamel.
- Show one expandable schedule per line and direction at the selected stop. Combine urban and interurban schedules where both datasets identify the same platform.

## 0.4.6

- Split Bus browsing into Lines and Stops.
- Added a distinct stop header, serving-line filters and a highlighted next scheduled arrival. The stop detail opens from its top and puts the live data status below the useful schedule.

## 0.4.5

- Replaced navigation glyphs with drawn map, bus, favorite, search, itinerary and location icons.
- Prepared the municipal arrivals Worker and stop-panel integration. Production continues to show the published timetable until a live endpoint is configured.

## 0.4.4

- Replaced the Bus modal with a full-page view and persistent bottom navigation.
- Added metropolitano 23 and 23N from Generalitat Valenciana GTFS.
- Added stop-level estimates from published GTFS timetables, with local-time service calendars and a clear scheduled-data label.

## 0.4.3

- Grouped landmarks under shopping, food, art and leisure, with all four controls visible on small phones.
- Added Chinese and Spanish introductions for every illustrated landmark.
- Added bottom Map, Bus and Favorites navigation. The Bus view searches Vectalia lines and stops, browses directions, and plots selected service on the map.

## 0.4.2

- Added on-map walking routes from the current location and between ordered itinerary stops.
- Added persistent favorites and a customizable multi-stop itinerary with a sample coastal walk.
- Added movement heading estimation from GPS displacement when device heading is unavailable.

## 0.4.1

- Added paper grain to building, park, woodland and sand polygons, and varied roof tones on mapped Santa Creu buildings.
- Improved narrow-screen label placement by trying a smaller illustration and a text-only label before hiding the name.

## 0.4

- Added a persistent Chinese/Spanish switch for single-language labels, controls, search results and place cards.
- Added a Mediterranean style based on exact Liberty layer IDs and the OpenMapTiles schema. Restored warm 2D buildings at walking zooms and preserved transport line widths and rail styling.
- Verified 17 landmark anchors against OpenStreetMap. Added sourced streets, beach, hill park and square geometry, plus watercolor sea and decorative palms along the mapped promenade.
- Illustrated the castle, market, theatre, department store, Mushroom Street, Gabriel Miró square, Maisonnave and Rambla with distinct artwork.
- Added responsive map framing, three label densities, label-to-icon-to-pin collision fallback, global bilingual landmark search and a collapsible mobile place card.
- Added accurate coordinate destinations for Google Maps and recoverable geolocation errors.
- Added browser regression tests and desktop and mobile visual evidence.

## 0.3

- Floating category panel, bilingual labels and detail cards, density segments and scale control.

## 0.2

- Original landmark illustrations and priority-based marker collision avoidance.
