// Check that a visitor whose service worker cached an older release still gets a working map.
// Usage: node tests/sw-upgrade.mjs <old site folder> <new site folder>   (serves both on port 8766 in turn)
// Python's http.server answers If-Modified-Since by file time: touch the new folder's files before running.
import {spawn} from 'node:child_process';
import {mkdtemp} from 'node:fs/promises';
import {chromium} from 'playwright';

const [oldDir, newDir] = process.argv.slice(2);
const url = 'http://localhost:8766/';
const serve = dir => new Promise(resolve => {
  const server = spawn('python', ['-m', 'http.server', '8766'], {cwd: dir, stdio: ['ignore', 'ignore', 'pipe']});
  server.stderr.once('data', () => resolve(server));
  setTimeout(() => resolve(server), 1500);
});
const profile = await mkdtemp('test-results/sw-profile-');
const context = await chromium.launchPersistentContext(profile, {executablePath: process.env.CHROMIUM_BIN || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const page = context.pages()[0] || await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
const mapReady = () => page.waitForFunction(() => !document.getElementById('locate').disabled, null, {timeout: 60_000});
let server = await serve(oldDir);
await page.goto(url);
await mapReady();
await page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 60_000});
console.log('old release loaded and its service worker controls the page');
server.kill();
server = await serve(newDir);
errors.length = 0;
const started = Date.now();
await page.reload();
try {
  await mapReady();
  await page.waitForFunction(() => document.getElementById('mapPanel'), null, {timeout: 5_000});
  console.log(`new release map ready after ${Date.now() - started} ms`);
} catch {
  console.log('FAIL: map not ready within 60 s');
  console.log(await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return {controller: navigator.serviceWorker.controller?.scriptURL,
      active: registration?.active?.state, waiting: registration?.waiting?.state, installing: registration?.installing?.state,
      caches: await caches.keys(), script: document.querySelector('script[type=module]').src, panel: !!document.getElementById('mapPanel'), locate: document.getElementById('locate')?.disabled,
      worker: await fetch('./sw.js', {cache: 'no-store'}).then(r => r.text()).then(t => t.split('\n')[0])};
  }));
}
console.log('page errors:', errors.length ? errors : 'none');
await context.close();
server.kill();
