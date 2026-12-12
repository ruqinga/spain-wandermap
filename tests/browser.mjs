import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {city} from '../cities/alicante.js';

const base = process.env.MAP_URL || 'http://localhost:8765/';
const out = process.env.SCREENSHOTS || 'test-results';
const captureOnly = process.env.CAPTURE_ONLY;
const platforms = JSON.parse(await readFile(new URL('../cities/alicante-platforms.json', import.meta.url), 'utf8'));
const membersOf = id => Object.values(platforms).find(members => members.includes(id));
for (const [pole, regional] of Object.entries({2503: '5025240105', 2514: '5025230118',
  2569: '5025230223', 2598: '5025230114', 2947: '5025210244', 3102: '5025230101',
  4027: '5025930229', 4359: '5025210240', 4501: '5025210245'})) {
  assert.ok(membersOf(pole)?.includes('gva:' + regional), `shared pole ${pole}`);
}
assert.ok(!membersOf('2503').includes('gva:5025210244'));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
// A sideways touch drag made of pointer events, as a finger on a phone produces.
const swipe = (locator, dx) => locator.evaluate((element, dx) => {
  const box = element.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const send = (type, at) => element.dispatchEvent(new PointerEvent(type, {bubbles: true, pointerId: 7,
    pointerType: 'touch', isPrimary: true, clientX: at, clientY: y}));
  send('pointerdown', x);
  for (let step = 1; step <= 6; step++) send('pointermove', x + dx * step / 6);
  send('pointerup', x + dx);
}, dx);
const settle = page => page.waitForFunction(() => {
  const map = window.testMap;
  return map?.loaded() && map.areTilesLoaded() && !map.isMoving();
}, null, {timeout: 90_000});

