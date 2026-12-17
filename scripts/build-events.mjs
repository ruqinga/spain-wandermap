// Collect public events for the calendar from three agendas and merge them into cities/alicante-events.json.
//   - Alicante Turismo: schema.org Event data on its agenda page (city, tourist picks)
//   - agendacultural.org: the province's cultural agenda, RSS (theatres, university, towns across the province)
//   - alicante.es: the city council's agenda, RSS
// Usage: node scripts/build-events.mjs
// A source that fails is skipped; the run stops only when every source fails, so the old file stays.
// Chinese text (zh) carries over while the Spanish title is unchanged. Events still missing it are written,
// with their full Spanish text, to .cache/events-pending.json; see docs/weekly-events.md for filling them in.
import {mkdir, readFile, writeFile} from 'node:fs/promises';

const output = new URL('../cities/alicante-events.json', import.meta.url);
const pending = new URL('../.cache/events-pending.json', import.meta.url);
const longEvent = 7; // days; longer events (exhibitions, seasons) are listed apart from dated ones
const horizon = 120; // days ahead; further dates are dropped so year-long listings don't fill the calendar
const agent = {'user-agent': 'Mozilla/5.0 (compatible; WanderMap calendar)', 'accept-language': 'es'};

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”'};
const decode = value => String(value || '')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(+code))
  .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&([a-z]+);/gi, (match, name) => entities[name.toLowerCase()] ?? match);
