import {setupBus, stopName} from './bus.js?v=load-5';
import {introductions} from './cities/alicante-intros.js?v=photos';
import {photos} from './cities/alicante-photos.js?v=local';
import {createTrip} from './trip.js?v=load-5';
import {setupCalendar} from './calendar.js?v=load-5';
import {setupRouteImport} from './route-import.js';
import {movementHeading} from './walking.js';
import {setupBack} from './navigation.js';
import {slideIn} from './gestures.js?v=load-5';
import {copy, basemapLanguage} from './languages.js?v=load-5';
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
// Load province place tuples at startup and fetch introductions and photos when a card opens.
let province = null;
let provinceDetails = null;
let provinceRequest;
let detailsRequest;
let areaList = null;
let mapArea = 'alicante';
const overviewZoom = 11.5;
const provincePlace = place => place[10];
const language = 'zh';
const t = key => copy[key]?.[language === 'es' ? 1 : 0] || '';
const customKey = 'wandermap-custom-places';
const customPlaces = [];
try {
  const stored = JSON.parse(localStorage.getItem(customKey));
  if (Array.isArray(stored)) for (const item of stored) {
    if (typeof item?.name === 'string' && typeof item.id === 'string' &&
        Array.isArray(item.point) && item.point.length === 2 && item.point.every(Number.isFinite)) customPlaces.push(item);
  }
} catch {}
const customTuple = ({name, id, point}) => [name, name, 'leisure', ...point, 1, 'custom', id];
city.places.push(...customPlaces.map(customTuple));
// Save a place of the user's own (long-press on the map, or a stop imported from Google Maps).
function addCustomPlace(name, point) {
  const entry = {id: 'custom:' + crypto.randomUUID(), name, point};
  try { localStorage.setItem(customKey, JSON.stringify([...customPlaces, entry])); } catch { return null; }
  customPlaces.push(entry);
  const place = customTuple(entry);
  city.places.push(place);
  return place;
}

function locateOnce() {
  if (lastFix) return Promise.resolve(lastFix.position);
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('unsupported')); return; }
    navigator.geolocation.getCurrentPosition(({coords}) =>
      resolve([coords.longitude, coords.latitude]), reject,
    {enableHighAccuracy: true, maximumAge: 10000, timeout: 12000});
  });
}
const placeName = place => place[language === 'es' ? 0 : 1];
const categoryName = key => categories[categoryGroup(key)][language === 'es' ? 1 : 0];
let accuracy = 0;
let locationStatus = '';
let mapStatus = 'loading';

