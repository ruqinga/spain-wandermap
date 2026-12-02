// GTFS gives street names for these 23/23N termini. Show the destination city.
const directionNames = {
  'C. Jaume II - IES L Allusser': 'Mutxamel',
  'Av. Óscar Esplá, 27': 'Alicante',
  'Pl. Puerta de la Mar, s.n': 'Alicante'
};

// A platform can have a separate identifier in the urban and regional feeds.
const sharedStops = {
  "2507": "gva:5025230109", "4025": "gva:5025230110",
  "2510": "gva:5025230113", "2511": "gva:5025230115", "2512": "gva:5025230116",
  "2513": "gva:5025230117", "2515": "gva:5025230119", "2565": "gva:5025230219",
  "2566": "gva:5025230220", "2567": "gva:5025230221", "2568": "gva:5025230222",
  "2570": "gva:5025230224", "2571": "gva:5025230225", "4065": "gva:57050239229"
};

const platformsByStop = new Map();
const keysByStop = new Map();

export function installPlatforms(platforms) {
  platformsByStop.clear();
  keysByStop.clear();
  for (const [key, members] of Object.entries(platforms)) {
    for (const id of members) {
      platformsByStop.set(id, members);
      keysByStop.set(id, key);
    }
  }
}

export function destination(number, head) {
  if (number === '14' && head === 'GRAN VIA SUR') return 'Gran Vía Sur';
  return (number === '23' || number === '23N') && directionNames[head] || head;
}

export function matchingStops(id) {
  return platformsByStop.get(id) || [id];
}

export const platformKey = id => keysByStop.get(id) || id;
