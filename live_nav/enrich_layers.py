#!/usr/bin/env python3
"""Detail-card enrichment for the /live/ Markers + Cemeteries layers -> live/layers/e/<tile>.json (lazy, per tile).

Only lawfully reusable sources, each credited in the card:
  * Michigan Historical Markers (Michigan History Center / DNR ArcGIS service): title, inscription, years, marker photos
    attached to the marker record. Public record, "no restrictions on the use, reproduction, or distribution".
  * NPS National Register "listed" spreadsheet (data-downloads page): listed date, areas/level of significance,
    category, NHL date, other names, NARA nomination link. US federal, public domain.
  * Wikidata (CC0): description, inception, architectural style, Commons image (P18), burials (P119), matched by ID only
    (NRHP ref P649, or the OSM wikidata tag, or for cemeteries an exact-name match within 400 m).
  * Wikimedia Commons: photos with author + license from the file's own metadata. Geosearch photos need a strong
    name match in the file title, never just proximity. A Commons file whose title,
    filename or (when fetched) categories name a house/residence, or a different building,
    is never attached to a cemetery, marker, historic district, or other unmatched place
    (photo_match.py). Official later names on a Wikidata-matched item are kept.
  * English Wikipedia intro (CC BY-SA 4.0), first 2 sentences, only for an ID-matched Wikidata item.
  * OpenStreetMap tags (ODbL): website, opening hours, denomination/religion, start date.
Never used: HMdb, Find a Grave, Google images.
Usage: python3 enrich_layers.py [--layers ../path/to/live/layers]
"""
import concurrent.futures as cf, html, json, math, os, re, sys, time, urllib.parse, urllib.request
try:
    from photo_match import reject_reason
except ImportError:
    def reject_reason(*a, **k): return None
HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'layers_raw'); EN = os.path.join(RAW, 'enrich')
LAYERS = sys.argv[sys.argv.index('--layers') + 1] if '--layers' in sys.argv else os.path.join(HERE, '..', 'hidden-preview', 'live', 'layers')
UA = 'TwistedDeeds-live-layers/1.0 (GrymmDupp@users.noreply.github.com)'
MI_ATT = 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/Historical_Markers_Public_View/FeatureServer/0/{oid}/attachments/{aid}'
ERA = {1: 'Native People and the French (before 1760)', 2: 'Revolution and War (1760-1815)', 3: 'Statehood Era (1815-1860)', 4: 'Civil War and After (1860-1875)',
       5: 'Industry and Invention (1875-1915)', 6: 'Two World Wars and the Depression (1915-1945)', 7: 'Post WWII (1945-1970)', 8: 'Modern Era (after 1970)'}

def get(url, data=None, tries=6, timeout=60):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': UA})
            return json.loads(urllib.request.urlopen(req, timeout=timeout).read())
        except Exception as e:
            time.sleep(3 + i * 4)
    return None

def hav(a, b, c, d):
    r = math.pi / 180; x = math.sin((c - a) * r / 2) ** 2 + math.cos(a * r) * math.cos(c * r) * math.sin((d - b) * r / 2) ** 2
    return 2 * 3958.8 * math.asin(math.sqrt(x))

def cache(name, fn):
    p = os.path.join(EN, name)
    if os.path.exists(p): return json.load(open(p))
    v = fn(); json.dump(v, open(p, 'w')); return v

def val(b, k): return b[k]['value'] if k in b else None
def qid(u): return u.rsplit('/', 1)[-1] if u else None
def file_of(u):  # Commons Special:FilePath URL or "File:x" -> "File:x"
    if not u: return None
    u = urllib.parse.unquote(u)
    if 'Special:FilePath/' in u: return 'File:' + u.split('Special:FilePath/')[1].replace('_', ' ')
    if u.startswith('File:'): return u.replace('_', ' ')
    return None
def year(s):
    m = re.match(r'^\+?(-?\d{4})', s or ''); return m.group(1) if m else None

