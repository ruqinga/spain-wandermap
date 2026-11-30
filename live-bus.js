// These stop associations were checked against the municipal stop title and operator code.
const cityStopIds = {
  '3102': '2018', '6100': '1892', '2503': '1638', '2507': '1652',
  '4025': '1906', '2508': '2347', '2574': '2346', '4903': '1490',
  'gva:5025230110': '1906'
};

export function watchLiveArrivals({id, code, line, container, page, text}) {
  const base = document.querySelector('meta[name="bus-live-api"]').content.trim();
  const stop = cityStopIds[id] || cityStopIds[code];
  const output = document.createElement('p');
  output.setAttribute('role', 'status');
  container.append(output);
  let timer;
  let busy = false;
  const controller = new AbortController();
  const normalize = value => value.toUpperCase().replace(/^0+(?=\d)/, '');
  const render = async () => {
    if (busy || page.hidden || document.hidden || controller.signal.aborted) return;
    busy = true;
    try {
      const response = await fetch(base.replace(/\/$/, '') + '/api/arrivals/' + stop, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
      });
      if (!response.ok) throw new Error('Live arrivals unavailable');
      const value = await response.json();
      if (!Array.isArray(value.arrivals) || !Number.isFinite(Date.parse(value.checkedAt))) throw new Error('Invalid arrivals');
      if (controller.signal.aborted) return;
      const arrivals = value.arrivals.filter(item => typeof item.line === 'string' &&
        typeof item.destination === 'string' && Number.isFinite(item.seconds) && item.seconds >= 0 &&
        (!line || normalize(line) === normalize(item.line)));
      if (!arrivals.length) { output.textContent = text('busLiveEmpty'); container.replaceChildren(output); return; }
      const list = document.createElement('ul');
      list.className = 'bus-next';
      const age = Math.max(0, (Date.now() - Date.parse(value.checkedAt)) / 1000);
      if (age > 90) throw new Error('Expired arrivals');
      for (const item of arrivals.slice(0, 5)) {
        if (item.seconds + 30 < age) continue;
        const row = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = item.line + ' · ' + item.destination;
        const eta = document.createElement('strong');
        const seconds = Math.max(0, Math.ceil(item.seconds - age));
        eta.textContent = seconds < 60 ? text('busLiveSeconds').replace('{sec}', seconds) :
          text('busMinutes').replace('{min}', Math.ceil(seconds / 60));
        row.append(label, eta);
        list.append(row);
      }
      if (!list.children.length) { output.textContent = text('busLiveEmpty'); container.replaceChildren(output); return; }
      const stamp = document.createElement('small');
      stamp.textContent = text('busLiveUpdated') + ' ' + new Intl.DateTimeFormat(document.documentElement.lang,
        {timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit'}).format(new Date(value.checkedAt));
      container.replaceChildren(list, stamp);
    } catch {
      if (!controller.signal.aborted) {
        output.textContent = text('busLiveError');
        container.replaceChildren(output);
      }
    } finally {
      busy = false;
    }
  };
  if (!base || !stop) {
    output.textContent = text(!base ? 'busLiveNotConnected' : 'busLiveUnmapped');
    return () => {};
  }
  output.textContent = text('busLoading');
  render();
  timer = setInterval(render, 30000);
  document.addEventListener('visibilitychange', render, {signal: controller.signal});
  return () => {
    clearInterval(timer);
    controller.abort();
  };
}
