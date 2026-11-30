import {oldTownRoofs} from './cities/santa-creu.js';

// OpenFreeMap Liberty layers and OpenMapTiles source schema.
export const styleURL = 'https://tiles.openfreemap.org/styles/liberty';

const palette = {
  background: {'background-color': '#f5dfbc'},
  landuse_residential: {'fill-color': '#f7e3c6', 'fill-opacity': 1},
  park: {'fill-color': '#b0c979', 'fill-outline-color': '#9cb863', 'fill-opacity': 0.78},
  park_outline: {'line-color': '#e7edbd'},
  landcover_wood: {'fill-color': '#8fb05f', 'fill-opacity': 0.74},
  landcover_grass: {'fill-color': '#c1d68c', 'fill-opacity': 0.88},
  landcover_sand: {'fill-color': '#f9dc92', 'fill-opacity': 1},
  landuse_pitch: {'fill-color': '#cada97'},
  landuse_track: {'fill-color': '#d8b59d'},
  landuse_cemetery: {'fill-color': '#c9d6a2'},
  landuse_school: {'fill-color': '#f9e6c6'},
  landuse_hospital: {'fill-color': '#f6e0cf'},
  building: {'fill-color': '#ebc5a4', 'fill-outline-color': '#ddb593', 'fill-opacity': 0.66},
  water: {'fill-color': ['match', ['get', 'class'], 'ocean', '#64c8df', '#8ecad5']},
  waterway_river: {'line-color': '#80c3ce'},
  waterway_other: {'line-color': '#80c3ce'}
};

const roadKinds = {
  road: ['motorway_link', 'service_track', 'link', 'minor', 'secondary_tertiary', 'trunk_primary', 'motorway', 'path_pedestrian'],
  bridge: ['motorway_link', 'service_track', 'link', 'street', 'secondary_tertiary', 'trunk_primary', 'motorway', 'path_pedestrian']
};
const roads = new Set(Object.entries(roadKinds).flatMap(([prefix, kinds]) =>
  kinds.map(kind => prefix + '_' + kind)));
const labelLevels = new Map([
  ['highway-name-major', 2], ['highway-name-minor', 3], ['highway-name-path', 3],
  ['label_other', 3], ['poi_r20', 3], ['poi_r7', 3], ['poi_r1', 3], ['poi_transit', 3]
]);
const areaColors = {sand: '#fada91', hill: '#c3c783', history: '#d18f58', garden: '#a7c973', promenade: '#f8ce98'};
const streetColors = {shopping: '#de8296', food: '#da9a45', history: '#bf815a', leisure: '#429aab'};

function inkWash(map) {
  // Periodic watercolor grain generated in memory, clipped by the water geometry.
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const brush = canvas.getContext('2d');
  const pixel = brush.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const wave = Math.PI / 128;
      const wash = Math.sin(wave * (x + 2 * y) + Math.sin(wave * (2 * x - y))) * 9 +
        Math.sin(wave * (7 * x - 3 * y) + Math.sin(wave * (2 * x + 4 * y))) * 3 +
        Math.sin(wave * (13 * x + 9 * y)) * 2;
      const grain = (x * 73 ^ y * 127 ^ x * y * 11) & 7;
      pixel.data.set([wash > 0 ? 223 : 0, wash > 0 ? 253 : 126, wash > 0 ? 249 : 159,
        Math.round(Math.abs(wash) + grain)], i);
    }
  }
  brush.putImageData(pixel, 0, 0);
  brush.strokeStyle = '#f4fcf67a';
  brush.lineWidth = 1.3;
  brush.lineCap = 'round';
  for (const [x, y] of [[13, 55], [102, 25], [199, 75], [74, 111], [230, 156], [21, 190], [139, 212]]) {
    brush.beginPath();
    brush.moveTo(x, y);
    brush.bezierCurveTo(x + 6, y - 3, x + 11, y + 3, x + 18, y - 1);
    brush.stroke();
  }
  map.addImage('med-watercolor', brush.getImageData(0, 0, size, size));
  const water = map.getLayer('water');
  if (water?.source === 'openmaptiles' && water.sourceLayer === 'water') {
    const before = map.getStyle().layers.find((layer, index, layers) => layers[index - 1]?.id === 'water')?.id;
    map.addLayer({
      id: 'med-water-wash', type: 'fill', source: 'openmaptiles', 'source-layer': 'water',
      filter: ['==', ['get', 'class'], 'ocean'],
      paint: {'fill-pattern': 'med-watercolor', 'fill-opacity': 0.75}
    }, before);
  }
}

function addPaperGrain(map) {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const angle = Math.PI * 2 / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fiber = (x * 73 ^ y * 127 ^ x * y * 11) & 7;
      const wash = Math.sin(angle * (x + y) + Math.sin(angle * (x - 2 * y))) +
        0.55 * Math.sin(angle * (3 * x - 4 * y));
      data.set(wash > 0 ? [255, 248, 222, Math.round(wash * 28 + fiber)] :
        [158, 91, 46, Math.round(-wash * 19 + fiber)], (y * size + x) * 4);
    }
  }
  map.addImage('med-paper-grain', {width: size, height: size, data});
  for (const id of ['building', 'park', 'landcover_wood', 'landcover_sand']) {
    const layers = map.getStyle().layers;
    const index = layers.findIndex(layer => layer.id === id);
    if (index < 0) continue;
    const original = layers[index];
    map.addLayer({
      id: 'med-grain-' + id, type: 'fill', source: original.source,
      'source-layer': original['source-layer'],
      ...(original.filter ? {filter: original.filter} : {}),
      minzoom: Math.max(12, original.minzoom || 0),
      paint: {'fill-pattern': 'med-paper-grain', 'fill-opacity': 0.75}
    }, layers[index + 1]?.id);
  }
}

