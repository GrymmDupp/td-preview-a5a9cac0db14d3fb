#!/usr/bin/env python3
"""Build static share pages for every public listing, Archive place and live Trails stop.

Usage (from the preview repo root):
    python3 design-lab/build_share_pages.py

Writes s/<slug>/index.html (og/twitter tags, noindex, redirect into the app) and
s/ids.json. Existing custom cover.jpg files are kept. New pages get a 1200x630
card (brand shield + the place name), or assets/og-image.jpg when a name card
cannot be drawn. Staged, retired, unverified and staff-only items are excluded.
Private homes: description and card show the town or area only — never a street
address or a house photo.

Does not touch the feed and must never run publish_feed.py.

GitHub Actions (.github/workflows/share-pages.yml) runs this hourly and on
push to main, using only public feeds and the public Supabase anon key in
js/config.js. No secrets are required.
"""
from __future__ import annotations

import html, json, os, re, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 's'
PUBLIC_BASE = 'https://grymmdupp.github.io/td-preview-a5a9cac0db14d3fb/'
FEED_LISTINGS = 'https://grymmdupp.github.io/twisted-deeds-feed/feed/listings.json'
FEED_ARCHIVE = 'https://grymmdupp.github.io/twisted-deeds-feed/feed/archive.json'
SUPA_REF = 'lsifrtmxtmqbdnwxwpfp'
OG_DEFAULT = ROOT / 'assets' / 'og-image.jpg'

CINZEL = '/usr/share/fonts/truetype/sand-box/google/Cinzel/Cinzel-VariableFont_wght.ttf'
FELL = '/usr/share/fonts/truetype/sand-box/google/IM Fell French Canon/IMFellFrenchCanon-Regular.ttf'
CORM = '/usr/share/fonts/truetype/sand-box/google/Cormorant Garamond/CormorantGaramond-VariableFont_wght.ttf'
# GitHub-hosted runners won't have the box fonts; DejaVu/Liberation are enough.
FONT_FALLBACKS = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',
]

def first_font(*preferred):
    from PIL import ImageFont
    for pth in list(preferred) + FONT_FALLBACKS:
        if pth and Path(pth).exists():
            def load(size, _p=pth):
                return ImageFont.truetype(_p, size)
            return load
    return lambda size: ImageFont.load_default()

def slug_for(oid: str) -> str:
    return str(oid or '').replace(':', '--')

def is_priv(l: dict) -> bool:
    return bool(l and (l.get('privateHome') is True or l.get('private_home') is True or l.get('townOnly') is True
        or l.get('privacy') == 'neighborhood'
        or (l.get('shelf') == 'archive' and l.get('geo_precision') == 'town')))

def town_only(l: dict) -> str:
    area = l.get('area') or l.get('areaLabel')
    if area: return str(area)
    city, state = l.get('city') or '', l.get('state') or ''
    if city or state: return ', '.join(x for x in (city, state) if x)
    place = str(l.get('place') or l.get('town') or '')
    if l.get('state') and l.get('state') not in place and place:
        place = place + ', ' + l['state']
    return place or 'an area of town'

def place_line(l: dict) -> str:
    if is_priv(l): return town_only(l)
    return (l.get('place') or ', '.join(x for x in (l.get('town'), l.get('state')) if x) or '')

def short_desc(l: dict, kind: str) -> str:
    if is_priv(l):
        town = town_only(l)
        return f'A private home in {town}. Kept in the Archive for its story. View it from the public road only.'
    text = (l.get('summary') or l.get('loreTeaser') or l.get('hook') or l.get('blurb') or '').strip()
    text = re.sub(r'\s+', ' ', text)
    # Don't let a street address sneak into the preview text for a private home (already handled)
    if not text:
        pl = place_line(l)
        if kind == 'trail':
            text = f"{l.get('name')}" + (f' in {pl}' if pl else '') + '. A stop on Twisted Trails.'
        elif kind == 'archive':
            text = f"{l.get('name')}" + (f' in {pl}' if pl else '') + '. Kept in the Archive for its story.'
        else:
            text = f"{l.get('name')}" + (f' in {pl}' if pl else '') + '. A listing from the Twisted Deeds collection.'
    if len(text) > 200:
        text = text[:197].rsplit(' ', 1)[0] + '…'
    return text

def deep_link(item: dict) -> str:
    if item['kind'] == 'trail':
        from urllib.parse import quote
        return '../../live/?stop=' + quote(item['id'], safe='')
    return '../../#/l/' + item['id']

