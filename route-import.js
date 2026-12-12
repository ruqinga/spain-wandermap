// "Import from Google Maps" in the trip dialog: paste a shared route, check the stops it found, then
// replace the itinerary or add them to its end.
import {extractUrl, isShortLink, parseGoogleRoute, shortName} from './google-route.js';
import {metres} from './walking.js';

const compact = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '');
// Province of Alicante, for name searches: west, north, east, south.
const viewbox = '-1.1,38.96,0.25,37.83';
const limit = 12;

export function setupRouteImport({places, text, name, addPlace, stops, importStops}) {
  const root = document.querySelector('#googleImport');
  const input = root.querySelector('input');
  const read = root.querySelector('#readGoogleRoute');
  const status = root.querySelector('#googleImportStatus');
  const list = root.querySelector('#googleImportStops');
  const actions = root.querySelector('#googleImportActions');
  const api = document.querySelector('meta[name="bus-live-api"]')?.content;
  let found = [];
  let revision = 0;

  // A known place within 80 m of the stop, or with the same name.
  function known(stop) {
    if (stop.point) {
      const near = places.map(place => [place, metres(stop.point, place.slice(3, 5))]).sort((a, b) => a[1] - b[1])[0];
      if (near && near[1] < 80) return near[0];
    }
    const key = compact(shortName(stop.label));
    if (key.length < 4) return null;
    return places.find(place => [place[0], place[1]].some(title => compact(title) === key)) ||
      places.find(place => [place[0], place[1]].some(title => {
        const other = compact(title);
        return other.length >= 6 && (other.includes(key) || key.includes(other));
      })) || null;
  }

  async function geocode(label) {
    const query = new URLSearchParams({format: 'jsonv2', limit: '1', 'accept-language': 'es', countrycodes: 'es',
      viewbox, bounded: '1', q: label});
    const response = await fetch('https://nominatim.openstreetmap.org/search?' + query);
    if (!response.ok) throw new Error('Nominatim ' + response.status);
    const [hit] = await response.json();
    return hit ? {point: [Number(hit.lon), Number(hit.lat)], title: hit.name || shortName(hit.display_name)} : null;
  }

  async function expand(url) {
    if (!api) throw new Error('No expand service');
    const response = await fetch(api.replace(/\/$/, '') + '/api/expand?' + new URLSearchParams({url: url.href}));
    if (!response.ok) throw new Error('Expand ' + response.status);
    return new URL((await response.json()).url);
  }

  function show(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function renderFound() {
    list.replaceChildren(...found.map((stop, index) => {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = (index + 1) + '. ' + (stop.place ? name(stop.place) : shortName(stop.label) || stop.title || '?');
      const note = document.createElement('small');
      note.textContent = stop.place ? text('importExisting').replace('{name}', name(stop.place)) :
        stop.title ? text('importFound').replace('{name}', stop.title) :
        stop.point ? text('importNew') : text('importMissing');
      if (!stop.place && !stop.point) item.className = 'missing';
      item.append(title, note);
      return item;
    }));
    const usable = found.filter(stop => stop.place || stop.point).length;
    actions.hidden = !usable;
    for (const control of actions.querySelectorAll('button')) control.disabled = !usable;
  }

  read.onclick = async () => {
    const current = ++revision;
    found = [];
    renderFound();
    let url = extractUrl(input.value);
    if (!url) { show(text('importNotRoute')); return; }
    show(text('importReading'));
    read.disabled = true;
    try {
      if (isShortLink(url)) {
        try { url = await expand(url); } catch { show(text('importExpandFailed')); return; }
      }
      const route = parseGoogleRoute(url);
      if (!route?.length) { show(text('importNotRoute')); return; }
      // Nominatim asks for at most one request per second.
      let lastSearch = 0;
      for (const stop of route) {
        if (current !== revision) return;
        const place = known(stop);
        if (place) found.push({...stop, place});
        else if (stop.point) found.push(stop);
        else {
          await new Promise(resolve => setTimeout(resolve, Math.max(0, lastSearch + 1100 - Date.now())));
          lastSearch = Date.now();
          const hit = await geocode(stop.label).catch(() => null);
          const nearby = hit && known({...stop, point: hit.point});
          found.push(nearby ? {...stop, place: nearby} : hit ? {...stop, ...hit} : stop);
        }
        renderFound();
      }
      const usable = found.filter(stop => stop.place || stop.point).length;
      show(usable > limit ? text('importLimit').replace('{n}', limit) : '');
    } finally {
      if (current === revision) read.disabled = false;
    }
  };

  function confirm(replace) {
    const ids = [];
    for (const stop of found) {
      if (stop.place) ids.push(stop.place[7]);
      else if (stop.point) {
        const place = addPlace(stop.title || shortName(stop.label) || text('importNew'), stop.point);
        if (place) ids.push(place[7]);
      }
    }
    const room = replace ? limit : limit - stops().length;
    const added = [...new Set(ids)].slice(0, Math.max(0, room));
    importStops(added, replace);
    found = [];
    renderFound();
    input.value = '';
    show(text('importDone').replace('{n}', added.length));
  }
  root.querySelector('#googleImportReplace').onclick = () => confirm(true);
  root.querySelector('#googleImportAppend').onclick = () => confirm(false);
  input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); read.click(); } };

  return {refresh: renderFound};
}
