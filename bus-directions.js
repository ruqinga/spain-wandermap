// The operator route sequence is the source for explicit Ida/Vuelta tags.
const operatorDirection = {
  "01": {
    "CIUDAD ELEGIDA": "outward",
    "SAN GABRIEL": "return"
  },
  "02": {
    "LA FLORIDA": "return"
  },
  "04": {
    "Tanatorio": "return",
    "TÓMBOLA": "outward",
    "CEMENTERIO": "return"
  },
  "06": {
    "ESTACIÓN DE AUTOBUSES": "return"
  },
  "08": {
    "RAMBLA": "return",
    "VIRGEN DEL REMEDIO": "outward"
  },
  "09": {
    "PLAYA SAN JUAN": "outward",
    "AV. OSCAR ESPLA": "return"
  },
  "16": {
    "MERCADILLO TEULADA": "outward",
    "PLAZA DE ESPAÑA": "return"
  },
  "22": {
    "ÓSCAR ESPLÁ": "return",
    "PLAYA SAN JUAN": "outward"
  },
  "28": {
    "CABO HUERTAS": "circular"
  },
  "14": {
    "GRAN VIA SUR": "return",
    "AV.DENIA (JESUITAS)": "outward"
  },
  "22N": {
    "PUERTA DEL MAR": "return",
    "PLAYA SAN JUAN": "outward"
  },
  "192": {
    "ESTADIO RICO PÉREZ": "outward",
    "CIUDAD DE ASIS": "return"
  },
  "23": {
    "C. Jaume II - IES L Allusser": "outward",
    "Av. Óscar Esplá, 27": "return"
  },
  "23N": {
    "C. Jaume II - IES L Allusser": "outward",
    "Pl. Puerta de la Mar, s.n": "return"
  }
};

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
  return (number === '23' || number === '23N') && directionNames[head] || head;
}

export function matchingStops(id) {
  return platformsByStop.get(id) || [id];
}

export const platformKey = id => keysByStop.get(id) || id;

export function directionLabel(number, head, text, city = true) {
  const direction = city && operatorDirection[number]?.[head];
  const key = direction === 'outward' ? 'busOutward' : direction === 'return' ? 'busReturn' :
    direction === 'circular' || (city && number === 'TURI') ? 'busCircular' : 'busTowards';
  return text(key)
    .replace('{destination}', city ? destination(number, head) : head);
}
