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
  return !map || (map.loaded() && map.areTilesLoaded() && !map.isMoving());
}, null, {timeout: 60_000}).catch(() => {});
try {
  for (const [name, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]]) {
    const context = await browser.newContext({viewport: {width, height},
      geolocation: {longitude: -0.484, latitude: 38.346, accuracy: 12}, permissions: ['geolocation']});
    const page = await context.newPage();
    page.on('pageerror', error => console.log('pageerror', name, error.message));
    page.on('console', message => { if (message.type() === 'error') console.log('console', name, message.text()); });
    await page.goto(base, {waitUntil: 'load'});
    await page.waitForTimeout(4000);
    await settle(page);
    await page.screenshot({path: `${out}/${prefix}-${name}-map.png`});
    await page.click('#busButton');
    await page.waitForTimeout(2500);
    await page.screenshot({path: `${out}/${prefix}-${name}-bus.png`});
    const stops = page.locator('#busModes [data-mode=stops]');
    if (await stops.count()) {
      await stops.click();
      await page.waitForTimeout(1500);
      await page.screenshot({path: `${out}/${prefix}-${name}-stops.png`});
      await page.locator('#busResults .bus-row').first().click().catch(() => {});
      await page.waitForTimeout(2000);
      await page.screenshot({path: `${out}/${prefix}-${name}-stop.png`});
      const onMap = page.getByText(/在地图上显示站点|Ver la parada en el mapa/).first();
      if (await onMap.count()) {
        await onMap.click();
        await page.waitForTimeout(2500);
        await page.screenshot({path: `${out}/${prefix}-${name}-stopmap.png`});
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
