// Collect public events for the calendar from Alicante Turismo's agenda.
// The agenda page embeds one schema.org Event per occurrence; this groups them by event page.
// Usage: node scripts/build-events.mjs [saved-agenda.html]
// On a failed or empty fetch it keeps the existing file and exits with an error.
// Chinese titles and descriptions carry over from the previous file while the Spanish title is unchanged;
// new events are translated when ANTHROPIC_API_KEY is set, and otherwise show in Spanish until then.
import {readFile, writeFile} from 'node:fs/promises';
import {translateEvents} from './translate-events.mjs';

const agenda = 'https://alicanteturismo.com/agenda/';
const output = new URL('../cities/alicante-events.json', import.meta.url);
const longEvent = 7; // days; longer events (exhibitions, seasons) are listed apart from dated ones

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”'};
const decode = value => String(value || '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code))
  .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&([a-z]+);/gi, (match, name) => entities[name.toLowerCase()] ?? match);
const clean = value => decode(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const day = value => value.slice(0, 10);
const time = value => /T(\d\d:\d\d)/.exec(value)?.[1];
const addDays = (date, days) => new Date(Date.parse(date + 'T12:00:00Z') + days * 864e5).toISOString().slice(0, 10);
const span = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;
const titleCase = value => value === value.toLocaleUpperCase('es') && /\p{Lu}{4}/u.test(value)
  ? value.toLocaleLowerCase('es').replace(/(^|[\s«“"'(¡¿])(\p{L})/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase('es'))
  : value;

async function page() {
  if (process.argv[2]) return readFile(process.argv[2], 'utf8');
  const response = await fetch(agenda, {headers: {'user-agent': 'Mozilla/5.0 (compatible; WanderMap calendar)', 'accept-language': 'es'}});
  if (!response.ok) throw new Error(`${agenda} answered ${response.status}`);
  return response.text();
}

function occurrences(html) {
  const found = [];
  for (const [, body] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let data;
    try { data = JSON.parse(body); } catch { continue; }
    for (const item of [data].flat().flatMap(entry => entry?.['@graph'] || [entry])) {
      if (item?.['@type'] === 'Event' && item.startDate && item.url) found.push(item);
    }
  }
  return found;
}

// Merge overlapping or touching date ranges.
function merge(ranges) {
  const sorted = ranges.sort((a, b) => a[0].localeCompare(b[0]));
  const merged = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last && start <= addDays(last[1], 1)) { if (end > last[1]) last[1] = end; }
    else merged.push([start, end]);
  }
  return merged;
}

const html = await page();
const events = new Map();
for (const item of occurrences(html)) {
  const url = item.url.split('?')[0];
  const start = day(item.startDate);
  const end = day(item.endDate || item.startDate) < start ? start : day(item.endDate || item.startDate);
  const event = events.get(url) || {
    title: titleCase(clean(item.name)),
    url,
    place: clean(item.location?.name || item.location?.address || ''),
    image: item.image || undefined,
    summary: clean(item.description).slice(0, 220),
    text: clean(item.description).slice(0, 1500),
    ranges: [],
    times: new Set()
  };
  event.ranges.push([start, end]);
  const at = time(item.startDate);
  if (at && at !== '00:00' && span(start, end) <= 1) event.times.add(at);
  events.set(url, event);
}
if (!events.size) throw new Error('No events found in the agenda; the page layout may have changed.');

const previous = new Map();
try {
  for (const event of JSON.parse(await readFile(output, 'utf8')).events) {
    if (event.zh) previous.set(event.url, event.zh);
  }
} catch {}
const list = [...events.values()].map(({times, ranges, text, ...event}) => {
  const merged = merge(ranges);
  // Judge by the whole run: a museum open six days a week for months is long-running too.
  return {...event, ranges: merged, long: span(merged[0][0], merged.at(-1)[1]) > longEvent || undefined,
    time: times.size === 1 ? [...times][0] : undefined};
}).sort((a, b) => a.ranges[0][0].localeCompare(b.ranges[0][0]) || a.title.localeCompare(b.title, 'es'));

for (const event of list) {
  const zh = previous.get(event.url);
  if (zh?.from === event.title) event.zh = zh;
}
const missing = list.filter(event => !event.zh);
if (missing.length && process.env.ANTHROPIC_API_KEY) {
  const translated = await translateEvents(missing.map(event =>
    ({id: event.url, title: event.title, place: event.place, text: events.get(event.url).text})));
  for (const event of missing) {
    const zh = translated.get(event.url);
    if (zh) event.zh = {title: zh.title, summary: zh.summary, from: event.title};
  }
}

// One event per line keeps daily diffs readable; "updated" sits alone so the refresh job can ignore it.
await writeFile(output, `{"source":${JSON.stringify(agenda)},\n"updated":${JSON.stringify(new Date().toISOString())},\n` +
  `"events":[\n${list.map(event => JSON.stringify(event)).join(',\n')}\n]}\n`);
console.log(`${list.length} events (${list.filter(event => !event.zh).length} without Chinese), ` +
  `${list.filter(event => event.long).length} long-running, ` +
  `${list[0].ranges[0][0]} to ${list.map(event => event.ranges.at(-1)[1]).sort().at(-1)}`);
