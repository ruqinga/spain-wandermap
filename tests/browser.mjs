import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {city} from '../cities/alicante.js';

const base = process.env.MAP_URL || 'http://localhost:8765/';
const out = process.env.SCREENSHOTS || 'test-results';
const captureOnly = process.env.CAPTURE_ONLY;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const settle = page => page.waitForFunction(() => {
  const map = window.testMap;
  return map?.loaded() && map.areTilesLoaded() && !map.isMoving();
}, null, {timeout: 90_000});

await mkdir(out, {recursive: true});
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const context = await browser.newContext({viewport: {width, height},
      geolocation: {longitude: -0.484, latitude: 38.346, accuracy: 12}});
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    const track = (kind, message) => errors.push(kind + ': ' + message);
    page.on('pageerror', error => track('JavaScript', error.message));
    page.on('console', message => {
      if (message.type() === 'error') track('Console', message.text());
    });
    page.on('requestfailed', request => {
      if (request.failure()?.errorText !== 'net::ERR_ABORTED') track('Request', request.url());
    });
    page.on('response', response => {
      if (response.status() >= 400) track(String(response.status()), response.url());
    });
    if (process.env.TEST_NETWORK_ADAPTER) {
      const {attach} = await import(process.env.TEST_NETWORK_ADAPTER);
      await attach(page);
    }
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
    await page.goto(base, {waitUntil: 'domcontentloaded'});
    await settle(page);
    await page.evaluate(() => document.fonts.ready);
    if (captureOnly) {
      await page.evaluate(() => window.testMap.jumpTo({center: [-0.482, 38.346], zoom: 14.5}));
      await settle(page);
      assert.ok(await page.locator('.landmark').count() > 0);
      assert.deepEqual([...new Set(errors)], []);
      await page.screenshot({path: out + '/' + captureOnly + '-' + width + '.png'});
      await context.close();
      continue;
    }
    assert.ok(await page.locator('.landmark').count() > 4);
    await page.screenshot({path: out + '/after-' + width + '.png'});
    if (width === 390) {
      await page.setViewportSize({width: 320, height: 568});
      await settle(page);
      for (const language of ['es', 'zh']) {
        await page.locator('[data-language="' + language + '"]').click();
        const buttons = page.locator('.bottom-nav button');
        assert.equal(await buttons.count(), 2);
        for (const button of await buttons.all()) {
          const box = await button.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= 320.5 && box.y + box.height <= 568.5);
        }
        assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#themes')).overflowX === 'auto'));
      }
      await page.screenshot({path: out + '/small-320.png'});
      await page.setViewportSize({width, height});
      await settle(page);
    }

    await page.evaluate(() => window.testMap.jumpTo({center: [-0.482, 38.346], zoom: 14.5}));
    await settle(page);
    await page.screenshot({path: out + '/same-camera-' + width + '.png'});
    await page.locator('#home').click();
    await settle(page);

    const layersBefore = await page.evaluate(() => ['water', 'building', 'park', 'landcover_sand', 'road_minor']
      .map(id => window.testMap.getPaintProperty(id, id === 'road_minor' ? 'line-color' : 'fill-color')));
    for (const category of ['shopping', 'food', 'art', 'leisure']) {
      const button = page.locator('#themes [data-theme="' + category + '"]');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.ok(await page.locator('.landmark[data-theme="' + category + '"]').count());
      assert.equal(await page.locator('.landmark:not([data-theme="' + category + '"])').count(), 0);
      const scene = await page.evaluate(() => ['water', 'building', 'park', 'landcover_sand', 'road_minor']
        .map(id => window.testMap.getPaintProperty(id, id === 'road_minor' ? 'line-color' : 'fill-color')));
      assert.deepEqual(scene, layersBefore);
    }
    await page.locator('#themes [data-theme="leisure"]').click();
    await page.locator('.densitybox summary').click();
    for (const [density, visibility] of [[1, 'none'], [2, 'none'], [3, 'visible']]) {
      const button = page.locator('[data-density="' + density + '"]');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.testMap.getLayoutProperty('poi_r20', 'visibility')), visibility);
      await settle(page);
      await page.screenshot({path: out + '/density-' + density + '-' + width + '.png'});
    }

    await page.locator('.densitybox summary').click();
    console.log(width + ' themes and density passed');
    await page.locator('#explore').click();
    await page.locator('#search').fill('santa barbara');
    await page.locator('#results button').click();
    await settle(page);
    if (width < 650) await page.locator('#detailToggle').click();
    const castle = city.places.find(place => place[6] === 'castle');
    const href = new URL(await page.locator('#selection a').getAttribute('href'));
    assert.equal(href.hostname, 'www.google.com');
    assert.equal(href.searchParams.get('travelmode'), 'walking');
    assert.equal(href.searchParams.get('destination'), castle[4] + ',' + castle[3]);
    assert.equal(await page.locator('#selection a').getAttribute('target'), '_blank');
    await context.route('https://www.google.com/maps/dir/**', async route => {
      await route.fulfill({body: 'Navigation URL captured by the test'});
    });
    const popupPromise = page.waitForEvent('popup');
    await page.locator('#selection a').click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    assert.equal(popup.url(), href.href);
    await popup.close();
    const marker = page.getByRole('button', {name: castle[1], exact: true});
    await marker.click();
    await settle(page);
    assert.equal(await page.locator('#selection h2').textContent(), castle[1]);
    if (width < 650) {
      await page.locator('#detailToggle').click();
      assert.equal(await page.locator('#selection a').isVisible(), true);
      await page.locator('#detailToggle').click();
      assert.equal(await page.locator('#selection a').isVisible(), false);
    }
    await page.screenshot({path: out + '/detail-' + width + '.png'});

    const currentCenter = await page.evaluate(() => window.testMap.getCenter().toArray());
    await page.locator('[data-language="es"]').click();
    await settle(page);
    assert.equal(await page.locator('html').getAttribute('lang'), 'es');
    assert.equal(await page.locator('#selection h2').textContent(), castle[0]);
    assert.equal(await page.locator('#selection').getByText(castle[1], {exact: true}).count(), 0);
    assert.equal(await page.getByRole('button', {name: castle[0], exact: true}).count(), 1);
    assert.deepEqual(await page.evaluate(() => window.testMap.getCenter().toArray()), currentCenter);
    await page.locator('[data-language="zh"]').click();
    await settle(page);
    assert.equal(await page.locator('#selection h2').textContent(), castle[1]);
    console.log(width + ' search, marker and navigation passed');
    const initial = await page.evaluate(() => window.testMap.getZoom());
    await page.locator('.maplibregl-ctrl-zoom-in').click();
    await settle(page);
    assert.ok(await page.evaluate(() => window.testMap.getZoom()) > initial);
    await page.screenshot({path: out + '/zoom-' + width + '.png'});
    const center = await page.evaluate(() => window.testMap.getCenter().toArray());
    await page.mouse.move(width * 0.53, height * 0.61);
    await page.mouse.down();
    await page.mouse.move(width * 0.34, height * 0.55, {steps: 9});
    await page.mouse.up();
    await settle(page);
    assert.notDeepEqual(await page.evaluate(() => window.testMap.getCenter().toArray()), center);

    await context.grantPermissions(['geolocation']);
    await page.locator('#locate').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('GPS 精度约 12'));
    assert.ok(await page.locator('.gps').count());
    await page.getByRole('button', {name: '从定位处步行到此'}).click();
    await page.locator('#walkStatus').getByText(/步行约/).waitFor();
    await page.locator('#clearWalk').click();
    await page.locator('#locate').click();
    assert.equal(await page.locator('.gps').count(), 0);
    await context.clearPermissions();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Browser.setPermission', {permission: {name: 'geolocation'}, setting: 'denied', origin: new URL(base).origin});
    await page.locator('#locate').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('权限被拒绝'));
    assert.equal(await page.locator('#locate').getAttribute('aria-pressed'), 'false');
    await page.getByRole('button', {name: '☆ 收藏', exact: true}).click();
    assert.ok(await page.locator('.place-intro').count() >= 2);
    assert.equal(await page.locator('.place-original').textContent(), castle[0]);
    assert.equal(await page.locator('#favoritesTab').count(), 0);
    await page.locator('#tripButton').click();
    await page.locator('#tripDialog').getByRole('button', {name: castle[1], exact: true}).waitFor();
    assert.equal(await page.locator('#itineraryTools').isVisible(), true);
    await page.keyboard.press('Escape');
    await page.locator('#tripButton').click();
    await page.locator('#presetTrip').click();
    assert.equal(await page.locator('#tripStops li').count(), 5);
    const firstStop = await page.locator('#tripStops li span:nth-child(2)').first().textContent();
    await page.getByRole('button', {name: '下移停靠点'}).first().click();
    assert.equal(await page.locator('#tripStops li span:nth-child(2)').nth(1).textContent(), firstStop.replace(/^1\./, '2.'));
    await page.getByRole('button', {name: '上移停靠点'}).nth(1).click();
    await page.locator('#previewTrip').click();
    await page.locator('#walkStatus').getByText(/步行约/).waitFor();
    await settle(page);
    assert.ok(await page.evaluate(() => window.testMap.queryRenderedFeatures({layers: ['walking-route-line']}).length));
    await page.screenshot({path: out + '/trip-' + width + '.png'});
    await page.reload({waitUntil: 'domcontentloaded'});
    await settle(page);
    await page.locator('#tripButton').click();
    assert.equal(await page.locator('#tripStops li').count(), 5);
    await page.locator('#clearTrip').click();
    assert.equal(await page.locator('#tripStops li').count(), 0);
    await page.keyboard.press('Escape');
    await page.clock.setFixedTime(new Date('2026-11-30T13:00:00Z'));
    await page.locator('#busButton').click();
    assert.equal(await page.locator('#busPage').isVisible(), true);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal(await page.locator('#mapTab').isVisible(), true);
    const busSearch = page.locator('#busSearch');
    await busSearch.fill('3100');
    await page.locator('#busResults button').filter({hasText: '3100'}).first().click();
    await page.locator('.bus-trip-group summary time').first().waitFor();
    const mercado = page.locator('.bus-trip-group').filter({has: page.locator('strong.bus-line-chip').getByText('22', {exact: true})}).first();
    await mercado.locator('summary').click();
    assert.match(await mercado.locator('ol').textContent(), /14:11/);
    await page.locator('#busBack').click();
    await page.locator('#busModes [data-mode="stops"]').click();
    await busSearch.fill('6100');
    await page.locator('#busResults button').filter({hasText: '6100'}).first().click();
    await page.locator('.bus-stop-header').getByText('Estación-Salamanca').waitFor();
    const salamanca = page.locator('.bus-trip-group').filter({has: page.locator('strong.bus-line-chip').getByText('04', {exact: true})}).first();
    await salamanca.locator('summary').click();
    assert.match(await salamanca.locator('ol').textContent(), /14:15/);
    await page.locator('#busBack').click();
    await page.locator('#busModes [data-mode="lines"]').click();
    await busSearch.fill('3100');
    await page.locator('#busResults button').filter({hasText: '3100'}).first().click();
    await page.getByRole('button', {name: '在地图上显示站点'}).click();
    await page.locator('.maplibregl-popup').getByText(/3100/).waitFor();
    assert.equal(await page.locator('#busPage').isVisible(), false);
    await page.locator('#busButton').click();
    await page.locator('#busBack').click();
    await busSearch.fill('23');
    await page.locator('#busResults button').filter({hasText: /23.*Alacant.*Mutxamel/}).first().click();
    await page.getByRole('combobox', {name: '行车方向'}).selectOption({label: '去程 · Mutxamel'});
    await page.locator('.bus-stops li button').first().click();
    await page.locator('.bus-trip-group summary time').first().waitFor();
    const bus23 = page.locator('.bus-trip-group').filter({hasText: '去程 · Mutxamel'}).first();
    await bus23.locator('summary').click();
    assert.match(await bus23.locator('ol').textContent(), /14:00/);
    await page.screenshot({path: out + '/bus-23-' + width + '.png'});
    assert.equal(await page.locator('#busBack').textContent(), '返回线路');
    await page.locator('#busBack').click();
    await page.getByRole('button', {name: '在地图上显示线路'}).click();
    await settle(page);
    assert.ok(await page.evaluate(() => window.testMap.queryRenderedFeatures({layers: ['bus-line']}).length));
    await page.locator('#clearBus').click();
    await page.locator('#busButton').click();
    await page.locator('#mapTab').click();
    assert.equal(await page.locator('#busPage').isVisible(), false);
    await page.locator('#busButton').click();
    await page.locator('#busBack').click();
    await page.locator('[data-mode="stops"]').click();
    assert.equal(await page.locator('#busResults .bus-row').count(), 30);
    await page.getByRole('button', {name: '再显示 30 站'}).click();
    assert.equal(await page.locator('#busResults .bus-row').count(), 60);
    await busSearch.fill('6100');
    await page.locator('#busResults .bus-row').first().click();
    await page.locator('.bus-stop-header').getByRole('button', {name: '收藏', exact: true}).click();
    await page.locator('#busBack').click();
    await page.locator('[data-mode="saved"]').click();
    await page.locator('.bus-quick').getByText(/Estación-Salamanca/).waitFor();
    await context.grantPermissions(['geolocation']);
    await page.locator('[data-mode="nearby"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.bus-quick').length === 5);
    await page.waitForFunction(() => [...document.querySelectorAll('.bus-quick-status p')].every(p => !p.textContent.includes('加载')));
    await page.locator('#mapTab').click();
    assert.deepEqual([...new Set(errors)], []);
    console.log(width + '×' + height + ' passed');
    await context.close();
  }
} finally {
  await browser.close();
}
