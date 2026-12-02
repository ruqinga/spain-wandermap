export function watchLiveArrivals({stop, container, page, text, labelDirection, compact = false, fallback}) {
  const base = document.querySelector('meta[name="bus-live-api"]').content.trim();
  const output = document.createElement('p');
  if (!compact) output.setAttribute('role', 'status');
  container.append(output);
  let timer;
  let busy = false;
  const controller = new AbortController();
  function show(message) {
    if (controller.signal.aborted) return;
    output.textContent = message;
    container.replaceChildren(output);
  }
  const otherwise = async key => {
    try { show(fallback ? await fallback() : text(key)); }
    catch { show(text(key)); }
  };
  const clock = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit'
  });
  const render = async () => {
    if (busy || page.hidden || document.hidden || controller.signal.aborted) return;
    busy = true;
    try {
      if (!base || !stop) return await otherwise('busLiveUnmapped');
      const response = await fetch(base.replace(/\/$/, '') + '/api/arrivals/' + stop, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
      });
      if (!response.ok) throw new Error('Live arrivals unavailable');
      const value = await response.json();
      if (!Array.isArray(value.arrivals) || !Number.isFinite(Date.parse(value.checkedAt))) throw new Error('Invalid arrivals');
      if (controller.signal.aborted) return;
      const arrivals = value.arrivals.filter(item => typeof item.line === 'string' &&
        typeof item.destination === 'string' && Number.isFinite(item.seconds) && item.seconds >= 0);
      if (!arrivals.length) return await otherwise('busNoPredictions');
      const list = document.createElement('ul');
      list.className = 'bus-next';
      const age = Math.max(0, (Date.now() - Date.parse(value.checkedAt)) / 1000);
      if (age > 90) throw new Error('Expired arrivals');
      const displayed = new Set();
      for (const item of arrivals.sort((a, b) => a.seconds - b.seconds)) {
        if (item.seconds + 30 < age) continue;
        const key = JSON.stringify([item.line, item.destination]);
        if (displayed.has(key)) continue;
        displayed.add(key);
        const row = document.createElement('li');
        const destination = labelDirection(item.line, item.destination);
        const eta = document.createElement('strong');
        const seconds = Math.max(0, Math.ceil(item.seconds - age));
        eta.textContent = seconds < 60 ? text('busLiveSeconds').replace('{sec}', seconds) :
          text('busMinutes').replace('{min}', Math.ceil(seconds / 60));
        eta.textContent += ' · ' + clock.format(new Date(Date.parse(value.checkedAt) + item.seconds * 1000));
        if (compact) {
          show(item.line + ' ' + destination + ' · ' + text('busLiveShort') + ' ' + eta.textContent);
          return;
        }
        const label = document.createElement('span');
        label.className = 'bus-live-direction';
        const badge = document.createElement('strong');
        badge.className = 'bus-line-chip';
        badge.textContent = item.line;
        label.append(badge, destination);
        row.append(label, eta);
        list.append(row);
      }
      if (!list.children.length) return await otherwise('busNoPredictions');
      const stamp = document.createElement('small');
      stamp.textContent = text('busLiveUpdated') + ' ' + new Intl.DateTimeFormat(document.documentElement.lang,
        {timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit'}).format(new Date(value.checkedAt));
      container.replaceChildren(list, stamp);
    } catch {
      if (!controller.signal.aborted) await otherwise('busLiveError');
    } finally {
      busy = false;
    }
  };
  if ((!base || !stop) && !fallback) {
    output.textContent = text(!base ? 'busLiveNotConnected' : 'busLiveUnmapped');
    return () => {};
  }
  output.textContent = text('busLiveLoading');
  render();
  timer = setInterval(render, 30000);
  document.addEventListener('visibilitychange', render, {signal: controller.signal});
  return () => {
    clearInterval(timer);
    controller.abort();
  };
}
