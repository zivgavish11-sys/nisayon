#!/usr/bin/env python3
"""Convert an OSM XML extract (api/0.6/map) into TERRA-HEX board data.

Usage: python3 osm2game.py input.osm output.js LAT LNG RADIUS_M [START_LAT START_LNG]

Coordinates are stored as local meters (x east, y south) around the center,
rounded to 0.1 m, to keep the file small and the game math simple.
"""
import json
import math
import sys
import xml.etree.ElementTree as ET

src, dst = sys.argv[1], sys.argv[2]
LAT0, LNG0, RADIUS = float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110574
KEEP = RADIUS + 250  # keep features a little beyond the board edge


def xy(lat, lng):
    return (round((lng - LNG0) * KX, 1), round(-(lat - LAT0) * KY, 1))


root = ET.parse(src).getroot()
nodes, ways, rels = {}, {}, []
for el in root:
    tags = {t.get('k'): t.get('v') for t in el if t.tag == 'tag'}
    if el.tag == 'node':
        nodes[el.get('id')] = (xy(float(el.get('lat')), float(el.get('lon'))), tags)
    elif el.tag == 'way':
        ways[el.get('id')] = ([n.get('ref') for n in el if n.tag == 'nd'], tags)
    elif el.tag == 'relation':
        rels.append(([(m.get('type'), m.get('ref'), m.get('role')) for m in el if m.tag == 'member'], tags))


def pts_of(refs):
    return [nodes[r][0] for r in refs if r in nodes]


def near(pts):
    return any(math.hypot(x, y) < KEEP for x, y in pts)


def flat(pts):
    out = []
    for x, y in pts:
        out += [x, y]
    return out


def clip_far(pts, lim=2600):
    # keep giant polygons sane: clamp far vertices (only affects drawing outside the board)
    return [(max(-lim, min(lim, x)), max(-lim, min(lim, y))) for x, y in pts]


def area_kind(tags):
    for k in ('landuse', 'leisure', 'natural'):
        v = tags.get(k)
        if v:
            if k == 'natural' and v not in ('water', 'wood', 'scrub', 'wetland', 'grassland'):
                return None
            if k == 'leisure' and v not in ('park', 'pitch', 'playground', 'garden', 'swimming_pool', 'sports_centre', 'recreation_ground'):
                return None
            if v == 'grassland':
                return 'meadow'
            return v
    if tags.get('amenity') == 'parking':
        return 'garages'
    return None


roads, buildings, areas, water, pois, trees = [], [], [], [], [], []
POI_KEYS = ('amenity', 'shop', 'tourism', 'historic', 'man_made', 'office', 'craft', 'leisure', 'power')


def add_poi(tags, x, y):
    for k in POI_KEYS:
        v = tags.get(k)
        if not v:
            continue
        if k == 'power' and v in ('tower', 'pole', 'line', 'minor_line', 'portal'):
            return
        if k == 'leisure' and v in ('park', 'pitch', 'playground', 'garden'):
            return
        if k == 'amenity' and v in ('bench', 'waste_basket', 'parking_entrance', 'drinking_water', 'toilets', 'parking'):
            return
        pois.append([k, v, tags.get('name', ''), x, y])
        return
    if tags.get('highway') == 'bus_stop':
        pois.append(['highway', 'bus_stop', tags.get('name', ''), x, y])


for nid, ((x, y), tags) in nodes.items():
    if not tags or math.hypot(x, y) > KEEP:
        continue
    if tags.get('natural') == 'tree':
        trees += [x, y]
    else:
        add_poi(tags, x, y)

for wid, (refs, tags) in ways.items():
    pts = pts_of(refs)
    if len(pts) < 2 or not near(pts):
        continue
    closed = refs[0] == refs[-1] and len(pts) >= 4
    if 'highway' in tags and tags['highway'] not in ('proposed', 'platform', 'bus_stop'):
        cls = tags['highway']
        if cls == 'construction':
            cls = 'service'
        roads.append([cls, tags.get('name', ''), flat(pts)])
    elif 'building' in tags and closed:
        buildings.append(flat(pts[:-1]))
        if any(k in tags for k in ('amenity', 'shop', 'tourism', 'historic', 'office')):
            cx = sum(p[0] for p in pts[:-1]) / (len(pts) - 1)
            cy = sum(p[1] for p in pts[:-1]) / (len(pts) - 1)
            add_poi(tags, round(cx, 1), round(cy, 1))
    elif 'waterway' in tags:
        water.append([tags['waterway'], flat(pts)])
    elif closed:
        k = area_kind(tags)
        if k:
            areas.append([k, flat(clip_far(pts[:-1]))])
        if any(t in tags for t in ('amenity', 'tourism', 'historic', 'leisure', 'power')):
            cx = sum(p[0] for p in pts[:-1]) / (len(pts) - 1)
            cy = sum(p[1] for p in pts[:-1]) / (len(pts) - 1)
            if math.hypot(cx, cy) < KEEP:
                add_poi(tags, round(cx, 1), round(cy, 1))

# multipolygon relations: stitch outer rings
for members, tags in rels:
    if tags.get('type') != 'multipolygon':
        continue
    k = area_kind(tags)
    if not k:
        continue
    segs = [ways[ref][0] for (t, ref, role) in members if t == 'way' and role in ('outer', '') and ref in ways]
    rings = []
    segs = [s[:] for s in segs if len(s) >= 2]
    while segs:
        ring = segs.pop(0)
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]:
                    ring += s[1:]
                elif s[-1] == ring[-1]:
                    ring += s[::-1][1:]
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = s[::-1][:-1] + ring
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        rings.append(ring)
    for ring in rings:
        pts = pts_of(ring)
        if len(pts) >= 4 and ring[0] == ring[-1] and near(pts):
            areas.append([k, flat(clip_far(pts[:-1]))])

data = {
    'name': 'חולתה',
    'center': [LAT0, LNG0],
    'radius': RADIUS,
    'start': [float(sys.argv[6]), float(sys.argv[7])] if len(sys.argv) > 7 else [LAT0, LNG0],
    'attribution': '© OpenStreetMap contributors (ODbL)',
    'roads': roads, 'buildings': buildings, 'areas': areas, 'water': water, 'pois': pois, 'trees': trees,
}
with open(dst, 'w', encoding='utf-8') as f:
    f.write('/* TERRA-HEX board: Kibbutz Hulata & Yesud HaMa\'ala. Map data (c) OpenStreetMap contributors, ODbL. Generated by tools/osm2game.py */\n')
    f.write('window.TH = window.TH || {};\nTH.MAPDATA = ')
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')
print('roads', len(roads), 'buildings', len(buildings), 'areas', len(areas), 'water', len(water), 'pois', len(pois), 'trees', len(trees) // 2)
for p in pois:
    print('  poi', p)
