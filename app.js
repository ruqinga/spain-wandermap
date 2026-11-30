import {city, scenery} from './cities/alicante.js';
import {addCityScenery, densityStyle, emphasizeTheme, mediterraneanStyle, styleURL} from './theme.js';
import {illustration} from './assets/illustrations.js';

const $ = id => document.getElementById(id);
const categories = {
  all: ['全部', 'Todo', '🧭'], shopping: ['购物', 'Compras', '🛍'],
  food: ['美食', 'Gastronomía', '🍴'], art: ['艺术·文化', 'Arte y cultura', '🎭'],
  history: ['历史地标', 'Patrimonio', '🏰'], leisure: ['休闲·海滨', 'Ocio y playa', '⛱'],
  nature: ['公园·自然', 'Parques', '🌳']
};
const mobile = matchMedia('(max-width: 650px)');
const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const homeView = () => mobile.matches ? city.views.mobile : city.views.desktop;
let map;
let ready = false;
let theme = 'all';
let selected = null;
let markers = [];
let watch = null;
let gps = null;
let locationStatus = '';
let mapStatus = '正在加载地图…';

function announce() {
  $('status').textContent = locationStatus || mapStatus;
}

function activate(button) {
  for (const sibling of button.parentElement.children) {
    sibling.classList.toggle('active', sibling === button);
    sibling.setAttribute('aria-pressed', String(sibling === button));
  }
}

function matches() {
  const query = normalize($('search').value.trim());
  return city.places.filter(place => query
    ? normalize(place.slice(0, 2).join(' ')).includes(query)
    : theme === 'all' || place[2] === theme);
}

function intersects(a, b, margin) {
  return a.left < b.right + margin && a.right + margin > b.left &&
    a.top < b.bottom + margin && a.bottom + margin > b.top;
}

function render() {
  if (!ready) return;
  const density = Number($('density').value);
  const zoom = map.getZoom();
  const hasQuery = Boolean($('search').value.trim());
  const focused = document.activeElement?.closest('.landmark')?.getAttribute('aria-label');
  markers.forEach(marker => marker.remove());
  markers = [];
  const occupied = [$('filters'), $('detail'), $('actions'), ...document.querySelectorAll('.maplibregl-ctrl-group')]
    .map(el => el.getBoundingClientRect());
  const viewport = $('map').getBoundingClientRect();
  const candidates = matches().filter(place => hasQuery || place === selected || theme !== 'all' || place[5] <= density);
  candidates.sort((a, b) => Number(b === selected) - Number(a === selected) || a[5] - b[5]);
  const base = Math.max(36, Math.min(94, 66 + (zoom - 14.5) * 13));

  for (const place of candidates) {
    const [spanish, chinese, category, lon, lat, priority, art] = place;
    const point = map.project([lon, lat]);
    if (!map.getBounds().contains([lon, lat]) || point.y < 14) continue;
    const button = document.createElement('button');
    button.className = 'landmark' + (place === selected ? ' selected' : '');
    button.dataset.theme = category;
    button.style.setProperty('--art-size', base * (mobile.matches ? 0.8 : 1) * (art === 'castle' ? 1.38 : 1) + 'px');
    button.innerHTML = illustration(art);
    const label = document.createElement('span');
    label.textContent = chinese;
    const subtitle = document.createElement('small');
    subtitle.textContent = spanish;
    label.append(subtitle);
    button.append(label);
    button.onclick = () => choose(place);

    const marker = new maplibregl.Marker({element: button, anchor: 'bottom'})
      .setLngLat([lon, lat]).addTo(map);
    button.setAttribute('aria-label', spanish);
    const bounds = () => {
      const box = button.getBoundingClientRect();
      if (!button.classList.contains('side-label')) return box;
      const text = label.getBoundingClientRect();
      return {left: Math.min(box.left, text.left), right: Math.max(box.right, text.right),
        top: Math.min(box.top, text.top), bottom: Math.max(box.bottom, text.bottom)};
    };
    const fits = () => {
      const box = bounds();
      return box.left >= viewport.left + 4 && box.right <= viewport.right - 4 &&
        box.top >= viewport.top + 4 && box.bottom <= viewport.bottom - 4 &&
        !occupied.some(other => intersects(box, other, 3));
    };
    const secondary = priority === 3 && zoom < 14.8 && !hasQuery && place !== selected;
    if (!fits() && !secondary) {
      button.classList.add('side-label');
      if (!fits()) button.classList.add('side-left');
      if (!fits()) button.classList.remove('side-label', 'side-left');
    }
    if (!fits() || secondary) button.classList.add('compact');
    if (!fits()) button.classList.add('pin');
    if (!fits()) {
      marker.remove();
      continue;
    }
    occupied.push(bounds());
    markers.push(marker);
    if (focused === spanish) button.focus({preventScroll: true});
  }
}

function choose(place) {
  selected = place;
  const [spanish, chinese, category, lon, lat, , art] = place;
  const card = $('selection');
  const picture = document.createElement('div');
  picture.className = 'art';
  picture.innerHTML = illustration(art);
  const title = document.createElement('h2');
  title.textContent = chinese;
  const name = document.createElement('p');
  name.textContent = spanish;
  const type = document.createElement('p');
  type.className = 'place-type';
  type.textContent = categories[category][0];
  const link = document.createElement('a');
  link.textContent = 'Google Maps 步行路线 ↗';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const params = new URLSearchParams({api: '1', destination: [lat, lon].join(','), travelmode: 'walking'});
  link.href = 'https://www.google.com/maps/dir/?' + params;
  const info = document.createElement('div');
  info.append(title, name, type, link);
  card.className = 'placecard';
  card.replaceChildren(picture, info);
  $('detailToggle').hidden = false;
  $('detailToggle').setAttribute('aria-expanded', 'true');
  $('detail').classList.remove('collapsed');
  $('filters').classList.remove('search-open');
  if (theme !== 'all' && theme !== category) {
    theme = 'all';
    activate($('themes').firstElementChild);
    emphasizeTheme(map, theme);
  }
  $('search').value = '';
  $('results').hidden = true;
  map.easeTo({center: [lon, lat], zoom: Math.max(map.getZoom(), 15)});
  render();
}

