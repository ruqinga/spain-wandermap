const operator = 'https://alicante.vectalia.es/';
const matchText = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function setupBus({text, getMap, activate, showMap}) {
  const dialog = document.querySelector('#busDialog');
  const list = document.querySelector('#busResults');
  const search = document.querySelector('#busSearch');
  const back = document.querySelector('#busBack');
  const clear = document.querySelector('#clearBus');
  let data;
  let pending;
  let selected;
  let direction = 0;
  let popup;

  function button(label, handler, className = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.className = className;
    element.onclick = handler;
    return element;
  }

  function stopMap(stop) {
    const map = getMap();
    if (!map?.getSource('bus-network')) return;
    const [code, name, lon, lat] = stop;
    dialog.close();
    showMap();
    map.easeTo({center: [lon, lat], zoom: Math.max(15, map.getZoom())});
    openStop([lon, lat], name, code);
  }

  function openStop(point, name, code) {
    popup?.remove();
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = name;
    const number = document.createElement('p');
    number.textContent = text('busStop') + ' ' + code;
    content.append(heading, number);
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
      features.push({type: 'Feature', properties: {code, name, line: line[0]},
        geometry: {type: 'Point', coordinates: [lon, lat]}});
    }
    popup?.remove();
    source.setData({type: 'FeatureCollection', features});
    dialog.close();
    showMap();
    clear.hidden = false;
    clear.textContent = line[0] + ' · ' + text('busClear');
    const bounds = shape.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds());
    map.fitBounds(bounds, {padding: matchMedia('(max-width: 650px)').matches
      ? {top: 90, bottom: 180, left: 30, right: 54}
      : {top: 45, bottom: 95, left: 265, right: 70}, maxZoom: 15, duration: 650});
  }

  function render() {
    back.hidden = !selected;
    search.hidden = Boolean(selected);
    list.replaceChildren();
    if (!data) {
      list.append(text(pending ? 'busLoading' : 'busError'));
      return;
    }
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
        item.append(button(stop[1] + ' · #' + stop[0], () => stopMap(stop), 'bus-row'));
        stops.append(item);
      }
      list.append(heading, picker, mapButton, stops);
      return;
    }
    const term = matchText(search.value.trim());
    for (const line of data.lines) {
      if (term && !matchText(line.slice(0, 2).join(' ')).includes(term)) continue;
      const row = button('', () => { selected = line; direction = 0; render(); back.focus(); }, 'bus-row');
      const badge = document.createElement('strong');
      badge.textContent = line[0];
      row.append(badge, document.createTextNode(line[1]));
      list.append(row);
    }
    if (term) {
      const stops = Object.values(data.stops).filter(stop => matchText(stop.slice(0, 2).join(' ')).includes(term));
      for (const stop of stops.slice(0, 30)) {
        const row = button(text('busStop') + ' #' + stop[0] + ' · ' + stop[1], () => stopMap(stop), 'bus-row');
        row.disabled = !getMap()?.getSource('bus-network');
        list.append(row);
      }
    }
    if (!list.children.length) list.append(text('busEmpty'));
  }

  document.querySelector('#busButton').onclick = () => {
    activate('busButton');
    dialog.showModal();
    if (!data && !pending) {
      pending = fetch(new URL('./cities/alicante-bus.json', import.meta.url)).then(response => {
        if (!response.ok) throw new Error('Bus data HTTP ' + response.status);
        return response.json();
      }).then(value => { data = value; }).catch(() => {}).finally(() => { pending = null; render(); });
    }
    render();
  };
  dialog.onclose = showMap;
  search.oninput = render;
  back.onclick = () => { selected = null; render(); search.focus(); };
  clear.onclick = () => {
    popup?.remove();
    getMap()?.getSource('bus-network')?.setData({type: 'FeatureCollection', features: []});
    clear.hidden = true;
  };

  return {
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
        openStop(feature.geometry.coordinates, feature.properties.name, feature.properties.code);
      });
      map.on('mouseenter', 'bus-stops', () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', 'bus-stops', () => { map.getCanvas().style.cursor = ''; });
      render();
    }
  };
}