function announce() {
  $('status').textContent = t(locationStatus || mapStatus).replace('{m}', accuracy);
  const active = watch !== null || $('locate').getAttribute('aria-pressed') === 'true';
  $('locate').setAttribute('aria-label', t(active ? 'stop' : 'locate'));
  $('locate').title = t(active ? 'stop' : 'locate');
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
  const occupied = [$('filters'), ...($('mapPanel').open ? [$('mapPanel')] : []), $('detail'), $('actions'), ...document.querySelectorAll('.maplibregl-ctrl-group')]
    .filter(el => getComputedStyle(el).visibility !== 'hidden').map(el => el.getBoundingClientRect());
  const viewport = $('map').getBoundingClientRect();
  const visible = matches();
  if (selected && !visible.includes(selected)) visible.push(selected);
  const candidates = visible.filter(place => hasQuery || place === selected || theme !== 'all' || place[5] <= density);
  candidates.sort((a, b) => Number(b === selected) - Number(a === selected) || a[5] - b[5]);
  const base = Math.max(36, Math.min(94, 66 + (zoom - 14.5) * 13));
  const overview = zoom < overviewZoom;
  map.getSource('place-dots')?.setData({type: 'FeatureCollection', features: overview ? candidates.map(place => ({
    type: 'Feature', properties: {index: city.places.indexOf(place), theme: categoryGroup(place[2]), selected: place === selected},
    geometry: {type: 'Point', coordinates: place.slice(3, 5)}})) : []});
  if (overview) return;

  for (const place of candidates) {
    const [, , category, lon, lat, priority, art] = place;
    const point = map.project([lon, lat]);
    if (!map.getBounds().contains([lon, lat]) || point.y < 14) continue;
    const button = document.createElement('button');
    button.className = 'landmark' + (place === selected ? ' selected' : '');
    button.dataset.theme = categoryGroup(category);
    button.dataset.art = art;
    button.style.setProperty('--art-size', base * (mobile.matches ? 0.8 : 1) * (art === 'castle' ? 1.38 : 1) + 'px');
    button.innerHTML = art === 'custom' ? '<i class="custom-pin" aria-hidden="true">●</i>' : illustration(art);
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
  const id = provincePlace(place);
  if (id && !provinceDetails) loadProvinceDetails().then(() => { if (selected === place) showPlace(place); }, () => {});
  const card = $('selection');
  const picture = document.createElement('div');
  picture.className = 'art';
  if (art === 'custom') picture.hidden = true;
  else picture.innerHTML = illustration(art);
  const title = document.createElement('h2');
  title.textContent = placeName(place);
  const type = document.createElement('p');
  type.className = 'place-type';
  type.textContent = art === 'custom' ? t('customPlace') : categoryName(category) + (id ? ' · ' + place[9] : '');
  const link = document.createElement('a');
  link.className = 'place-route';
  link.textContent = t('route');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (id) {
    // Outside the city a walking route from the visitor's position is rarely useful; open the place instead.
    link.textContent = t('openGoogle');
    link.href = 'https://www.google.com/maps/search/?' + new URLSearchParams({api: '1', query: [lat, lon].join(',')});
  } else {
    const params = new URLSearchParams({api: '1', destination: [lat, lon].join(','), travelmode: 'walking'});
    link.href = 'https://www.google.com/maps/dir/?' + params;
  }
  const info = document.createElement('div');
  info.append(title);
  if (language !== 'es' && art !== 'custom') {
    const original = document.createElement('p');
    original.className = 'place-original';
    original.lang = 'es';
    original.textContent = spanish;
    info.append(original);
  }
  info.append(type);
  const placeIntro = id ? provinceDetails?.introductions[id] : introductions[art];
  const placePhotos = id ? provinceDetails?.photos[id] : photos[art];
  for (const paragraph of placeIntro?.[language === 'es' ? 1 : 0] || []) {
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
    for (const [caption, src, source, author, license, licenseUrl] of placePhotos) {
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
  if (placePhotos) info.append(gallery);
  if (id) info.append(gettingThere(id));
  info.append(trip.controls(place), link);
  if (id) {
    const source = document.createElement('a');
    source.className = 'place-source';
    source.textContent = t('officialInfo');
    source.href = province.sources[id];
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    info.append(source);
  }
  card.className = 'placecard';
  card.replaceChildren(picture, info);
}

function gettingThere(id) {
  const section = document.createElement('section');
  section.className = 'place-transit';
  const heading = document.createElement('h3');
  heading.textContent = t('gettingThere');
  section.append(heading);
  const near = province.nearbyStops[id] || [];
  if (!near.length) {
    const note = document.createElement('p');
    note.textContent = t('noStopNearby');
    section.append(note);
  }
  for (const [stop, name, distance, lines] of near) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.stop = stop;
    const label = lines.map(line => line.replace(/^bus /, t('busPrefix'))).join(' · ');
    button.textContent = `${stopName(name)} · ${label} · ${distance} m`;
    button.onclick = () => bus.openStop(stop);
    const row = document.createElement('div');
    row.className = 'place-transit-row';
    const mapStop = document.createElement('button');
    mapStop.type = 'button';
    mapStop.className = 'place-transit-map';
    mapStop.setAttribute('aria-label', t('busStopOnMap') + ' · ' + stopName(name));
    mapStop.title = t('busStopOnMap');
    mapStop.innerHTML = '<svg class="ui-icon" aria-hidden="true"><use href="#icon-map"/></svg>';
    mapStop.onclick = () => bus.mapStop(stop);
    row.append(button, mapStop);
    section.append(row);
  }
  return section;
}

function loadProvince() {
  provinceRequest ||= import('./cities/province-places.js').then(module => {
    province = module;
    city.places.push(...module.places);
    trip.refresh();
    if (!$('results').hidden) updateSearch();
    else render();
    return module;
  }).catch(error => { provinceRequest = null; throw error; });
  return provinceRequest;
}

function loadProvinceDetails() {
  detailsRequest ||= Promise.all([import('./cities/province-intros.js'), import('./cities/province-photos.js')])
    .then(([intros, pictures]) => { provinceDetails = {introductions: intros.introductions, photos: pictures.photos}; })
    .catch(error => { detailsRequest = null; throw error; });
  return detailsRequest;
}

// Area choices match the Bus page: city, each transit area that has landmarks, whole province.
async function loadAreas() {
  if (areaList) return;
  const [response] = await Promise.all([fetch('./cities/province/index.json'), loadProvince()]);
  if (!response.ok) throw new Error('Area index HTTP ' + response.status);
  const used = new Set(province.places.map(place => place[8]));
  areaList = (await response.json()).filter(area => used.has(area.id));
  updateAreaPicker();
}

function updateAreaPicker() {
  const picker = $('mapArea');
  const options = [new Option(t('busAreaCity'), 'alicante'),
    ...(areaList || []).map(area => new Option(area[language === 'es' ? 'es' : 'zh'], area.id))];
  if (areaList) options.push(new Option(t('busAreaProvince'), 'province'));
  picker.replaceChildren(...options);
  picker.value = mapArea;
  picker.setAttribute('aria-label', t('mapArea'));
}

async function chooseArea(next) {
  mapArea = next;
  if (next === 'alicante') {
    map?.easeTo({...homeView(), bearing: 0, pitch: 0});
    return;
  }
  try { await loadProvince(); }
  catch { locationStatus = 'provinceError'; announce(); return; }
  if (mapArea !== next || !map) return;
  const group = province.places.filter(place => next === 'province' || place[8] === next);
  const bounds = group.reduce((box, place) => box.extend(place.slice(3, 5)), new maplibregl.LngLatBounds());
  if (next === 'province') bounds.extend(homeView().center);
  map.fitBounds(bounds, {padding: mobile.matches ? {top: 120, bottom: 170, left: 36, right: 56}
    : {top: 80, bottom: 120, left: 290, right: 80}, maxZoom: 14, duration: 650});
}

function choose(place) {
  selected = place;
  const [, , category, lon, lat] = place;
  showPlace(place);
  $('detailToggle').hidden = false;
  setDetailExpanded(!mobile.matches);
  $('filters').classList.remove('search-open');
  if (theme !== 'all' && theme !== categoryGroup(category)) {
    theme = 'all';
    setCategory('all');
    emphasizeTheme(map, theme);
  }
  $('search').value = '';
  $('results').hidden = true;
  // On phones the card covers the lower part of the map: centre the place in the part still visible.
  const covered = mobile.matches ? $('detail').offsetHeight : 0;
  map?.easeTo({center: [lon, lat], zoom: Math.max(map.getZoom(), 15), offset: [0, -covered / 2]});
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
const mapPanel = $('mapPanel');
const panelToggle = mapPanel.querySelector('summary');
const panelKey = 'wandermap-map-panel';
// Closed by default on phones, where it would cover half the map; the visitor's last choice wins.
try { mapPanel.open = (localStorage.getItem(panelKey) || (mobile.matches ? 'closed' : 'open')) !== 'closed'; } catch {}
function updatePanelToggle() {
  const label = t(mapPanel.open ? 'mapPanelClose' : 'mapPanelOpen');
  panelToggle.textContent = mapPanel.open ? '«' : '»';
  panelToggle.setAttribute('aria-label', label);
  panelToggle.title = label;
}
mapPanel.addEventListener('toggle', () => {
  try { localStorage.setItem(panelKey, mapPanel.open ? 'open' : 'closed'); } catch {}
  updatePanelToggle();
  render();
});
$('mapArea').onchange = () => chooseArea($('mapArea').value);
loadAreas().catch(console.warn);

// Bus stops on the map belong to the rich density only.
const stopsDensity = 3;
function refreshDensity() {
  if (!ready) return;
  const density = Number($('density').value);
  densityStyle(map, density);
  if (map.getLayer('bus-all-stops')) map.setLayoutProperty('bus-all-stops', 'visibility', density >= stopsDensity ? 'visible' : 'none');
  render();
}
function setDensity(value) {
  $('density').value = value;
  activate($('densityButtons').querySelector(`[data-density="${value}"]`));
  refreshDensity();
}
for (const button of $('densityButtons').children) button.onclick = () => setDensity(button.dataset.density);
activate($('densityButtons').querySelector('[data-density="2"]'));
$('density').onchange = refreshDensity;
$('search').oninput = () => {
  if ($('search').value.trim()) loadProvince().catch(console.warn);
  updateSearch();
};
$('search').onfocus = updateSearch;
$('search').onkeydown = event => {
  if (event.key === 'Enter') $('results').querySelector('button')?.click();
  if (event.key === 'Escape') {
    $('search').value = '';
    updateSearch();
  }
};
$('explore').onclick = () => {
  $('filters').classList.add('search-open');
  $('search').focus();
  render();
};
function setDetailExpanded(expanded) {
  $('detail').classList.toggle('collapsed', !expanded);
  $('detailToggle').setAttribute('aria-expanded', String(expanded));
  render();
}
const handle = $('detailToggle');
handle.onclick = () => setDetailExpanded($('detail').classList.contains('collapsed'));
let dragStart = null;
let dragged = false;
// The card follows the finger: freely in the direction it can go, with resistance the other way.
handle.addEventListener('pointerdown', event => {
  dragStart = event.clientY;
  dragged = false;
  handle.setPointerCapture(event.pointerId);
  $('detail').classList.add('dragging');
});
handle.addEventListener('pointermove', event => {
  if (dragStart === null) return;
  const offset = event.clientY - dragStart;
  const collapsed = $('detail').classList.contains('collapsed');
  const free = collapsed ? Math.min(offset, 0) : Math.max(offset, 0);
  $('detail').style.transform = `translateY(${free + (offset - free) / 4}px)`;
});
const endDrag = event => {
  if (dragStart === null) return;
  const offset = event.clientY - dragStart;
  dragStart = null;
  const detail = $('detail');
  detail.classList.remove('dragging');
  detail.classList.add('settling');
  detail.style.transform = '';
  setTimeout(() => detail.classList.remove('settling'), 300);
  dragged = event.type === 'pointerup' && Math.abs(offset) > 24;
  if (dragged) setDetailExpanded(offset < 0);
};
handle.addEventListener('pointerup', endDrag);
handle.addEventListener('pointercancel', endDrag);
handle.addEventListener('click', event => {
  if (!dragged || !event.detail) return;
  dragged = false;
  event.stopImmediatePropagation();
}, true);

function activateTab(id) {
  for (const button of document.querySelectorAll('.bottom-nav button')) {
    if (button.id === id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

const mapParts = ['map', 'mapPanel', 'filters', 'detail', 'actions', 'mapNotices'];
function showMap() {
  $('busPage').hidden = true;
  $('morePage').hidden = true;
  bus.pause();
  for (const id of mapParts) $(id).inert = false;
  activateTab('mapTab');
  render();
}
// A tab that was not showing fades in, as a whole page.
function reveal(page) {
  if (page.hidden) { page.hidden = false; slideIn(page, 0); }
}
function showBus() {
  reveal($('busPage'));
  $('morePage').hidden = true;
  for (const id of mapParts) $(id).inert = true;
  activateTab('busButton');
}
function showMore() {
  reveal($('morePage'));
  $('busPage').hidden = true;
  bus.pause();
  for (const id of mapParts) $(id).inert = true;
  activateTab('moreButton');
  calendar.open();
}
$('mapTab').onclick = showMap;
$('moreButton').onclick = showMore;
const calendar = setupCalendar({text: t});
const bus = setupBus({text: t, getMap: () => map, showBus, showMap, locate: locateOnce,
  showAllStops: () => setDensity(3)});

let lastFix = null;
const trip = createTrip({places: city.places, text: t, name: placeName, selectPlace: choose,
  getMap: () => map, locate: locateOnce, showMap});
trip.onChange(() => { if (selected) showPlace(selected); render(); });
setupRouteImport({places: city.places, text: t, name: placeName, addPlace: addCustomPlace,
  stops: trip.stops, importStops: trip.importStops});
if (trip.missing().length) loadProvince().catch(console.warn);

// Back closes what is on top: a dialog, then the bus stop or line, then the Bus or More tab;
// on the map, the search, then the selected place.
const welcomeCard = $('selection').firstElementChild;
function deselect() {
  selected = null;
  $('selection').replaceChildren(welcomeCard);
  $('detailToggle').hidden = true;
  setDetailExpanded(true);
}
function closeSearch() {
  $('search').value = '';
  $('search').blur();
  $('filters').classList.remove('search-open');
  updateSearch();
}
setupBack(() => {
  // The map's own layers stay underneath the Bus and More tabs, so leaving a tab lands back on them.
  const levels = [];
  if (selected) levels.push(deselect);
  if ($('filters').classList.contains('search-open') || !$('results').hidden) levels.push(closeSearch);
  if (!$('busPage').hidden || !$('morePage').hidden) levels.push(showMap);
  if (!$('busPage').hidden) levels.push(...bus.backSteps());
  for (const dialog of document.querySelectorAll('dialog[open]')) levels.push(() => dialog.close());
  return levels;
}, () => !$('busPage').hidden ? bus.path() : !$('morePage').hidden ? 'more' :
  selected ? 'place/' + encodeURIComponent(selected[0]) : '');

// Open what the address names: bus, bus/line/…, bus/stop/…, more, or place/<name> once the map is ready.
let linkedPlace = null;
{
  const [kind, sub, ...rest] = location.hash.slice(1).split('/');
  if (kind === 'bus') bus.restore(sub, decodeURIComponent(rest.join('/')));
  else if (kind === 'more') showMore();
  else if (kind === 'place' && sub) linkedPlace = decodeURIComponent(sub);
}
async function restorePlace() {
  const name = linkedPlace;
  linkedPlace = null;
  if (!name) return;
  const find = () => city.places.find(place => place[0] === name);
  if (!find()) await loadProvince().catch(() => {});
  if (find() && !selected) choose(find());
}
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
  for (const [id, key] of Object.entries({map: 'map', locate: 'locate', detailToggle: 'detail',
    search: 'search', explore: 'explore', density: 'density', tripButton: 'trips'})) {
    $(id).setAttribute('aria-label', t(key));
  }
  $('search').placeholder = t('search');
  $('googleRouteLink').placeholder = t('importPlaceholder');
  $('locate').title = t('locate');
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
  if (ready) basemapLanguage(map, language);
  trip.refresh();
  bus.refresh();
  calendar.refresh();
  updateAreaPicker();
  updatePanelToggle();
  if (selected) showPlace(selected);
  if (!$('results').hidden) updateSearch();
  else render();
  announce();
}

updateLanguage();

function stopLocation(message) {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  gps?.remove();
  gps = null;
  lastFix = null;
  if (selected) showPlace(selected);
  $('locate').setAttribute('aria-pressed', 'false');
  locationStatus = message;
  announce();
}
$('locate').onclick = () => {
  if (!navigator.geolocation) return stopLocation('unsupported');
  if (!ready) return;
  if (watch !== null) return stopLocation('stopped');
  let first = true;
  let bearingFix = null;
  $('locate').setAttribute('aria-pressed', 'true');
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

async function start() {
  if (!window.maplibregl) return stopLocation('component');
  const response = await fetch(styleURL);
  if (!response.ok) throw new Error('OpenFreeMap style HTTP ' + response.status);
  const style = mediterraneanStyle(await response.json());
  try {
    map = new maplibregl.Map({container: 'map', style, ...homeView(),
      pitchWithRotate: false, maxPitch: 0, attributionControl: false});
  } catch (error) {
    console.error(error);
    stopLocation('webgl');
    return;
  }
  map.addControl(new maplibregl.AttributionControl({compact: true}), 'bottom-right');
  // The credit shows in full on arrival, then folds into its ⓘ button after a few seconds or the first move.
  const foldCredit = () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
  map.once('movestart', foldCredit);
  map.once('load', () => setTimeout(foldCredit, 5000));
  installCustomPlaces();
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
    installPlaceDots();
    ready = true;
    $('locate').disabled = false;
    refreshDensity();
    updateLanguage();
    if (mapStatus === 'loading') mapStatus = '';
    announce();
    restorePlace();
  });
  map.on('moveend', render);
  map.on('resize', render);
}

// Light markers for landmarks when the map is zoomed out past street level.
function installPlaceDots() {
  map.addSource('place-dots', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
  map.addLayer({id: 'place-dots', type: 'circle', source: 'place-dots', paint: {
    'circle-radius': ['case', ['get', 'selected'], 8, 6],
    'circle-color': ['match', ['get', 'theme'], 'shopping', '#d2678a', 'food', '#e08a3c', 'art', '#7c63b8', '#2f8f9d'],
    'circle-stroke-color': '#fffdf8', 'circle-stroke-width': 2}});
  map.on('click', 'place-dots', event => {
    const place = city.places[event.features[0].properties.index];
    if (place) choose(place);
  });
  map.on('mouseenter', 'place-dots', () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', 'place-dots', () => { map.getCanvas().style.cursor = ''; });
}

function installCustomPlaces() {
  const canvas = map.getCanvas();
  const dialog = $('placeDialog');
  let point;
  let start;
  let timer;
  function cancelHold() { clearTimeout(timer); start = null; }
  function open(pointOnMap) {
    if (dialog.open) return;
    const {lng, lat} = map.unproject(pointOnMap);
    point = [lng, lat];
    $('placeName').value = '';
    dialog.showModal();
  }
  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (!start && event.pointerType === 'touch') return;
    open([event.offsetX, event.offsetY]);
  });
  canvas.addEventListener('pointerdown', event => {
    if (start) { cancelHold(); return; }
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    start = [event.clientX, event.clientY];
    timer = setTimeout(() => {
      const box = canvas.getBoundingClientRect();
      open([start[0] - box.left, start[1] - box.top]);
      cancelHold();
    }, 550);
  });
  canvas.addEventListener('pointermove', event => {
    if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 12) cancelHold();
  });
  for (const event of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(event, cancelHold);
  $('cancelPlace').onclick = () => dialog.close();
  $('placeForm').onsubmit = event => {
    event.preventDefault();
    const name = $('placeName').value.trim();
    if (!name || !point) return;
    const place = addCustomPlace(name, point);
    if (!place) { $('placeName').setCustomValidity(t('placeStorageError')); $('placeName').reportValidity(); return; }
    dialog.close();
    trip.refresh();
    choose(place);
  };
  $('placeName').oninput = () => $('placeName').setCustomValidity('');
}

// Register the service worker after the first map frame, so its ~1 MB precache does not compete with the tiles.
let workerRegistered = false;
function registerWorker() {
  if (workerRegistered || !('serviceWorker' in navigator)) return;
  workerRegistered = true;
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
setTimeout(registerWorker, 15000);

start().then(() => map?.once('idle', registerWorker)).catch(error => {
  console.error(error);
  mapStatus = 'offline';
  announce();
  registerWorker();
});
