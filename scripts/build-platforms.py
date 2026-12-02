"""Build platform membership from known pole codes and reviewed overrides (Python 3.10+)."""

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CITIES = ROOT / 'cities'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def main():
    urban = read(CITIES / 'alicante-bus.json')['stops']
    metro = read(CITIES / 'alicante-metro.json')['stops']
    codes = {stop: ('Alicante', stop) for stop in urban if re.fullmatch(r'[0-9]{4}', stop)}
    codes.update({stop: ('Alicante', code) for stop, code in
                  read(CITIES / 'alicante-vectalia-codes.json').items()})
    parents = {stop: stop for stop in (*urban, *metro)}
    boards = {stop: 'Alicante' for stop in parents}
    originals = defaultdict(list, {stop.removeprefix('gva:'): [stop] for stop in metro})
    index = CITIES / 'province/index.json'
    if index.is_file():
        for area in read(index):
            data = read(index.parent / area['network'])
            for stop in data['stops']:
                if stop in parents or not stop.startswith(area['prefix']):
                    sys.exit(f'Duplicate or invalid stop id: {stop}')
                parents[stop] = stop
                boards[stop] = area['board']
                if area['feed'] == 'gva':
                    originals[stop.removeprefix(area['prefix'])].append(stop)
            if area['board']:
                if 'poleCodes' not in data:
                    sys.exit(f'Missing pole mapping for {area["id"]}. Run scripts/build-vectalia-codes.py first.')
                codes.update({stop: (area['board'], code) for stop, code in data['poleCodes'].items()})

    def root(stop):
        while stop != parents[stop]:
            parents[stop] = parents[parents[stop]]
            stop = parents[stop]
        return stop

    known = defaultdict(list)
    for stop, pole in codes.items():
        if stop not in parents or not re.fullmatch(r'[0-9]{4}', pole[1]):
            sys.exit(f'Invalid pole mapping for {stop}: {pole[1]}')
        known[pole].append(stop)
    for members in known.values():
        for stop in members[1:]:
            parents[stop] = members[0]
    poles = {members[0]: {board: code} for (board, code), members in known.items()}

    source = (ROOT / 'bus-directions.js').read_text(encoding='utf-8')
    match = re.search(r'const sharedStops = (\{[^}]*\});', source)
    if not match:
        sys.exit('Missing sharedStops table in bus-directions.js')
    def merge(first, second, *, source):
        if first not in parents or second not in parents:
            sys.exit(f'Unknown manual platform member: {first}, {second}')
        first_root, second_root = root(first), root(second)
        if first_root == second_root:
            return
        first_codes, second_codes = poles.get(first_root, {}), poles.get(second_root, {})
        incompatible = any(first_codes[board] != second_codes[board]
                           for board in first_codes.keys() & second_codes.keys())
        if incompatible or (source == 'Manual platform pair' and first_codes and second_codes and first_codes != second_codes):
            message = f'{source} contradicts pole codes: {first} = {first_codes}, {second} = {second_codes}'
            if source == 'Manual platform pair':
                sys.exit(message)
            print(message, file=sys.stderr)
            return
        parents[second_root] = first_root
        poles[first_root] = {**first_codes, **second_codes}
        poles.pop(second_root, None)

    for first, second in json.loads(match[1]).items():
        merge(first, second, source='Manual platform pair')
    # A GVA stop_id can recur when the same official feed is split into area files.
    for first, *others in originals.values():
        for second in others:
            merge(first, second, source='Shared GVA stop_id')

    groups = defaultdict(list)
    for stop in sorted(parents):
        groups[root(stop)].append(stop)
    primary = {rep: min(area_codes.items(), key=lambda pole: (pole[0] != 'Alicante', pole[0]))
               for rep, area_codes in poles.items() if area_codes}
    reused_codes = Counter(code for _, code in primary.values())
    platforms = {}
    for rep, members in groups.items():
        key = members[0]
        if rep in primary:
            board, code = primary[rep]
            qualifier = board != 'Alicante' and (reused_codes[code] > 1 or
                         any(boards[stop] == 'Alicante' for stop in members))
            key = f'{board}:{code}' if qualifier else code
        platforms[key] = members
    if len(platforms) != len(groups):
        sys.exit('Platform keys are not unique')
    (CITIES / 'alicante-platforms.json').write_text(
        json.dumps(platforms, sort_keys=True, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    if sys.version_info < (3, 10):
        sys.exit('Python 3.10 or later is required')
    try:
        main()
    except FileNotFoundError as error:
        sys.exit(f'Missing input: {Path(error.filename).name}. See docs/sources.md for rebuild commands.')