function addPalms(map, scenery) {
  const promenade = scenery.features.find(feature => feature.properties.scene === 'promenade');
  if (!promenade) return;
  const ring = promenade.geometry.coordinates[0];
  const xs = ring.map(([x]) => x);
  const west = Math.min(...xs);
  const east = Math.max(...xs);
  const features = [];
  // Decorative palms follow the interior of the mapped pedestrian area.
  for (let step = 1; step < 15; step++) {
    const x = west + (east - west) * step / 15;
    const limits = [];
    for (let i = 1; i < ring.length; i++) {
      const [[ax, ay], [bx, by]] = [ring[i - 1], ring[i]];
      if ((ax < x) !== (bx < x)) limits.push(ay + (by - ay) * (x - ax) / (bx - ax));
    }
    if (limits.length === 2) {
      features.push({type: 'Feature', geometry: {type: 'Point', coordinates: [x, (limits[0] + limits[1]) / 2]}});
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const brush = canvas.getContext('2d');
  brush.fillStyle = '#a87137';
  brush.fill(new Path2D('M17 37Q22 25 20 12h4q-1 12-2 25z'));
  brush.fillStyle = '#658e36';
  brush.fill(new Path2D('M21 14Q5 1 2 17q11-6 19-3Q5 15 10 27q4-9 11-13Q18 1 30 4q-6 3-9 10Q34 3 38 18q-7-6-17-4 12 1 12 12-4-8-12-12'));
  map.addImage('med-palm', brush.getImageData(0, 0, 40, 40), {pixelRatio: 2});
  map.addSource('promenade-decoration', {type: 'geojson', data: {type: 'FeatureCollection', features}});
  map.addLayer({id: 'med-palms', type: 'symbol', source: 'promenade-decoration', minzoom: 14,
    layout: {'icon-image': 'med-palm', 'icon-anchor': 'bottom', 'icon-padding': 1}},
    map.getLayer('highway-name-path') ? 'highway-name-path' : undefined);
}

export function mediterraneanStyle(style) {
  return {...style, layers: style.layers.flatMap(layer => {
    if (layer.id === 'building-3d') return [];
    const paint = {...layer.paint, ...palette[layer.id]};
    if (layer.type === 'line' && layer['source-layer'] === 'transportation') {
      if (roads.has(layer.id)) paint['line-color'] = '#fffdf5';
      if (layer.id.endsWith('_casing') && roads.has(layer.id.slice(0, -7))) paint['line-color'] = '#dec2a1';
    }
    if (layer.type === 'symbol' && layer.layout?.['text-field']) {
      Object.assign(paint, {'text-color': '#594e43', 'text-halo-color': '#fff8e9', 'text-halo-width': 1.2});
    }
    const themed = {...layer, paint};
    if (layer.id === 'building' || layer.id === 'landuse_residential') delete themed.maxzoom;
    return [themed];
  })};
}

export function addCityScenery(map, scenery) {
  inkWash(map);
  addPaperGrain(map);
  map.addSource('city-scenes', {type: 'geojson', data: scenery});
  const layers = map.getStyle().layers;
  const roadsStart = layers.find(layer => layer.id === 'road_area_pattern')?.id;
  map.addSource('santa-creu-roofs', {type: 'geojson', data: oldTownRoofs});
  map.addLayer({
    id: 'med-old-town-roofs', source: 'santa-creu-roofs', type: 'fill', minzoom: 13.4,
    paint: {'fill-color': ['match', ['get', 'tone'], 0, '#bf743f', 1, '#d69155', 2, '#d8a067', '#c38057'],
      'fill-opacity': ['get', 'strength']}
  }, map.getLayer('med-grain-building') ? 'med-grain-building' : undefined);
  const labelsStart = layers.find(layer => layer.type === 'symbol' && layer.layout?.['text-field'])?.id;
  map.addLayer({
    id: 'med-city-areas', source: 'city-scenes', type: 'fill', minzoom: 12,
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: {'fill-color': ['match', ['get', 'scene'], ...Object.entries(areaColors).flat(), '#f1deaf'],
      'fill-opacity': ['match', ['get', 'scene'], 'sand', 0.93, 'hill', 0.56, 'promenade', 0.87, 0.58]}
  }, roadsStart);
  map.addLayer({
    id: 'med-city-streets', source: 'city-scenes', type: 'line', minzoom: 13,
    filter: ['==', ['geometry-type'], 'LineString'],
    layout: {'line-cap': 'round', 'line-join': 'round'},
    paint: {'line-color': ['match', ['get', 'theme'], ...Object.entries(streetColors).flat(), '#829b55'],
      'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4, 15, 9, 18, 25]}
  }, labelsStart);
  addPalms(map, scenery);
  emphasizeTheme(map, 'all');
}

export function emphasizeTheme(map, theme) {
  const scenes = {history: ['history'], nature: ['garden', 'hill'], leisure: ['sand', 'promenade']};
  const base = ['match', ['get', 'scene'], 'sand', 0.93, 'hill', 0.56, 'promenade', 0.87, 0.58];
  map.setPaintProperty('med-city-areas', 'fill-opacity', scenes[theme] ?
    ['case', ['in', ['get', 'scene'], ['literal', scenes[theme]]], 0.98, base] : base);
  map.setPaintProperty('med-city-streets', 'line-opacity', theme === 'all' ? ['match', ['get', 'theme'], 'shopping', 0.48, 0.31] :
    ['case', ['==', ['get', 'theme'], theme], 0.64, 0.24]);
}

export function densityStyle(map, density) {
  for (const [id, minimum] of labelLevels) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', density >= minimum ? 'visible' : 'none');
  }
}
