"""Extract line directions and stop timetables from an official GTFS archive."""
import csv
import gzip
import io
import json
import math
import sys
import zipfile
from collections import Counter, defaultdict

def simplify(points):
    if len(points) < 3:
        return points
    a, b = points[0], points[-1]
    dx, dy = b[0] - a[0], b[1] - a[1]
    largest, split = 0, 0
    for i, (x, y) in enumerate(points[1:-1], 1):
        ratio = max(0, min(1, ((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy))) if dx or dy else 0
        distance = math.hypot(x-a[0]-ratio*dx, y-a[1]-ratio*dy)
        if distance > largest:
            largest, split = distance, i
    if largest < 0.000065:
        return [a, b]
    return simplify(points[:split+1])[:-1] + simplify(points[split:])


if sys.version_info < (3, 10):
    sys.exit('Python 3.10 or later is required')
if len(sys.argv) < 2:
    sys.exit('Usage: build-bus.py feed.zip [times.json.gz [metro]], or build-bus.py --area AREA --prefix PREFIX feed.zip')
if any(arg.startswith('--') for arg in sys.argv[1:]):
    from province_transit import main
    main(simplify)
    sys.exit()

if not zipfile.is_zipfile(sys.argv[1]):
    sys.exit(f'Missing or invalid GTFS ZIP: {sys.argv[1]}')
archive = zipfile.ZipFile(sys.argv[1])
required = {'routes.txt', 'stops.txt', 'trips.txt', 'stop_times.txt', 'calendar_dates.txt', 'shapes.txt'}
missing = required.difference(archive.namelist())
if missing:
    sys.exit('Missing GTFS tables: ' + ', '.join(sorted(missing)))


def rows(table):
    with io.TextIOWrapper(archive.open(table + '.txt'), encoding='utf-8-sig') as source:
        yield from csv.DictReader(source)


metro = len(sys.argv) > 3 and sys.argv[3] == 'metro'
routes = {row['route_id']: row for row in rows('routes')
          if not metro or row['route_id'] in {'2083379801', '2083379804'}}
stops = {r['stop_id']: [r.get('stop_code') or r['stop_id'], r['stop_name'], float(r['stop_lon']), float(r['stop_lat'])]
         for r in rows('stops')}
if metro:
    stops = {'gva:' + key: value for key, value in stops.items()}
trips = {r['trip_id']: r for r in rows('trips') if r['route_id'] in routes}
sequences, shapes = defaultdict(list), defaultdict(list)
for row in rows('stop_times'):
    if metro:
        row['stop_id'] = 'gva:' + row['stop_id']
    if row['trip_id'] in trips and row['stop_id'] in stops:
        clock = row['departure_time'] or row['arrival_time']
        h, m, sec = map(int, clock.split(':'))
        sequences[row['trip_id']].append((int(row['stop_sequence']), row['stop_id'], h*3600+m*60+sec))
groups = defaultdict(Counter)
examples, schedules = {}, defaultdict(lambda: defaultdict(set))
services = defaultdict(set)
for row in rows('calendar_dates'):
    if row['exception_type'] == '1':
        services[row['service_id']].add(row['date'])
    elif row['exception_type'] == '2':
        services[row['service_id']].discard(row['date'])
for trip_id, sequence in sequences.items():
    sequence.sort()
    trip = trips[trip_id]
    route = routes[trip['route_id']]
    number = route['route_short_name'].removeprefix('L') if metro else route['route_short_name']
    head = trip.get('trip_headsign') or stops[sequence[-1][1]][1]
    group = trip['route_id'], head
    shape = trip['shape_id']
    groups[group][shape] += 1
    examples.setdefault((*group, shape), trip_id)
    for _, stop, time in sequence:
        schedules[stop][(number, head, trip['service_id'])].add(time)
picked = {group: (shape, examples[(*group, shape)]) for group, counts in groups.items()
          for shape, _ in counts.most_common(1)}
used_shapes = {shape for shape, _ in picked.values()}
for row in rows('shapes'):
    if row['shape_id'] in used_shapes:
        shapes[row['shape_id']].append((int(row['shape_pt_sequence']),
                                       [round(float(row['shape_pt_lon']), 5), round(float(row['shape_pt_lat']), 5)]))
output = []
for id, route in routes.items():
    directions = [[head, [stop for _, stop, _ in sequences[trip]],
                   simplify([point for _, point in sorted(shapes[shape])])]
                  for (route_id, head), (shape, trip) in picked.items() if route_id == id and sequences[trip]]
    if directions:
        number = route['route_short_name'].removeprefix('L') if metro else route['route_short_name']
        title = route['route_long_name'].split('_', 1)[-1]
        output.append([number, title, directions])
used_stops = {stop for _, _, directions in output for _, stop_ids, _ in directions for stop in stop_ids}
print(json.dumps({'lines': output, 'stops': {id: stops[id] for id in sorted(used_stops)}},
                 ensure_ascii=False, separators=(',', ':')))

if len(sys.argv) > 2:
    used_services = {service for stop in used_stops for _, _, service in schedules[stop]}
    timetable = {
        'services': {service: sorted(services[service]) for service in sorted(used_services)},
        'stops': {stop: [[*key, sorted(times)] for key, times in sorted(schedules[stop].items())]
                  for stop in sorted(used_stops)},
    }
    payload = json.dumps(timetable, ensure_ascii=False, separators=(',', ':')).encode()
    with open(sys.argv[2], 'wb') as out:
        out.write(gzip.compress(payload, mtime=0))
