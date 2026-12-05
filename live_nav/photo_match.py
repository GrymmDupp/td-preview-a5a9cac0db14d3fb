"""Photo-belongs-to-place rules for live/layers enrichment (t474u)."""
import re, unicodedata, urllib.parse

# tiny words dropped from names; keep 'house'/'cemetery' out of this set so they can be kinds
STOP = {
    'the','a','an','of','and','at','in','on','to','for','by','from','with','near','into','over','its',
    'de','la','le','el','san','santa','saint','st','ste','mt','ft',
    'historic','historical','site','state','nrhp','listed','national','register','usa','united','states',
    'c','circa','ca','year','built','photo','image','img','pic','picture','view','views','looking',
    'toward','towards','entrance','gate','sign','interior','exterior','detail','closeup','close',
    'panorama','winter','summer','autumn','fall','snow','north','south','east','west','downtown',
    'old','new','jpg','jpeg','png','webp','tif','tiff','file','p','img','dsc','dscn','dscf',
}

# trailing geography, not part of a building's proper name
GEO = {
    'michigan','ohio','indiana','illinois','wisconsin','pennsylvania','newyork',
    'mi','oh','in','il','wi','pa','ny','ia','mo','mn','ky','tn','va',
    'county','township','twp','city','village','town','borough','district','neighborhood',
    'street','str','st','road','rd','ave','avenue','blvd','boulevard','drive','dr','lane','ln',
    'highway','hwy','route','rt','pike','way','circle','ct','court','place','pl','sq','square',
    'usa','america','americas',
}

# "house/home" compounds that are not residences
NOT_DWELLING = re.compile(
    r'(light|court|school|meeting|block|ware|poor|power|ale|play|state|custom|wheel|club|'
    r'packing|slaughter|store|fire|jail|work|chapter|steak|coffee|opera|publishing|'
    r'road|clearing|mad|round|smoke|engine|spring|bath|wash|ice|carriage|coach|boat|'
    r'gate|toll|custom|fire)\s*-?\s*houses?\b|\bfirehouses?\b'
    r'|\bhouses?\s+of\s+(worship|prayer|god|representatives|commons)'
    r'|\bpublic\s+houses?\b'
    r'|\b(funeral|nursing|children\'?s?|rest|group|retirement|care|foster|maternity|'
    r'old\s+folks)\s+homes?\b'
    r'|\b(hometown|homeland|homecoming|homemade|homeward|homebound|homeless)\b'
    r'|\bhome\s+to\b|\bat\s+home\b|\bhome\s+of\b',
    re.I)

KIND_RE = re.compile(
    r'\b(churches|church|chapels|chapel|cathedral|basilica|synagogue|mosque|temple|shrine|abbey|'
    r'schoolhouse|school|academy|college|university|seminary|libraries|library|'
    r'courthouse|depot|station|mill|factory|foundry|hotels|hotel|inns|inn|tavern|saloon|'
    r'jail|prison|penitentiary|lighthouse|'
    r'cemeteries|cemetery|graveyard|mausoleum|museum|'
    r'hospital|barns|barn|farms|farm|farmstead|farmhouse|'
    r'mansions|mansion|manor|castle|palace|theatres|theaters|theatre|theater|'
    r'banks|bank|store|shop|opera|'
    r'houses|house|homes|home|homestead|residence|cottage|cabin|villa|apartments|apartment|'
    r'armory|armoury|auditorium|warehouse|bridge|monument|statue|memorial|'
    r'marker|plaque|capitol|brewery|distillery|winery|'
    r'estates|estate|farmsteads)\b', re.I)

DWELLING_KINDS = {
    'house','houses','home','homes','homestead','residence','cottage','cabin','villa',
    'apartment','apartments','mansion','mansions','manor','farmhouse','townhouse','rowhouse',
    'estate','estates',
}
# a farm/farmstead/barn photo is a dwelling-site photo when attached to a cemetery/marker/church, but
# is fine on a farm or farmstead
FARM_KINDS = {'farm','farms','farmstead','farmsteads','farmhouse','barn','barns'}

PLACE_IMPLIED = {
    'C': {'cemetery', 'graveyard', 'mausoleum', 'burial'},
    'M': {'marker', 'plaque', 'monument', 'memorial'},
    'K': {'marker', 'plaque', 'monument', 'memorial'},
    'U': {'museum', 'house', 'home', 'mansion', 'manor', 'residence', 'homestead', 'cottage', 'cabin'},
    'N': set(),
}

