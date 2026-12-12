// Read the stops of a route shared from Google Maps.
// A full link carries the stops in its path (names or "lat,lng") and usually their coordinates in the
// "data=" part; short share links (maps.app.goo.gl) only redirect there and need the worker to expand them.

// The first web address in pasted text; the Google Maps app shares "Title https://maps.app.goo.gl/…".
export function extractUrl(text) {
  const match = /https?:\/\/[^\s<>"']+/.exec(String(text || ''));
  if (!match) return null;
  try { return new URL(match[0].replace(/[),.;]+$/, '')); } catch { return null; }
}

const googleHost = host => /(^|\.)google\.[a-z.]+$/.test(host);
export const isShortLink = url => url.hostname === 'maps.app.goo.gl' ||
  (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps')) || url.hostname === 'g.co';

const number = value => Number.parseFloat(value);
const coordinate = ([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
// "38.3452,-0.4815" as a stop label.
function pointOf(text) {
  const match = /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/.exec(text);
  const value = match && [number(match[1]), number(match[2])];
  return value && coordinate(value) ? [value[1], value[0]] : null;
}
const label = segment => decodeURIComponent(segment.replace(/\+/g, ' ')).trim();

// The "data=" value is a flattened message: "!4m13" opens a message whose next 13 tokens belong to it.
function tree(data) {
  const tokens = data.split('!').filter(Boolean);
  let index = 0;
  function read(count) {
    const nodes = [];
    while (count > 0 && index < tokens.length) {
      const match = /^(\d+)([a-z])(.*)$/.exec(tokens[index++]);
      count--;
      if (!match) continue;
      const node = {key: Number(match[1]), type: match[2], value: match[3]};
      if (node.type === 'm') {
        const size = Number(node.value);
        node.children = read(size);
        count -= size;
      }
      nodes.push(node);
    }
    return nodes;
  }
  return read(Infinity);
}

// Directions are the innermost "4m" message holding "1m" waypoints; each waypoint may hold "2m" with 1d=lng, 2d=lat.
function dataWaypoints(data) {
  let found = null;
  const visit = nodes => {
    for (const node of nodes) {
      if (node.type !== 'm') continue;
      if (node.key === 4 && node.children.some(child => child.key === 1 && child.type === 'm')) found = node;
      visit(node.children);
    }
  };
  visit(tree(data));
  if (!found) return [];
  return found.children.filter(child => child.key === 1 && child.type === 'm').map(waypoint => {
    let point = null;
    const look = nodes => {
      for (const node of nodes) {
        if (node.type === 'm' && node.key === 2) {
          const lng = number(node.children.find(child => child.key === 1 && child.type === 'd')?.value);
          const lat = number(node.children.find(child => child.key === 2 && child.type === 'd')?.value);
          if (coordinate([lat, lng])) point = [lng, lat];
        }
        if (node.type === 'm' && !point) look(node.children);
      }
    };
    look(waypoint.children);
    return point;
  });
}

// Stops as [{label, point}] in route order; point is [lng, lat] or null when only a name is known.
// Empty labels (Google's "your location") are dropped.
export function parseGoogleRoute(url) {
  if (!googleHost(url.hostname) || !url.pathname.startsWith('/maps')) return null;
  const params = url.searchParams;
  if (params.get('api') === '1' && (params.has('destination') || params.has('origin'))) {
    const labels = [params.get('origin'), ...(params.get('waypoints') || '').split('|'), params.get('destination')];
    return labels.map(text => (text || '').trim()).filter(Boolean).map(text => ({label: text, point: pointOf(text)}));
  }
  const parts = url.pathname.split('/');
  const data = parts.find(part => part.startsWith('data='))?.slice(5) || '';
  const dir = parts.indexOf('dir');
  if (dir >= 0) {
    const segments = parts.slice(dir + 1).filter(part => !part.startsWith('@') && !part.startsWith('data=')).map(label);
    while (segments.length && !segments.at(-1)) segments.pop();
    const points = dataWaypoints(decodeURIComponent(data));
    return segments.map((text, index) => ({
      label: text, point: pointOf(text) || (points.length === segments.length ? points[index] : null)
    })).filter(stop => stop.label || stop.point);
  }
  const place = parts.indexOf('place');
  if (place >= 0 && parts[place + 1]) {
    const lat = number(/!3d(-?\d+\.\d+)/.exec(data)?.[1]);
    const lng = number(/!4d(-?\d+\.\d+)/.exec(data)?.[1]);
    const text = label(parts[place + 1]);
    return [{label: text, point: coordinate([lat, lng]) ? [lng, lat] : pointOf(text)}];
  }
  const query = params.get('q') || params.get('query');
  return query ? [{label: query, point: pointOf(query)}] : null;
}

// The short name of a stop: "Castillo de Santa Bárbara, Alicante" → "Castillo de Santa Bárbara".
// A bare "lat,lng" stays whole.
export const shortName = text => pointOf(text) ? text.replace(/\s*,\s*/, ', ').trim() : text.split(',')[0].trim();