const clean = value => decode(decode(value)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const addDays = (date, days) => new Date(Date.parse(date + 'T12:00:00Z') + days * 864e5).toISOString().slice(0, 10);
const span = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;
const today = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'}).format(new Date());
const titleCase = value => value === value.toLocaleUpperCase('es') && /\p{Lu}{4}/u.test(value)
  ? value.toLocaleLowerCase('es').replace(/(^|[\s«“"'(¡¿])(\p{L})/gu, (_, prefix, letter) => prefix + letter.toLocaleUpperCase('es'))
  : value;
// Titles compared without accents, case or punctuation, to spot the same event in two agendas.
const sameTitle = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();
// The words that name an event, leaving out the ones every listing shares.
const common = new Set(('exposicion exposiciones museo alicante alacant concierto conciertos navidad nadal cultura cultural ' +
  'programa programacion edicion centro teatro principal cigarreras maca marq mubag sala espacio para desde hasta ' +
  'sobre entre visita visitas guiada guiadas temporal permanente grandes del los las una que con gran seneca ' +
  'carrera belenes ruta feria mercado mercadillo taller talleres charla charlas festival zona ' +
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre').split(' '));
const words = title => new Set(sameTitle(title).split(' ').filter(word => word.length >= 4 && !/^\d+$/.test(word) && !common.has(word)));
const overlaps = (a, b) => a.some(([start, end]) => b.some(([from, to]) => start <= to && from <= end));
// Two listings are the same event when most of their naming words are shared and their dates meet.
// Requiring most words, not just some, keeps a season ("Cultura en Barrios") apart from its single shows.
function duplicate(event, other) {
  const a = words(event.title);
  const b = words(other.title);
  const shared = [...a].filter(word => b.has(word)).length;
  return shared > 0 && shared / new Set([...a, ...b]).size >= 0.6 && overlaps(event.ranges, other.ranges);
}
// Listings for staff, students or institutions rather than visitors.
const notForVisitors = /\bcursos?\b|asesor[ií]a|orientaci[oó]n acad|feria de orientaci|personal de la universidad|facilitador|t[eé]cnicas de mediaci|aula de conversa|unidiversidad|cuidadoras|jornada .*contrataci|university day|estimulaci[oó]n cognitiva|talleres culturales|laboratorio de lectura|historias de vida|seminario de|\bhrx\b|j[oó]venes al principal|feria (de )?universidades|feria de formaci[oó]n y empleo|jornadas de educaci[oó]n y ocupaci/i;
const notForVisitorsPlace = /penitenciari/i;
// Descriptions that say who the listing is for: university teaching staff, school groups.
const notForVisitorsText = /dirigido al PDI|para centros educativos/i;

async function get(url) {
  const response = await fetch(url, {headers: agent});
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response.text();
}
const items = xml => [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => item);
const tag = (item, name) => decode(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(item)?.[1] || '');

// Each source returns events as {title, url, place, town, image, text, time, ranges: [[start, end]]}.
const sources = {
  async turismo() {
    const html = await get('https://alicanteturismo.com/agenda/');
    const byUrl = new Map();
    for (const [, body] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      let data;
      try { data = JSON.parse(body); } catch { continue; }
      for (const item of [data].flat().flatMap(entry => entry?.['@graph'] || [entry])) {
        if (item?.['@type'] !== 'Event' || !item.startDate || !item.url) continue;
        const url = item.url.split('?')[0];
        const start = item.startDate.slice(0, 10);
        const end = (item.endDate || item.startDate).slice(0, 10);
        const event = byUrl.get(url) || {title: clean(item.name), url, town: 'Alicante',
          place: clean(item.location?.name || item.location?.address || ''), image: item.image || undefined,
          text: clean(item.description).slice(0, 1500), ranges: [], times: new Set()};
        event.ranges.push([start, end < start ? start : end]);
        const at = /T(\d\d:\d\d)/.exec(item.startDate)?.[1];
        if (at && at !== '00:00' && end <= start) event.times.add(at);
        byUrl.set(url, event);
      }
    }
    return [...byUrl.values()].map(({times, ...event}) => ({...event, time: times.size === 1 ? [...times][0] : undefined}));
  },

  async agendacultural() {
    const xml = await get('https://www.agendacultural.org/es/rss/eventos.rss');
    return items(xml).map(item => {
      const title = tag(item, 'title');
      const path = /href="([^"]+)"/.exec(title)?.[1];
      const body = decode(tag(item, 'description'));
      const single = /date-display-single[^>]*content="(\d{4}-\d\d-\d\d)/.exec(body)?.[1];
      const start = /date-display-start[^>]*content="(\d{4}-\d\d-\d\d)/.exec(body)?.[1] || single;
      const end = /date-display-end[^>]*content="(\d{4}-\d\d-\d\d)/.exec(body)?.[1] || start;
      const place = clean(/Lugar de realizaci[oó]n:([^\n<]*)/.exec(body)?.[1] || '');
      // "Teatro Principal de Alicante (Alicante)", "Casa de Cultura. Villena-Alicante"
      // Only a short proper name counts as a town; "(ADDA - Auditorio…)" or "(Consulta la dirección…)" do not.
      const bracket = /\(([^()]+)\)\s*$/.exec(place)?.[1]?.trim();
      // A bracketed "(Alicante)" names the province, so "…. San Vicente del Raspeig (Alicante)" is in San Vicente.
      const bare = place.replace(/(\s*\([^()]*\))+\s*$/, '');
      const town = (bracket && bracket !== 'Alicante' && /^\p{Lu}[\p{L}' ]{1,24}$/u.test(bracket) && !/^(Consulta|Varias|Ver)\b/.test(bracket) ? bracket : null) ||
        /([\p{L}' ]+)-Alicante$/u.exec(place)?.[1] || /\.\s*(\p{Lu}[\p{L}' ]{2,24})$/u.exec(bare)?.[1]?.replace(/^Ver\b.*/, '') || 'Alicante';
      return {title: clean(title), url: path ? 'https://www.agendacultural.org' + path : tag(item, 'link'),
        // "Calle Varias localizaciones…" and "Calle Consulta la dirección…" are placeholders, not places.
        place: /varias localizaciones|consulta la direcci/i.test(place) ? '' : bare, town: town.trim(),
        image: /<img[^>]*src="([^"]+)"/.exec(body)?.[1], text: clean(/<p>([\s\S]*?)<\/p>/.exec(body)?.[1] || body).slice(0, 1500),
        time: /Hora:\s*(\d\d:\d\d)/.exec(body)?.[1], ranges: start ? [[start, end]] : []};
    });
  },

  async ayuntamiento() {
    const xml = await get('https://www.alicante.es/agenda.xml');
    const months = {ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12};
    const date = value => {
      const [, d, m, y] = /(\d{1,2}) (\p{L}{3})\p{L}* (\d{4})/u.exec(value || '') || [];
      return d && months[m.toLowerCase()] ? `${y}-${String(months[m.toLowerCase()]).padStart(2, '0')}-${d.padStart(2, '0')}` : null;
    };
    const field = (body, name) => clean(new RegExp(`field-name-${name}[\\s\\S]*?<div class="field-items">([\\s\\S]*?)</div></div>`).exec(body)?.[1] || '');
    return items(xml).map(item => {
      const body = decode(tag(item, 'description'));
      const [from, to] = field(body, 'field-agenda-fecha').split(/\bhasta\b/).map(date);
      return {title: clean(tag(item, 'title')), url: tag(item, 'link').trim(), place: '', town: 'Alicante',
        image: /<img[^>]*src="([^"]+)"/.exec(body)?.[1], text: field(body, 'field-agenda-descripcion').slice(0, 1500),
        time: /(\d\d:\d\d)/.exec(field(body, 'field-agenda-hora-inicio'))?.[1], ranges: from ? [[from, to || from]] : []};
    });
  }
};

// Merge overlapping or touching date ranges.
function merge(ranges) {
  const merged = [];
  for (const [start, end] of ranges.sort((a, b) => a[0].localeCompare(b[0]))) {
    const last = merged.at(-1);
    if (last && start <= addDays(last[1], 1)) { if (end > last[1]) last[1] = end; }
    else merged.push([start, end]);
  }
  return merged;
}

const found = [];
let working = 0;
for (const [name, read] of Object.entries(sources)) {
  try {
    const events = await read();
    console.log(`${name}: ${events.length} events`);
    found.push(...events.map(event => ({...event, source: name})));
    working++;
  } catch (error) {
    console.warn(`${name} skipped: ${error.message}`);
  }
}
if (!working) throw new Error('Every source failed; keeping the existing events file.');

// Keep what is on or after today and within the horizon; the first source to list an event wins.
const last = addDays(today, horizon);
const seen = new Map();
for (const event of found) {
  const ranges = merge(event.ranges.filter(([, end]) => end >= today)
    .map(([start, end]) => [start < today ? today : start, end > last ? last : end]).filter(([start, end]) => start <= end));
  if (!ranges.length || !event.title) continue;
  if (notForVisitors.test(event.title) || notForVisitorsPlace.test(event.place || '') || notForVisitorsText.test(event.text || '')) continue;
  const key = sameTitle(event.title);
  const twin = seen.get(key) || [...seen.values()].find(other => duplicate({...event, ranges}, other));
  if (twin) { if (process.env.DEBUG) console.log(`same: ${event.title} = ${twin.title}`); continue; }
  seen.set(key, {...event, title: titleCase(event.title), image: event.image || undefined, place: event.place || undefined,
    time: event.time || undefined, ranges, long: span(ranges[0][0], ranges.at(-1)[1]) > longEvent || undefined});
}

const previous = new Map();
try {
  for (const event of JSON.parse(await readFile(output, 'utf8')).events) if (event.zh) previous.set(event.url, event.zh);
} catch {}
const list = [...seen.values()].sort((a, b) => a.ranges[0][0].localeCompare(b.ranges[0][0]) || a.title.localeCompare(b.title, 'es'));
for (const event of list) {
  const zh = previous.get(event.url);
  if (zh?.from === event.title) event.zh = zh;
}

const missing = list.filter(event => !event.zh).map(({url, title, place, town, text}) => ({url, title, place, town, text}));
await mkdir(new URL('.', pending), {recursive: true});
await writeFile(pending, JSON.stringify(missing, null, 1) + '\n');

// One event per line keeps diffs readable; "updated" sits alone on its line.
await writeFile(output, `{"sources":${JSON.stringify(Object.keys(sources))},\n"updated":${JSON.stringify(new Date().toISOString())},\n` +
  `"events":[\n${list.map(({text, ...event}) => JSON.stringify(event)).join(',\n')}\n]}\n`);
console.log(`${list.length} events, ${list.filter(event => event.town === 'Alicante').length} in Alicante city, ` +
  `${list.filter(event => event.long).length} long-running, ${missing.length} without Chinese (see .cache/events-pending.json)`);
