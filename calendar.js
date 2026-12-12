// The "More" tab's calendar: public holidays, city festivals and Alicante Turismo events by day.
import {swipePager} from './gestures.js?v=load-5';

// An icon per kind of event, guessed from the Spanish title and venue. Order matters: a Christmas run is a run.
const kinds = [
  ['run', /marat[oó]n|carrera|san silvestre/i],
  ['music', /concierto|m[uú]sica|dj set|orquesta|coral\b/i],
  ['food', /degustaci[oó]n|vinos?\b|tapas?\b|gastron|turr[oó]n|chocolate|taberner/i],
  ['market', /mercad|mercat|feria|fira\b/i],
  ['christmas', /navidad|bel[eé]n|nicol[aá]s|reyes|nadal|patinaje/i],
  ['stars', /astro|stargazing|estrellas/i],
  ['tour', /visita|ruta\b|yacimiento|refugio|torre/i],
  ['art', /exposici[oó]n|museo|maca\b|marq\b|mubag|arte\b|fotogr/i]
];
const kindOf = event => kinds.find(([, pattern]) => pattern.test(event.title + ' ' + event.place))?.[0] || 'event';
const zone = 'Europe/Madrid';
const iso = date => date.toISOString().slice(0, 10);
const utc = value => new Date(value + 'T12:00:00Z');
const addDays = (value, days) => iso(new Date(utc(value).getTime() + days * 864e5));
export const todayInSpain = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(now);

