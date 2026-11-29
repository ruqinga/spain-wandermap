# Spain WanderMap

地中海手绘城市漫游地图，首站 Alicante。

## 开发目标
Google Maps JavaScript API + 独立插画图层；默认均衡信息密度，可切换简洁/丰富；主题筛选、GPS 定位与步行路线。城市数据与样式独立，便于扩展到 Valencia、Madrid 等。

## 运行
通过静态 HTTP 服务打开 index.html，填写启用了 Maps JavaScript API 的浏览器 API key。路线功能需要对应 Google 服务授权；未配置时可使用 Google Maps 外部步行路线链接。

参考架构：https://github.com/markmclaren/map-styles （仅借鉴样式管理，不直接兼容 Google Maps）。

状态：初始原型，真实地标坐标及导航需要实地验证。
