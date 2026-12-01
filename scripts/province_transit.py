"""GTFS ingestion and metadata for individually downloadable province areas."""

import argparse
import csv
import gzip
import io
import json
import math
import re
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path

from province_boundary import BOUNDARY, province_filter

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'cities/province'
CONFIG = ROOT / 'scripts/province-areas.json'
WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def payload(value):
    return (json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')


def write_json(path, value):
    path.write_bytes(payload(value))


def rows(archive, table, optional=False):
    name = table + '.txt'
    if optional and name not in archive.namelist():
        return
    with io.TextIOWrapper(archive.open(name), encoding='utf-8-sig') as source:
        for row in csv.DictReader(source, skipinitialspace=True):
            yield {key: (value or '').strip() for key, value in row.items() if key is not None}


def calendar(archive):
    dates = defaultdict(set)
    for row in rows(archive, 'calendar', optional=True):
        day, end = [datetime.strptime(row[key], '%Y%m%d').date() for key in ('start_date', 'end_date')]
        while day <= end:
            if row[WEEKDAYS[day.weekday()]] == '1':
                dates[row['service_id']].add(day.strftime('%Y%m%d'))
            day += timedelta(days=1)
    for row in rows(archive, 'calendar_dates', optional=True):
        service = dates[row['service_id']]
        if row['exception_type'] == '1':
            service.add(row['date'])
        elif row['exception_type'] == '2':
            service.discard(row['date'])
    return dates


def area_bbox(stops):
    west = min(stop[2] for stop in stops.values())
    south = min(stop[3] for stop in stops.values())
    east = max(stop[2] for stop in stops.values())
    north = max(stop[3] for stop in stops.values())
    return [west, south, east, north]


def line_shape(shape, sequence, stops, simplify):
    points = [stops[stop][2:] for _, stop, _ in sequence]
    if len(shape) < 2:
        return simplify(points)
    start, end = [min(range(len(shape)), key=lambda i: math.dist(shape[i], point))
                  for point in (points[0], points[-1])]
    if points[0] == points[-1]:
        return simplify(shape)
    return simplify(shape[start:end + 1] if end > start else points)


def ingest(archive, area, prefix, assigned, simplify):
    agencies = set(area.get('agencies', []))
    excludes = set(area.get('excludeRoutes', []))
    routes = {route['route_id']: route for route in rows(archive, 'routes')
              if route['route_id'] not in excludes and (
                  (not agencies and not area.get('remaining')) or route.get('agency_id') in agencies or
                  (area.get('remaining') and route.get('agency_id') not in assigned))}
    contains = province_filter()
    stops, official = {}, {}
    for row in rows(archive, 'stops'):
        if not row['stop_lon'] or not row['stop_lat']:
            continue
        lon, lat = float(row['stop_lon']), float(row['stop_lat'])
        if not contains(lon, lat):
            continue
        raw_id, code = row['stop_id'], row.get('stop_code')
        stop = prefix + raw_id
        stops[stop] = [code or raw_id, row['stop_name'], lon, lat]
        if area.get('officialPoleCodes'):
            candidate = code or raw_id
            if re.fullmatch(r'[0-9]{4}', candidate):
                official[stop] = candidate

    services = calendar(archive)
    trips = {row['trip_id']: row for row in rows(archive, 'trips')
             if row['route_id'] in routes and services[row['service_id']]}
    sequences = defaultdict(list)
    for row in rows(archive, 'stop_times'):
        trip, stop = row['trip_id'], prefix + row['stop_id']
        if trip not in trips or stop not in stops:
            continue
        clock = row.get('departure_time') or row.get('arrival_time')
        if clock:
            hours, minutes, seconds = map(int, clock.split(':'))
            time = hours * 3600 + minutes * 60 + seconds
        else:
            time = None
        sequences[trip].append((int(row['stop_sequence']), stop, time))

    groups, schedules = defaultdict(Counter), defaultdict(lambda: defaultdict(set))
    examples, lines, titles, shapes = {}, {}, {}, defaultdict(list)
    for trip_id, sequence in sequences.items():
        sequence.sort()
        trip = trips[trip_id]
        route = routes[trip['route_id']]
        number = route.get('route_short_name') or route['route_id']
        if area['feed'] == 'gva':
            number = number.removeprefix('L')
        line_id = number if area.get('groupByNumber') else route['route_id']
        title = route['route_long_name'].split('_', 1)[-1] or number
        if area.get('groupByNumber'):
            title = title.removeprefix(number + ' - ')
            titles[line_id] = max(titles.get(line_id, (0, '')), (len(sequence), title))
        head = trip.get('trip_headsign') or stops[sequence[-1][1]][1]
        key = line_id, head
        lines.setdefault(line_id, [number, title, [], line_id])
        shape = trip.get('shape_id', '')
        variant = shape, tuple(stop for _, stop, _ in sequence)
        groups[key][variant] += 1
        examples.setdefault((*key, variant), sequence)
        for _, stop, time in sequence:
            if time is not None:
                schedules[stop][(number, head, trip['service_id'])].add(time)

    picks = {group: counts.most_common(1)[0][0] for group, counts in groups.items()}
    needed_shapes = {shape for shape, _ in picks.values() if shape}
    for row in rows(archive, 'shapes', optional=True):
        if row['shape_id'] in needed_shapes:
            shapes[row['shape_id']].append((int(row['shape_pt_sequence']),
                [round(float(row['shape_pt_lon']), 5), round(float(row['shape_pt_lat']), 5)]))
    geometry = {key: [point for _, point in sorted(points)] for key, points in shapes.items()}
    for (line_id, head), variant in picks.items():
        shape, ids = variant
        sequence = examples[line_id, head, variant]
        lines[line_id][2].append([head, ids, line_shape(geometry.get(shape, []), sequence, stops, simplify)])
    for line_id, (_, title) in titles.items():
        lines[line_id][1] = title

    used = {stop for sequence in sequences.values() for _, stop, _ in sequence}
    stop_output = {stop: stops[stop] for stop in sorted(used)}
    service_ids = {service for entries in schedules.values() for _, _, service in entries}
    timetable = {
        'services': {service: sorted(services[service]) for service in sorted(service_ids)},
        'stops': {stop: [[*key, sorted(times)] for key, times in sorted(schedules[stop].items())]
                  for stop in sorted(schedules)},
    }
    data = {'lines': list(lines.values()), 'stops': stop_output,
            'officialPoleCodes': {stop: official[stop] for stop in sorted(used & official.keys())}}
    return data, timetable


def build_area(file, area, prefix, assigned, date, simplify):
    with zipfile.ZipFile(file) as archive:
        required = {'routes.txt', 'stops.txt', 'trips.txt', 'stop_times.txt'}
        tables = set(archive.namelist())
        missing = required - tables
        if missing or not {'calendar.txt', 'calendar_dates.txt'} & tables:
            raise ValueError('Missing GTFS tables: ' + ', '.join(sorted(missing or {'calendar.txt or calendar_dates.txt'})))
        data, times = ingest(archive, area, prefix, assigned, simplify)
    if not data['stops'] or not times['services']:
        raise ValueError(f'No scheduled stops in the province for {area["id"]}')
    area_id = area['id']
    network_name, times_name = f'{area_id}.json', f'{area_id}-times.json.gz'
    date_lists = list(times['services'].values())
    metadata = {key: area[key] for key in ('id', 'zh', 'es', 'board', 'feed')}
    metadata.update(prefix=prefix, bbox=area_bbox(data['stops']), network=network_name, timetable=times_name,
                    lines=len(data['lines']), stops=len(data['stops']), dataDate=date,
                    start=min(days[0] for days in date_lists), end=max(days[-1] for days in date_lists))
    write_json(OUTPUT / network_name, data)
    with (OUTPUT / times_name).open('wb') as compressed:
        with gzip.GzipFile(filename='', mode='wb', fileobj=compressed, mtime=0) as destination:
            destination.write(payload(times))
    return metadata


def main(simplify):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--area', required=True, help='Area id or "all" for the configured snapshot')
    parser.add_argument('--prefix', help='Stop id namespace for a single area')
    parser.add_argument('--data-date', type=lambda value: datetime.strptime(value, '%Y-%m-%d').date().isoformat(),
                        help='Source snapshot date. Defaults to the ZIP modification date.')
    parser.add_argument('--name-zh')
    parser.add_argument('--name-es')
    parser.add_argument('archives', type=Path, nargs='+', help='For "all", provide GVA then FGV ZIP')
    args = parser.parse_args()
    for file in [BOUNDARY, CONFIG, *args.archives]:
        if not file.is_file():
            parser.error(f'Missing input: {file.name}. See docs/sources.md.')
    for file in args.archives:
        if not zipfile.is_zipfile(file):
            parser.error(f'Invalid GTFS ZIP: {file.name}')

    specs = read_json(CONFIG)
    assigned = {agency for spec in specs for agency in spec.get('agencies', [])}
    all_areas = args.area == 'all'
    if all_areas:
        if len(args.archives) != 2 or args.prefix or not args.data_date:
            parser.error('For all areas, pass --data-date and both the GVA and FGV ZIPs')
        areas = specs
        files = dict(zip(('gva', 'tram'), args.archives))
    else:
        if len(args.archives) != 1 or not args.prefix or not re.fullmatch(r'[a-z0-9-]+:', args.prefix):
            parser.error('For a single area, pass one ZIP and a --prefix ending in a colon')
        if not re.fullmatch(r'[a-z0-9-]+', args.area) or args.prefix in {'gva:', 'municipal:'}:
            parser.error('Use a lowercase area id and a unique province prefix')
        fallback = {'id': args.area, 'zh': args.name_zh or args.area, 'es': args.name_es or args.area,
                    'board': None, 'feed': 'other'}
        areas = [next((spec for spec in specs if spec['id'] == args.area), fallback)]
        files = {areas[0]['feed']: args.archives[0]}

    index = OUTPUT / 'index.json'
    existing = [] if all_areas or not index.is_file() else read_json(index)
    updates = []
    for spec in areas:
        file = files[spec['feed']]
        date = args.data_date or datetime.fromtimestamp(file.stat().st_mtime).date().isoformat()
        prefix = args.prefix or spec['id'] + ':'
        if any(entry['id'] != spec['id'] and entry['prefix'] == prefix for entry in existing):
            parser.error(f'Prefix already used by another area: {prefix}')
        try:
            entry = build_area(file, spec, prefix, assigned, date, simplify)
        except ValueError as error:
            parser.error(str(error))
        updates.append(entry)
        print(f'{entry["id"]}: {entry["lines"]} lines, {entry["stops"]} stops, {entry["start"]}–{entry["end"]}')
    updated = {entry['id']: entry for entry in [*existing, *updates]}
    write_json(index, list(updated.values()))
