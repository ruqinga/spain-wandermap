// Capture review screenshots of the map and Bus pages.
// Usage: node tests/screens.mjs [prefix]  (server at MAP_URL, default http://localhost:8765/)
// Set CHROMIUM_BIN to use an installed Chromium or Edge. Output: test-results/<prefix>-*.png
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const base = process.env.MAP_URL || 'http://localhost:8765/';
const prefix = process.argv[2] || 'screen';
const out = process.env.SCREENSHOTS || 'test-results';
await mkdir(out, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const settle = page => page.waitForFunction(() => {
  const map = window.testMap;
  return map && (map.loaded() && map.areTilesLoaded() && !map.isMoving());
}, null, {timeout: 60_000});
try {
  for (const [name, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
    const context = await browser.newContext({viewport: {width, height},
      geolocation: {longitude: -0.484, latitude: 38.346, accuracy: 12}, permissions: ['geolocation']});
    await context.route(new URL('favicon.ico', base).href, route => route.fulfill({status: 204}));
    await context.route('https://wandermap-bus.2207997703.workers.dev/api/arrivals/*', route =>
      route.fulfill({json: {arrivals: [], checkedAt: '2026-11-30T13:00:00Z'},
        headers: {'Access-Control-Allow-Origin': '*'}}));
    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(window, 'maplibregl', {
        configurable: true,
        set(library) {
          this._maplibre = library;
          const Map = library.Map;
          library.Map = class extends Map {
            constructor(options) {
              super(options);
              window.testMap = this;
            }
          };
        },
        get() { return this._maplibre; }
      });
    });
    const screenshot = state => page.screenshot({path: `${out}/${prefix}-${name}-${state}.png`});
    await page.clock.setFixedTime(new Date('2026-11-30T13:00:00Z'));
    await page.goto(base, {waitUntil: 'load'});
    await settle(page);
    await page.locator('#mapArea option[value=province]').waitFor({state: 'attached'});
    await page.evaluate(() => document.fonts.ready);
    await screenshot('map');
    const toggle = page.locator('#mapPanel > summary');
    await toggle.click();
    await screenshot('map-collapsed');
    await toggle.click();
    await page.locator('#mapArea').selectOption('province');
    await settle(page);
    await screenshot('province');
    await page.locator('#mapArea').selectOption('alicante');
    await settle(page);
    await page.click('#busButton');
    await page.locator('#busResults .bus-row').first().waitFor();
    await screenshot('bus');
    await page.locator('#busModes [data-mode=stops]').click();
    await page.locator('#busSearch').fill('Av. Hospital, s.n');
    const hospital = page.locator('#busResults .bus-row').filter({hasText: /Av. Hospital, s.n - Av. Alicante/});
    await hospital.waitFor();
    await screenshot('stops');
    await hospital.click();
    await page.locator('.bus-trip-group').first().waitFor();
    await screenshot('stop');
    await page.getByText(/在地图上显示站点|Ver la parada en el mapa/).click();
    await page.locator('.bus-stop-pin').waitFor();
    await settle(page);
    await screenshot('stopmap');
    await context.close();
  }
} finally {
  await browser.close();
}
