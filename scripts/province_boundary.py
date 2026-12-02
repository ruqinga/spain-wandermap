"""Import the simplified Alicante boundary and check points against its rings."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOUNDARY = ROOT / 'cities/province/boundary.json'


def ring_contains(ring, lon, lat):
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > lat) != (y2 > lat) and lon < x1 + (lat - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def province_filter(path=BOUNDARY):
    feature = json.loads(path.read_text(encoding='utf-8'))
    west, south, east, north = feature['bbox']
    polygons = feature['geometry']['coordinates']

    def contains(lon, lat):
        return (west <= lon <= east and south <= lat <= north and any(
            ring_contains(outer, lon, lat) and not any(ring_contains(hole, lon, lat) for hole in holes)
            for outer, *holes in polygons
        ))

    return contains


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('nominatim_geojson', type=Path)
    args = parser.parse_args()
    if not args.nominatim_geojson.is_file():
        parser.error(f'Missing boundary input: {args.nominatim_geojson}')
    source = json.loads(args.nominatim_geojson.read_text(encoding='utf-8'))
    feature = next((f for f in source['features'] if f['properties'].get('osm_id') == 349012
                    and f['properties'].get('osm_type') == 'relation'), None)
    if not feature or feature['geometry']['type'] not in {'Polygon', 'MultiPolygon'}:
        parser.error('Expected polygon geometry for OSM relation 349012')
    geometry = feature['geometry']
    if geometry['type'] == 'Polygon':
        geometry = {'type': 'MultiPolygon', 'coordinates': [geometry['coordinates']]}
    output = {'type': 'Feature', 'bbox': feature['bbox'], 'geometry': geometry, 'properties': {
        'name': 'Provincia de Alicante', 'osmRelation': 349012,
        'attribution': '© OpenStreetMap contributors', 'license': 'ODbL 1.0',
        'source': 'https://www.openstreetmap.org/relation/349012',
    }}
    BOUNDARY.parent.mkdir(parents=True, exist_ok=True)
    BOUNDARY.write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')) + '\n',
                        encoding='utf-8', newline='\n')


if __name__ == '__main__':
    if sys.version_info < (3, 10):
        sys.exit('Python 3.10 or later is required')
    main()
