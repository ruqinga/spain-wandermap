# Spain WanderMap · 西班牙漫游地图

V0.1 — Alicante. 地中海手绘风格城市地图。

## 运行
无需 Google API Key。使用 `python -m http.server 8000`，打开 http://localhost:8000 。需要互联网访问 MapLibre CDN 和 OpenFreeMap。GPS 需要 HTTPS 或 localhost 以及浏览器授权。

## 部署
GitHub Settings → Pages → Deploy from a branch → main → / (root) → Save。预期地址 https://ruqinga.github.io/spain-wandermap/ 。

## 功能
真实矢量底图、自定义配色、12 个近似坐标地标、原创简化 SVG 图标、主题筛选、地标搜索、三档密度、GPS watchPosition、Google Maps 步行路线外链。

## 架构
`cities/alicante.js` 城市数据；`theme.js` 样式；`app.js` 交互；`style.css` 界面；`docs/design.md` 设计规范。参考 https://github.com/markmclaren/map-styles 的样式管理理念。底图 MapLibre GL JS + OpenFreeMap / OpenStreetMap，保留地图归属标记。

## 局限
未进行浏览器端与实地验收；地标坐标需核验，图标为简化版而非最终水彩资产。网页内路线规划尚未实现，当前仅跳转 Google Maps。无可用 GPS heading 时不显示方向箭头。公共地图服务可用性依赖网络与供应商。

## 下一步
独立地标插画、准确坐标、步行路线引擎、城市切换、多语言。
