Province transit, province landmarks and map/Bus redesign

## 内容

**全省公共交通**
- 公交页可按区域浏览和搜索阿利坎特省城际公交与 TRAM，首次打开区域时才加载数据。
- 同一月台的线路和班次合并显示；同名、相距 80 m 以内的两个方向站点（如 `Av. Hospital, s.n - Av. Alicante`）合并为一个站。
- 方向标注改为「线路 → 终点」，不再标去程/回程。

**全省景点**
- 38 个景点（9 个县区），带中西双语介绍、Wikimedia Commons 照片和署名、官方来源。
- 景点卡片新增「怎么去」：600 m 内最多 3 个站台，可跳到站点页或在地图上显示。
- Altea、圣胡安海滩、塔巴尔卡从「周边」移入全省景点；攻略页新增「阿利坎特省」一节。

**地图与公交页**
- 地图设置移到地图右上角的浮动面板，默认展开，可收起；去掉页眉「地图」按钮；默认区域仍是市区。
- 缩小到 11.5 级以下时景点显示为圆点。地图放大后所有公交站点可直接点击；「在地图上显示站点」会标出站点图标。
- 公交页样式与地图统一，顶部固定收藏框，下面是线路 / 站点 / 附近站点。
- 新 logo（海滨 W），用于页眉、浏览器图标和主屏图标。

## 测试

- `npm test` 在 Microsoft Edge 下 1440×900 和 390×844 通过（Codex 运行，见 `docs/plans/map-bus-ui-report.md`）。
- 评审截图：`node tests/screens.mjs <前缀>`。
- logo 替换后未重跑测试。

## 待人工确认

- Codex 新增的圣马特乌市场（Alcoi）：位置未人工核对，暂无照片。
- 50 对相距超过 80 m 的同名站点未合并，清单由 `python scripts/build-platforms.py` 生成。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
