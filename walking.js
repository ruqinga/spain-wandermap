const bounds = [-0.499, 38.336, -0.468, 38.359];

// True when the bundled central Alicante walking graph covers this [lon, lat] point.
export const inWalkingArea = ([x, y]) => x >= bounds[0] && y >= bounds[1] && x <= bounds[2] && y <= bounds[3];

export function metres(a, b) {
  return 111195 * Math.hypot((a[0] - b[0]) * Math.cos((a[1] + b[1]) * Math.PI / 360), a[1] - b[1]);
}

export function movementHeading(previous, coords) {
  if (Number.isFinite(coords.heading)) return coords.heading;
  const next = [coords.longitude, coords.latitude];
  if (!previous || metres(previous.position, next) < Math.max(8, previous.accuracy, coords.accuracy)) return null;
  const east = (next[0] - previous.position[0]) * Math.cos(coords.latitude * Math.PI / 180);
  return (Math.atan2(east, next[1] - previous.position[1]) * 180 / Math.PI + 360) % 360;
}

let graphRequest;
function loadGraph() {
  graphRequest ??= fetch(new URL('./cities/alicante-walk.json', import.meta.url)).then(async response => {
    if (!response.ok) throw new Error('Walking graph HTTP ' + response.status);
    const {nodes, adjacent} = await response.json();
    return {points: nodes.map(point => point.map(value => value / 1e6)), adjacent};
  }).catch(error => {
    graphRequest = null;
    throw error;
  });
  return graphRequest;
}

function snap(points, location) {
  let best = -1;
  let nearest = 175;
  for (let i = 0; i < points.length; i++) {
    const distance = metres(location, points[i]);
    if (distance < nearest) [best, nearest] = [i, distance];
  }
  return best;
}

function leg(graph, start, target) {
  if (start === target) return {ids: [start], length: 0};
  const {points, adjacent} = graph;
  const distance = new Float64Array(points.length).fill(Infinity);
  const parent = new Int32Array(points.length).fill(-1);
  const pending = new Set([start]);
  distance[start] = 0;
  while (pending.size) {
    let current;
    let shortest = Infinity;
    for (const node of pending) {
      if (distance[node] < shortest) [current, shortest] = [node, distance[node]];
    }
    if (current === target) {
      const ids = [];
      for (let node = target; node !== -1; node = parent[node]) ids.push(node);
      return {ids: ids.reverse(), length: shortest};
    }
    pending.delete(current);
    for (const next of adjacent[current]) {
      const cost = shortest + metres(points[current], points[next]);
      if (cost >= distance[next]) continue;
      distance[next] = cost;
      parent[next] = current;
      pending.add(next);
    }
  }
  return null;
}

export async function walkingRoute(stops) {
  if (!stops.every(inWalkingArea)) return null;
  const graph = await loadGraph();
  const nodes = stops.map(location => snap(graph.points, location));
  if (nodes.includes(-1)) return null;
  let length = 0;
  const segments = [];
  const coordinates = [graph.points[nodes[0]]];
  for (let i = 1; i < nodes.length; i++) {
    const path = leg(graph, nodes[i - 1], nodes[i]);
    if (!path) return null;
    length += path.length;
    segments.push(path.length);
    coordinates.push(...path.ids.slice(1).map(id => graph.points[id]));
  }
  return coordinates.length > 1 ? {coordinates, length, segments} : null;
}
