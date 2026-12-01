import {installPlatforms, matchingStops, platformKey} from './bus-directions.js';

export const cityArea = {id: 'alicante', board: 'Alicante'};
export const provinceId = 'province';

async function fetchJSON(path) {
  const response = await fetch(new URL('./cities/' + path, import.meta.url));
  if (!response.ok) throw new Error('Bus data HTTP ' + response.status);
  return response.json();
}

export function createBusCatalog() {
  const areas = new Map([[cityArea.id, cityArea]]);
  const prefixes = new Map();
  const requests = new Map();
  const networks = new Map();
  const stops = Object.create(null);
  const lineAreas = new WeakMap();
  let live;
  let coreRequest;
  let indexRequest;
  let indexed = false;

  function areaOfStop(id) {
    const prefix = id.slice(0, id.indexOf(':') + 1);
    return !prefix || prefix === 'gva:' || prefix === 'municipal:' ? cityArea : prefixes.get(prefix);
  }

  function liveId(id) {
    return id.startsWith('municipal:') ? id.slice('municipal:'.length) :
      matchingStops(id).map(stop => live?.urban[stop]).find(Boolean);
  }

  function board(id) {
    if (id.startsWith('municipal:')) return null;
    const match = /^(?:(\w+):)?([0-9]{4})$/.exec(platformKey(id));
    if (!match) return null;
    const [, qualified, code] = match;
    const paths = matchingStops(id).map(stop => areaOfStop(stop)?.board).filter(Boolean);
    const path = qualified || (paths.includes('Alicante') ? 'Alicante' : paths[0]);
    return path ? {path, code} : null;
  }

  function loadCore() {
    coreRequest ||= Promise.all(['alicante-platforms.json', 'alicante-live-stops.json'].map(fetchJSON))
      .then(([platforms, municipal]) => {
        installPlatforms(platforms);
        live = municipal;
      }).catch(error => { coreRequest = null; throw error; });
    return coreRequest;
  }

  function loadIndex() {
    indexRequest ||= fetchJSON('province/index.json').then(entries => {
      for (const entry of entries) {
        areas.set(entry.id, entry);
        prefixes.set(entry.prefix, entry);
      }
      indexed = true;
    }).catch(error => { indexRequest = null; throw error; });
    return indexRequest;
  }

  async function loadCity() {
    await loadCore();
    const [urban, metro] = await Promise.all(['alicante-bus.json', 'alicante-metro.json'].map(fetchJSON));
    const cityStops = {...urban.stops, ...metro.stops};
    const linked = new Set(Object.values(live.urban));
    for (const [id, stop] of Object.entries(live.stops)) {
      if (!linked.has(id)) cityStops['municipal:' + id] = [id, ...stop];
    }
    return {lines: [...urban.lines, ...metro.lines], stops: cityStops};
  }

  function loadArea(area) {
    if (!requests.has(area.id)) {
      const request = area === cityArea ? loadCity() : fetchJSON('province/' + area.network);
      requests.set(area.id, request.then(network => {
        for (const line of network.lines) lineAreas.set(line, area);
        Object.assign(stops, network.stops);
        networks.set(area.id, network);
      }).catch(error => { requests.delete(area.id); throw error; }));
    }
    return requests.get(area.id);
  }

  return {areas, areaOfStop, board, liveId, lineAreas, loadArea, loadCore, loadIndex, networks, stops,
    get indexed() { return indexed; }};
}
