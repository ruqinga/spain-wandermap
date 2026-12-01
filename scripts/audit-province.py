"""Count in-province routes and stops in the source GTFS ZIPs."""

import argparse
import sys
import zipfile
from pathlib import Path

from province_boundary import BOUNDARY, province_filter
from province_transit import calendar, rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archives', type=Path, nargs='+')
    args = parser.parse_args()
    if not BOUNDARY.is_file():
        parser.error('Missing cities/province/boundary.json. See docs/sources.md.')
    contains = province_filter()
    for path in args.archives:
        if not zipfile.is_zipfile(path):
            parser.error(f'Missing or invalid GTFS ZIP: {path.name}')
        with zipfile.ZipFile(path) as archive:
            try:
                stops = {row['stop_id'] for row in rows(archive, 'stops') if row['stop_lon'] and
                         row['stop_lat'] and contains(float(row['stop_lon']), float(row['stop_lat']))}
                trips = {row['trip_id']: row['route_id'] for row in rows(archive, 'trips')}
                routes = {trips[row['trip_id']] for row in rows(archive, 'stop_times') if row['stop_id'] in stops}
                dates = sorted({date for service in calendar(archive).values() for date in service})
            except KeyError as error:
                parser.error(f'Missing GTFS table or identifier in {path.name}: {error}')
        print(f'{path.name}: {len(routes)} routes, {len(stops)} stops, {dates[0]}–{dates[-1]}')


if __name__ == '__main__':
    if sys.version_info < (3, 10):
        sys.exit('Python 3.10 or later is required')
    main()
