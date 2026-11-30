import {setupBus} from './bus.js?v=2453b96';
import {introductions} from './cities/alicante-intros.js?v=photos';
import {photos} from './cities/alicante-photos.js?v=local';
import {createTrip} from './trip.js?v=poi-detail';
import {movementHeading} from './walking.js';
import {copy, basemapLanguage} from './languages.js?v=photos';
import {city, scenery} from './cities/alicante.js';
import {addCityScenery, densityStyle, emphasizeTheme, mediterraneanStyle, styleURL} from './theme.js';
import {illustration} from './assets/illustrations.js';

const $ = id => document.getElementById(id);
const categories = {
  shopping: ['购物', 'Compras', '🛍'], food: ['美食', 'Comida', '🍴'],
  art: ['艺术', 'Arte', '🎭'], leisure: ['休闲', 'Ocio', '⛱']
};
const categoryGroup = key => ({history: 'art', nature: 'leisure'})[key] || key;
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
let language = 'zh';
try { if (localStorage.getItem('wandermap-language') === 'es') language = 'es'; } catch {}
const t = key => copy[key]?.[language === 'es' ? 1 : 0] || '';
const placeName = place => place[language === 'es' ? 0 : 1];
const categoryName = key => categories[categoryGroup(key)][language === 'es' ? 1 : 0];
let accuracy = 0;
let locationStatus = '';
let mapStatus = 'loading';

function announce() {
  $('status').textContent = t(locationStatus || mapStatus).replace('{m}', accuracy);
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
    : theme === 'all' || categoryGroup(place[2]) === theme);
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
    const [, , category, lon, lat, priority, art] = place;
    const point = map.project([lon, lat]);
    if (!map.getBounds().contains([lon, lat]) || point.y < 14) continue;
    const button = document.createElement('button');
    button.className = 'landmark' + (place === selected ? ' selected' : '');
    button.dataset.theme = categoryGroup(category);
    button.dataset.art = art;
    button.style.setProperty('--art-size', base * (mobile.matches ? 0.8 : 1) * (art === 'castle' ? 1.38 : 1) + 'px');
    button.innerHTML = illustration(art);
    const label = document.createElement('span');
    label.textContent = placeName(place);
    button.append(label);
    button.onclick = () => choose(place);

    const marker = new maplibregl.Marker({element: button, anchor: 'bottom'})
      .setLngLat([lon, lat]).addTo(map);
    button.setAttribute('aria-label', placeName(place));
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
    if (!fits() && mobile.matches && !secondary) {
      button.classList.add('small-art');
      if (!fits()) {
        button.classList.remove('small-art');
        button.classList.add('label-only');
        if (!fits()) button.classList.remove('label-only');
      }
    }
    if (!fits() || secondary) button.classList.add('compact');
    if (!fits()) button.classList.add('pin');
    if (!fits()) {
      marker.remove();
      continue;
    }
    occupied.push(bounds());
    markers.push(marker);
    if (focused === placeName(place)) button.focus({preventScroll: true});
  }
}

