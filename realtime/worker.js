const origin = 'https://ruqinga.github.io';
const upstream = 'https://movilidad.alicante.es/ajax/asm-map/popup/bus-stop/';
const ttl = 25;
const pending = new Map();

const plain = html => html.replace(/<[^>]*>/g, '').replace(/&(?:amp|nbsp|quot|#39);/g, entity =>
  ({'&amp;': '&', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'"})[entity]).trim();

export function parseArrivals(content) {
  const tbody = content.match(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i)?.[1];
  const arrivals = [];
  for (const row of (tbody || '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const [line, destination, eta] = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)]
      .map(cell => plain(cell[1]));
    const minutes = eta?.match(/(\d+)\s+minutos?/i);
    const seconds = eta?.match(/(\d+)\s+segundos?/i);
    if (line && destination && (minutes || seconds)) {
      arrivals.push({line, destination, seconds: Number(minutes?.[1] || 0) * 60 + Number(seconds?.[1] || 0)});
    }
  }
  if (!arrivals.length && !/No hay tiempos de llegada disponibles/i.test(plain(content))) {
    throw new Error('Unrecognized arrivals response');
  }
  return arrivals.sort((a, b) => a.seconds - b.seconds);
}

function json(value, status = 200, maxAge = 0) {
  return Response.json(value, {status, headers: {
    'Access-Control-Allow-Origin': origin,
    'Cache-Control': maxAge ? 'public, max-age=' + maxAge : 'no-store'
  }});
}

async function read(id) {
  const response = await fetch(upstream + id, {
    signal: AbortSignal.timeout(6000), redirect: 'error', headers: {Accept: 'application/json'}
  });
  if (!response.ok) throw new Error('Upstream HTTP ' + response.status);
  const payload = await response.json();
  return {checkedAt: new Date().toISOString(), arrivals: parseArrivals(payload.content)};
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    const id = url.pathname.match(/^\/api\/arrivals\/([1-9]\d{2,4})$/)?.[1];
    const allowed = new Set((env.STOP_IDS || '').split(','));
    if (request.method !== 'GET' || !id || !allowed.has(id)) return json({error: 'not_found'}, 404);

    const cache = globalThis.caches?.default;
    const key = new Request(url.origin + url.pathname);
    const cached = await cache?.match(key);
    if (cached) return cached;

    if (!pending.has(id)) pending.set(id, read(id).finally(() => pending.delete(id)));
    try {
      const result = await pending.get(id);
      const response = json(result, 200, ttl);
      if (cache && context) context.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch {
      return json({error: 'temporarily_unavailable'}, 503);
    }
  }
};
