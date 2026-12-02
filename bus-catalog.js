import {installPlatforms, matchingStops} from './bus-directions.js';

export const cityArea = {id: 'alicante', board: 'Alicante'};
export const provinceId = 'province';

async function fetchJSON(path) {
  const response = await fetch(new URL('./cities/' + path, import.meta.url));
  if (!response.ok) throw new Error('Bus data HTTP ' + response.status);
  return response.json();
}

export function createBusCatalog(onAreaLoaded) {
  const areas = new Map([[cityArea.id, cityArea]]);
  const prefixes = new Map();
  const requests = new Map();
  const networks = new Map();
  const stops = Object.create(null);
  const lineAreas = new WeakMap();
  const poleBoards = new Map();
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

  function boards(id) {
    const boards = new Map();
    for (const stop of matchingStops(id)) {
      const board = poleBoards.get(stop);
      if (board && (!boards.has(board.code) || board.path === cityArea.board)) boards.set(board.code, board);
    }
    return [...boards.values()];
  }

  function recordBoards(area, codes) {
    for (const [id, code] of Object.entries(codes)) poleBoards.set(id, {path: area.board, code});
  }

  function board(id) {
    return poleBoards.get(id) || boards(id)[0];
  }

  function loadCore() {
    coreRequest ||= Promise.all(['alicante-platforms.json', 'alicante-live-stops.json', 'alicante-vectalia-codes.json'].map(fetchJSON))
      .then(([platforms, municipal, codes]) => {
        installPlatforms(platforms);
        live = municipal;
        recordBoards(cityArea, codes);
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
    recordBoards(cityArea, Object.fromEntries(Object.keys(urban.stops)
      .filter(id => /^[0-9]{4}$/.test(id)).map(id => [id, id])));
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
        if (network.poleCodes) recordBoards(area, network.poleCodes);
        for (const line of network.lines) lineAreas.set(line, area);
        Object.assign(stops, network.stops);
        networks.set(area.id, network);
        onAreaLoaded();
      }).catch(error => { requests.delete(area.id); throw error; }));
    }
    return requests.get(area.id);
  }

  return {areas, areaOfStop, board, boards, liveId, lineAreas, loadArea, loadCore, loadIndex, networks, stops,
    get indexed() { return indexed; }};
}
