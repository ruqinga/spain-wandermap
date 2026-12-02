import {metres} from './walking.js';
import {destination, matchingStops, platformKey} from './bus-directions.js';
import {cityArea, createBusCatalog, provinceId} from './bus-catalog.js';
import {watchLiveArrivals} from './live-bus.js?v=load-3';
import {loadTimetable, nextDepartures} from './bus-times.js';

const operator = 'https://alicante.vectalia.es/';
const vectaliaBoard = 'https://qr.vectalia.es/';
const displayName = value => value === value.toLocaleUpperCase('es')
  ? value.toLocaleLowerCase('es').replace(/(^|[\s–-])([\p{L}])/gu,
    (_, prefix, letter) => prefix + letter.toLocaleUpperCase('es'))
  : value;
export const stopName = name => displayName(name.replace(/\bfront\b/gi, '')
  .trim().replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/\s*([-–—])\s+/g, ' $1 '));
const matchText = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function setupBus({text, getMap, showBus, showMap, locate, showAllStops}) {
  const page = document.querySelector('#busPage');
  const list = document.querySelector('#busResults');
  const favorites = document.querySelector('#busFavorites');
  const favoriteRows = document.querySelector('#busFavoriteRows');
  const searchBox = document.querySelector('#busSearchBox');
  const search = document.querySelector('#busSearch');
  const back = document.querySelector('#busBack');
  const clear = document.querySelector('#clearBus');
  const areaPicker = document.querySelector('#busArea');
  const heading = document.querySelector('#busHeading');
  const attribution = document.querySelector('#busSources');
  const catalog = createBusCatalog(updateMapStops);
  const {stops, liveId, lineAreas} = catalog;
  let loading = false;
  let loadError = false;
  let loadRevision = 0;
  let selected;
  let direction = 0;
  let popup;
  let highlighted;
  let selectedStop;
  let departuresTimer;
  let stopLive;
  let favoritesExpanded = false;
  let favoriteLive = [];
  let browse = 'lines';
  let nearbyPosition;
  let locating = false;
  let locationError;
  let stopLimit = 30;
  const savedKey = 'wandermap-bus-favorites';
  const scopeKey = 'wandermap-bus-area';
  const saved = new Set();
  let scope = cityArea.id;
  try {
    scope = localStorage.getItem(scopeKey) || cityArea.id;
    for (const key of JSON.parse(localStorage.getItem(savedKey)) || []) {
      if (typeof key === 'string') saved.add(key);
    }
  } catch {}

  const platformId = id => matchingStops(id).find(stop => stops[stop]) || id;
  const stopFavorites = id => matchingStops(id).map(stop => 'stop:' + stop);
  const poleCode = id => catalog.board(id)?.code;
  const lineKey = line => lineAreas.get(line) === cityArea ? JSON.stringify(line.slice(0, 2)) :
    lineAreas.get(line).id + ':' + line[3];
  const areaName = area => area === cityArea ? text('busAreaCity') :
    area[document.documentElement.lang === 'es' ? 'es' : 'zh'];
  const labelDirection = (number, head) => '→ ' + displayName(destination(number, head));
  const timetable = id => loadTimetable(id, catalog.areaOfStop(id)?.timetable);
  const scheduledMembers = id => matchingStops(id).filter(stop =>
    !stop.startsWith('municipal:') && catalog.areaOfStop(stop));

  const boardURL = board => vectaliaBoard + encodeURIComponent(board.path) + '/consulta.aspx?p=' + encodeURIComponent(board.code);
  function vectaliaLink(board, label) {
    const link = document.createElement('a');
    link.className = 'bus-vectalia';
    link.href = boardURL(board);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    return link;
  }

  function star(key) {
    const aliases = key.startsWith('stop:') ? stopFavorites(key.slice(5)) : [key];
    const isSaved = () => aliases.some(alias => saved.has(alias));
    const control = button('', () => {
      if (isSaved()) aliases.forEach(alias => saved.delete(alias));
      else saved.add(key);
      try { localStorage.setItem(savedKey, JSON.stringify([...saved])); } catch {}
      if (!selected && !selectedStop) render();
      else update();
    });
    const update = () => {
      const active = isSaved();
      control.setAttribute('aria-pressed', String(active));
      control.setAttribute('aria-label', text(active ? 'busUnsave' : 'busSave'));
    };
    control.className = 'bus-star';
    control.append(icon('star'));
    update();
    return control;
  }

  function openLine(line) {
    if (highlighted) clear.click();
    selected = line;
    direction = 0;
    fitLine(line[2][direction][2], true);
    page.scrollTop = 0;
    render();
    back.focus();
  }

  // Saved rows have no star (the stop page removes a favourite); they link to the Vectalia board instead.
  function compactStop(id, distance, container = list, favorite = false) {
    const [code, name] = stops[id];
    const row = document.createElement('article');
    row.className = 'bus-quick';
    const board = favorite && catalog.board(id);
    row.append(button(stopName(name) + ' · #' + (poleCode(id) || code) +
      (Number.isFinite(distance) ? ' · ' + Math.round(distance) + ' m' : ''),
      () => showStop(id, false), 'bus-row'),
      favorite ? (board ? vectaliaLink(board, text('busVectaliaShort')) : document.createElement('span')) : star('stop:' + id));
    const status = document.createElement('div');
    status.className = 'bus-quick-status';
    row.append(status);
    const schedule = async () => {
      const ids = scheduledMembers(id);
      const feeds = await Promise.allSettled(ids.map(async stop => nextDepartures(
        await timetable(stop), stop, {limit: 1})[0]));
      const next = feeds.flatMap(result => result.value ? [result.value] : [])
        .sort((a, b) => a.seconds - b.seconds)[0];
      return next ? next.number + ' ' + labelDirection(next.number, next.direction) + ' · ' +
        text('busPlanned') + ' ' + (next.tomorrow ? text('busTomorrow') + ' ' : '') + next.clock :
        text(feeds.some(feed => feed.status === 'rejected') ? 'busTimesError' : 'busNoNext');
    };
    const dispose = watchLiveArrivals({stop: liveId(id), container: status,
      page, text, labelDirection, compact: true, fallback: schedule});
    container.append(row);
    return dispose;
  }

  function stopFavoritePolling() {
    favoriteLive.forEach(dispose => dispose());
    favoriteLive = [];
  }

  function renderFavorites(detail) {
    stopFavoritePolling();
    favorites.hidden = detail;
    favoriteRows.replaceChildren();
    if (detail) return;
    const entries = new Map();
    for (const key of saved) {
      const id = key.slice(5);
      if (key.startsWith('stop:') && stops[id]) {
        entries.set('stop:' + platformKey(id), platformId(id));
      } else if (key.startsWith('line:')) {
        const line = catalog.networks.get(savedArea(key))?.lines.find(item => lineKey(item) === id);
        if (line) entries.set(key, line);
      }
    }
    const items = [...entries.values()];
    for (const item of favoritesExpanded ? items : items.slice(0, 4)) {
      if (typeof item === 'string') favoriteLive.push(compactStop(item, undefined, favoriteRows, true));
      else favoriteRows.append(button(item[0] + ' · ' + displayName(item[1]), () => openLine(item), 'bus-row'));
    }
    if (!items.length && !loading) favoriteRows.append(text('busFavoritesEmpty'));
    if (items.length > 4) favoriteRows.append(button(
      text(favoritesExpanded ? 'busFavoritesLess' : 'busFavoritesAll'), () => {
        favoritesExpanded = !favoritesExpanded;
        renderFavorites(false);
        favoriteRows.lastElementChild.focus();
      }));
  }

  async function findNearby() {
    if (locating) return;
    locating = true;
    locationError = '';
    render();
    try { nearbyPosition = await locate(); }
    catch (error) { locationError = ['unsupported', 'denied', 'unavailable', 'timeout'][error.code] || 'unavailable'; }
    finally {
      locating = false;
      if (browse === 'nearby' && !selectedStop) load();
    }
  }
  const modes = document.querySelector('#busModes');
  const collator = new Intl.Collator('es', {numeric: true});

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('ui-icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.append(use);
    return svg;
  }

  function button(label, handler, className = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.className = className;
    element.onclick = handler;
    return element;
  }

  function stopFeature(id) {
    return {type: 'Feature', properties: {id},
      geometry: {type: 'Point', coordinates: stops[id].slice(2, 4)}};
  }

  function updateMapStops() {
    const source = getMap()?.getSource('bus-all-stops');
    if (!source) return;
    const platforms = new Map();
    for (const id of Object.keys(stops)) {
      const key = platformKey(id);
      if (!platforms.has(key)) platforms.set(key, stopFeature(platformId(id)));
    }
    source.setData({type: 'FeatureCollection', features: [...platforms.values()]});
  }

  function clearHighlight() {
    highlighted?.marker.remove();
    highlighted = null;
  }

  function stopMap(id) {
    id = platformId(id);
    const map = getMap();
    if (!map?.getSource('bus-network') || !stops[id]) return;
    clear.click();
    const point = stops[id].slice(2, 4);
    const pin = button('', () => openStop(id), 'bus-stop-pin');
    pin.setAttribute('aria-label', stopName(stops[id][1]));
    pin.append(icon('bus'));
    const marker = new maplibregl.Marker({element: pin}).setLngLat(point).addTo(map);
    highlighted = {id, marker};
    clear.hidden = false;
    clear.textContent = text('busStop') + ' · ' + text('busClearStop');
    showMap();
    showAllStops?.();
    map.easeTo({center: point, zoom: Math.max(15, map.getZoom())});
    openStop(id);
  }

  function fitLine(shape, outsideOnly = false) {
    const map = getMap();
    if (!map || shape.length < 2) return;
    const view = map.getBounds();
    if (outsideOnly && shape.every(point => view.contains(point))) return;
    const bounds = shape.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds());
    map.fitBounds(bounds, {padding: matchMedia('(max-width: 650px)').matches
      ? {top: 90, bottom: 180, left: 30, right: 54}
      : {top: 45, bottom: 95, left: 265, right: 70}, maxZoom: 15, duration: outsideOnly ? 0 : 650});
  }

  function openStop(id, point = stops[id].slice(2, 4)) {
    if (highlighted && platformKey(id) !== platformKey(highlighted.id)) clear.click();
    popup?.remove();
    const [code, name] = stops[id];
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = stopName(name);
    const number = document.createElement('p');
    number.textContent = text('busStop') + ' ' + stopCodes(id, code);
    const chips = document.createElement('div');
    chips.className = 'bus-stop-lines';
    const members = new Set(matchingStops(id));
    const numbers = new Set();
    for (const {lines} of catalog.networks.values()) {
      for (const [line, , options] of lines) {
        if (options.some(([, ids]) => ids.some(stop => members.has(stop)))) numbers.add(line);
      }
    }
    const updateChips = () => {
      chips.replaceChildren(...[...numbers].sort(collator.compare).map(line => {
        const chip = document.createElement('span');
        chip.className = 'bus-line-chip';
        chip.textContent = line;
        return chip;
      }));
    };
    updateChips();
    Promise.allSettled(scheduledMembers(id).map(async stop => (await timetable(stop)).stops[stop] || []))
      .then(results => {
        if (!chips.isConnected) return;
        for (const result of results) {
          if (result.status === 'fulfilled') for (const [line] of result.value) numbers.add(line);
        }
        updateChips();
      });
    content.append(heading, number, chips, button(text('busFindStop'), () => showStop(id, false), 'bus-primary'));
    popup = new maplibregl.Popup({offset: 18, className: 'bus-map-popup'})
      .setLngLat(point).setDOMContent(content).addTo(getMap());
    const close = popup.getElement().querySelector('.maplibregl-popup-close-button');
    if (close) {
      close.setAttribute('aria-label', text('busPopupClose'));
      close.title = text('busPopupClose');
    }
  }

  function stopCodes(id, fallback) {
    const codes = [...new Set(catalog.boards(id).map(board => board.code))];
    return (codes.length ? codes : [fallback]).map(code => '#' + code).join(' · ');
  }

  function showLine(line, option) {
    const map = getMap();
    const source = map?.getSource('bus-network');
    if (!source || option[2].length < 2) return;
    const [, ids, shape] = option;
    const features = [{type: 'Feature', properties: {line: line[0]},
      geometry: {type: 'LineString', coordinates: shape}}];
    for (const id of new Set(ids)) {
      features.push(stopFeature(id));
    }
    popup?.remove();
    clearHighlight();
    source.setData({type: 'FeatureCollection', features});
    showMap();
    clear.hidden = false;
    clear.textContent = line[0] + ' · ' + text('busClear');
    fitLine(shape);
  }

  function showStop(id, keepLine) {
    if (!stops[id]) return;
    if (highlighted && platformKey(id) !== platformKey(highlighted.id)) clear.click();
    if (!keepLine) selected = null;
    selectedStop = platformId(id);
    const point = stops[id].slice(2, 4);
    const map = getMap();
    if (map && !map.getBounds().contains(point)) map.jumpTo({center: point, zoom: Math.max(15, map.getZoom())});
    showBus();
    page.scrollTop = 0;
    render();
    back.focus();
  }

  function showDepartures(id) {
    const [code, name] = stops[id];
    const heading = document.createElement('h3');
    heading.textContent = stopName(name);
    const header = document.createElement('header');
    header.className = 'bus-stop-header';
    const codeLabel = document.createElement('p');
    codeLabel.className = 'bus-stop-code';
    const boards = catalog.boards(id);
    codeLabel.textContent = text('busStop') + ' ' + stopCodes(id, code);
    const actions = document.createElement('div');
    actions.className = 'bus-stop-actions';
    actions.append(star('stop:' + id), button(text('busStopOnMap'), () => stopMap(id), 'bus-primary'));
    header.append(codeLabel, heading, actions);
    const arrivalTitle = document.createElement('h4');
    arrivalTitle.textContent = text('busArrivals');
    const note = document.createElement('p');
    note.className = 'trip-note';
    note.textContent = text('busScheduleNote');
    const output = document.createElement('div');
    output.setAttribute('role', 'status');
    output.textContent = text('busLoading');
    const liveTitle = document.createElement('h4');
    liveTitle.textContent = text('busLiveTitle');
    const live = document.createElement('div');
    live.className = 'bus-live';
    const schedule = document.createElement('section');
    schedule.className = 'bus-schedule';
    schedule.append(arrivalTitle, output, note);
    const livePanel = document.createElement('section');
    livePanel.className = 'bus-live-panel';
    livePanel.append(liveTitle, live);
    for (const board of boards) {
      livePanel.append(vectaliaLink(board, text('busVectaliaLive') + (boards.length > 1 ? ' · #' + board.code : '')));
    }
    const municipalId = liveId(id);
    // Live arrivals come first; the timetable estimate follows.
    list.append(header);
    if (municipalId || boards.length) list.append(livePanel);
    list.append(schedule);
    stopLive = municipalId ? watchLiveArrivals({stop: municipalId, container: live, page, text, labelDirection}) : null;
    if (id.startsWith('municipal:')) {
      output.textContent = text('busScheduleUnavailable');
      return;
    }
    const metro = matchingStops(id).some(stop => stop.startsWith('gva:'));
    if (metro) {
      const link = document.createElement('a');
      link.href = operator + 'linea/linea-23-alicante-hospital-de-sant-joan-sant-joan-mutxamel/?group-id=679';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = text('busOfficial');
      list.append(link);
    }
    Promise.allSettled(scheduledMembers(id).map(async stop => [stop, await timetable(stop)])).then(results => {
      if (!output.isConnected) return;
      const feeds = results.filter(result => result.status === 'fulfilled').map(result => result.value);
      if (!feeds.length) { output.textContent = text('busTimesError'); return; }
      const groups = new Map();
      for (const [stop, timetable] of feeds) {
        const area = catalog.areaOfStop(stop);
        for (const [number, head] of timetable.stops[stop] || []) {
          const label = labelDirection(number, head);
          const key = JSON.stringify([number, label]);
          if (!groups.has(key)) groups.set(key, {number, label, area, sources: []});
          groups.get(key).sources.push([stop, timetable, head]);
        }
      }
      if (!groups.size) { output.textContent = text('busNoArrivals'); return; }
      output.replaceChildren();
      const updates = [];
      for (const {number, label, area, sources} of [...groups.values()].sort((a, b) =>
        collator.compare(a.number, b.number) || collator.compare(a.label, b.label))) {
        const details = document.createElement('details');
        details.className = 'bus-trip-group';
        const summary = document.createElement('summary');
        const badge = document.createElement('strong');
        badge.className = 'bus-line-chip';
        badge.textContent = number;
        const title = document.createElement('span');
        title.textContent = label;
        const next = document.createElement('time');
        const times = document.createElement('ol');
        const caption = document.createElement('p');
        caption.textContent = text('busOpenSchedule');
        summary.append(badge, title, next);
        if (area !== cityArea) badge.title = areaName(area);
        details.append(summary, caption, times);
        updates.push(now => {
          const departures = sources.flatMap(([stop, timetable, head]) =>
            nextDepartures(timetable, stop, {line: number, head, now, limit: Infinity}))
            .sort((a, b) => a.seconds - b.seconds);
          const unique = [...new Map(departures.map(item => [item.seconds, item])).values()];
          const first = unique[0];
          next.textContent = first ? (first.tomorrow ? text('busTomorrow') + ' ' + first.clock :
            text('busMinutes').replace('{min}', Math.ceil(first.seconds / 60)) + ' · ' + first.clock) : text('busNoneShort');
          times.replaceChildren(...unique.map(item => {
            const row = document.createElement('li');
            row.textContent = (item.tomorrow ? text('busTomorrow') + ' ' : '') + item.clock;
            return row;
          }));
          caption.textContent = text(first ? 'busOpenSchedule' : 'busNoArrivals');
        });
        output.append(details);
      }
      if (results.some(result => result.status === 'rejected')) output.append(text('busTimesError'));
      const update = () => {
        const now = new Date();
        for (const refresh of updates) refresh(now);
      };
      update();
      departuresTimer = setInterval(() => { if (!page.hidden) update(); }, 30000);
    });
  }

  function render() {
    clearInterval(departuresTimer);
    stopLive?.();
    const detail = Boolean(selected || selectedStop);
    back.hidden = !detail;
    searchBox.hidden = detail || browse === 'nearby';
    renderFavorites(detail);
    modes.hidden = detail;
    areaPicker.hidden = detail;
    attribution.hidden = detail;
    const area = catalog.areas.get(scope);
    const name = scope === provinceId ? text('busAreaProvince') : areaName(area || cityArea);
    heading.textContent = text('busAreaHeading').replace('{area}', name);
    for (const source of attribution.querySelectorAll('[data-bus-source]')) {
      const feed = source.dataset.busSource;
      source.hidden = scope !== provinceId && (feed === 'city' ? area !== cityArea :
        feed === 'nap' ? area !== cityArea && area?.feed !== 'tram' : area?.feed !== feed);
    }
    back.textContent = text(selectedStop && selected ? 'busBackLine' : 'busBackList');
    for (const mode of modes.children) mode.setAttribute('aria-pressed', String(mode.dataset.mode === browse));
    list.replaceChildren();
    if (selectedStop) { showDepartures(selectedStop); return; }
    if (selected) {
      const [number, title, directions] = selected;
      const heading = document.createElement('h3');
      heading.textContent = number + ' · ' + displayName(title);
      const picker = document.createElement('select');
      picker.setAttribute('aria-label', text('busDirection'));
      picker.replaceChildren(...directions.map(([head], i) => {
        const destination = head || title;
        return new Option(labelDirection(number, destination), i);
      }));
      picker.value = direction;
      picker.onchange = () => {
        direction = Number(picker.value);
        fitLine(directions[direction][2], true);
        render();
      };
      const option = directions[direction];
      const mapButton = button(text('busOnMap'), () => showLine(selected, option), 'bus-primary');
      mapButton.disabled = option[2].length < 2 || !getMap()?.getSource('bus-network');
      const orderedStops = document.createElement('ol');
      orderedStops.className = 'bus-stops';
      for (const id of option[1]) {
        const stop = stops[id];
        const item = document.createElement('li');
        item.append(button(stopName(stop[1]) + ' · #' + (poleCode(id) || stop[0]), () => showStop(id, true), 'bus-row'));
        orderedStops.append(item);
      }
      list.append(heading, star('line:' + lineKey(selected)), picker, mapButton, orderedStops);
      return;
    }
    if (loading) list.append(text('busLoading'));
    if (loadError) list.append(text('busAreaError'), button(text('retry'), load));
    const ids = activeAreas();
    if (browse === 'nearby') {
      const disposers = [];
      const locateButton = button(text(locating ? 'locating' : 'busFindNearby'), findNearby, 'bus-primary');
      locateButton.disabled = locating;
      list.append(locateButton);
      if (locationError) list.append(document.createTextNode(text(locationError)));
      if (nearbyPosition) {
        const seen = new Set();
        const nearest = stopEntries(ids).map(([id, stop]) =>
          [id, metres(nearbyPosition, stop.slice(2, 4))]
        ).sort((a, b) => a[1] - b[1]).filter(([id]) => {
          const key = platformKey(id);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, 5);
        for (const [id, distance] of nearest) disposers.push(compactStop(id, distance));
      }
      stopLive = () => disposers.forEach(dispose => dispose());
      return;
    }
    const term = matchText(search.value.trim());
    if (browse === 'lines') for (const id of ids) {
      const network = catalog.networks.get(id);
      if (!network) continue;
      const name = areaName(catalog.areas.get(id));
      const lines = network.lines.filter(line => !term || matchText([...line.slice(0, 2), name].join(' ')).includes(term))
        .sort((a, b) => collator.compare(a[0], b[0]));
      if (!lines.length) continue;
      if (scope === provinceId) {
        const group = document.createElement('h3');
        group.className = 'bus-area-group';
        group.textContent = name;
        list.append(group);
      }
      for (const line of lines) {
        const row = button('', () => openLine(line), 'bus-row');
        const badge = document.createElement('strong');
        badge.textContent = line[0];
        row.append(badge, document.createTextNode(displayName(line[1])));
        if (scope === provinceId || id !== cityArea.id) {
          const label = document.createElement('small');
          label.className = 'bus-area-label';
          label.textContent = name;
          row.append(label);
        }
        list.append(row);
      }
    }
    if (term || browse === 'stops') {
      const entries = stopEntries(ids).sort((a, b) => collator.compare(a[1][1], b[1][1]));
      const byPole = term ? entries.filter(([id]) => poleCode(id) === term) : [];
      const matches = byPole.length ? byPole : entries.filter(([id, stop]) =>
        matchText([stop[0], stop[1], stopName(stop[1])].join(' ')).includes(term) || liveId(id) === term);
      const platforms = new Map();
      for (const [id, stop] of matches) {
        const key = platformKey(id);
        if (!platforms.has(key)) platforms.set(key, [id, stop]);
      }
      for (const [id, stop] of [...platforms.values()].slice(0, stopLimit)) {
        const row = button(text('busStop') + ' #' + (poleCode(id) || stop[0]) + ' · ' + stopName(stop[1]), () => showStop(id, false), 'bus-row');
        list.append(row);
      }
      if (platforms.size > stopLimit) list.append(button(text('busMore'), () => {
        const scroll = page.scrollTop;
        stopLimit += 30;
        render();
        page.scrollTop = scroll;
      }));
    }
    if (!list.children.length && !loading && !loadError) list.append(text('busEmpty'));
  }

  function savedArea(key) {
    if (key.startsWith('stop:')) return catalog.areaOfStop(key.slice(5))?.id;
    if (key.startsWith('line:[')) return cityArea.id;
    return key.split(':')[1];
  }

  function activeAreas() {
    if (browse === 'nearby' && nearbyPosition) {
      const [lon, lat] = nearbyPosition;
      return [...catalog.areas.values()].filter(area => {
        if (area === cityArea) return true;
        const [west, south, east, north] = area.bbox;
        return lon >= west && lon <= east && lat >= south && lat <= north;
      }).map(area => area.id);
    }
    if (browse === 'nearby') return [];
    return scope === provinceId ? [...catalog.areas.keys()] : [scope];
  }

  function stopEntries(ids) {
    return ids.flatMap(id => Object.entries(catalog.networks.get(id)?.stops || {}));
  }

  function updateAreaPicker() {
    const options = [...catalog.areas.values()].map(area => new Option(areaName(area), area.id));
    if (catalog.indexed) options.push(new Option(text('busAreaProvince'), provinceId));
    areaPicker.setAttribute('aria-label', text('busAreaPicker'));
    areaPicker.replaceChildren(...options);
    areaPicker.value = scope;
    if (areaPicker.selectedIndex < 0) areaPicker.selectedIndex = 0;
  }

  async function load() {
    const revision = ++loadRevision;
    loading = true;
    loadError = false;
    render();
    try {
      const [, indexed] = await Promise.all([catalog.loadCore(), catalog.loadIndex().then(() => true, () => false)]);
      if (revision !== loadRevision) return;
      if (indexed && scope !== provinceId && !catalog.areas.has(scope)) scope = cityArea.id;
      updateAreaPicker();
      const areas = [...new Set([...activeAreas(), ...[...saved].map(savedArea)])].map(id => catalog.areas.get(id)).filter(Boolean);
      const results = [];
      for (let offset = 0; offset < areas.length && revision === loadRevision; offset += 3) {
        results.push(...await Promise.allSettled(areas.slice(offset, offset + 3).map(catalog.loadArea)));
      }
      if (revision === loadRevision) loadError = (!indexed && scope !== cityArea.id) ||
        results.some(result => result.status === 'rejected');
    } catch { if (revision === loadRevision) loadError = true; }
    finally {
      if (revision === loadRevision) {
        loading = false;
        render();
      }
    }
  }
  document.querySelector('#busButton').onclick = () => { showBus(); load(); };
  areaPicker.onchange = () => {
    scope = areaPicker.value;
    try { localStorage.setItem(scopeKey, scope); } catch {}
    browse = 'lines';
    search.value = '';
    stopLimit = 30;
    page.scrollTop = 0;
    load();
  };
  for (const mode of modes.children) mode.onclick = () => {
    browse = mode.dataset.mode;
    stopLimit = 30;
    search.value = '';
    page.scrollTop = 0;
    if (browse === 'nearby' && !nearbyPosition && !locationError) findNearby();
    else load();
  };
  search.oninput = () => { stopLimit = 30; page.scrollTop = 0; render(); };
  back.onclick = () => {
    if (selectedStop) selectedStop = null;
    else selected = null;
    page.scrollTop = 0;
    render();
    (searchBox.hidden ? list.querySelector('select') : search)?.focus();
  };
  clear.onclick = () => {
    popup?.remove();
    clearHighlight();
    getMap()?.getSource('bus-network')?.setData({type: 'FeatureCollection', features: []});
    clear.hidden = true;
  };

  async function loadStop(id) {
    await Promise.all([catalog.loadCore(), catalog.loadIndex()]);
    const area = catalog.areaOfStop(id);
    if (!area) throw new Error('Unknown stop area ' + id);
    await catalog.loadArea(area);
  }

  // Open a stop page from outside the Bus tab, loading its area first.
  async function openStopById(id) {
    showBus();
    loading = true;
    render();
    try {
      await loadStop(id);
      loadError = false;
    } catch { loadError = true; }
    finally { loading = false; }
    if (stops[id]) showStop(id, false);
    else render();
  }

  return {
    openStop: openStopById,
    async mapStop(id) {
      try {
        await loadStop(id);
        stopMap(id);
      } catch {
        await openStopById(id);
      }
    },
    pause() { stopLive?.(); stopFavoritePolling(); },
    refresh() {
      search.placeholder = text('busSearch');
      search.setAttribute('aria-label', text('busSearch'));
      const link = document.querySelector('#busOfficial');
      link.href = operator;
      updateAreaPicker();
      render();
    },
    install(map) {
      map.addSource('bus-network', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'bus-line', type: 'line', source: 'bus-network', filter: ['==', ['geometry-type'], 'LineString'],
        paint: {'line-color': '#1766bf', 'line-width': 4}, layout: {'line-join': 'round', 'line-cap': 'round'}});
      map.addLayer({id: 'bus-stops', type: 'circle', source: 'bus-network', filter: ['==', ['geometry-type'], 'Point'],
        paint: {'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': '#1766bf', 'circle-stroke-width': 2}});
      map.addSource('bus-all-stops', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'bus-all-stops', type: 'circle', source: 'bus-all-stops', minzoom: 15,
        paint: {'circle-color': '#fff', 'circle-radius': 4, 'circle-stroke-color': '#1766bf', 'circle-stroke-width': 2}}, 'bus-stops');
      const layers = ['bus-stops', 'bus-all-stops'];
      map.on('click', event => {
        if (event.originalEvent.target.closest('.landmark, .bus-stop-pin, .maplibregl-popup')) return;
        if (map.getLayer('place-dots') && map.queryRenderedFeatures(event.point, {layers: ['place-dots']}).length) return;
        const hits = map.queryRenderedFeatures(event.point, {layers});
        const feature = hits.find(hit => hit.layer.id === 'bus-stops') || hits[0];
        if (feature) openStop(feature.properties.id, feature.geometry.coordinates);
      });
      for (const layer of layers) {
        map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
      }
      updateMapStops();
      // The city network feeds the all-stops layer; fetch it once the first tiles are drawn.
      map.once('idle', () => catalog.loadArea(cityArea).catch(console.warn));
      render();
    }
  };
}
