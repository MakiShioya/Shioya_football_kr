# tools/build_font_slices.py
# 手書き風のハングルフォント Gaegu（OFL。github.com/google/fonts の ofl/gaegu から取得。font_src/ に置く・git 管理外）を
# 小さなファイルに分けて public/font/split/ に作る（2026-12-17〜。日本版 Shioya_football2/tools/build_font_slices.py と同じ考え方）。
# ブラウザは CSS の unicode-range を見て、ページに出てくる字が入っているファイルだけを読み込む。
#
#   0番     ：英数字・記号と、サイトのページの 25% 以上で使うハングル（ほぼ全ページで読み込む）
#   1〜番   ：サイトで使うほかの字を、使うページの多い順に約80字ずつ
#   残り    ：今は使っていないハングル（Gaegu にある 2,350字＝よく使う字の全部）を約300字ずつ。新しい選手名が出ても字が欠けない
# 太字（700）も同じ分け方で作る。
#
# 使い方：.venv/bin/python tools/build_font_slices.py   （.venv は fonttools・brotli 入り。無ければ python3 -m venv .venv && .venv/bin/pip install fonttools brotli）
# できるもの：public/font/split/gaegu-<400|700>.<番号>.woff2 と data/font_faces.css（build_site.js が style.css の先頭に入れる）
# 選手が増えて新しい字が出ても、Gaegu にある字なら「残り」のどれかに入っているので作り直さなくてよい（Gaegu に無い字は端末の字で出る）。

import os, re, glob, collections
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
OUT_DIR = os.path.join(PUB, 'font', 'split')
CSS_OUT = os.path.join(ROOT, 'data', 'font_faces.css')
WEIGHTS = {400: 'Gaegu-Regular.ttf', 700: 'Gaegu-Bold.ttf'}
CORE_MIN_SHARE = 0.25
SITE_SLICE = 80
REST_SLICE = 300

cmap = set(TTFont(os.path.join(ROOT, 'font_src', WEIGHTS[400])).getBestCmap())
allchars = {chr(c) for c in cmap if c >= 0x20}

freq = collections.Counter(); pages = 0
for d, _, fs in os.walk(PUB):
    if '/font' in d: continue
    for f in fs:
        if not f.endswith('.html') or f.startswith('_'): continue
        t = open(os.path.join(d, f), encoding='utf8').read()
        t = re.sub(r'<script type="application/ld\+json">.*?</script>', '', t, flags=re.S)
        freq.update(set(t) & allchars); pages += 1

is_basic = lambda c: ord(c) < 0xAC00
core = {c for c in allchars if is_basic(c) or freq[c] >= pages * CORE_MIN_SHARE}
site = sorted((c for c in freq if c not in core), key=lambda c: (-freq[c], ord(c)))
rest = sorted((c for c in allchars if c not in core and c not in freq), key=ord)
slices = [sorted(core, key=ord)]
slices += [site[i:i + SITE_SLICE] for i in range(0, len(site), SITE_SLICE)]
slices += [rest[i:i + REST_SLICE] for i in range(0, len(rest), REST_SLICE)]

def ranges(chars):
    cps = sorted(ord(c) for c in chars); out = []; s = p = cps[0]
    for x in cps[1:]:
        if x == p + 1: p = x; continue
        out.append((s, p)); s = p = x
    out.append((s, p))
    return ', '.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in out)

os.makedirs(OUT_DIR, exist_ok=True)
for f in glob.glob(os.path.join(OUT_DIR, 'gaegu-*.woff2')): os.remove(f)
opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']; opts.hinting = False
opts.notdef_outline = False; opts.recalc_bounds = True; opts.name_IDs = ['*']; opts.name_languages = ['*']

css = ['/* Gaegu (SIL Open Font License 1.1, font/OFL.txt) — tools/build_font_slices.py が作る */']
total = {}
for w, src in WEIGHTS.items():
    for i, chars in enumerate(slices):
        font = TTFont(os.path.join(ROOT, 'font_src', src))
        sub = subset.Subsetter(opts); sub.populate(unicodes=[ord(c) for c in chars]); sub.subset(font)
        name = f'gaegu-{w}.{i}.woff2'
        font.flavor = 'woff2'; font.save(os.path.join(OUT_DIR, name))
        total[w] = total.get(w, 0) + os.path.getsize(os.path.join(OUT_DIR, name))
        css.append(f"@font-face {{ font-family: 'Gaegu'; font-weight: {w}; font-display: swap; src: url('font/split/{name}') format('woff2'); unicode-range: {ranges(chars)}; }}")
open(CSS_OUT, 'w', encoding='utf8').write('\n'.join(css) + '\n')
size = lambda w, i: os.path.getsize(os.path.join(OUT_DIR, f'gaegu-{w}.{i}.woff2'))
print(f'ページ {pages}、使っている字 {len(freq)}、分けた数 {len(slices)}（0番 {len(slices[0])}字・サイト {len(site)}字・残り {len(rest)}字）')
print(f'0番の大きさ 400: {size(400, 0)//1024}KB / 700: {size(700, 0)//1024}KB、全部で 400: {total[400]//1024}KB / 700: {total[700]//1024}KB')
