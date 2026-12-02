// Render the home-screen PNG icons from assets/logo.svg.
// Run from the repository root: node scripts/render-icons.mjs
// Needs Playwright; set CHROMIUM_BIN to an installed Chromium or Edge if its browser is not installed.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const svg = readFileSync(new URL('../assets/logo.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_BIN || undefined});
try {
  for (const size of [192, 512]) {
    const page = await browser.newPage({viewport: {width: size, height: size}});
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({path: fileURLToPath(new URL(`../assets/app-${size}.png`, import.meta.url)), omitBackground: true});
    await page.close();
  }
} finally {
  await browser.close();
}
