# Changelog

## 收藏：收藏时选收藏夹，备注移到详情页

- 星标点一下取消收藏，再点一下收藏：先放进「未分类」，同时从屏幕底部弹出「放到哪个收藏夹」。点一个收藏夹就移过去，也可以在里面新建；点空白处、点「完成」或把弹层往下拖，就留在未分类。
- 要换收藏夹，就取消收藏再重新收藏；取消时原来的收藏夹会清掉，备注保留。
- 收藏页只列站点和线路，不再显示备注，也去掉了 ✎ 按钮；左滑一项只有「移除」。
- 备注在站点页、线路页里：收藏后直接有一个备注框，灰色提示「写句备注吧，比如：上班常坐的站、家门口那一站」，输入后自动保存，不用点按钮。
- 从站点页或线路页返回时，不再把光标放进搜索框，手机上不会自动弹出键盘。

## 返回手势逐层返回

- 系统返回（安卓返回手势、浏览器后退、Safari 左边缘右滑）不再直接退出，而是逐层返回：弹窗 → 公交站点 → 公交线路 → 公交/更多页 → 搜索 → 选中的地点，全部关完后再返回才离开。
- 添加到 iPhone 主屏幕的应用没有系统返回手势，现在从屏幕左边缘向右滑也会返回上一层。

## 对齐与一致性

- 按钮统一为胶囊形、同一高度（触屏 40px，鼠标 36px）；输入框和下拉框统一 12px 圆角和米色边框；列表行 12px 圆角，卡片 16px 圆角，卡片不再一张有阴影一张没有。
- 公交线路页：收藏、方向、「在地图上显示线路」排成等高的一行；「‹ 返回列表」按钮变大。线路编号徽标能放下「03N」这类三位编号，线路名仍在同一列对齐。
- 日历：月份靠左，「今天」和左右箭头放在右侧一组，高度一致。
- 行程窗口：「选择停靠点」标签在上，下拉框和「加入行程」并排；「从 Google 地图导入路线」前加了可展开的箭头。
- 地点卡片：收藏、加入行程、步行和 Google 路线按钮等高；电脑上插图和标题顶部对齐。
- 手机上地图筛选面板默认收起，不再遮住半个地图（展开过一次就记住）；收起按钮和第一个标题在同一行。
- 电脑上正文从 14px 调到 15px，小字从 12px 调到 13px；手机字号不变。
- 手机上选中地点时，地点移到卡片上方的可见区域，不再被卡片挡住。

## 交互细节

- 网址记住当前页面：公交线路（`#bus/line/…`）、公交站点（`#bus/stop/…`）、日历（`#more`）、选中的地点（`#place/…`）。刷新或打开分享的链接会回到同一处。
- 进入公交线路或站点时，内容从右侧滑入，返回时从左侧滑入；切到公交页或更多页时淡入。系统设置了“减少动态效果”时不播放动画。
- 地点卡片的把手跟着手指拖动，松手后再决定展开还是收起。
- 触屏上的输入框改为 16px，iPhone 点搜索框时不再自动放大页面。
- 公交页、日历、地点卡片、行程窗口和搜索结果滚到边缘时就停下，不再带动整页刷新或背后的地图。
- 去掉安卓点按时的灰色闪烁；地图页的按钮按下时也会轻微缩小。

## 从 Google 地图导入路线

- 行程窗口里新增「从 Google 地图导入路线」：在 Google 地图里点「分享」复制路线或地点的链接，粘贴后点「读取链接」，按顺序列出各站，确认后可以替换当前行程或加到末尾。
- 链接里带坐标的站点，离已有景点 80 米以内的直接用这个景点，否则新建自己的地点；只有名字的站点先对已有景点名称，再在阿利坎特省范围内用 OpenStreetMap 的地名搜索（Nominatim）查找；找不到的会标出并跳过。行程最多 12 站。
- 手机分享出的短链接（maps.app.goo.gl）由公交实时服务的 Cloudflare Worker 展开（新接口 `/api/expand`），Worker 需要重新部署后才能用；在那之前，可以在浏览器打开短链接，再粘贴地址栏里的完整链接。

## 公交搜索

- 搜索忽略空格、连字符、标点、大小写和重音：「C-6」「c 6」「C6」结果相同。多个词可以任意顺序，例如「luceros plaza」。
- 「aeropuerto」「机场」能找到写作 Aeroport 的线路，alicante/alacant、elche/elx 也能互相找到。
- 当前区域没有结果时，自动搜索其他区域并标出所属区域。例如在市区搜 C6，会显示「其他城际线路」里的机场大巴。

## 省内公交时刻表更新

- 省内城际公交和都会区线路（含机场大巴 C6）的时刻表更新到 2026 年 12 月 26 日。原数据到 12 月 15 日就到期。
- 大区政府的数据每次只包含未来两周左右，以后每周五和活动一起更新。TRAM 有轨电车的数据仍到 12 月 31 日，来源还没有发布新版本。

## 活动：三个来源、每周更新

- 活动来源从一个增加到三个：阿利坎特旅游局、阿利坎特文化日程（agendacultural.org，含剧院、大学和省内城镇）、市政府活动日程。同一活动在多个来源出现时只保留一条。
- 面向学生、职员或需要长期报名的课程和讲座不再收录。省内其他城镇的活动在地点后标出城镇名。
- 不再调用 API 翻译，也不再由 GitHub Actions 每天抓取。改为每周五由 Claude 抓取一次，为新活动写中文说明后提交，做法见 `docs/weekly-events.md`。

## 交互：手势、动效与图标

- 参照 iOS 人机界面指南：手机上左右滑动日历换月，月份跟随手指移动并从对应方向滑入；按钮仍可换月。
- 公交收藏向左滑出「备注」和「移除」，一次只展开一条，点别处收起；移除后可撤销。笔形按钮保留。
- 活动按类型显示彩色图标（展览、音乐、美食、集市、圣诞、导览、观星、跑步），假日和节庆也有图标。
- 底部标签栏改为半透明，选中项着色并填充图标；按钮按下时轻微缩小；选中日期用实心圆，今天用强调色。
- 系统开启「减少动态效果」时，动画全部关闭。

## 「更多」与日历

- 底部新增「更多」标签，里面是月历。法定假日（全国、瓦伦西亚大区、阿利坎特市）标红，本地节庆用底色标出，有活动的日子下方有圆点。
- 点某一天可看当天的假日、节庆和活动，活动链接到阿利坎特旅游局的官方页面。持续数周的展览和节日项目单独列出，没有单日活动时会展开，并列出接下来的活动。
- 活动来自阿利坎特旅游局的活动日程，生成 `cities/alicante-events.json`。假日表在 `cities/alicante-holidays.json`，每年手动更新。

## 公交收藏夹与备注

- 公交页的「收藏」可以新建收藏夹，按收藏夹筛选站点和线路，也可以重命名或删除收藏夹。删除后收藏移到「未分类」，可以撤销。
- 每条收藏右侧的笔形按钮可以写备注，并选择放进哪个收藏夹。备注显示在收藏下方，保存在当前浏览器。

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