await mkdir(out, {recursive: true});
try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const context = await browser.newContext({viewport: {width, height},
      geolocation: {longitude: -0.484, latitude: 38.346, accuracy: 12}});
    await context.route(new URL('favicon.ico', base).href, route => route.fulfill({status: 204}));
    await context.route('https://wandermap-bus.2207997703.workers.dev/api/arrivals/*', route =>
      route.fulfill({json: {arrivals: [], checkedAt: '2026-11-30T13:00:00Z'},
        headers: {'Access-Control-Allow-Origin': '*'}}));
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    const provinceRequests = [];
    const vectaliaRequests = [];
    const track = (kind, message) => errors.push(kind + ': ' + message);
    await context.route(/^https?:\/\/(?:[^/]+\.)?vectalia\.es(?=[:/]|$)/, route => {
      vectaliaRequests.push(route.request().url());
      return route.abort();
    });
    context.on('request', request => {
      const {pathname} = new URL(request.url());
      if (pathname.includes('/cities/province/') || pathname.endsWith('/cities/province-places.js')) provinceRequests.push(pathname.split('/').at(-1));
    });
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
      const favorites = 'wandermap-bus-favorites';
      if (!localStorage.getItem(favorites)) localStorage.setItem(favorites, JSON.stringify(['stop:gva:5025230101', 'stop:3102', 'stop:gva:5025230217']));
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
    await page.locator('#mapArea option[value=province]').waitFor({state: 'attached'});
    assert.deepEqual([...new Set(provinceRequests)].sort(), ['index.json', 'province-places.js']);
    assert.equal(await page.locator('#mapArea').inputValue(), 'alicante');
    const mapOptions = page.locator('#mapPanel > summary');
    // On phones the panel starts closed so the map is visible.
    assert.equal(await page.locator('#mapPanel').getAttribute('open'), width < 650 ? null : '');
    if (width < 650) await mapOptions.click();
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
    await page.locator('#mapArea').selectOption('province');
    await settle(page);
    for (const [theme, category] of [['shopping', 'shopping'], ['food', 'food'], ['art', 'history'], ['leisure', 'nature']]) {
      const chip = page.locator(`#themes [data-theme=${theme}]`);
      await chip.click();
      await settle(page);
      assert.ok(await page.evaluate(async ({theme, category}) => {
        const {places} = await import('./cities/province-places.js');
        return window.testMap.querySourceFeatures('place-dots').some(feature =>
          feature.properties.theme === theme && places.some(place => place[2] === category &&
            Math.abs(place[3] - feature.geometry.coordinates[0]) < 0.001 &&
            Math.abs(place[4] - feature.geometry.coordinates[1]) < 0.001));
      }, {theme, category}));
      await chip.click();
    }
    await page.locator('#mapArea').selectOption('alicante');
    await settle(page);
    if (width === 390) {
      await page.setViewportSize({width: 320, height: 568});
      await settle(page);
      const buttons = page.locator('.bottom-nav button');
      assert.equal(await buttons.count(), 3);
      for (const button of await buttons.all()) {
        const box = await button.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 320.5 && box.y + box.height <= 568.5);
      }
      for (const button of await page.locator('#themes button').all()) {
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= 320.5);
      }
      await mapOptions.click();
      await page.screenshot({path: out + '/small-320.png'});
      await mapOptions.click();
      await page.setViewportSize({width, height});
      await settle(page);
    }

    await page.evaluate(() => window.testMap.jumpTo({center: [-0.482, 38.346], zoom: 14.5}));
    await settle(page);
    await page.screenshot({path: out + '/same-camera-' + width + '.png'});
    await page.locator('#mapArea').dispatchEvent('change');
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
    for (const [density, visibility] of [[1, 'none'], [2, 'none'], [3, 'visible']]) {
      const button = page.locator('[data-density="' + density + '"]');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => window.testMap.getLayoutProperty('poi_r20', 'visibility')), visibility);
      assert.equal(await page.evaluate(() => window.testMap.getLayoutProperty('bus-all-stops', 'visibility')), visibility);
      await settle(page);
      await page.screenshot({path: out + '/density-' + density + '-' + width + '.png'});
    }

    await mapOptions.click();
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

    assert.equal(await page.locator('html').getAttribute('lang'), 'zh');
    assert.equal(await page.locator('.place-original').textContent(), castle[0]);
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
    await page.locator('#locate').press('Enter');
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('GPS 精度约 12'));
    assert.ok(await page.locator('.gps').count());
    await page.getByRole('button', {name: '从定位处步行到此'}).click();
    await page.locator('#walkStatus').getByText(/步行约/).waitFor();
    await page.locator('#clearWalk').click();
    await page.locator('#locate').press('Enter');
    assert.equal(await page.locator('.gps').count(), 0);
    await context.clearPermissions();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Browser.setPermission', {permission: {name: 'geolocation'}, setting: 'denied', origin: new URL(base).origin});
    await page.locator('#locate').press('Enter');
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
    // Import a Google Maps route: a known place by coordinates, a new point, a name found by search, an unknown name.
    await page.route('https://nominatim.openstreetmap.org/**', route => {
      const query = new URL(route.request().url()).searchParams.get('q');
      route.fulfill({json: query.startsWith('Cala Test') ? [{lat: '38.3600', lon: '-0.4300', name: 'Cala Test', display_name: 'Cala Test, Alicante'}] : []});
    });
    await page.locator('#googleImport summary').click();
    const googleLink = 'https://www.google.com/maps/dir/' + encodeURIComponent(castle[0]).replace(/%20/g, '+') +
      '/38.3400,-0.4900/Cala+Test,+Alicante/Lugar+Inexistente/@38.34,-0.48,15z/data=!4m10!4m9!1m5!1m1!1s0x1:0x2!2m2!1d' +
      castle[3] + '!2d' + castle[4] + '!1m0!1m0!1m0!3e2';
    await page.locator('#googleRouteLink').fill('Mi ruta ' + googleLink);
    await page.locator('#readGoogleRoute').click();
    await page.locator('#googleImportStops li').nth(3).waitFor({timeout: 15000});
    const imported = await page.locator('#googleImportStops').innerText();
    assert.match(imported, new RegExp('已有景点：' + castle[1]));
    assert.match(imported, /按坐标新建地点/);
    assert.match(imported, /按名称找到：Cala Test/);
    assert.match(imported, /没找到，会跳过/);
    await page.locator('#googleImportReplace').click();
    assert.equal(await page.locator('#tripStops li').count(), 3);
    assert.match(await page.locator('#googleImportStatus').textContent(), /已导入 3 站/);
    await page.locator('#clearTrip').click();
    await page.keyboard.press('Escape');
    await page.clock.setFixedTime(new Date('2026-11-30T13:00:00Z'));
    await page.locator('#busButton').click();
    assert.equal(await page.locator('#busPage').isVisible(), true);
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal(await page.locator('#mapTab').isVisible(), true);
    const busSearch = page.locator('#busSearch');
    await page.locator('#busModes [data-mode="stops"]').click();
    const hospitalName = /Av\. Hospital, s\.n\s*- Av\. Alicante/;
    await busSearch.fill('Av. Hospital, s.n');
    const hospital = page.locator('#busResults .bus-row').filter({hasText: hospitalName});
    await hospital.first().waitFor();
    assert.equal(await hospital.count(), 1);
    await busSearch.fill('s.n front - Av. Alicante');
    assert.equal(await hospital.count(), 1);
    await hospital.click();
    await page.locator('.bus-trip-group').filter({hasText: /23.*→ Mutxamel/}).first().waitFor();
    await page.locator('.bus-trip-group').filter({hasText: /23.*→ Alicante/}).first().waitFor();
    assert.match(await page.locator('.bus-stop-code').textContent(), /#2800 · #2819/);
    assert.equal(await page.locator('.bus-vectalia').count(), 2);
    await page.locator('#busBack').click();
    assert.equal(await page.locator('#busFavorites .bus-quick').filter({hasText: hospitalName}).count(), 1);
    assert.equal(await page.locator('#busFavorites .bus-star').count(), 0, 'saved rows have no star');
    assert.match(await page.locator('#busFavorites .bus-quick .bus-vectalia').first().getAttribute('href'), /^https:\/\/qr\.vectalia\.es\//);
    // Folders and notes: create a folder, file the hospital stop with a note, filter, then delete and undo.
    const folders = page.locator('#busFolders');
    const hospitalFavorite = page.locator('#busFavorites .bus-fav').filter({hasText: hospitalName});
    const allFavorites = await page.locator('#busFavorites .bus-fav').count();
    await folders.getByRole('button', {name: /新建收藏夹|Nueva carpeta/}).click();
    await folders.locator('input').fill('上班');
    await folders.locator('input').press('Enter');
    assert.equal(await folders.locator('.bus-folder[aria-pressed=true]').textContent(), '上班 0');
    await folders.locator('.bus-folder').first().click();
    // Swipe the hospital row and file it; the note lives on the stop page, not in the list.
    await swipe(hospitalFavorite.locator('.bus-fav-body'), -160);
    await hospitalFavorite.getByRole('button', {name: '收藏夹'}).click();
    const folderDialog = page.locator('#folderDialog');
    assert.equal(await folderDialog.locator('[aria-pressed=true]').textContent(), '未分类');
    await folderDialog.getByRole('button', {name: '上班'}).click();
    await folderDialog.waitFor({state: 'hidden'});
    await hospitalFavorite.locator('.bus-row').first().click();
    await page.getByRole('button', {name: '收藏夹：上班'}).waitFor();
    await page.getByRole('button', {name: '添加备注'}).click();
    await page.locator('.bus-fav-details textarea').fill('去医院');
    await page.locator('.bus-fav-details').getByRole('button', {name: '保存'}).click();
    assert.equal(await page.locator('.bus-fav-details .bus-fav-note').textContent(), '去医院');
    await page.locator('#busBack').click();
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'busSearch', 'going back does not open the keyboard');
    assert.equal(await hospitalFavorite.locator('.bus-fav-note').count(), 0);
    await folders.getByRole('button', {name: '上班 1'}).click();
    assert.equal(await page.locator('#busFavorites .bus-fav').count(), 1);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('wandermap-bus-favorite-meta')));
    assert.equal(stored.folders[0].name, '上班');
    assert.deepEqual(Object.values(stored.items), [{note: '去医院', folder: stored.folders[0].id}]);
    await folders.getByRole('button', {name: /删除收藏夹|Eliminar carpeta/}).click();
    assert.equal(await page.locator('#busFavorites .bus-fav').count(), allFavorites);
    await folders.getByRole('button', {name: /撤销|Deshacer/}).click();
    assert.equal(await page.locator('#busFavorites .bus-fav').count(), 1);
    await folders.locator('.bus-folder').first().click();
    // Swipe a favourite open, remove it, then undo.
    const firstFavorite = page.locator('#busFavorites .bus-fav').first();
    const removedName = await firstFavorite.locator('.bus-row').textContent();
    await swipe(firstFavorite.locator('.bus-fav-body'), -160);
    assert.equal(await firstFavorite.evaluate(element => element.classList.contains('swiped')), true);
    await firstFavorite.getByRole('button', {name: '移除'}).click();
    await page.getByRole('status').filter({hasText: '已从收藏移除'}).waitFor();
    assert.equal(await page.locator('#busFavorites .bus-row').filter({hasText: removedName}).count(), 0);
    await page.locator('#busFavorites').getByRole('button', {name: '撤销'}).click();
    await page.locator('#busFavorites .bus-row').filter({hasText: removedName}).first().waitFor();
    for (const [pole, regionalLine] of [['3102', '23'], ['2503', '23'], ['3410', '23N']]) {
      await busSearch.fill(pole);
      const row = page.locator('#busResults .bus-row');
      await row.first().waitFor();
      assert.equal(await row.count(), 1);
      await row.click();
      await page.locator('.bus-trip-group strong').getByText(regionalLine, {exact: true}).first().waitFor();
      assert.match(await page.locator('.bus-stop-code').textContent(), new RegExp(`#${pole}\\b`));
      const board = page.locator('.bus-vectalia').and(page.locator(`[href$='?p=${pole}']`));
      assert.equal(await board.count(), 1);
      assert.equal(await board.getAttribute('href'), `https://qr.vectalia.es/Alicante/consulta.aspx?p=${pole}`);
      if (pole !== '3410') {
        assert.ok((await page.locator('.bus-trip-group strong').allTextContents())
          .some(line => !['23', '23N'].includes(line)));
      }
      // The audited official GTFS serves Luceros-El Sabio with 23 only.
      if (pole === '2503') assert.equal(await page.locator('.bus-trip-group strong').getByText('23N', {exact: true}).count(), 0);
      await page.locator('#busBack').click();
    }
    await page.locator('#busModes [data-mode="lines"]').click();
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
    const stopPopup = page.locator('.bus-map-popup');
    await stopPopup.getByText(/3100/).waitFor();
    assert.equal(await page.locator('[data-density="3"]').getAttribute('aria-pressed'), 'true', 'showing a stop switches to rich density');
    await settle(page);
    const pin = page.locator('.bus-stop-pin');
    assert.equal(await pin.isVisible(), true);
    assert.ok(await page.evaluate(() => {
      const pin = document.querySelector('.bus-stop-pin').getBoundingClientRect();
      const canvas = window.testMap.getCanvas().getBoundingClientRect();
      const center = window.testMap.project(window.testMap.getCenter());
      return Math.hypot(pin.x + pin.width / 2 - canvas.x - center.x,
        pin.y + pin.height / 2 - canvas.y - center.y) < 2;
    }));
    await page.evaluate(() => window.testMap.setZoom(14));
    await settle(page);
    assert.equal(await pin.isVisible(), true);
    await page.locator('#clearBus').click();
    assert.equal(await pin.count(), 0);
    await page.evaluate(() => window.testMap.jumpTo({center: [-0.441301, 38.390346], zoom: 16}));
    await settle(page);
    const point = await page.evaluate(() => {
      const map = window.testMap;
      const center = map.project(map.getCenter());
      const canvas = map.getCanvas().getBoundingClientRect();
      const target = map.queryRenderedFeatures({layers: ['bus-all-stops']}).map(feature => {
        const {x, y} = map.project(feature.geometry.coordinates);
        return {x, y};
      }).find(({x, y}) => Math.hypot(center.x - x, center.y - y) < 4 &&
        document.elementFromPoint(x + canvas.x, y + canvas.y) === map.getCanvas());
      return target && {x: target.x + canvas.x, y: target.y + canvas.y};
    });
    assert.ok(point, 'a stop circle is clickable');
    await page.mouse.click(point.x, point.y);
    await stopPopup.locator('.bus-line-chip').first().waitFor();
    await stopPopup.locator('.bus-primary').click();
    await page.locator('.bus-stop-header').waitFor();
    await page.locator('#mapTab').click();
    assert.equal(await page.locator('#busPage').isVisible(), false);
    await page.locator('#busButton').click();
    await page.locator('#busBack').click();
    await busSearch.fill('23');
    await page.locator('#busResults button').filter({hasText: /23.*Alacant.*Mutxamel/}).first().click();
    await page.getByRole('combobox', {name: '行车方向'}).selectOption({label: '→ Mutxamel'});
    await page.locator('.bus-stops li button').first().click();
    await page.locator('.bus-trip-group summary time').first().waitFor();
    const bus23 = page.locator('.bus-trip-group').filter({hasText: '→ Mutxamel'}).first();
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
    // Saving asks for a folder, with Unfiled already chosen; Done keeps it there.
    assert.equal(await page.locator('#folderDialog [aria-pressed=true]').textContent(), '未分类');
    await page.locator('#folderDialog').getByRole('button', {name: '完成'}).click();
    await page.getByRole('button', {name: '收藏夹：未分类'}).waitFor();
    await page.locator('#busBack').click();
    await page.locator('.bus-quick').getByText(/Estación-Salamanca/).waitFor();
    assert.equal(await page.locator('#busFavorites .bus-quick').getByText(/#3102/).count(), 1);

    const areaPicker = page.locator('#busArea');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const beforeArea = provinceRequests.length;
    await areaPicker.selectOption('tram');
    await page.locator('#busResults .bus-row strong').getByText('9', {exact: true}).waitFor();
    assert.deepEqual([...new Set(provinceRequests.slice(beforeArea))], ['tram.json']);
    assert.match(await page.locator('#busHeading').textContent(), /有轨电车/);
    assert.equal(await page.evaluate(() => localStorage.getItem('wandermap-bus-area')), 'tram');
    await page.locator('[data-mode="stops"]').click();
    await busSearch.fill('Dénia');
    await page.locator('#busResults .bus-row').filter({hasText: /#50 · Dénia/}).click();
    await page.locator('.bus-trip-group summary time').first().waitFor();
    await page.locator('.bus-trip-group').first().locator('summary').click();
    assert.match(await page.locator('.bus-trip-group').first().locator('ol').textContent(), /\d{2}:\d{2}/);
    assert.equal(await page.locator('.bus-vectalia').count(), 0);
    assert.ok(await page.evaluate(() => window.testMap.getCenter().lat > 38.8));
    await page.waitForFunction(async () => (await Promise.all(['tram.json', 'tram-times.json.gz'].map(file =>
      caches.match(new URL('cities/province/' + file, location.href))))).every(Boolean));
    await page.locator('#busBack').click();
    await busSearch.clear();
    await areaPicker.selectOption('province');
    await page.locator('.bus-area-group').getByText('阿利坎特市区', {exact: true}).waitFor();
    await page.locator('.bus-area-group').getByText('阿利坎特有轨电车', {exact: true}).waitFor();
    await page.locator('.bus-area-group').getByText('其他城际线路', {exact: true}).waitFor();
    assert.ok(await page.locator('.bus-area-label').count() > 0);
    await areaPicker.selectOption('alicante');
    // Fuzzy search, and lines from other areas when the city has none.
    await page.locator('[data-mode="lines"]').click();
    for (const query of ['C-6', 'c 6', 'aeropuerto']) {
      await busSearch.fill(query);
      await page.locator('.bus-other-areas').waitFor();
      await page.locator('#busResults .bus-row').filter({hasText: /^C6/}).filter({hasText: '其他城际线路'}).first().waitFor();
    }
    await busSearch.fill('22');
    assert.equal(await page.locator('.bus-other-areas').count(), 0);
    await busSearch.clear();

    await context.grantPermissions(['geolocation']);
    await page.locator('[data-mode="nearby"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#busResults .bus-quick').length === 5);
    await page.waitForFunction(() => [...document.querySelectorAll('.bus-quick-status p')].every(p => !p.textContent.includes('加载')));
    await page.locator('#mapTab').click();
    await page.locator('#explore').click();
    await page.locator('#search').fill('altea');
    await page.locator('#results button').filter({hasText: '阿尔特阿老城'}).click();
    await settle(page);
    if (width < 650) await page.locator('#detailToggle').click();
    await page.locator('.place-gallery summary').click();
    await page.locator('.place-gallery figcaption a').first().waitFor();
    assert.equal(await page.locator('#selection a[href*="google.com/maps/search"]').count(), 1);
    assert.equal(await page.getByRole('button', {name: '从定位处步行到此'}).count(), 0);
    const landmarkStop = page.locator('.place-transit button[data-stop]').first();
    const landmarkMap = page.locator('.place-transit-map').first();
    await landmarkMap.click();
    await page.locator('.bus-stop-pin').waitFor();
    await page.locator('#clearBus').click();
    await landmarkStop.click();
    await page.locator('.bus-stop-header').waitFor();
    // System back steps out one layer at a time: stop → bus list → map with the place → map.
    const depth = n => page.waitForFunction(n => (history.state?.wandermapDepth || 0) === n, n);
    await depth(3);
    assert.match(await page.evaluate(() => location.hash), /^#bus\/stop\//);
    await page.evaluate(() => history.back());
    await page.locator('#busBack').waitFor({state: 'hidden'});
    assert.equal(await page.locator('#busPage').isVisible(), true);
    await page.evaluate(() => history.back());
    await page.locator('#busPage').waitFor({state: 'hidden'});
    assert.match(await page.locator('#selection h2').textContent(), /阿尔特阿/);
    await page.evaluate(() => history.back());
    await page.locator('#selection .welcome').waitFor();
    await depth(0);
    await page.locator('#explore').click();
    await page.locator('#search').fill('altea');
    await page.locator('#results button').filter({hasText: '阿尔特阿老城'}).click();
    await settle(page);
    if (width < 650) await page.locator('#detailToggle').click();
    await page.locator('.place-transit button[data-stop]').first().click();
    await page.locator('.bus-stop-header').waitFor();

    // Calendar: today is 30 November 2026 here; events come from a fixed list.
    await context.route(new URL('cities/alicante-events.json', base).href, route => route.fulfill({json: {
      source: 'https://alicanteturismo.com/agenda/', updated: '2026-11-30T04:17:00Z', events: [
        {title: 'Carrera San Silvestre', url: 'https://alicanteturismo.com/events/san-silvestre/', place: 'Alicante', ranges: [['2026-12-30', '2026-12-30']], time: '19:30'},
        {title: 'Mercat de Nadal', url: 'https://alicanteturismo.com/events/mercat/', place: 'Plaza', ranges: [['2026-12-24', '2026-12-25']],
          zh: {title: '圣诞集市', summary: '广场上的圣诞集市。', from: 'Mercat de Nadal'}},
        {title: 'Exposición larga', url: 'https://alicanteturismo.com/events/expo/', place: 'MACA', ranges: [['2026-11-01', '2027-02-28']], long: true}]}}));
    await page.locator('#moreButton').click();
    assert.equal(await page.locator('#moreButton').getAttribute('aria-current'), 'page');
    assert.equal(await page.locator('#busPage').isHidden(), true);
    const calendar = page.locator('#calendar');
    await calendar.locator('.cal-grid').waitFor();
    assert.match(await calendar.locator('.cal-title').textContent(), /2026年11月/);
    assert.equal(await calendar.locator('[aria-current=date]').getAttribute('data-day'), '2026-11-30');
    assert.match(await calendar.locator('.cal-day-panel').textContent(), /没有单独场次的活动/);
    assert.equal(await calendar.locator('.cal-ongoing').getAttribute('open'), '', 'ongoing list opens on a day without dated events');
    await calendar.getByRole('link', {name: 'Exposición larga'}).waitFor();
    await calendar.locator('.cal-upcoming').first().click();
    assert.equal(await calendar.locator('[aria-pressed=true]').getAttribute('data-day'), '2026-12-24');
    assert.match(await calendar.locator('.cal-title').textContent(), /2026年12月/);
    assert.match(await calendar.locator('.cal-day-panel').textContent(), /平安夜/);
    await calendar.locator('[data-day="2026-12-24"]').press('ArrowRight');
    const christmas = calendar.locator('.cal-day-panel');
    assert.match(await christmas.textContent(), /圣诞节\s*全国假日/);
    assert.match(await christmas.textContent(), /圣诞集市[\s\S]*Plaza[\s\S]*广场上的圣诞集市/);
    assert.equal(await christmas.getByRole('link', {name: '查看西班牙语原页'}).getAttribute('href'), 'https://alicanteturismo.com/events/mercat/');
    assert.equal(await calendar.locator('[data-day="2026-12-25"]').evaluate(cell => cell.classList.contains('holiday')), true);
    assert.equal(await calendar.locator('[data-day="2026-12-30"] .cal-dot').count(), 1);
    await swipe(calendar.locator('.cal-grid'), -120);
    assert.match(await calendar.locator('.cal-title').textContent(), /2027年1月/);
    await swipe(calendar.locator('.cal-grid'), 20);
    assert.match(await calendar.locator('.cal-title').textContent(), /2027年1月/, 'a short drag springs back');
    await swipe(calendar.locator('.cal-grid'), 120);
    assert.match(await calendar.locator('.cal-title').textContent(), /2026年12月/);
    await calendar.getByRole('button', {name: '今天'}).click();
    assert.equal(await calendar.locator('[aria-pressed=true]').getAttribute('data-day'), '2026-11-30');
    await page.locator('#mapTab').click();
    assert.equal(await page.locator('#morePage').isHidden(), true);
    // The address keeps what is showing, so a reload or a shared link opens it again.
    const linked = await context.newPage();
    linked.setDefaultTimeout(15000);
    linked.on('pageerror', error => track('JavaScript', error.message));
    await linked.goto(base + '#bus/line/' + encodeURIComponent('alicante~22'), {waitUntil: 'domcontentloaded'});
    await linked.locator('#busBack').waitFor();
    assert.match(await linked.locator('#busResults').textContent(), /22/);
    await linked.goto(base + '?open=more#more', {waitUntil: 'domcontentloaded'});
    await linked.locator('#calendar .cal-title').waitFor();
    await linked.goto(base + '?open=place#place/' + encodeURIComponent('Castillo de Santa Bárbara'), {waitUntil: 'domcontentloaded'});
    await linked.locator('#selection h2').filter({hasText: '圣巴巴拉城堡'}).waitFor();
    assert.deepEqual(vectaliaRequests, []);
    assert.deepEqual([...new Set(errors)], []);
    console.log(width + '×' + height + ' passed');
    await context.close();
  }
} finally {
  await browser.close();
}
