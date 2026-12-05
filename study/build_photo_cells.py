#!/usr/bin/env python3
"""Index for the study's in-room place viewer (all) and the study's photograph wall: which live/layers/e cell holds a Commons photo for each map place (source id).
Rerun after live_nav/enrich_layers.py rebuilds layers/e:  python3 study/build_photo_cells.py"""
import json, os, glob
HERE = os.path.dirname(os.path.abspath(__file__)); ED = os.path.join(HERE, '..', 'live', 'layers', 'e')
v = json.load(open(os.path.join(ED, 'index.json')))['v']; by = {}; al = {}
for f in sorted(glob.glob(os.path.join(ED, '*.json'))):
    k = os.path.basename(f)[:-5]
    if k == 'index.json'[:-5]: continue
    d = json.load(open(f))['e']
    ids = [s for s, e in d.items() if isinstance(e, dict) and (e.get('ph') or {}).get('u')]
    if ids: by[k] = ids
    al[k] = [s for s, e in d.items() if isinstance(e, dict) and e]
json.dump({'v': v, 'c': by}, open(os.path.join(HERE, 'photo-cells.json'), 'w'), separators=(',', ':'))
json.dump({'v': v, 'all': al}, open(os.path.join(HERE, 'place-cells.json'), 'w'), separators=(',', ':'))   # loaded on the first place opened
print(len(by), 'cells', sum(map(len, by.values())), 'photos', os.path.getsize(os.path.join(HERE, 'photo-cells.json')), 'bytes')
