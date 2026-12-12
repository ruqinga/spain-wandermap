import {walkingRoute, metres, inWalkingArea} from './walking.js';

function stored(key, valid) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value.filter(id => typeof id === 'string' && valid(id)) : [];
  } catch { return []; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function createTrip({places, text, name, selectPlace, getMap, locate, showMap}) {
  const find = id => places.find(place => place[7] === id);
  // Saved province places stay valid before their module has loaded.
  const pending = new Set();
  const valid = id => Boolean(find(id)) || pending.has(id);
  const keep = id => typeof id === 'string' && /^(node|way|relation)\/\d+$|^custom:/.test(id) && (pending.add(id), true);
  const favoriteKey = 'wandermap-favorites';
  const stopsKey = 'wandermap-stops';
  const favorites = new Set(stored(favoriteKey, keep));
  let stops = [...new Set(stored(stopsKey, keep))].slice(0, 12);
  const walkable = id => inWalkingArea(find(id).slice(3, 5));
  const dialog = document.querySelector('#tripDialog');
  const panel = document.querySelector('#tripContent');
  const summary = document.querySelector('#walkSummary');
  const select = document.querySelector('#tripPlace');
  function openDialog() {
    refresh();
    if (!dialog.open) dialog.showModal();
  }
  dialog.onclose = showMap;
  let requestID = 0;
  let result = null;
  let itinerarySegments = [];
  let routeMarkers = [];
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
    routeMarkers.forEach(marker => marker.remove());
    routeMarkers = [];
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
      if (!find(id)) continue;
      const row = document.createElement('div');
      row.className = 'trip-row';
      const add = button(text('addStop'), () => change([...stops, id]));
      add.disabled = stops.includes(id) || stops.length >= 12;
      row.append(button(name(find(id)), () => { dialog.close(); selectPlace(find(id)); }),
        add,
        button(text('remove'), () => toggleFavorite(find(id))));
      favoriteList.append(row);
    }
    const stopList = document.createElement('ol');
    stopList.id = 'tripStops';
    stops.forEach((id, index) => {
      if (!find(id)) return;
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = (index + 1) + '. ' + name(find(id));
      const grip = document.createElement('span');
      grip.className = 'trip-grip';
      grip.textContent = '⋮⋮';
      grip.setAttribute('aria-hidden', 'true');
      grip.onpointerdown = event => grip.setPointerCapture(event.pointerId);
      grip.onpointerup = event => {
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('#tripStops li');
        const position = [...stopList.children].indexOf(target);
        if (position < 0 || position === index) return;
        const next = stops.filter(stop => stop !== id);
        next.splice(position, 0, id);
        change(next);
      };
      let touch;
      label.onpointerdown = event => {
        if (event.pointerType === 'touch') touch = [event.clientX, event.clientY];
      };
      label.onpointerup = event => {
        if (touch && touch[0] - event.clientX > 55 && Math.abs(touch[1] - event.clientY) < 28)
          change(stops.filter(stop => stop !== id));
        touch = null;
      };
      label.onpointercancel = () => { touch = null; };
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
      row.append(grip, label, up, down, button(text('remove'), () => change(stops.filter((_, i) => i !== index))));
      if (Number.isFinite(itinerarySegments[index])) {
        const minutes = document.createElement('small');
        minutes.textContent = text('segmentTime').replace('{min}', Math.ceil(itinerarySegments[index] / 75));
        row.append(minutes);
      }
      const next = find(stops[index + 1]);
      if (next && (!walkable(id) || !walkable(stops[index + 1]))) {
        const distance = document.createElement('small');
        distance.textContent = text('straightLine').replace('{km}', (metres(find(id).slice(3, 5), next.slice(3, 5)) / 1000).toFixed(1)) +
          (find(id)[9] !== next[9] ? ' · ' + text('otherTown') : '');
        row.append(distance);
      }
      stopList.append(row);
    });
    panel.append(stopList);
    document.querySelector('#tripFavorites').replaceChildren(favoriteList);
    const known = stops.filter(find);
    document.querySelector('#previewTrip').disabled = known.length < 2 || !known.every(walkable) || !getMap()?.getSource(sourceID);
    document.querySelector('#addTripStop').disabled = stops.length >= 12;
    refreshSummary();
  }

  function change(next) {
    const unique = [...new Set(next.filter(valid))];
    if (unique.length > 12 || unique.join('|') === stops.join('|')) return;
    stops = unique;
    itinerarySegments = [];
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

  async function preview(points, itinerary = false) {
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
    if (itinerary) itinerarySegments = route.segments;
    routeMarkers = points.map((point, index) => {
      const marker = document.createElement('span');
      marker.className = 'trip-map-number';
      marker.textContent = index + 1;
      return new maplibregl.Marker({element: marker}).setLngLat(point).addTo(map);
    });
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
    add.disabled = stops.length >= 12 || stops.includes(place[7]);
    const walk = button(text('walkHere'), async () => {
      const pending = requestID;
      walk.disabled = true;
      status = 'locating';
      refreshSummary();
      let origin;
      try { origin = await locate(); }
      catch (error) {
        if (requestID === pending) {
          status = ['unsupported', 'denied', 'unavailable', 'timeout'][error.code] || 'unavailable';
          refreshSummary();
        }
        return;
      } finally { walk.disabled = false; }
      if (requestID !== pending) return;
      const destination = place.slice(3, 5);
      if (metres(origin, destination) < 8) {
        clear();
        status = 'walkUnavailable';
        refreshSummary();
      } else preview([origin, destination]);
    });
    walk.disabled = !getMap()?.getSource(sourceID);
    walk.hidden = !inWalkingArea(place.slice(3, 5));
    wrap.append(favorite, add, walk);
    return wrap;
  }

  document.querySelector('#tripButton').onclick = () => openDialog();
  document.querySelector('#addTripStop').onclick = () => change([...stops, select.value]);
  document.querySelector('#presetTrip').onclick = () => {
    if (stops.length) return;
    change(['way/21410214', 'node/2842223681', 'way/108076266', 'way/20490190', 'relation/2150096'].filter(valid));
  };
  document.querySelector('#clearTrip').onclick = () => change([]);
  document.querySelector('#previewTrip').onclick = () => {
    dialog.close();
    preview(stops.filter(find).map(id => find(id).slice(3, 5)), true);
  };
  document.querySelector('#clearWalk').onclick = clear;

  return {
    refresh() {
      refresh();
    },
    controls,
    stops: () => [...stops],
    // Imported stops replace the itinerary or go after it, up to 12.
    importStops(ids, replace) { change(replace ? ids : [...stops, ...ids]); },
    // Ids saved in this browser that are not loaded yet (province places).
    missing() { return [...pending].filter(id => !find(id)); },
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
