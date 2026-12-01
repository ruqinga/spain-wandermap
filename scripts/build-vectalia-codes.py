"""Link regional (GVA) line 23/23N stops to Vectalia 4-digit stop-pole codes.

The GVA GTFS only carries 10-digit regional identifiers, while Vectalia's stop QR
board (qr.vectalia.es/Alicante/consulta.aspx?p=CODE) expects the code printed on
the pole. AliBus (alibus.es) publishes those codes with each line's ordered stop
list. For every GVA direction we pick the AliBus route of the same line whose
stops lie closest, then take the nearest stop on that route. Matches further than
MAX_METERS are reported and left out.

Usage (run from the repository root):
  curl -o alibus-stops.json https://alibus.es/data/stops-spatial/search-index.json
  curl -o alibus-manifest.json https://alibus.es/data/line-details/manifest.json
  # download the "alicante" url listed in the manifest, e.g.
  curl -o alibus-lines.json https://alibus.es/data/line-details/alicante.<hash>.json
  python scripts/build-vectalia-codes.py alibus-stops.json alibus-lines.json
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MAX_METERS = 60


def distance(a, b):
    """Approximate metres between two (lon, lat) points near Alicante."""
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(38.4)),
                      (a[1] - b[1]) * 110570)


def main(stops_path, lines_path):
    metro = json.loads((ROOT / 'cities/alicante-metro.json').read_text(encoding='utf-8'))
    index = {s['id']: s for s in json.loads(Path(stops_path).read_text(encoding='utf-8'))['stops']}
    info = json.loads(Path(lines_path).read_text(encoding='utf-8'))['lineInfo']
    codes, rejected = {}, []
    for number, _, directions in metro['lines']:
        routes = [[(index[s['id']]['code'], (index[s['id']]['lng'], index[s['id']]['lat']))
                   for s in route['stops'] if s['id'] in index]
                  for route in info[number]['routes'].values()]
        for _, stop_ids, *_ in directions:
            points = [(sid, metro['stops'][sid][2:4]) for sid in stop_ids]

            def nearest(route, point):
                return min(route, key=lambda item: distance(item[1], point))

            route = min(routes, key=lambda r: sum(distance(nearest(r, p)[1], p) for _, p in points))
            for sid, point in points:
                code, where = nearest(route, point)
                gap = distance(where, point)
                if gap > MAX_METERS:
                    rejected.append((sid, code, round(gap)))
                elif codes.setdefault(sid, code) != code:
                    rejected.append((sid, code + ' conflicts with ' + codes[sid], round(gap)))
    for item in rejected:
        print('unmatched', *item, file=sys.stderr)
    out = ROOT / 'cities/alicante-vectalia-codes.json'
    out.write_text(json.dumps(dict(sorted(codes.items())), separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(codes)} of {len(metro["stops"])} regional stops linked -> {out.relative_to(ROOT)}', file=sys.stderr)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