export function setupCalendar({text}) {
  const root = document.querySelector('#calendar');
  const sources = document.querySelector('#calendarSources');
  let data;
  let loading;
  let failed = false;
  // Chosen on first render, so a page left open overnight still starts at the right day.
  let selected;
  let month;

  const locale = () => document.documentElement.lang === 'es' ? 'es' : 'zh-CN';
  const name = item => item[document.documentElement.lang === 'es' ? 'es' : 'zh'];
  const format = (value, options) => new Intl.DateTimeFormat(locale(), {timeZone: 'UTC', ...options}).format(utc(value));
  // In Chinese, show the translated title and description and link to the Spanish page; else the original.
  const chinese = event => document.documentElement.lang !== 'es' ? event.zh : null;
  const eventTitle = event => chinese(event)?.title || event.title;
  const covers = (event, day) => event.ranges.some(([start, end]) => start <= day && day <= end);

  function load() {
    loading ||= Promise.all(['./cities/alicante-holidays.json', './cities/alicante-events.json'].map(async path => {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path + ' ' + response.status);
      return response.json();
    })).then(([holidays, events]) => { data = {holidays, events}; failed = false; },
      error => { console.warn(error); failed = true; loading = null; })
      .finally(render);
    return loading;
  }

  function dayInfo(day) {
    const [, m, d] = day.split('-').map(Number);
    return {
      holidays: data.holidays.holidays.filter(item => item.date === day),
      festivals: data.holidays.festivals.filter(item => item.month === m && item.from <= d && d <= item.to),
      events: data.events.events.filter(event => !event.long && covers(event, day)),
      ongoing: data.events.events.filter(event => event.long && covers(event, day))
    };
  }

  const element = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.append(content);
    return node;
  };
  const button = (label, handler, className = '') => {
    const node = element('button', className, label);
    node.type = 'button';
    node.onclick = handler;
    return node;
  };
  const link = (label, href) => {
    const node = element('a', '', label);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    return node;
  };

  // The new month slides in from the side it came from, and the day list cross-fades when the day changes.
  let entering = '';
  let dayChanged = false;
  function moveMonth(step) {
    const [year, m] = month.split('-').map(Number);
    const next = new Date(Date.UTC(year, m - 1 + step, 1));
    month = iso(next).slice(0, 7);
    entering = step > 0 ? 'enter-next' : 'enter-prev';
    render();
  }

  function choose(day) {
    if (day.slice(0, 7) !== month) entering = day.slice(0, 7) > month ? 'enter-next' : 'enter-prev';
    dayChanged = day !== selected;
    selected = day;
    month = day.slice(0, 7);
    render();
    root.querySelector(`[data-day="${day}"]`)?.focus({preventScroll: true});
  }

  const symbol = (name, className = 'cal-icon') => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', className + ' kind-' + name);
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#icon-kind-' + name);
    svg.append(use);
    return svg;
  };

  function grid() {
    const table = element('div', 'cal-grid' + (entering ? ' ' + entering : ''));
    entering = '';
    table.setAttribute('role', 'grid');
    table.setAttribute('aria-label', format(month + '-01', {year: 'numeric', month: 'long'}));
    const monday = utc('2024-01-01');
    for (let i = 0; i < 7; i++) {
      const head = element('span', 'cal-weekday', new Intl.DateTimeFormat(locale(), {weekday: 'narrow', timeZone: 'UTC'})
        .format(new Date(monday.getTime() + i * 864e5)));
      head.setAttribute('aria-hidden', 'true');
      table.append(head);
    }
    const first = month + '-01';
    const offset = (utc(first).getUTCDay() + 6) % 7;
    for (let i = 0; i < offset; i++) table.append(element('span', 'cal-blank'));
    const today = todayInSpain();
    for (let day = first; day.startsWith(month); day = addDays(day, 1)) {
      const info = dayInfo(day);
      const cell = button('', () => choose(day), 'cal-day');
      cell.dataset.day = day;
      cell.append(element('span', 'cal-number', String(Number(day.slice(8)))));
      const marks = element('span', 'cal-marks');
      for (let i = 0; i < Math.min(3, info.events.length); i++) marks.append(element('i', 'cal-dot'));
      cell.append(marks);
      cell.classList.toggle('holiday', info.holidays.length > 0);
      cell.classList.toggle('festival', info.festivals.length > 0);
      cell.classList.toggle('weekend', [0, 6].includes(utc(day).getUTCDay()));
      if (day === today) cell.setAttribute('aria-current', 'date');
      cell.setAttribute('aria-pressed', String(day === selected));
      cell.tabIndex = day === selected || (!selected.startsWith(month) && day === first) ? 0 : -1;
      const label = [format(day, {month: 'long', day: 'numeric', weekday: 'long'}),
        ...info.holidays.map(name), ...info.festivals.map(name),
        info.events.length ? text('calEventsCount').replace('{n}', info.events.length) : ''].filter(Boolean);
      cell.setAttribute('aria-label', label.join(' · '));
      table.append(cell);
    }
    // Arrow keys move between days, as in a date picker.
    table.onkeydown = event => {
      const step = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[event.key];
      if (!step || !event.target.dataset.day) return;
      event.preventDefault();
      choose(addDays(event.target.dataset.day, step));
    };
    swipePager(table, step => moveMonth(step));
    return table;
  }

  function eventCard(event, day) {
    const card = element('article', 'cal-event');
    card.append(symbol(kindOf(event), 'cal-tile'));
    const body = element('div', 'cal-event-body');
    card.append(body);
    const zh = chinese(event);
    const title = element('h4');
    title.append(zh ? zh.title : link(event.title, event.url));
    body.append(title);
    const meta = [event.time, event.place, event.town && event.town !== 'Alicante' ? event.town : ''].filter(Boolean).join(' · ');
    if (meta) body.append(element('p', 'cal-meta', meta));
    const summary = zh?.summary || event.summary;
    if (summary) body.append(element('p', 'cal-summary', summary.length > 140 ? summary.slice(0, 140) + '…' : summary));
    if (zh) {
      const original = link(text('calOriginal'), event.url);
      original.className = 'cal-original';
      original.title = event.title;
      original.lang = 'es';
      body.append(original);
    }
    const last = event.ranges.at(-1)[1];
    if (last !== day) body.append(element('p', 'cal-meta', text('calUntil').replace('{date}', format(last, {month: 'long', day: 'numeric'}))));
    return card;
  }

  function dayPanel() {
    const panel = element('section', 'cal-day-panel' + (dayChanged ? ' changed' : ''));
    dayChanged = false;
    panel.setAttribute('aria-live', 'polite');
    panel.append(element('h3', '', format(selected, {month: 'long', day: 'numeric', weekday: 'long'})));
    const info = dayInfo(selected);
    for (const holiday of info.holidays) {
      const row = element('p', 'cal-holiday');
      row.append(symbol('holiday', 'cal-tile'), element('strong', '', name(holiday)), element('span', 'cal-tag ' + holiday.scope, text('calScope_' + holiday.scope)));
      panel.append(row);
    }
    if (info.holidays.length) panel.append(element('p', 'cal-hint', text('calHolidayHint')));
    for (const festival of info.festivals) {
      const row = element('p', 'cal-holiday');
      row.append(symbol('festival', 'cal-tile'), element('strong', '', name(festival)), element('span', 'cal-tag festival', text('calFestival')));
      panel.append(row);
    }
    for (const event of info.events) panel.append(eventCard(event, selected));
    if (info.ongoing.length) {
      const more = element('details', 'cal-ongoing');
      // Seasonal programmes (Christmas markets, exhibitions) run for weeks: show them when the day has nothing else.
      more.open = !info.events.length;
      more.append(element('summary', '', text('calOngoing').replace('{n}', info.ongoing.length)));
      for (const event of info.ongoing) more.append(eventCard(event, selected));
      panel.append(more);
    }
    // Dated events are published a few weeks ahead; past the last one, the calendar only knows holidays.
    const lastListed = data.events.events.filter(event => !event.long).map(event => event.ranges.at(-1)[1]).sort().at(-1);
    if (!info.events.length) {
      const upcoming = data.events.events.filter(event => !event.long && event.ranges.some(([start]) => start > selected))
        .sort((a, b) => a.ranges.find(([start]) => start > selected)[0].localeCompare(b.ranges.find(([start]) => start > selected)[0])).slice(0, 4);
      panel.append(element('p', 'cal-hint', text(info.holidays.length || info.festivals.length || info.ongoing.length ? 'calNoDated' : 'calNothing')));
      if (upcoming.length) {
        panel.append(element('h4', 'cal-subhead', text('calUpcoming')));
        for (const event of upcoming) {
          const start = event.ranges.find(([value]) => value > selected)[0];
          const row = button('', () => choose(start), 'cal-upcoming');
          row.append(symbol(kindOf(event), 'cal-tile small'), element('span', 'cal-upcoming-text', eventTitle(event)),
            element('time', '', format(start, {month: 'short', day: 'numeric'})));
          panel.append(row);
        }
      }
    }
    if (selected > (lastListed || selected)) panel.append(element('p', 'cal-hint', text('calBeyond')));
    if (data.holidays.pending.includes(selected.slice(0, 4)) && info.holidays.length) panel.append(element('p', 'cal-hint', text('calPending')));
    return panel;
  }

  function render() {
    selected ||= todayInSpain();
    month ||= selected.slice(0, 7);
    root.replaceChildren();
    const header = element('div', 'cal-header');
    const title = element('h2', 'cal-title', format(month + '-01', {year: 'numeric', month: 'long'}));
    const previous = button('‹', () => moveMonth(-1), 'cal-nav');
    previous.setAttribute('aria-label', text('calPrevious'));
    const next = button('›', () => moveMonth(1), 'cal-nav');
    next.setAttribute('aria-label', text('calNext'));
    // Month on the left, the controls together on the right, all one height.
    const controls = element('div', 'cal-controls');
    controls.append(button(text('calToday'), () => choose(todayInSpain()), 'cal-today'), previous, next);
    header.append(title, controls);
    root.append(header);
    if (!data) {
      root.append(element('p', 'cal-hint', text(failed ? 'calError' : 'calLoading')));
      if (failed) root.append(button(text('retry'), load));
      sources.hidden = true;
      return;
    }
    root.append(grid());
    const legend = element('p', 'cal-legend');
    legend.append(element('span', 'cal-key holiday', text('calLegendHoliday')), element('span', 'cal-key festival', text('calLegendFestival')),
      element('span', 'cal-key event', text('calLegendEvent')));
    root.append(legend, dayPanel());
    sources.hidden = false;
    document.querySelector('#calendarUpdated').textContent = text('calUpdated')
      .replace('{date}', new Intl.DateTimeFormat(locale(), {timeZone: zone, dateStyle: 'medium'}).format(new Date(data.events.updated)));
  }

  return {
    open() { if (data) render(); else load(); },
    refresh() { if (selected) render(); }
  };
}