KIND_ALIASES = {
    'houses': 'house', 'homes': 'home', 'mansions': 'mansion', 'apartments': 'apartment',
    'churches': 'church', 'chapels': 'chapel', 'cemeteries': 'cemetery', 'libraries': 'library',
    'hotels': 'hotel', 'inns': 'inn', 'theatres': 'theater', 'theaters': 'theater', 'theatre': 'theater',
    'farms': 'farm', 'barns': 'barn', 'estates': 'estate', 'farmsteads': 'farmstead',
    'schoolhouse': 'school', 'courthouse': 'courthouse',
}

# kinds treated as the same building
SAME = {
    'house': {'home','homestead','residence','cottage','cabin','villa','mansion','manor','farmhouse','estate','apartment','museum','library'},
    'home': {'house','homestead','residence','cottage','cabin','villa','mansion','manor','estate','apartment'},
    'farm': {'farmstead','farmhouse','barn','house','home','homestead','estate'},
    'farmstead': {'farm','farmhouse','barn','house','home','homestead','estate','museum'},
    'hotel': {'inn','tavern','saloon','apartment'},  # many historic hotels were later apartments
    'inn': {'hotel','tavern','saloon'},
    'tavern': {'hotel','inn','saloon'},
    'depot': {'station'},
    'station': {'depot'},
    'theater': {'opera','auditorium'},
    'church': {'chapel','cathedral','basilica','abbey','temple','shrine'},
    'chapel': {'church','cathedral','basilica','abbey'},
    'school': {'academy','college','university','seminary'},
    'college': {'university','academy','school','hall'},
    'university': {'college','academy','school','hall'},
    'cemetery': {'graveyard','mausoleum','chapel','memorial','monument'},  # a cemetery chapel belongs
    'museum': {'memorial','house','home','mansion','manor','residence','library','farm','farmstead','estate'},
    'library': {'house','home','mansion'},  # some libraries are converted houses (Hall-Fowler)
    'marker': {'plaque','monument','memorial','house','home','church','school','depot','farm','farmstead'},
    'townhall': {'cityhall','hall','courthouse'},
}

def _fold(s):
    s = unicodedata.normalize('NFKD', s or '')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return s

def clean_title(s):
    s = urllib.parse.unquote(_fold(s or ''))
    s = s.replace('_', ' ').replace('-', ' ')
    s = re.sub(r'\btheatre\b', 'theater', s, flags=re.I)
    s = re.sub(r'^File:', '', s, flags=re.I)
    s = re.sub(r'\.(jpe?g|png|webp|tiff?|gif)$', '', s, flags=re.I)
    s = re.sub(r'\s+', ' ', s).strip()
    return s

def tokens(s):
    ORD={'1st':'first','2nd':'second','3rd':'third','4th':'fourth','5th':'fifth'}
    out=[]
    for t in re.findall(r'[a-z0-9]+', (s or '').lower()):
        t=ORD.get(t,t)
        if t not in STOP and len(t)>1: out.append(t)
    return out

def canon_kind(k):
    k = (k or '').lower()
    return KIND_ALIASES.get(k, k)

def stripped_for_kinds(s):
    return NOT_DWELLING.sub(' ', s or '')

def named_buildings(title):
    """Proper-name + kind phrases in a Commons title, e.g. (['john', 'timbers'], 'house')."""
    t = stripped_for_kinds(title)
    MONTH = {'january','february','march','april','may','june','july','august','september','october','november','december',
             'jan','feb','mar','apr','jun','jul','aug','sep','sept','oct','nov','dec'}
    skip = GEO | DWELLING_KINDS | FARM_KINDS | MONTH | {'building','bldg','co','company'}
    def good(xs):
        return [x for x in xs if x not in skip and not re.fullmatch(r'(p|img|dsc|dscn|dscf)?\d{2,}', x)]
    out = []
    for m in KIND_RE.finditer(t):
        kind = canon_kind(m.group(0))
        name = good(tokens(t[:m.start()]))[-4:] + good(tokens(t[m.end():]))[:3]
        if name or kind:
            out.append((name, kind, m.group(0)))
    return out

