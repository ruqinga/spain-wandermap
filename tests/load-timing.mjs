// Record when each request starts and finishes during the first map load (cold cache).
// Usage: node tests/load-timing.mjs [url]   Set CHROMIUM_BIN to an installed Chromium or Edge.
import {chromium} from 'playwright';

const url = process.argv[2] || 'http://localhost:8765/';
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const context = await browser.newContext({viewport: {width: 1280, height: 800}, serviceWorkers: 'block'});
const page = await context.newPage();
const t0 = Date.now();
const rows = [];
page.on('requestfinished', async request => {
  const size = (await request.sizes().catch(() => ({}))).responseBodySize || 0;
  const timing = request.timing();
  rows.push([Math.round(timing.startTime - t0), Math.round(timing.responseEnd), size, request.url()]);
});
await page.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => { window.domReadyAt = performance.now(); });
  const id = setInterval(() => {
    if (window.maplibregl && !window.patched) {
      window.patched = true;
      const Map = maplibregl.Map;
      maplibregl.Map = class extends Map {
        constructor(o) { window.mapCreatedAt = performance.now(); super(o);
          this.once('load', () => { window.mapLoadAt = performance.now(); });
          this.once('idle', () => { window.mapIdleAt = performance.now(); }); }
      };
    }
  }, 5);
  setTimeout(() => clearInterval(id), 20000);
});
await page.goto(url, {waitUntil: 'load'});
await page.waitForFunction(() => window.mapIdleAt, null, {timeout: 90_000});
const marks = await page.evaluate(() => ({dom: window.domReadyAt, mapCreated: window.mapCreatedAt,
  mapLoad: window.mapLoadAt, mapIdle: window.mapIdleAt}));
console.log('milestones (ms):', Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, Math.round(v)])));
rows.sort((a, b) => a[0] - b[0]);
let total = 0;
for (const [start, duration, size, u] of rows) {
  total += size;
  console.log(String(start).padStart(6), String(duration).padStart(6), String(Math.round(size / 1024)).padStart(5) + 'K', u.slice(0, 110));
}
console.log('requests', rows.length, 'bytes', Math.round(total / 1024) + 'K');
await browser.close();