STOP = {'the', 'a', 'of', 'and', 'at', 'in', 'on', 'st', 'mi', 'michigan', 'ohio', 'indiana', 'historic', 'historical', 'site', 'marker', 'state',
        'cemetery', 'museum', 'house', 'home', 'building', 'church', 'district', 'memorial', 'park', 'old', 'new', 'jpg', 'jpeg', 'png', 'file', 'tif'}
def toks(s): return [t for t in re.findall(r'[a-z0-9]+', (s or '').lower()) if t not in STOP and len(t) > 1]
TYPEWORD = {'M': ('marker', 'historical', 'sign', 'plaque'), 'K': ('marker', 'sign', 'plaque'), 'U': ('museum', 'house', 'home'), 'N': (), 'C': ('cemetery', 'graveyard', 'burial')}
BAD = re.compile(r'\b(map|logo|seal|flag|locator|diagram|plan|chart|svg|coat of arms|signature)\b', re.I)
def strong_match(name, typ, title):
    if BAD.search(title) or not re.search(r'\.(jpe?g|png|webp|tiff?)$', title, re.I): return False
    nt, tt = toks(name), set(re.findall(r'[a-z0-9]+', title.lower()))
    if not nt: return False
    if not all(t in tt for t in nt): return False
    if len(nt) >= 2: return True
    if len(nt[0]) < 4: return False
    words = set(re.findall(r'[a-z]+', name.lower())) | set(TYPEWORD.get(typ, ()))
    return any(w in tt for w in words if w in STOP or w in TYPEWORD.get(typ, ()))

