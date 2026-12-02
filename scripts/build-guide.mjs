import {readFileSync, writeFileSync} from 'node:fs';
import {city} from '../cities/alicante.js';
import {introductions} from '../cities/alicante-intros.js';
import {photos} from '../cities/alicante-photos.js';
import {excursions} from '../cities/alicante-excursions.js';
import {places as provincePlaces, sources as provinceSources} from '../cities/province-places.js';
import {introductions as provinceIntros} from '../cities/province-intros.js';
import {photos as provincePhotos} from '../cities/province-photos.js';

const [output = 'guide.html', photoDirectory] = process.argv.slice(2);
const site = 'https://ruqinga.github.io/spain-wandermap/';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

const sources = {
  castle: 'https://alicanteturismo.com/wp-content/uploads/2025/04/Rutas-a-pie-por-Alicante-2025.pdf',
  market: 'https://alicanteturismo.com/gastronomia/',
  promenade: 'https://alicanteturismo.com/rutas/ruta-d-centro-tradicional-de-alicante/',
  marq: 'https://alicanteturismo.com/museos/museo-arqueologico-provincial-de-alicante/'
};

// photoDirectory stands in for ./assets/places when the guide embeds its photos.
function picture(photo) {
  const [caption, url, source, author, license, licenseUrl] = photo;
  const src = photoDirectory
    ? 'data:image/jpeg;base64,' + readFileSync(url.replace('./assets/places', photoDirectory)).toString('base64')
    : url;
  return `<figure><img loading="lazy" src="${escape(src)}" alt="${escape(caption)}"><figcaption><a href="${escape(source)}">${escape(author)}</a> · <a href="${escape(licenseUrl || source)}">${escape(license)}</a></figcaption></figure>`;
}

function card(es, zh, id, chinese, spanish, source, mapQuery = es, gallery = photos[id] || []) {
  const map = new URL('https://www.google.com/maps/search/');
  map.search = new URLSearchParams({api: '1', query: mapQuery});
  const paragraphs = items => items.map(item => `<p>${escape(item)}</p>`).join('');
  return `<details class="card" id="${id}"><summary><span>${escape(zh)}<small lang="es">${escape(es)}</small></span></summary>
    ${paragraphs(chinese)}
    <div class="photos">${gallery.map(picture).join('')}</div>
    <details lang="es"><summary>Leer en español</summary>${paragraphs(spanish)}</details>
    <p class="links"><a href="${escape(map.href)}">地图</a>${source ? `<a href="${escape(source)}">官方访问信息</a>` : ''}</p></details>`;
}

const downtown = city.places.map(([es, zh, , lon, lat, , art]) => {
  const [chinese, spanish] = introductions[art];
  return card(es, zh, art, chinese, spanish, sources[art], [lat, lon].join(','));
});
const around = excursions.map(([es, zh, art, [chinese, spanish], source]) =>
  card(es, zh, art, [chinese], [spanish], source, es + ' Alicante'));
const areaNames = Object.fromEntries(JSON.parse(readFileSync(new URL('../cities/province/index.json', import.meta.url)))
  .map(area => [area.id, area.zh]));
const province = [...Map.groupBy(provincePlaces, place => place[8])].map(([area, group]) =>
  `<h3>${escape(areaNames[area])}</h3>` + group.map(([es, zh, , lon, lat, , , , , , id]) =>
    card(es, zh, id, provinceIntros[id][0], provinceIntros[id][1], provinceSources[id],
      [lat, lon].join(','), provincePhotos[id] || [])).join('\n')).join('\n');

writeFileSync(output, `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Alicante 阿利坎特漫游指南</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5efe3;color:#253846;font:16px/1.65 system-ui,sans-serif}
main{max-width:820px;margin:auto;padding:28px 16px}
h1,h2{line-height:1.2;margin:.5em 0}
h2{margin-top:27px;font-size:1.35rem}
h3{margin:18px 0 6px;font-size:1.05rem}
a{color:#125477}
.card{background:#fffdf8;border:1px solid #ded0bd;border-radius:12px;margin:8px 0;padding:10px 14px}
summary{cursor:pointer;font-weight:650}
summary span{display:inline-block;vertical-align:top}
small{display:block;font-weight:450;color:#5c5147}
.photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
figure{margin:0;min-width:0}
img{width:100%;aspect-ratio:4/3;object-fit:contain;background:#ede4d6;border-radius:8px;display:block}
figcaption{font-size:.78rem;overflow-wrap:anywhere}
.links{display:flex;gap:16px;flex-wrap:wrap}
@media(max-width:420px){.photos{grid-template-columns:1fr}}
</style></head>
<body><main><h1>Alicante 阿利坎特漫游指南</h1>
<p>留几天给这座地中海城市。早上去市场逛一圈，下午沿港口走到海滩，在海风和日光里慢慢感受街区。</p>
<p><a href="${site}">打开互动地图和公交</a> · <a href="#excursions">周边</a> · <a href="#province">阿利坎特省</a></p>
<h2>阿利坎特市中心</h2>${downtown.join('\n')}
<h2 id="excursions">周边</h2>${around.join('\n')}
<h2 id="province">阿利坎特省</h2>${province}
<p>旅行线索参考用户提供的小红书点点整理。照片作者和许可见各图片下方。</p>
</main></body></html>
`);
