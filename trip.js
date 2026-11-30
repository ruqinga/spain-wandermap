import {walkingRoute, metres} from './walking.js';

function stored(key, valid) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value.filter(id => typeof id === 'string' && valid(id)) : [];
  } catch { return []; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function createTrip({places, text, name, selectPlace, getMap, getPosition, activateTab, showMap}) {
  const find = id => places.find(place => place[7] === id);
  const valid = id => Boolean(find(id));
  const favoriteKey = 'wandermap-favorites';
  const stopsKey = 'wandermap-stops';
  const favorites = new Set(stored(favoriteKey, valid));
  let stops = stored(stopsKey, valid).slice(0, 12);
  const dialog = document.querySelector('#tripDialog');
  const panel = document.querySelector('#tripContent');
  const summary = document.querySelector('#walkSummary');
  const select = document.querySelector('#tripPlace');
  let favoritesOnly = false;
  function openDialog(saved = false) {
    favoritesOnly = saved;
    document.querySelector('#tripHeading').dataset.copy = saved ? 'favoritesTab' : 'trips';
    document.querySelector('#tripHeading').textContent = text(saved ? 'favoritesTab' : 'trips');
    if (saved) activateTab('favoritesTab');
    refresh();
    if (!dialog.open) dialog.showModal();
  }
  dialog.onclose = showMap;
  let requestID = 0;
  let result = null;
  let status = '';
  let planChanged = () => {};
  const sourceID = 'walking-route';

  function button(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.onclick = action;
    return element;
  }

  function clear() {
    requestID++;
    result = null;
    status = '';
    getMap()?.getSource(sourceID)?.setData({type: 'FeatureCollection', features: []});
    refreshSummary();
  }

  function refreshSummary() {
    summary.hidden = !status;
    document.querySelector('#walkStatus').textContent = result
      ? text('walkStats').replace('{m}', Math.round(result.length)).replace('{min}', Math.ceil(result.length / 75))
      : text(status);
    document.querySelector('#clearWalk').textContent = text('clearWalk');
  }

  function refresh() {
    document.querySelector("#presetTrip").disabled = stops.length > 0;
    const current = select.value;
    select.replaceChildren(...places.map(place => new Option(name(place), place[7])));
    if (valid(current)) select.value = current;
    panel.replaceChildren();
    const favoriteList = document.createElement('section');
    const favoriteTitle = document.createElement('h3');
    favoriteTitle.textContent = text('favorites');
    favoriteList.append(favoriteTitle);
    if (!favorites.size) favoriteList.append(text('emptyFavorites'));
    for (const id of favorites) {
      const row = document.createElement('div');
      row.className = 'trip-row';
      row.append(button(name(find(id)), () => { dialog.close(); selectPlace(find(id)); }),
        button(text('addStop'), () => { change([...stops, id]); showMap(); openDialog(); }),
        button(text('remove'), () => toggleFavorite(find(id))));
      favoriteList.append(row);
    }
    const stopList = document.createElement('ol');
    stopList.id = 'tripStops';
    stops.forEach((id, index) => {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = name(find(id));
      const move = offset => {
        const next = [...stops];
        [next[index], next[index + offset]] = [next[index + offset], next[index]];
        change(next);
      };
      const up = button('↑', () => move(-1));
      up.setAttribute('aria-label', text('moveUp'));
      up.disabled = index === 0;
      const down = button('↓', () => move(1));
      down.setAttribute('aria-label', text('moveDown'));
      down.disabled = index === stops.length - 1;
      row.append(label, up, down, button(text('remove'), () => change(stops.filter((_, i) => i !== index))));
      stopList.append(row);
    });
    if (favoritesOnly) panel.append(favoriteList);
    else panel.append(stopList);
    document.querySelector('#itineraryTools').hidden = favoritesOnly;
    document.querySelector('#previewTrip').disabled = stops.length < 2 || !getMap()?.getSource(sourceID);
    document.querySelector('#addTripStop').disabled = stops.length >= 12;
    refreshSummary();
  }

  function change(next) {
    if (next.length > 12) return;
    stops = next;
    save(stopsKey, stops);
    clear();
    refresh();
    planChanged();
  }

  function toggleFavorite(place) {
    const id = place[7];
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    save(favoriteKey, [...favorites]);
    refresh();
    planChanged();
  }

  async function preview(points) {
    clear();
    const id = requestID;
    const map = getMap();
    if (!map?.getSource(sourceID)) return;
    status = 'walkLoading';
    refreshSummary();
    let route;
    try { route = await walkingRoute(points); }
    catch { if (id === requestID) { status = 'walkError'; refreshSummary(); } return; }
    if (id !== requestID) return;
    if (!route) {
      status = 'walkUnavailable';
      refreshSummary();
      return;
    }
    result = route;
    map.getSource(sourceID).setData({type: 'Feature', properties: {},
      geometry: {type: 'LineString', coordinates: route.coordinates}});
    const bounds = route.coordinates.reduce((box, point) => [
      [Math.min(box[0][0], point[0]), Math.min(box[0][1], point[1])],
      [Math.max(box[1][0], point[0]), Math.max(box[1][1], point[1])]
    ], [route.coordinates[0], route.coordinates[0]]);
    refreshSummary();
    const narrow = matchMedia('(max-width: 650px)').matches;
    const detailHeight = document.querySelector('#detail').offsetHeight;
    map.fitBounds(bounds, {padding: narrow ? {top: 110, bottom: detailHeight + 40, left: 28, right: 65}
      : {top: 48, bottom: 135, left: 270, right: 75}, maxZoom: 17, duration: 650});
  }

  function controls(place) {
    const wrap = document.createElement('div');
    wrap.className = 'place-actions';
    const saved = favorites.has(place[7]);
    const favorite = button(text(saved ? 'unfavorite' : 'favorite'), () => toggleFavorite(place));
    favorite.setAttribute('aria-pressed', String(saved));
    const add = button(text('addStop'), () => { change([...stops, place[7]]); openDialog(); });
    add.disabled = stops.length >= 12;
    const walk = button(text('walkHere'), () => {
      const origin = getPosition();
      if (!origin) return;
      const destination = place.slice(3, 5);
      if (metres(origin, destination) < 8) {
        clear();
        status = 'walkUnavailable';
        refreshSummary();
      } else preview([origin, destination]);
    });
    walk.disabled = !getPosition();
    wrap.append(favorite, add, walk);
    return wrap;
  }

  document.querySelector('#tripButton').onclick = () => openDialog();
  document.querySelector('#favoritesTab').onclick = () => openDialog(true);
  document.querySelector('#addTripStop').onclick = () => change([...stops, select.value]);
  document.querySelector('#presetTrip').onclick = () => {
    if (stops.length) return;
    change(['way/21410214', 'node/2842223681', 'way/108076266', 'way/20490190', 'relation/2150096'].filter(valid));
  };
  document.querySelector('#clearTrip').onclick = () => change([]);
  document.querySelector('#previewTrip').onclick = () => {
    dialog.close();
    preview(stops.map(id => find(id).slice(3, 5)));
  };
  document.querySelector('#clearWalk').onclick = clear;

  return {
    refresh() {
      refresh();
    },
    controls,
    onChange(callback) { planChanged = callback; },
    install(map) {
      map.addSource(sourceID, {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      const layout = {'line-join': 'round', 'line-cap': 'round'};
      map.addLayer({id: 'walking-route-outline', type: 'line', source: sourceID, layout,
        paint: {'line-color': '#fffdf4', 'line-width': 8}});
      map.addLayer({id: 'walking-route-line', type: 'line', source: sourceID, layout,
        paint: {'line-color': '#c82a77', 'line-width': 4.5, 'line-dasharray': [1.6, 1.1]}});
    }
  };
}