def fuzzy_in(tok, hay):
    if tok in hay:
        return True
    for h in hay:
        if min(len(h), len(tok)) < 5:
            continue
        if _ed1(h, tok) or (min(len(h), len(tok)) >= 8 and _ed2(h, tok)):
            return True
        if min(len(h), len(tok)) >= 8:
            from difflib import SequenceMatcher
            if SequenceMatcher(None, h, tok).ratio() >= 0.84:
                return True
    return False

def _ed1(a, b):
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) <= 1
    if len(a) == len(b) + 1:
        return any(a[:i] + a[i+1:] == b for i in range(len(a)))
    if len(b) == len(a) + 1:
        return any(b[:i] + b[i+1:] == a for i in range(len(b)))
    return False

def _ed2(a, b):
    # cheap: one edit away from something one edit away
    if abs(len(a) - len(b)) > 2:
        return False
    if len(a) == len(b):
        return sum(x != y for x, y in zip(a, b)) <= 2
    # try one insertion/deletion plus one substitution, via ed1 on neighbors — skip, length-equal typo is the main case
    return False

GENERIC = {
    'hall','park','hill','lake','green','west','east','north','south','center','central','union',
    'first','second','third','fourth','community','memorial','river','creek','spring','mountain',
    'valley','woods','forest','grove','crossing','falls','rapids','station','depot','bridge',
    'square','circle','place','street','road','main','high','grand','great','little','big',
    'new','old','upper','lower','middle','mount','fort','point','port','bay','beach','view','front','entrance',
    'public','free','city','town','village','county','township','school','church','house','home',
}
def name_overlap(place_name, name_toks):
    """True if the photo's proper name is (fuzzily) the place's name."""
    if not name_toks:
        return True
    pt = [t for t in tokens(place_name) if t not in GEO]
    hits = sum(1 for t in name_toks if fuzzy_in(t, set(pt)))
    if hits == len(name_toks) and hits >= 1:
        return True
    if hits >= 2:
        return True
    # a single shared distinctive word (Fox, Garst, Timbers) is enough; ignore generic Hall/Park/Lake
    if hits == 1 and any(len(t) >= 3 and t not in GENERIC and fuzzy_in(t, set(pt)) for t in name_toks):
        return True
    return False

def place_is_dwelling(name, typ):
    if typ == 'U':
        return True
    t = stripped_for_kinds(name)
    kinds = {canon_kind(m.group(0)) for m in KIND_RE.finditer(t)}
    return bool(kinds & (DWELLING_KINDS | FARM_KINDS)) or bool(re.search(r'\b(farmstead|estate|apartments?)\b', name, re.I))

def category_hints(cats):
    """Return (dwelling, named_buildings) from Commons categories."""
    dwelling = False
    named = []
    for c in cats or []:
        c = c.replace('Category:', '')
        cl = c.lower()
        if re.match(r'^(historic\s+)?(houses|homes|residences|farmhouses|cabins|cottages|apartments|mansions|villas)\s+(in|on|of)\b', cl):
            dwelling = True
        if re.match(r'^(houses|homes|residences) on the national register', cl):
            dwelling = True
        # a category that is itself a building name, not a bucket
        if re.search(r'\b(house|home|residence|cottage|cabin|mansion|manor|homestead|farmhouse)\b', cl) and not re.match(r'^(historic\s+)?(houses|homes|residences|farmhouses|cabins|cottages|apartments|mansions|villas)\b', cl):
            if not re.search(r'\b(lighthouse|courthouse|schoolhouse|warehouse|firehouse|clubhouse)\b', cl):
                named.extend(named_buildings(c))
                dwelling = True
        else:
            named.extend(named_buildings(c))
    return dwelling, named

def photo_title_from(ph):
    parts = []
    l = ph.get('l') or ''
    m = re.search(r'/wiki/File:(.+)$', l)
    if m:
        parts.append(clean_title('File:' + urllib.parse.unquote(m.group(1))))
    u = ph.get('u') or ''
    m = re.search(r'/([^/]+?\.(?:jpe?g|png|webp|tiff?|gif))', u, re.I)
    if m:
        parts.append(clean_title(urllib.parse.unquote(m.group(1))))
    if ph.get('alt'):
        parts.append(clean_title(ph['alt']))
    # longest / most complete
    parts = [p for p in parts if p]
    title = max(parts, key=len) if parts else ''
    return title, ' | '.join(parts)

SITE_FEATURE = {'monument','memorial','statue','plaque','marker'}

