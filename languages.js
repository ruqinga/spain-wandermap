export const copy = {
  mapTab: ['Map', 'Mapa'], favoritesTab: ['收藏', 'Favoritos'],
  busArrivals: ['下一趟计划到站', 'Próximas llegadas programadas'],
  busScheduleNote: ['按官方时刻表估算，未计入实时延误。', 'Estimación según el horario oficial, sin retrasos en tiempo real.'],
  busNoArrivals: ['发布的时刻表内没有后续班次。请查运营方最新信息。', 'No hay más salidas en los horarios publicados. Consulta al operador.'],
  busTimesError: ['暂时无法加载计划班次。请查运营方。', 'No se pudieron cargar los horarios. Consulta al operador.'],
  busMinutes: ['约 {min} 分钟', 'unos {min} min'], busTomorrow: ['明日', 'Mañana'],
  busFindStop: ['查看班次', 'Ver horarios'], busStopOnMap: ['在地图上显示站点', 'Ver parada en el mapa'],
  busSearch: ['搜索线路、站名或站号', 'Buscar línea, parada o código'],
  busBack: ['返回所有线路', 'Volver a las líneas'],
  busOfficial: ['官方班次与临时变更 ↗', 'Horarios y avisos oficiales ↗'],
  busAirport: ['机场 C‑6 ↗', 'Aeropuerto C‑6 ↗'],
  busNote: ['线路和计划班次来自 Vectalia 与瓦伦西亚自治区公布的 GTFS。实时到站请查运营方。', 'Líneas y horarios de Vectalia y Generalitat Valenciana (GTFS). Para llegadas en tiempo real, consulta al operador.'],
  busEmpty: ['没有找到线路或站点。', 'No se encontraron líneas ni paradas.'],
  busStop: ['站点', 'Parada'], busOnMap: ['在地图上显示线路', 'Ver línea en el mapa'],
  busClear: ['清除线路', 'Quitar línea'], busDirection: ['行车方向', 'Sentido'],
  busLoading: ['正在加载公交线路…', 'Cargando líneas…'],
  busError: ['公交数据加载失败。关闭后可以重试。', 'No se cargaron las líneas. Cierra y vuelve a intentar.'],
  trips: ['行程', 'Itinerario'], close: ['关闭', 'Cerrar'],
  favorites: ['收藏地点', 'Lugares guardados'], emptyFavorites: ['还没有收藏地点', 'Aún no hay lugares guardados'],
  favorite: ['☆ 收藏', '☆ Guardar'], unfavorite: ['★ 已收藏', '★ Guardado'],
  addStop: ['加入行程', 'Añadir parada'], chooseStop: ['选择停靠点', 'Elegir parada'],
  moveUp: ['上移停靠点', 'Subir parada'], moveDown: ['下移停靠点', 'Bajar parada'],
  remove: ['移除', 'Quitar'], clearTrip: ['清空停靠点', 'Vaciar itinerario'],
  preset: ['添加海滨漫游示例', 'Añadir paseo al mar'],
  previewTrip: ['在地图上查看步行路线', 'Ver ruta a pie en el mapa'],
  walkHere: ['从定位处步行到此', 'Ir a pie desde mi ubicación'],
  walkNote: ['路线基于 OpenStreetMap 市中心步行路网。端点吸附到道路，时间按每分钟 75 米估算。GPS 坐标仅在本机计算。', 'Rutas sobre la red peatonal del centro de OpenStreetMap. Los extremos se ajustan a la red. Tiempo estimado a 75 m/min. El GPS se procesa en este dispositivo.'],
  walkStats: ['步行约 {m} 米 · {min} 分钟', 'A pie: unos {m} m · {min} min'],
  clearWalk: ['清除路线', 'Quitar ruta'], walkLoading: ['正在计算步行路线…', 'Calculando ruta a pie…'],
  walkUnavailable: ['在市中心步行路网内没有找到路线。请调整起点或停靠点。', 'No se encontró una ruta en la red peatonal del centro. Cambia el origen o las paradas.'],
  walkError: ['步行路网加载失败。请稍后重试。', 'No se pudo cargar la red peatonal. Inténtalo más tarde.'],
  brand: ['漫游', 'Paseos'], home: ['▧ 地图', '▧ Mapa'], explore: ['◇ 探索', '◇ Explorar'],
  map: ['阿利坎特地图', 'Mapa de Alicante'],
  categories: ['探索主题', 'Categorías'], density: ['地图信息密度', 'Densidad del mapa'],
  simple: ['简洁', 'Baja'], balanced: ['均衡', 'Media'], rich: ['丰富', 'Alta'],
  search: ['搜索地标', 'Buscar lugares'], empty: ['没有匹配的地标', 'No se encontraron lugares'],
  locate: ['实时定位', 'Mi ubicación'], stop: ['停止定位', 'Detener ubicación'],
  detail: ['展开或收起地标信息', 'Mostrar u ocultar información'],
  welcome: ['探索地中海', 'Explora el Mediterráneo'],
  intro: ['点击地图地标，开始城市漫游。', 'Toca un lugar del mapa para empezar a explorar.'],
  route: ['Google Maps 步行路线 ↗', 'Ruta a pie en Google Maps ↗'],
  loading: ['正在加载地图…', 'Cargando el mapa…'],
  locating: ['正在定位…', 'Buscando tu ubicación…'],
  accuracy: ['GPS 精度约 {m} 米', 'Precisión GPS de unos {m} m'],
  denied: ['定位权限被拒绝', 'Permiso de ubicación denegado'],
  unavailable: ['无法读取当前位置', 'No se pudo obtener tu ubicación'],
  timeout: ['定位超时', 'Se agotó el tiempo para obtener la ubicación'],
  stopped: ['已停止定位', 'Ubicación desactivada'],
  unsupported: ['浏览器不支持定位', 'El navegador no admite la geolocalización'],
  component: ['地图组件加载失败，请重新打开页面。', 'No se pudo cargar el mapa. Vuelve a abrir la página.'],
  webgl: ['此浏览器无法启动 WebGL 地图。', 'Este navegador no puede iniciar el mapa WebGL.'],
  partial: ['部分地图资源无法加载，请检查网络。', 'Algunos recursos del mapa no se cargaron. Comprueba la conexión.'],
  offline: ['地图底图加载失败，请检查网络后重试。', 'No se pudo cargar el mapa. Comprueba la conexión y vuelve a intentarlo.'],
  zoomIn: ['放大', 'Acercar'], zoomOut: ['缩小', 'Alejar'], compass: ['重置方位', 'Restablecer orientación'],
  attribution: ['地图署名', 'Créditos del mapa']
};

export function basemapLanguage(map, language) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol' || !layer.layout?.['text-field'] ||
        (layer['source-layer'] === 'transportation_name' && !layer.id.startsWith('highway-name-')) ||
        !['place', 'park', 'poi', 'water_name', 'waterway', 'transportation_name', 'aerodrome_label'].includes(layer['source-layer'])) continue;
    const fields = language === 'zh' ? ['name:zh-Hans', 'name:zh', 'name:es', 'name'] : ['name:es', 'name'];
    map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ...fields.map(field => ['get', field]), '']);
  }
}
