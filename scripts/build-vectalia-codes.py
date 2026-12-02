"""Link official GTFS stops to Vectalia four-digit stop-pole codes.

The GVA GTFS only carries 10-digit regional identifiers, while Vectalia's stop QR
board (qr.vectalia.es/Alicante/consulta.aspx?p=CODE) expects the code printed on
the pole. AliBus (alibus.es) publishes those codes with each line's ordered stop
list. For every GVA direction we pick the AliBus route of the same line whose
stops lie closest, then take the nearest stop on that route. Matches further than
MAX_METERS are reported and left out.

Legacy Alicante 23/23N: build-vectalia-codes.py stops.json alicante-lines.json
Province: build-vectalia-codes.py --province CACHE_DIRECTORY
The download commands and source restrictions are in docs/sources.md.
"""
import argparse
import json
import math
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

from province_transit import CONFIG, OUTPUT, read_json, write_json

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


def match_area(data, indexed_stops, line_details, scope):
    def line_key(number):
        return number.upper().replace('-', '')

    def indexed_stop(raw_id):
        key = str(raw_id)
        if scope != 'alicante' and '__' not in key:
            key = scope + '__' + key
        return indexed_stops.get(key)

    official = data.get('officialPoleCodes', {})
    codes = dict(official)
    details = {line_key(number): line['routes'] for number, line in line_details.items()}
    proposals = {}
    rejected = []
    for number, _, directions, _ in data['lines']:
        options = []
        for route in details.get(line_key(number), {}).values():
            candidates = []
            for entry in route['stops']:
                reference = indexed_stop(entry['id'])
                if reference:
                    candidates.append((reference['code'], (reference['lng'], reference['lat'])))
            if candidates:
                options.append(candidates)
        for head, stop_ids, _ in directions:
            unmatched = [stop for stop in stop_ids if stop not in official]
            if not options:
                rejected.extend((stop, number, head, 'no same-line route') for stop in dict.fromkeys(unmatched))
                continue
            points = [data['stops'][stop][2:] for stop in stop_ids]
            closest = min(
                ([min((distance(point, coords), str(code)) for code, coords in route) for point in points]
                 for route in options), key=lambda values: sum(gap for gap, _ in values))
            for stop, (gap, code) in zip(stop_ids, closest):
                if stop in official:
                    continue
                if gap > MAX_METERS:
                    rejected.append((stop, number, head, f'pole {code} at {gap:.1f} m'))
                elif not re.fullmatch(r'[0-9]{4}', code):
                    rejected.append((stop, number, head, f'{code} is not a four-digit pole'))
                else:
                    proposals.setdefault(stop, []).append((code, number, head, gap))
    for stop, options in proposals.items():
        distinct = {entry[0] for entry in options}
        if len(distinct) == 1:
            codes[stop] = options[0][0]
        else:
            rejected.extend((stop, number, head, f'conflicting pole {code} at {gap:.1f} m')
                            for code, number, head, gap in options)
    for stop in sorted(set(data['stops']) - codes.keys() - {row[0] for row in rejected}):
        rejected.append((stop, '', '', 'no representative line direction to match'))
    return codes, len(official), rejected


def province(cache):
    manifest = read_json(cache / 'alibus-manifest.json')['areas']
    stops = {stop['id']: stop for stop in read_json(cache / 'alibus-stops.json')['stops']}
    specs = {spec['id']: spec for spec in read_json(CONFIG)}
    for entry in read_json(OUTPUT / 'index.json'):
        area_id = entry['id']
        network = OUTPUT / entry['network']
        data = read_json(network)
        scope = specs.get(area_id, {}).get('aliBusArea')
        if not entry['board']:
            print(f'{area_id}: {len(data["stops"])} stops, no pole matching (no Vectalia board)')
            continue
        details = {}
        if scope:
            if scope not in manifest:
                sys.exit(f'Missing AliBus manifest entry for {scope}')
            filename = Path(urlparse(manifest[scope]['url']).path).name
            details = read_json(cache / filename)['lineInfo']
        codes, official_count, rejected = match_area(data, stops, details, scope)
        data['poleCodes'] = dict(sorted(codes.items()))
        write_json(network, data)
        print(f'{area_id}: {len(codes)} of {len(data["stops"])} linked '
              f'({official_count} official, {len(codes) - official_count} AliBus), '
              f'{len(rejected)} rejected observations at {len({item[0] for item in rejected})} stops')
        for rejection in rejected:
            print('unmatched', area_id, *rejection, sep='\t', file=sys.stderr)


if __name__ == '__main__':
    if sys.version_info < (3, 10):
        sys.exit('Python 3.10 or later is required')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--province', type=Path, help='Cache directory with the AliBus manifest and inputs')
    parser.add_argument('legacy', type=Path, nargs='*')
    args = parser.parse_args()
    try:
        if args.province and not args.legacy:
            province(args.province)
        elif not args.province and len(args.legacy) == 2:
            main(*args.legacy)
        else:
            parser.error('Pass --province CACHE_DIRECTORY or the two legacy AliBus inputs')
    except FileNotFoundError as error:
        parser.error(f'Missing input: {Path(error.filename).name}. See docs/sources.md.')