def obvious_same(place_name, title):
    """True if the place's own name (minus a generic suffix) appears in the photo title."""
    def norm(s):
        s = re.sub(r'\btheatre\b', 'theater', clean_title(s), flags=re.I)
        s = re.sub(r'\s+(building|complex|bldg|boundary increase|and rectory|and parish hall)\s*$', '', s, flags=re.I)
        return re.sub(r'\s+', ' ', s).strip().lower()
    pn, tt = norm(place_name), ' ' + norm(title) + ' '
    if pn and f' {pn} ' in tt:
        return True
    compact = lambda s: re.sub(r'[^a-z0-9]', '', s)
    return bool(pn) and compact(pn) in compact(tt)

def place_in_title(place_name, title):

    """The photo names this place (even if it also names a later use or a feature).
    Requires the place's kind word (cemetery, church, depot...) to appear in the title so a
    town name alone ('Spring Arbor' on a house photo) is not enough."""
    pk = {canon_kind(m.group(0)) for m in KIND_RE.finditer(stripped_for_kinds(place_name))}
    RELIG = {'catholic','baptist','methodist','presbyterian','lutheran','episcopal','orthodox','reformed',
             'congregational','unitarian','jewish','hebrew','adventist','pentecostal','missionary','latter',
             'me','m','e','roman','greek','russian','african','ame','a','m','e'}
    core = [t for t in tokens(place_name) if t not in GEO and t not in GENERIC and t not in pk and t not in RELIG]
    if not core:
        # "Second Street Bridge" — only an ordinal left; still require those tokens plus the kind
        core = [t for t in tokens(place_name) if t not in GEO and t not in pk]
        if not core:
            return False
    tt = set(tokens(title))
    tk = {canon_kind(m.group(0)) for m in KIND_RE.finditer(stripped_for_kinds(title))}
    kind_ok = (not pk) or bool(pk & tk) or any(k in SAME.get(p, set()) or p in SAME.get(k, set()) for p in pk for k in tk)
    return kind_ok and all(fuzzy_in(t, tt) for t in core)

def reject_reason(place_name, typ, title, categories=None):

    """Why this Commons photo should not be attached, or None to keep it."""
    title = clean_title(title)
    if not title:
        return None
    if obvious_same(place_name, title) or place_in_title(place_name, title):
        # still drop a clearly-named *other* dwelling on a cemetery/marker/non-dwelling
        # only when the place itself is not also named as that dwelling (handled by place_in_title)
        return None
    cats = categories or []
    cat_dwell, cat_named = category_hints(cats)
    buildings = named_buildings(title) + cat_named
    dwell_place = place_is_dwelling(place_name, typ)

    # A dwelling-indicating title or category, on a place that is not that dwelling
    dwell_bits = [name for name, kind, _ in buildings if kind in DWELLING_KINDS]
    title_is_dwell = bool(dwell_bits) or cat_dwell
    if title_is_dwell and not dwell_place:
        # allow if the dwelling's proper name is clearly the place (converted house → library, etc.)
        if any(name_overlap(place_name, name) for name in dwell_bits if name):
            pass
        else:
            who = ' '.join(dwell_bits[0]) if dwell_bits and dwell_bits[0] else title
            return 'dwelling:%s' % who

    place_kinds = set(PLACE_IMPLIED.get(typ, set())) | {canon_kind(m.group(0)) for m in KIND_RE.finditer(stripped_for_kinds(place_name))}
    def ok_kind(k):
        if not place_kinds:
            return True
        if k in place_kinds:
            return True
        for p in place_kinds:
            if k in SAME.get(p, set()) or p in SAME.get(k, set()):
                return True
        return False

    # A clearly named building that isn't this place
    for name, kind, raw in buildings:
        if not name:
            # still drop an incompatible kind with no proper name? too weak (a photo titled just "Church")
            continue
        same_name = name_overlap(place_name, name)
        if same_name and ok_kind(kind):
            continue
        if kind in SITE_FEATURE:
            continue
        if typ in ('M','K') and same_name:
            continue   # a marker commemorating this place
        if same_name and not ok_kind(kind):
            return 'kind-conflict:%s %s' % (' '.join(name), kind)
        if len(name) == 1 and len(name[0]) < 5:
            continue
        return 'other-building:%s %s' % (' '.join(name), kind)
    return None