function showPlace(place) {
  const [spanish, , category, lon, lat, , art] = place;
  const card = $('selection');
  const picture = document.createElement('div');
  picture.className = 'art';
  picture.innerHTML = illustration(art);
  const title = document.createElement('h2');
  title.textContent = placeName(place);
  const type = document.createElement('p');
  type.className = 'place-type';
  type.textContent = categoryName(category);
  const link = document.createElement('a');
  link.textContent = t('route');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  const params = new URLSearchParams({api: '1', destination: [lat, lon].join(','), travelmode: 'walking'});
  link.href = 'https://www.google.com/maps/dir/?' + params;
  const info = document.createElement('div');
  info.append(title);
  if (language !== 'es') {
    const original = document.createElement('p');
    original.className = 'place-original';
    original.lang = 'es';
    original.textContent = spanish;
    info.append(original);
  }
  info.append(type);
  for (const paragraph of introductions[art][language === 'es' ? 1 : 0]) {
    const intro = document.createElement('p');
    intro.className = 'place-intro';
    intro.textContent = paragraph;
    info.append(intro);
  }
  const gallery = document.createElement('details');
  gallery.className = 'place-gallery';
  const summary = document.createElement('summary');
  summary.textContent = language === 'es' ? 'Fotos del lugar' : '景点实拍';
  gallery.append(summary);
  gallery.addEventListener('toggle', () => {
    if (!gallery.open || gallery.children.length > 1) return;
    const grid = document.createElement('div');
    for (const [caption, src, source, author, license, licenseUrl] of photos[art]) {
      const figure = document.createElement('figure');
      const photo = document.createElement('img');
      photo.src = src;
      photo.alt = caption;
      const credit = document.createElement('figcaption');
      const fileLink = document.createElement('a');
      fileLink.href = source;
      fileLink.target = '_blank';
      fileLink.rel = 'noopener noreferrer';
      fileLink.textContent = author;
      const licenseLink = document.createElement('a');
      licenseLink.href = licenseUrl || source;
      licenseLink.target = '_blank';
      licenseLink.rel = 'noopener noreferrer';
      licenseLink.textContent = license;
      credit.append(fileLink, ' · ', licenseLink);
      figure.append(photo, credit);
      grid.append(figure);
    }
    gallery.append(grid);
  });
  info.append(gallery, trip.controls(place), link);
  card.className = 'placecard';
  card.replaceChildren(picture, info);
}

function choose(place) {
  selected = place;
  const [, , category, lon, lat] = place;
  showPlace(place);
  $('detailToggle').hidden = false;
  $('detailToggle').setAttribute('aria-expanded', 'true');
  $('detail').classList.remove('collapsed');
  $('filters').classList.remove('search-open');
  if (theme !== 'all' && theme !== categoryGroup(category)) {
    theme = 'all';
    setCategory('all');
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
    if (!found.length) list.textContent = t('empty');
    for (const place of found) {
      const button = document.createElement('button');
      button.textContent = placeName(place);
      button.onclick = () => choose(place);
      list.append(button);
    }
  }
  render();
}