function updateSearch() {
  const list = $('results');
  list.replaceChildren();
  list.hidden = !$('search').value.trim();
  if (!list.hidden) {
    const found = matches();
    if (!found.length) list.textContent = '没有匹配的地标';
    for (const place of found) {
      const button = document.createElement('button');
      button.textContent = place[1] + ' · ' + place[0];
      button.onclick = () => choose(place);
      list.append(button);
    }
  }
  render();
}

for (const [key, [chinese, spanish, symbol]] of Object.entries(categories)) {
  const button = document.createElement('button');
  button.dataset.theme = key;
  const icon = document.createElement('i');
  icon.textContent = symbol;
  icon.setAttribute('aria-hidden', 'true');
  const title = document.createElement('strong');
  title.textContent = chinese;
  const subtitle = document.createElement('small');
  subtitle.textContent = spanish;
  button.append(icon, title, subtitle);
  button.onclick = () => {
    theme = key;
    activate(button);
    $('search').value = '';
    if (ready) emphasizeTheme(map, theme);
    updateSearch();
  };
  $('themes').append(button);
}
activate($('themes').firstElementChild);

function refreshDensity() {
  if (!ready) return;
  densityStyle(map, Number($('density').value));
  render();
}
for (const button of $('densityButtons').children) {
  button.onclick = () => {
    $('density').value = button.dataset.density;
    activate(button);
    refreshDensity();
  };
}
activate($('densityButtons').querySelector('[data-density="2"]'));
$('density').onchange = refreshDensity;
$('search').oninput = updateSearch;
$('search').onfocus = updateSearch;
$('search').onkeydown = event => {
  if (event.key === 'Enter') $('results').querySelector('button')?.click();
  if (event.key === 'Escape') {
    $('search').value = '';
    updateSearch();
  }
};
$('home').onclick = () => map?.easeTo({...homeView(), bearing: 0, pitch: 0});
$('explore').onclick = () => {
  $('filters').classList.add('search-open');
  $('search').focus();
  render();
};
$('detailToggle').onclick = () => {
  const collapsed = $('detail').classList.toggle('collapsed');
  $('detailToggle').setAttribute('aria-expanded', String(!collapsed));
  render();
};

function stopLocation(message) {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  gps?.remove();
  gps = null;
  $('stop').hidden = true;
  locationStatus = message;
  announce();
}
$('locate').onclick = () => {
  if (!navigator.geolocation) return stopLocation('浏览器不支持定位');
  if (!ready || watch !== null) return;
  let first = true;
  $('stop').hidden = false;
  locationStatus = '正在定位…';
  announce();
  watch = navigator.geolocation.watchPosition(({coords}) => {
    const position = [coords.longitude, coords.latitude];
    if (!gps) {
      const element = document.createElement('div');
      element.className = 'gps';
      element.append(document.createElement('i'));
      gps = new maplibregl.Marker({element, rotationAlignment: 'map'}).setLngLat(position).addTo(map);
    }
    gps.setLngLat(position);
    const arrow = gps.getElement().firstChild;
    arrow.hidden = !Number.isFinite(coords.heading);
    if (!arrow.hidden) arrow.style.transform = 'rotate(' + coords.heading + 'deg)';
    if (first) map.easeTo({center: position, zoom: 16});
    first = false;
    locationStatus = 'GPS 精度约 ' + Math.round(coords.accuracy) + ' 米';
    announce();
  }, error => {
    const message = ['','定位权限被拒绝','无法读取当前位置','定位超时'][error.code] || '定位不可用';
    stopLocation(message);
  }, {enableHighAccuracy: true, maximumAge: 3000, timeout: 15000});
};
$('stop').onclick = () => stopLocation('已停止定位');

async function start() {
  if (!window.maplibregl) return stopLocation('地图组件加载失败，请重新打开页面。');
  const response = await fetch(styleURL);
  if (!response.ok) throw new Error('OpenFreeMap style HTTP ' + response.status);
  const style = mediterraneanStyle(await response.json());
  try {
    map = new maplibregl.Map({container: 'map', style, ...homeView(),
      pitchWithRotate: false, maxPitch: 0});
  } catch (error) {
    console.error(error);
    stopLocation('此浏览器无法启动 WebGL 地图。');
    return;
  }
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  map.addControl(new maplibregl.ScaleControl({maxWidth: 105, unit: 'metric'}), 'bottom-right');
  map.on('error', ({error}) => {
    console.error(error);
    mapStatus = '部分地图资源无法加载，请检查网络。';
    announce();
  });
  map.on('load', () => {
    addCityScenery(map, scenery);
    emphasizeTheme(map, theme);
    ready = true;
    $('locate').disabled = false;
    refreshDensity();
    if (mapStatus === '正在加载地图…') mapStatus = '';
    announce();
  });
  map.on('moveend', render);
  map.on('resize', render);
}

start().catch(error => {
  console.error(error);
  mapStatus = '地图底图加载失败，请检查网络后重试。';
  announce();
});
