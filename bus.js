import {watchLiveArrivals} from './live-bus.js';
import {loadTimetable, nextDepartures} from './bus-times.js';

const operator = 'https://alicante.vectalia.es/';
const matchText = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function setupBus({text, getMap, showBus, showMap}) {
  const page = document.querySelector('#busPage');
  const list = document.querySelector('#busResults');
  const search = document.querySelector('#busSearch');
  const back = document.querySelector('#busBack');
  const clear = document.querySelector('#clearBus');
  let data;
  let pending;
  let selected;
  let direction = 0;
  let popup;
  let selectedStop;
  let departuresTimer;
  let stopLive;
  let stopLine = '';
  let browse = 'lines';
  const modes = document.querySelector('#busModes');
  const collator = new Intl.Collator('es', {numeric: true});

  function button(label, handler, className = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.className = className;
    element.onclick = handler;
    return element;
  }

  function stopMap(id) {
    const stop = data.stops[id];
    const map = getMap();
    if (!map?.getSource('bus-network')) return;
    const [code, name, lon, lat] = stop;
    showMap();
    map.easeTo({center: [lon, lat], zoom: Math.max(15, map.getZoom())});
    openStop([lon, lat], name, code, id);
  }

  function openStop(point, name, code, id) {
    popup?.remove();
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = name;
    const number = document.createElement('p');
    number.textContent = text('busStop') + ' ' + code;
    content.append(heading, number, button(text('busFindStop'), () => showStop(id, false)));
    popup = new maplibregl.Popup({offset: 8}).setLngLat(point).setDOMContent(content).addTo(getMap());
  }

  function showLine(line, option) {
    const map = getMap();
    const source = map?.getSource('bus-network');
    if (!source || option[2].length < 2) return;
    const [, ids, shape] = option;
    const features = [{type: 'Feature', properties: {line: line[0]},
      geometry: {type: 'LineString', coordinates: shape}}];
    for (const id of new Set(ids)) {
      const [code, name, lon, lat] = data.stops[id];
      features.push({type: 'Feature', properties: {code, name, id, line: line[0]},
        geometry: {type: 'Point', coordinates: [lon, lat]}});
    }
    popup?.remove();
    source.setData({type: 'FeatureCollection', features});
    showMap();
    clear.hidden = false;
    clear.textContent = line[0] + ' · ' + text('busClear');
    const bounds = shape.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds());
    map.fitBounds(bounds, {padding: matchMedia('(max-width: 650px)').matches
      ? {top: 90, bottom: 180, left: 30, right: 54}
      : {top: 45, bottom: 95, left: 265, right: 70}, maxZoom: 15, duration: 650});
  }

  function showStop(id, keepLine) {
    if (!data.stops[id]) return;
    if (!keepLine) selected = null;
    selectedStop = id;
    stopLine = selected?.[0] || '';
    showBus();
    page.scrollTop = 0;
    render();
    back.focus();
  }

  function showDepartures(id) {
    const [code, name] = data.stops[id];
    const heading = document.createElement('h3');
    heading.textContent = name;
    const header = document.createElement('header');
    header.className = 'bus-stop-header';
    const codeLabel = document.createElement('p');
    codeLabel.className = 'bus-stop-code';
    codeLabel.textContent = text('busStop') + ' · #' + code;
    header.append(codeLabel, heading, button(text('busStopOnMap'), () => stopMap(id)));
    const filters = document.createElement('nav');
    filters.className = 'bus-stop-lines';
    filters.setAttribute('aria-label', text('busServing'));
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
    list.append(header, filters, schedule, livePanel);
    const updateLive = () => {
      stopLive?.();
      live.replaceChildren();
      stopLive = watchLiveArrivals({id, code, line: stopLine, container: live, page, text});
    };
    updateLive();
    const metro = id.startsWith('gva:');
    if (metro) {
      const link = document.createElement('a');
      link.href = operator + 'linea/linea-23-alicante-hospital-de-sant-joan-sant-joan-mutxamel/?group-id=679';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = text('busOfficial');
      list.append(link);
    }
    loadTimetable(id).then(timetable => {
      if (!output.isConnected) return;
      function update() {
        const departures = nextDepartures(timetable, id, {
          line: stopLine || undefined,
          head: selected?.[0] === stopLine ? selected?.[2][direction]?.[0] : undefined
        });
        if (!departures.length) {
          output.textContent = text('busNoArrivals');
          return;
        }
        const times = document.createElement('ul');
        times.className = 'bus-next';
        for (const item of departures) {
          const row = document.createElement('li');
          const label = document.createElement('span');
          label.textContent = item.direction;
          const clock = document.createElement('small');
          clock.textContent = (item.tomorrow ? text('busTomorrow') + ' ' : '') + item.clock;
          label.append(clock);
          const estimate = document.createElement('time');
          estimate.textContent = text('busMinutes').replace('{min}', Math.ceil(item.seconds / 60));
          const badge = document.createElement('strong');
          badge.className = 'bus-line-chip';
          badge.textContent = item.number;
          row.append(badge, label, estimate);
          times.append(row);
        }
        output.replaceChildren(times);
      }
      const lines = [...new Set((timetable.stops[id] || []).map(row => row[0]))].sort(collator.compare);
      for (const number of ['', ...lines]) {
        const chip = button(number || text('busAllLines'), () => {
          stopLine = number;
          for (const option of filters.children) option.setAttribute('aria-pressed', String(option === chip));
          update();
          updateLive();
        });
        chip.setAttribute('aria-pressed', String(stopLine === number));
        filters.append(chip);
      }
      update();
      departuresTimer = setInterval(() => { if (!page.hidden) update(); }, 30000);
    }).catch(() => { output.textContent = text('busTimesError'); });
  }

  function render() {
    clearInterval(departuresTimer);
    stopLive?.();
    back.hidden = !selected && !selectedStop;
    search.hidden = Boolean(selected || selectedStop);
    modes.hidden = search.hidden;
    for (const mode of modes.children) mode.setAttribute('aria-pressed', String(mode.dataset.mode === browse));
    list.replaceChildren();
    if (!data) {
      list.append(text(pending ? 'busLoading' : 'busError'));
      return;
    }
    if (selectedStop) { showDepartures(selectedStop); return; }
    if (selected) {
      const [number, title, directions] = selected;
      const heading = document.createElement('h3');
      heading.textContent = number + ' · ' + title;
      const picker = document.createElement('select');
      picker.setAttribute('aria-label', text('busDirection'));
      picker.replaceChildren(...directions.map(([head], i) => new Option(head || title, i)));
      picker.value = direction;
      picker.onchange = () => { direction = Number(picker.value); render(); };
      const option = directions[direction];
      const mapButton = button(text('busOnMap'), () => showLine(selected, option), 'bus-primary');
      mapButton.disabled = option[2].length < 2 || !getMap()?.getSource('bus-network');
      const stops = document.createElement('ol');
      stops.className = 'bus-stops';
      for (const id of option[1]) {
        const stop = data.stops[id];
        const item = document.createElement('li');
        item.append(button(stop[1] + ' · #' + stop[0], () => showStop(id, true), 'bus-row'));
        stops.append(item);
      }
      list.append(heading, picker, mapButton, stops);
      return;
    }
    const term = matchText(search.value.trim());
    for (const line of (browse === 'lines' ? data.lines : [])) {
      if (term && !matchText(line.slice(0, 2).join(' ')).includes(term)) continue;
      const row = button('', () => { selected = line; direction = 0; page.scrollTop = 0; render(); back.focus(); }, 'bus-row');
      const badge = document.createElement('strong');
      badge.textContent = line[0];
      row.append(badge, document.createTextNode(line[1]));
      list.append(row);
    }
    if (term || browse === 'stops') {
      const stops = Object.entries(data.stops).filter(([, stop]) => matchText(stop.slice(0, 2).join(' ')).includes(term));
      for (const [id, stop] of (term ? stops.slice(0, 30) : stops.sort((a,b) => collator.compare(a[1][1], b[1][1])))) {
        const row = button(text('busStop') + ' #' + stop[0] + ' · ' + stop[1], () => showStop(id, false), 'bus-row');
        list.append(row);
      }
    }
    if (!list.children.length) list.append(text('busEmpty'));
  }

  document.querySelector('#busButton').onclick = () => {
    showBus();
    if (!data && !pending) {
      pending = Promise.all(['bus', 'metro'].map(async feed => {
        const response = await fetch(new URL('./cities/alicante-' + feed + '.json', import.meta.url));
        if (!response.ok) throw new Error('Bus data HTTP ' + response.status);
        return response.json();
      })).then(([urban, metro]) => {
        data = {lines: [...urban.lines, ...metro.lines].sort((a, b) => a[0].localeCompare(b[0], 'es', {numeric: true})),
          stops: {...urban.stops, ...metro.stops}};
      }).catch(() => {}).finally(() => { pending = null; render(); });
    }
    render();
  };
  for (const mode of modes.children) mode.onclick = () => {
    browse = mode.dataset.mode;
    page.scrollTop = 0;
    render();
  };
  search.oninput = () => { page.scrollTop = 0; render(); };
  back.onclick = () => {
    if (selectedStop) selectedStop = null;
    else selected = null;
    page.scrollTop = 0;
    render();
    (search.hidden ? list.querySelector('select') : search)?.focus();
  };
  clear.onclick = () => {
    popup?.remove();
    getMap()?.getSource('bus-network')?.setData({type: 'FeatureCollection', features: []});
    clear.hidden = true;
  };

  return {
    pause() { stopLive?.(); },
    refresh() {
      search.placeholder = text('busSearch');
      search.setAttribute('aria-label', text('busSearch'));
      const link = document.querySelector('#busOfficial');
      link.href = operator;
      render();
    },
    install(map) {
      map.addSource('bus-network', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'bus-line', type: 'line', source: 'bus-network', filter: ['==', ['geometry-type'], 'LineString'],
        paint: {'line-color': '#1766bf', 'line-width': 4}, layout: {'line-join': 'round', 'line-cap': 'round'}});
      map.addLayer({id: 'bus-stops', type: 'circle', source: 'bus-network', filter: ['==', ['geometry-type'], 'Point'],
        paint: {'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': '#1766bf', 'circle-stroke-width': 2}});
      map.on('click', 'bus-stops', event => {
        const feature = event.features[0];
        openStop(feature.geometry.coordinates, feature.properties.name, feature.properties.code, feature.properties.id);
      });
      map.on('mouseenter', 'bus-stops', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'bus-stops', () => { map.getCanvas().style.cursor = ''; });
      render();
    }
  };
}