def page_html(item: dict, has_cover: bool) -> str:
    e = lambda s: html.escape(str(s or ''), quote=True)
    slug = item['slug']
    url = f"{PUBLIC_BASE}s/{slug}/"
    img = f"{url}cover.jpg" if has_cover else f"{PUBLIC_BASE}assets/og-image.jpg"
    app = deep_link(item)
    title = f"{item['name']} · Twisted Deeds"
    desc = item['desc']
    alt = f"{item['name']}: a Twisted Deeds place"
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
<meta name="googlebot" content="noindex, nofollow">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Twisted Deeds">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:image" content="{e(img)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{e(alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{e(img)}">
<meta http-equiv="refresh" content="0; url={e(app)}">
<link rel="icon" href="../../icons/favicon-32.png" sizes="32x32">
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#121211;color:#e8dcc4;font:18px Georgia,serif;text-align:center}}a{{color:#e0b04a}}</style>
</head><body><p>Opening the book… <a href="{e(app)}">{e(item['name'])}</a></p>
<script>location.replace({json.dumps(app)});</script></body></html>
"""

def wrap_text(draw, text, font, max_w):
    words = text.split()
    lines, cur = [], ''
    for w in words:
        trial = (cur + ' ' + w).strip()
        if draw.textlength(trial, font=font) <= max_w:
            cur = trial
        else:
            if cur: lines.append(cur)
            cur = w
    if cur: lines.append(cur)
    return lines[:4]

def make_cover(path: Path, name: str, place: str, kicker: str):
    from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
    base = Image.open(OG_DEFAULT).convert('RGB').resize((1200, 630), Image.Resampling.LANCZOS)
    # Darken the lower half so the name reads over the brand art.
    overlay = Image.new('RGB', (1200, 630), (10, 9, 8))
    mask = Image.new('L', (1200, 630), 0)
    md = ImageDraw.Draw(mask)
    for y in range(280, 630):
        a = int(40 + 200 * ((y - 280) / 350) ** 1.15)
        md.line([(0, y), (1200, y)], fill=min(a, 230))
    card = Image.composite(overlay, base, mask)
    draw = ImageDraw.Draw(card)
    font = first_font(CINZEL, CORM)
    italic = first_font(FELL, CORM)
    kick_font = font(22)
    name_font = font(54)
    place_font = italic(28)
    # kicker
    draw.text((64, 360), (kicker or 'TWISTED DEEDS').upper(), font=kick_font, fill=(208, 167, 90))
    lines = wrap_text(draw, name, name_font, 1070)
    y = 400
    for line in lines:
        draw.text((64, y), line, font=name_font, fill=(247, 240, 224))
        y += 62
    if place:
        draw.text((64, min(y + 8, 580)), place, font=place_font, fill=(205, 191, 159))
    path.parent.mkdir(parents=True, exist_ok=True)
    card.save(path, 'JPEG', quality=86, optimize=True)

def get_json(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {'User-Agent': 'TwistedDeedsShareBuilder/1.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode())

def read_anon_key():
    # Public publishable key, already in js/config.js for the browser. Never printed.
    t = (ROOT / 'js' / 'config.js').read_text()
    m = re.search(r"anonKey:\s*'([^']+)'", t)
    if not m:
        raise SystemExit('anonKey not found in js/config.js')
    return m.group(1)

def load_items():
    items = []
    listings = get_json(FEED_LISTINGS).get('listings') or []
    for l in listings:
        if not l.get('id') or not l.get('name'): continue
        items.append({
            'id': l['id'], 'slug': slug_for(l['id']), 'name': l['name'], 'kind': 'listing',
            'desc': short_desc(l, 'listing'), 'place': place_line(l),
            'kicker': 'For sale' if str(l.get('status') or '') in ('Active', 'Pending', '') else 'Twisted Deeds',
            'priv': is_priv(l),
        })
    archive = get_json(FEED_ARCHIVE).get('listings') or []
    seen = {i['id'] for i in items}
    for l in archive:
        if not l.get('id') or not l.get('name') or l['id'] in seen: continue
        items.append({
            'id': l['id'], 'slug': slug_for(l['id']), 'name': l['name'], 'kind': 'archive',
            'desc': short_desc(l, 'archive'), 'place': place_line(l),
            'kicker': 'From the Archive', 'priv': is_priv(l),
        })
    key = read_anon_key()
    trails_url = f'https://{SUPA_REF}.supabase.co/rest/v1/twisted_trails?status=eq.live&select=id,name,category,kind,address,town,state,blurb&limit=2000'
    trails = get_json(trails_url, headers={
        'User-Agent': 'TwistedDeedsShareBuilder/1.0',
        'apikey': key,
        'Authorization': 'Bearer ' + key,
    })
    if not isinstance(trails, list):
        trails = []
    seen = {i['id'] for i in items}
    for t in trails:
        if not t.get('id') or not t.get('name') or t['id'] in seen: continue
        if t.get('status') in ('staged', 'retired'): continue  # already filtered by query
        items.append({
            'id': t['id'], 'slug': slug_for(t['id']), 'name': t['name'], 'kind': 'trail',
            'desc': short_desc(t, 'trail'), 'place': place_line(t),
            'kicker': 'Twisted Trails', 'priv': False,
        })
    return items

def main():
    items = load_items()
    OUT.mkdir(parents=True, exist_ok=True)
    built, covers, kept = 0, 0, 0
    for it in items:
        d = OUT / it['slug']
        d.mkdir(parents=True, exist_ok=True)
        cover = d / 'cover.jpg'
        if cover.exists() and not it['priv']:
            kept += 1
            has_cover = True
        else:
            # Private homes never use a prior house-style photo; always a name card (no address).
            try:
                make_cover(cover, it['name'], it['place'], it['kicker'])
                covers += 1
                has_cover = True
            except Exception as e:
                has_cover = False
                sys.stderr.write(f"cover failed for {it['slug']}: {e}\n")
        (d / 'index.html').write_text(page_html(it, has_cover), encoding='utf-8')
        built += 1
    slugs = sorted(it['slug'] for it in items)
    (OUT / 'ids.json').write_text(json.dumps(slugs), encoding='utf-8')
    print(f'built {built} share pages ({covers} new covers, {kept} existing covers kept) in {OUT}')

if __name__ == '__main__':
    main()