function setCategory(next) {
  theme = next;
  for (const button of $('themes').children) {
    const active = button.dataset.theme === next;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  if (ready) emphasizeTheme(map, theme);
}

for (const [key, [, , symbol]] of Object.entries(categories)) {
  const button = document.createElement('button');
  button.dataset.theme = key;
  const icon = document.createElement('i');
  icon.textContent = symbol;
  icon.setAttribute('aria-hidden', 'true');
  const title = document.createElement('strong');
  button.append(icon, title);
  button.onclick = () => {
    setCategory(theme === key ? 'all' : key);
    $('search').value = '';
    updateSearch();
  };
  $('themes').append(button);
}
setCategory('all');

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

function activateTab(id) {
  for (const button of document.querySelectorAll('.bottom-nav button')) {
    if (button.id === id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

function showMap() {
  $('busPage').hidden = true;
  bus.pause();
  for (const id of ['map', 'filters', 'detail', 'actions']) $(id).inert = false;
  activateTab('mapTab');
}
function showBus() {
  $('busPage').hidden = false;
  for (const id of ['map', 'filters', 'detail', 'actions']) $(id).inert = true;
  activateTab('busButton');
}
$('mapTab').onclick = showMap;
const bus = setupBus({text: t, getMap: () => map, showBus, showMap});

let lastFix = null;
const trip = createTrip({places: city.places, text: t, name: placeName, selectPlace: choose,
  getMap: () => map, getPosition: () => lastFix?.position, showMap});
trip.onChange(() => { if (selected) showPlace(selected); render(); });
const mapChrome = document.querySelector('.shell');
const detailLayout = new ResizeObserver(() => {
  const detail = $('detail');
  mapChrome.style.setProperty('--detail-top-offset', detail.offsetHeight + parseFloat(getComputedStyle(detail).bottom) + 'px');
  mapChrome.style.setProperty('--map-actions-height', $('actions').offsetHeight + 'px');
  render();
});
detailLayout.observe($('detail'));
detailLayout.observe($('actions'));

function updateLanguage() {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
  for (const button of $('themes').children) button.querySelector('strong').textContent = categoryName(button.dataset.theme);
  for (const [id, key] of Object.entries({map: 'map', locate: 'locate', stop: 'stop', detailToggle: 'detail',
    search: 'search', home: 'home', explore: 'explore', density: 'density', tripButton: 'trips'})) {
    $(id).setAttribute('aria-label', t(key));
  }
  $('languages').setAttribute('aria-label', language === 'es' ? 'Idioma' : '语言');
  $('search').placeholder = t('search');
  $('locate').title = t('locate');
  $('stop').title = t('stop');
  for (const [selector, key] of Object.entries({
    '.maplibregl-ctrl-zoom-in': 'zoomIn', '.maplibregl-ctrl-zoom-out': 'zoomOut',
    '.maplibregl-ctrl-compass': 'compass', '.maplibregl-ctrl-attrib-button': 'attribution'
  })) {
    const control = document.querySelector(selector);
    if (control) {
      control.title = t(key);
      control.setAttribute('aria-label', t(key));
    }
  }
  activate($('languages').querySelector('[data-language="' + language + '"]'));
  if (ready) basemapLanguage(map, language);
  trip.refresh();
  bus.refresh();
  if (selected) showPlace(selected);
  if (!$('results').hidden) updateSearch();
  else render();
  announce();
}

for (const button of $('languages').children) {
  button.onclick = () => {
    language = button.dataset.language;
    try { localStorage.setItem('wandermap-language', language); } catch {}
    updateLanguage();
  };
}
updateLanguage();

function stopLocation(message) {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  gps?.remove();
  gps = null;
  lastFix = null;
  if (selected) showPlace(selected);
  $('stop').hidden = true;
  locationStatus = message;
  announce();
}
$('locate').onclick = () => {
  if (!navigator.geolocation) return stopLocation('unsupported');
  if (!ready || watch !== null) return;
  let first = true;
  let bearingFix = null;
  $('stop').hidden = false;
  locationStatus = 'locating';
  announce();
  watch = navigator.geolocation.watchPosition(({coords}) => {
    const position = [coords.longitude, coords.latitude];
    const heading = movementHeading(bearingFix, coords);
    lastFix = {position, accuracy: coords.accuracy};
    if (!bearingFix || heading !== null || coords.accuracy < bearingFix.accuracy / 2) bearingFix = lastFix;
    if (!gps) {
      const element = document.createElement('div');
      element.className = 'gps';
      element.append(document.createElement('i'));
      gps = new maplibregl.Marker({element, rotationAlignment: 'map'}).setLngLat(position).addTo(map);
    }
    gps.setLngLat(position);
    const arrow = gps.getElement().firstChild;
    arrow.hidden = heading === null;
    if (heading !== null) gps.setRotation(heading);
    if (first) {
      map.easeTo({center: position, zoom: 16});
      if (selected) showPlace(selected);
    }
    first = false;
    accuracy = Math.round(coords.accuracy);
    locationStatus = 'accuracy';
    announce();
  }, error => {
    const message = ['','denied','unavailable','timeout'][error.code] || 'unavailable';
    stopLocation(message);
  }, {enableHighAccuracy: true, maximumAge: 3000, timeout: 15000});
};
$('stop').onclick = () => stopLocation('stopped');

async function start() {
  if (!window.maplibregl) return stopLocation('component');
  const response = await fetch(styleURL);
  if (!response.ok) throw new Error('OpenFreeMap style HTTP ' + response.status);
  const style = mediterraneanStyle(await response.json());
  try {
    map = new maplibregl.Map({container: 'map', style, ...homeView(),
      pitchWithRotate: false, maxPitch: 0});
  } catch (error) {
    console.error(error);
    stopLocation('webgl');
    return;
  }
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  map.addControl(new maplibregl.ScaleControl({maxWidth: 105, unit: 'metric'}), 'bottom-right');
  map.on('error', ({error}) => {
    console.error(error);
    mapStatus = 'partial';
    announce();
  });
  map.on('load', () => {
    addCityScenery(map, scenery);
    emphasizeTheme(map, theme);
    trip.install(map);
    bus.install(map);
    ready = true;
    $('locate').disabled = false;
    refreshDensity();
    updateLanguage();
    if (mapStatus === 'loading') mapStatus = '';
    announce();
  });
  map.on('moveend', render);
  map.on('resize', render);
}

start().catch(error => {
  console.error(error);
  mapStatus = 'offline';
  announce();
});
