const madrid = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

export function nextDepartures(timetable, id, {line, head, now = new Date(), limit = 5} = {}) {
  const parts = Object.fromEntries(madrid.formatToParts(now).map(p => [p.type, Number(p.value)]));
  const base = Date.UTC(parts.year, parts.month - 1, parts.day);
  const nowSeconds = parts.hour * 3600 + parts.minute * 60 + parts.second;
  const key = offset => new Date(base + offset * 86400000).toISOString().slice(0, 10).replaceAll('-', '');
  const results = [];
  const seen = new Set();
  for (const [number, direction, service, times] of timetable.stops[id] || []) {
    if (line && number !== line || head && direction !== head) continue;
    for (const offset of [-1, 0, 1]) {
      const date = key(offset);
      if (!timetable.services[service]?.includes(date)) continue;
      for (const time of times) {
        const seconds = offset * 86400 + time - nowSeconds;
        if (seconds < 0) continue;
        const identity = JSON.stringify([number, direction, seconds]);
        if (seen.has(identity)) continue;
        seen.add(identity);
        const clock = Math.floor(time % 86400 / 3600).toString().padStart(2, '0') +
          ':' + Math.floor(time % 3600 / 60).toString().padStart(2, '0');
        results.push({number, direction, seconds, clock,
          tomorrow: offset + Math.floor(time / 86400) > 0});
      }
    }
  }
  return results.sort((a, b) => a.seconds - b.seconds).slice(0, limit);
}

const requests = new Map();
export function loadTimetable(id, areaFile) {
  const file = areaFile ? './cities/province/' + areaFile :
    './cities/alicante-' + (id.startsWith('gva:') ? 'metro' : 'bus') + '-times.json.gz';
  if (!requests.has(file)) {
    const request = fetch(new URL(file, import.meta.url))
      .then(response => {
        if (!response.ok || !response.body) throw new Error('GTFS schedule data unavailable');
        return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
      }).catch(error => { requests.delete(file); throw error; });
    requests.set(file, request);
  }
  return requests.get(file);
}