def main():
    # --- items from the tiles
    T = os.path.join(LAYERS, 't'); items = {}
    for f in sorted(os.listdir(T)):
        for r in json.load(open(os.path.join(T, f)))['f']:
            srcs = r[5].split('|')
            items[srcs[0]] = {'tile': f[:-5], 'lat': r[0], 'lon': r[1], 'n': r[2], 't': r[3], 'r': r[4], 's': srcs}
    print('items', len(items))
    # --- Michigan markers
    mi = {}; att = json.load(open(os.path.join(EN, 'mi_attach.json'))); photos = {}
    for x in json.load(open(os.path.join(EN, 'mi_photos.json')))['features']:
        a = x['attributes']; photos.setdefault((a['hmglobalid'] or '').strip('{}').lower(), []).append(a)
    for f in json.load(open(os.path.join(EN, 'mi_full.json')))['features']:
        a = f['attributes']; mi[a['markerid'] or str(a['OBJECTID'])] = a
    # --- NRHP spreadsheet
    import openpyxl
    nr = {}
    wb = openpyxl.load_workbook(os.path.join(EN, 'nr_listed.xlsx'), read_only=True)
    for r in wb.worksheets[0].iter_rows(min_row=2, values_only=True):
        if r[3] in ('MICHIGAN', 'OHIO', 'INDIANA', 'ILLINOIS'): nr[str(r[0]).strip()] = r
    # --- Wikidata
    wdn = {}
    for b in json.load(open(os.path.join(EN, 'wd_nrhp.json')))['results']['bindings']:
        d = wdn.setdefault(val(b, 'ref'), {'q': qid(val(b, 'item')), 'style': set()})
        for k in ('img', 'desc', 'inc', 'wp'):
            if val(b, k) and not d.get(k): d[k] = val(b, k)
        if val(b, 'styleLabel'): d['style'].add(val(b, 'styleLabel'))
    wdq = {}
    for b in json.load(open(os.path.join(EN, 'wd_osm.json'))):
        d = wdq.setdefault(qid(val(b, 'item')), {'style': set()})
        for k in ('img', 'desc', 'inc', 'wp', 'cat'):
            if val(b, k) and not d.get(k): d[k] = val(b, k)
        if val(b, 'styleLabel'): d['style'].add(val(b, 'styleLabel'))
    wdc = {}
    for b in json.load(open(os.path.join(EN, 'wd_cem.json')))['results']['bindings']:
        q = qid(val(b, 'item')); d = wdc.setdefault(q, {'style': set(), 'label': val(b, 'itemLabel'), 'n': int(val(b, 'n') or 0)})
        m = re.match(r'Point\(([-\d.]+) ([-\d.]+)\)', val(b, 'loc') or '')
        if m: d['lat'], d['lon'] = float(m.group(2)), float(m.group(1))
        for k in ('img', 'desc', 'inc', 'wp', 'cat'):
            if val(b, k) and not d.get(k): d[k] = val(b, k)
    bur = {}
    for b in json.load(open(os.path.join(EN, 'wd_burials.json')))['results']['bindings']:
        bur.setdefault(qid(val(b, 'item')), {})[qid(val(b, 'p'))] = (val(b, 'pLabel'), val(b, 'pDesc'), int(val(b, 'sl') or 0))
    # --- OSM tags
    osm = {}
    for fn in ('horton-150.osm_mark.json', 'horton-150.osm_cem.json'):
        for e in json.load(open(os.path.join(RAW, fn)))['elements']: osm['o:' + e['type'][0] + str(e['id'])] = e.get('tags', {})
    # cemetery name index for Wikidata cemeteries (exact name, within 400 m)
    cem_by_name = {}
    for q, d in wdc.items():
        if d.get('label') and 'lat' in d: cem_by_name.setdefault(d['label'].lower(), []).append((q, d))

    nr_by_city = {}
    for ref, r in nr.items():
        if r[5] and r[3] == 'MICHIGAN' or r[3] in ('OHIO', 'INDIANA'): nr_by_city.setdefault(str(r[5] or '').strip().lower(), []).append((ref, r))
    mcity = [(a.get('ESRIGNSS_LATITUDE') or 0, a.get('ESRIGNSS_LONGITUDE') or 0, a.get('markerlocationcity')) for a in mi.values() if a.get('markerlocationcity')]
    mcity = [(f['geometry']['y'], f['geometry']['x'], f['attributes']['markerlocationcity']) for f in json.load(open(os.path.join(EN, 'mi_full.json')))['features'] if f.get('geometry') and f['attributes'].get('markerlocationcity')]
    def near_city(it):
        best = None
        for la, lo, c in mcity:
            if abs(la - it['lat']) < 0.03 and abs(lo - it['lon']) < 0.04:
                d = hav(it['lat'], it['lon'], la, lo)
                if d < 2 and (not best or d < best[0]): best = (d, c)
        return best[1] if best else None
    out = {}; need_geo = []; files = set(); wps = set()
    for sid, it in items.items():
        e = {}; facts = []; links = []; wd = None; q = None
        tags = {}
        for s in it['s']:
            if s.startswith('o:'): tags = osm.get(s, {}) or tags
        if tags.get('wikidata'): q = tags['wikidata'].split(';')[0].strip(); wd = wdq.get(q) or wdc.get(q)
        # Michigan marker
        msrc = next((s[2:] for s in it['s'] if s.startswith('m:')), None)
        if msrc and msrc in mi:
            a = mi[msrc]
            t1, t2 = (a.get('markertitlefront') or '').strip(), (a.get('markertitleback') or '').strip()
            d1, d2 = (a.get('markerdescfront') or '').strip(), (a.get('markerdescback') or '').strip()
            if t1: e['ti'] = t1
            ins = [[t1, d1]] if d1 else []
            if d2: ins.append([t2 if t2 and t2 != t1 else '', d2])
            if ins: e['ins'] = ins
            if a.get('markerid'): facts.append(['Marker no.', a['markerid']])
            if a.get('registrylistingyear'): facts.append(['State Register', str(a['registrylistingyear'])])
            if a.get('erecteddate'): facts.append(['Marker erected', str(a['erecteddate'])])
            if a.get('significantdate') in ERA: facts.append(['Era', ERA[a['significantdate']]])
            if a.get('markerlocationaddress'): facts.append(['Address', ', '.join(x for x in (a['markerlocationaddress'], a.get('markerlocationcity')) if x)])
            atts = [x for x in att.get(str(a['OBJECTID']), []) if (x.get('contentType') or '').startswith('image/')]
            atts.sort(key=lambda x: (x.get('keywords') != 'MHCMichiganHistoricalMarkers_image', x['id']))
            if atts:
                by = {p.get('imageby') for p in photos.get((a.get('globalid') or '').strip('{}').lower(), [])}
                by = [b for b in by if b and b not in ('Unknown', 'ArcGIS Collector', 'Commissioner')]
                alt = re.sub(r'(_\d+)?\.(jpe?g|png)$', '', atts[0]['name'], flags=re.I)
                e['ph'] = {'u': MI_ATT.format(oid=a['OBJECTID'], aid=atts[0]['id']) + '?w=640', 'l': 'https://gis-michigan.opendata.arcgis.com/maps/f3135a1337674b67b5af123eb41d6738',
                           'a': ('Photo by ' + by[0] + ', ' if len(by) == 1 else 'Photo: ') + 'Michigan History Center / DNR', 'lic': 'Public record, no use restrictions',
                           'alt': alt if not re.match(r'^(MHC|IMG|DSC|image)', alt, re.I) else 'Michigan historical marker: ' + it['n'], 'src': 'Michigan Historical Markers'}
        # National Register
        nsrc = next((s[2:] for s in it['s'] if s.startswith('n:')), None)
        if not nsrc and it['t'] in ('U', 'K'):
            city = (tags.get('addr:city') or near_city(it) or '').lower()
            nt = toks(it['n'])
            if city and nt:
                for ref, r in nr_by_city.get(city, []):
                    rt = set(toks(str(r[2])))
                    if rt and set(nt) == rt: nsrc = ref; break
        if nsrc:
            r = nr.get(nsrc)
            if r:
                if r[19]: facts.append(['Listed', r[19].strftime('%b %-d, %Y')])
                if r[20]: facts.append(['National Historic Landmark', r[20].strftime('%Y')])
                if r[11]: facts.append(['Significance', '; '.join(x.strip().title() for x in str(r[11]).split(';') if x.strip())])
                lv = [n for n, i in (('International', 14), ('National', 15), ('State', 16), ('Local', 17)) if str(r[i]) == 'True']
                if lv: facts.append(['Level', ', '.join(lv)])
                if r[12]: facts.append(['Category', str(r[12]).title()])
                if r[21]: facts.append(['Also known as', '; '.join(x.strip() for x in str(r[21]).split(';') if x.strip())[:120]])
                if r[6] and not r[9]: facts.append(['Address', ', '.join(x for x in (str(r[6]).strip(), (r[5] or '').strip()) if x)])
                if r[13]: links.append(['Nomination file (National Archives)', r[13]])
                e['pv'] = 1 if str(r[12]).upper() == 'BUILDING' else 0
            w = wdn.get(nsrc)
            if w: wd, q = w, w['q']
        if wd:
            if wd.get('desc'): e['d'] = wd['desc']
            if wd.get('inc') and year(wd['inc']): facts.append(['Founded' if it['t'] == 'C' else 'Built', year(wd['inc'])])
            if wd.get('style'): facts.append(['Style', ', '.join(sorted(wd['style']))[:100]])
            if wd.get('wp'): e['wp'] = wd['wp']; wps.add(wd['wp'])
            if wd.get('img') and 'ph' not in e: e['_f'] = file_of(wd['img'])
            if q: links.append(['Wikidata', 'https://www.wikidata.org/wiki/' + q])
        # Cemeteries
        if it['t'] == 'C':
            cq = q if q in wdc else None
            if not cq and it['n'] and it['n'] != 'Cemetery':
                for qq, d in cem_by_name.get(it['n'].lower(), []):
                    if hav(it['lat'], it['lon'], d['lat'], d['lon']) < 0.25: cq = qq; break
            if cq:
                d = wdc[cq]
                if not wd:
                    if d.get('desc'): e['d'] = d['desc']
                    if d.get('inc') and year(d['inc']): facts.append(['Founded', year(d['inc'])])
                    if d.get('wp'): e['wp'] = d['wp']; wps.add(d['wp'])
                    if d.get('img') and 'ph' not in e: e['_f'] = file_of(d['img'])
                    links.append(['Wikidata', 'https://www.wikidata.org/wiki/' + cq])
                b = sorted(bur.get(cq, {}).values(), key=lambda x: -x[2])
                if b:
                    e['bu'] = [[x[0], x[1] or ''] for x in b[:6] if x[0] and not re.match(r'^Q\d+$', x[0])]
                    e['bn'] = len(b)
                if d.get('cat'): links.append(['Commons category', 'https://commons.wikimedia.org/wiki/Category:' + urllib.parse.quote(d['cat'].replace(' ', '_'))])
            if tags.get('start_date') and not any(f[0] == 'Founded' for f in facts) and year(tags['start_date']): facts.append(['Founded', year(tags['start_date'])])
            den = tags.get('denomination') or tags.get('religion')
            if den and den not in ('none', 'multifaith', 'yes'): facts.append(['Denomination' if tags.get('denomination') else 'Religion', den.replace('_', ' ').title()])
            if tags.get('operator'): facts.append(['Operator', tags['operator'][:80]])
            if tags.get('landuse') == 'cemetery' and tags.get('cemetery'): pass
        # Museums / OSM extras
        if tags.get('opening_hours'): e['hrs'] = tags['opening_hours'][:120]
        web = tags.get('website') or tags.get('contact:website') or tags.get('url')
        if web and re.match(r'^https?://', web): links.insert(0, ['Website', web])
        if tags.get('start_date') and it['t'] != 'C' and year(tags['start_date']) and not any(f[0] == 'Built' for f in facts): facts.append(['Built', year(tags['start_date'])])
        if 'ph' not in e and '_f' not in e:
            fc = file_of(tags.get('wikimedia_commons')) or file_of(tags.get('image')) if (tags.get('wikimedia_commons', '').startswith('File:') or 'Special:FilePath' in tags.get('image', '') or tags.get('image', '').startswith('File:')) else None
            if fc: e['_f'] = fc
        if '_f' in e and e['_f']: files.add(e['_f'])
        elif 'ph' not in e and it['t'] in ('M', 'N', 'U', 'K') or (it['t'] == 'C' and it['r'] >= 2) or (it['t'] == 'C' and 'bu' in e):
            if 'ph' not in e: need_geo.append(sid)
        if facts: e['f'] = facts
        if links: e['lk'] = links
        if e: out[sid] = e
    print('geosearch needed', len(need_geo), 'id-matched files', len(files))
    # --- Commons geosearch with strong name match
    def geo(sid):
        it = items[sid]
        u = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'list': 'geosearch', 'gscoord': f"{it['lat']}|{it['lon']}",
            'gsradius': 300 if it['t'] == 'C' else 150, 'gsnamespace': 6, 'gslimit': 50, 'format': 'json'})
        d = get(u); res = (d or {}).get('query', {}).get('geosearch', []) if d else None
        return sid, res
    geoc = cache('commons_geo.json', lambda: {})
    todo = [s for s in need_geo if s not in geoc]
    with cf.ThreadPoolExecutor(4) as ex:
        for n, (sid, res) in enumerate(ex.map(geo, todo)):
            if res is not None: geoc[sid] = [[g['title'], round(g['dist'])] for g in res]
            if n % 500 == 0: print(' geo', n, len(todo)); json.dump(geoc, open(os.path.join(EN, 'commons_geo.json'), 'w'))
    json.dump(geoc, open(os.path.join(EN, 'commons_geo.json'), 'w'))
    for sid in need_geo:
        it = items[sid]
        for title, dist in sorted(geoc.get(sid, []), key=lambda x: x[1]):
            if strong_match(it['n'], it['t'], title) and not reject_reason(it['n'], it['t'], title):
                out.setdefault(sid, {})['_f'] = title; out[sid]['_g'] = 1; files.add(title); break
    # --- Commons file metadata (author, license, thumb)
    meta = cache('commons_meta.json', lambda: {})
    todo = sorted(f for f in files if f not in meta)
    for i in range(0, len(todo), 40):
        u = 'https://commons.wikimedia.org/w/api.php'
        d = get(u, urllib.parse.urlencode({'action': 'query', 'titles': '|'.join(todo[i:i + 40]), 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|mime',
               'iiurlwidth': 640, 'iiextmetadatafilter': 'Artist|LicenseShortName|LicenseUrl|UsageTerms|AttributionRequired|Credit|NonFree|Restrictions', 'format': 'json'}).encode())
        if not d: continue
        norm = {x['to']: x['from'] for x in d['query'].get('normalized', [])}
        for pg in d['query'].get('pages', {}).values():
            ii = (pg.get('imageinfo') or [None])[0]
            if not ii: continue
            em = ii.get('extmetadata', {}); g = lambda k: (em.get(k) or {}).get('value')
            meta[norm.get(pg['title'], pg['title'])] = {'u': ii.get('thumburl') or ii.get('url'), 'l': ii.get('descriptionurl'), 'mime': ii.get('mime'),
                'artist': g('Artist'), 'lic': g('LicenseShortName'), 'licu': g('LicenseUrl'), 'nonfree': g('NonFree'), 'restr': g('Restrictions')}
        json.dump(meta, open(os.path.join(EN, 'commons_meta.json'), 'w'))
    def clean_artist(s):
        s = html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip(); s = re.sub(r'\s+', ' ', s)
        return s[:80]
    nph = {'mi': 0, 'wd': 0, 'geo': 0}
    for sid, e in out.items():
        f = e.pop('_f', None); g = e.pop('_g', None)
        if 'ph' in e: nph['mi'] += 1; continue
        m = meta.get(f) if f else None
        if not m or not m.get('u') or m.get('nonfree') in ('1', 'true', True) or not m.get('lic') or not (m.get('mime') or '').startswith('image/'): continue
        alt = re.sub(r'\.\w+$', '', f[5:])[:120]
        it = items[sid]
        why = reject_reason(it['n'], it['t'], alt or f)
        # Geosearch is untrusted proximity; Wikidata/OSM IDs may use a later or official name, so only
        # block those when the file is a dwelling or a conflicting kind of building (church on a cemetery, etc.).
        if why and (g or why.startswith('dwelling:') or why.startswith('kind-conflict:') or (why.startswith('other-building:') and 'house' in why and re.search(r'\b(house|residence|cottage|mansion)\b', it['n'], re.I))):
            continue
        e['ph'] = {'u': re.sub(r'[?&]utm_[^#]*$', '', m['u']), 'l': m['l'], 'a': clean_artist(m.get('artist')) or 'See file page', 'lic': m['lic'], 'licu': m.get('licu') or '', 'src': 'Wikimedia Commons',
                   'alt': alt}
        nph['geo' if g else 'wd'] += 1
    # --- Wikipedia intros (2 sentences) for ID-matched items
    wpx = cache('wp_extracts.json', lambda: {})
    titles = sorted({urllib.parse.unquote(w.rsplit('/', 1)[-1]).replace('_', ' ') for w in wps} - set(wpx))
    for i in range(0, len(titles), 20):
        d = get('https://en.wikipedia.org/w/api.php', urllib.parse.urlencode({'action': 'query', 'prop': 'extracts', 'exintro': 1, 'explaintext': 1, 'exlimit': 20,
               'redirects': 1, 'titles': '|'.join(titles[i:i + 20]), 'format': 'json'}).encode())
        if not d: continue
        back = {x['to']: x['from'] for x in d['query'].get('normalized', []) + d['query'].get('redirects', [])}
        for pg in d['query'].get('pages', {}).values():
            t = pg.get('title'); src = back.get(t, t); src = back.get(src, src)
            wpx[src] = pg.get('extract') or ''
        json.dump(wpx, open(os.path.join(EN, 'wp_extracts.json'), 'w'))
    def two(s):
        s = re.sub(r'\s*\([^()]*\)', '', s or '').strip(); s = re.sub(r'\s+', ' ', s)
        parts = re.split(r'(?<=[a-z0-9\)][.!?])\s+(?=[A-Z])', s)
        return ' '.join(parts[:2])[:420]
    nwp = 0
    for sid, e in out.items():
        w = e.pop('wp', None)
        if not w: continue
        t = urllib.parse.unquote(w.rsplit('/', 1)[-1]).replace('_', ' ')
        x = two(wpx.get(t, ''))
        if x and len(x) > 40: e['wx'] = [x, w]; nwp += 1
        else: e.setdefault('lk', []).insert(0, ['Wikipedia', w])
    # --- write per 0.1-degree cell (keyed by the place's first source id; cells extend nationwide without renaming)
    ED = os.path.join(LAYERS, 'e'); os.makedirs(ED, exist_ok=True)
    for f in os.listdir(ED): os.remove(os.path.join(ED, f))
    v = time.strftime('%Y%m%d%H%M'); C = 0.1
    by = {}
    for sid, e in out.items():
        it = items[sid]; k = f"{math.floor(it['lat'] / C + 1e-9) * C:.1f}_{math.floor(it['lon'] / C + 1e-9) * C:.1f}"
        by.setdefault(k, {})[sid] = e
    for k, d in by.items(): json.dump({'v': v, 'e': d}, open(os.path.join(ED, k + '.json'), 'w'), separators=(',', ':'), ensure_ascii=False)
    json.dump({'v': v, 'cell': C, 'key': 'first id in the place sources field (any id in that field is tried)', 'cells': sorted(by),
               'sources': ['Michigan History Center / DNR historical markers (public record)', 'NPS National Register (public domain)', 'Wikidata (CC0)',
                           'Wikimedia Commons (per-file license)', 'Wikipedia (CC BY-SA 4.0)', 'OpenStreetMap contributors (ODbL)']},
              open(os.path.join(ED, 'index.json'), 'w'), separators=(',', ':'))
    # stats
    from collections import Counter
    tot = Counter(it['t'] for it in items.values()); ph = Counter(items[s]['t'] for s, e in out.items() if 'ph' in e)
    ins = sum(1 for e in out.values() if 'ins' in e); bu = sum(1 for e in out.values() if 'bu' in e)
    sz = sum(os.path.getsize(os.path.join(ED, f)) for f in os.listdir(ED))
    import statistics
    sizes = sorted(os.path.getsize(os.path.join(ED, f)) for f in os.listdir(ED) if f != 'index.json')
    print('median cell bytes', statistics.median(sizes), 'p90', sizes[int(len(sizes)*.9)])
    print(json.dumps({'photos_by_source': nph, 'photos_by_type': {t: f'{ph[t]}/{tot[t]}' for t in tot}, 'inscriptions': ins, 'wikipedia': nwp, 'cemeteries_with_burials': bu,
                      'enrich_files': len(by), 'enrich_bytes': sz, 'largest': max(os.path.getsize(os.path.join(ED, f)) for f in os.listdir(ED))}, indent=1))
main()
