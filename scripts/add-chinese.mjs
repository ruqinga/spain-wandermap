// Add Chinese titles and descriptions to cities/alicante-events.json.
// Usage: node scripts/add-chinese.mjs <file.json>
// The file maps an event's url to {"title": "…", "summary": "…"}; see docs/weekly-events.md.
import {readFile, writeFile} from 'node:fs/promises';

const output = new URL('../cities/alicante-events.json', import.meta.url);
const additions = JSON.parse(await readFile(process.argv[2], 'utf8'));
const file = JSON.parse(await readFile(output, 'utf8'));
let added = 0;
for (const event of file.events) {
  const zh = additions[event.url];
  if (!zh?.title || !zh?.summary) continue;
  event.zh = {title: zh.title.trim(), summary: zh.summary.trim(), from: event.title};
  added++;
}
const unknown = Object.keys(additions).filter(url => !file.events.some(event => event.url === url));
await writeFile(output, `{"sources":${JSON.stringify(file.sources)},\n"updated":${JSON.stringify(file.updated)},\n` +
  `"events":[\n${file.events.map(event => JSON.stringify(event)).join(',\n')}\n]}\n`);
console.log(`Added Chinese to ${added} events; ${file.events.filter(event => !event.zh).length} still without.` +
  (unknown.length ? ` Not in the list: ${unknown.join(', ')}` : ''));
