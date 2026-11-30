"""Build the local pedestrian graph from overlapping OpenStreetMap map API XML extracts."""
import json
import sys
import xml.etree.ElementTree as ET

nodes, ways = {}, {}
for path in sys.argv[1:]:
    root = ET.parse(path).getroot()
    for node in root.iter('node'):
        nodes[node.get('id')] = [round(float(node.get(k))*1e6) for k in ('lon','lat')]
    for way in root.iter('way'):
        ways[way.get('id')] = ([nd.get('ref') for nd in way.findall('nd')],
                              {t.get('k'): t.get('v') for t in way.findall('tag')})

kinds = set('footway pedestrian path steps living_street residential service unclassified tertiary secondary primary track corridor tertiary_link secondary_link primary_link'.split())
denied = {'no', 'private', 'customers', 'permit'}
edges = set()
for refs, tags in ways.values():
    kind = tags.get('highway')
    foot = tags.get('foot')
    if (kind not in kinds or foot in denied or
        (tags.get('access') in denied and foot not in {'yes','designated','permissive'}) or
        tags.get('area') == 'yes' or 'foot:conditional' in tags or 'access:conditional' in tags or
        tags.get('indoor') == 'yes' or tags.get('sidewalk') in {'no','none'} and kind in {'primary','secondary'}):
        continue
    direction = tags.get('oneway:foot')
    for a, b in zip(refs, refs[1:]):
        if a not in nodes or b not in nodes or nodes[a] == nodes[b]:
            continue
        if direction != '-1':
            edges.add((a,b))
        if direction not in {'yes','1','true'}:
            edges.add((b,a))

ids = sorted({node for edge in edges for node in edge}, key=int)
ix = {node:i for i,node in enumerate(ids)}
adjacent = [[] for _ in ids]
for a,b in sorted(edges):
    adjacent[ix[a]].append(ix[b])
print(json.dumps({'nodes': [nodes[i] for i in ids], 'adjacent': adjacent}, separators=(',',':')))
