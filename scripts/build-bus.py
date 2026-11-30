"""Extract representative line directions from the Vectalia GTFS archive."""
import csv
import io
import json
import math
import sys
import zipfile
from collections import Counter, defaultdict

archive = zipfile.ZipFile(sys.argv[1])

def rows(table):
    return csv.DictReader(io.TextIOWrapper(archive.open(table + '.txt'), encoding='utf-8-sig'))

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

routes = {row['route_id']: row for row in rows('routes')}
stops = {r['stop_id']: [r['stop_code'] or r['stop_id'], r['stop_name'], float(r['stop_lon']), float(r['stop_lat'])]
         for r in rows('stops')}
groups = defaultdict(Counter)
examples = {}
for trip in rows('trips'):
    group = trip['route_id'], trip['trip_headsign']
    groups[group][trip['shape_id']] += 1
    examples.setdefault((*group, trip['shape_id']), trip['trip_id'])
picked = {group: (shape, examples[(*group, shape)]) for group, counts in groups.items()
          for shape, _ in counts.most_common(1)}
used_trips = {trip for _, trip in picked.values()}
used_shapes = {shape for shape, _ in picked.values()}
sequences, shapes = defaultdict(list), defaultdict(list)
for row in rows('stop_times'):
    if row['trip_id'] in used_trips and row['stop_id'] in stops:
        sequences[row['trip_id']].append((int(row['stop_sequence']), row['stop_id']))
for row in rows('shapes'):
    if row['shape_id'] in used_shapes:
        shapes[row['shape_id']].append((int(row['shape_pt_sequence']),
                                       [round(float(row['shape_pt_lon']), 5), round(float(row['shape_pt_lat']), 5)]))
output = []
for id, route in routes.items():
    directions = [[head, [stop for _, stop in sorted(sequences[trip])],
                   simplify([point for _, point in sorted(shapes[shape])])]
                  for (route_id, head), (shape, trip) in picked.items() if route_id == id and sequences[trip]]
    if directions:
        output.append([route['route_short_name'], route['route_long_name'], directions])
used_stops = {stop for _, _, directions in output for _, stop_ids, _ in directions for stop in stop_ids}
print(json.dumps({'lines': output, 'stops': {id: stops[id] for id in sorted(used_stops)}},
                 ensure_ascii=False, separators=(',', ':')))
