# tools/make_icons.py
# 韓国版のサイトのアイコン（2026-12-17〜）。日本版のアイコン（Shioya_football2/public の favicon-192.png・apple-touch-icon.png。
# サッカーボールと人物に日本の国旗）の国旗の部分だけを、韓国の国旗（太極旗）に描き替えて public/ に書く。
# 使い方：.venv/bin/python tools/make_icons.py   （.venv に pillow）
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JP = os.path.join(ROOT, '..', 'Shioya_football2', 'public')
OUT = os.path.join(ROOT, 'public')
RED, BLUE, BLACK, WHITE = (205, 46, 58), (0, 71, 160), (0, 0, 0), (255, 255, 255)

def taegukgi(W, H):
    """白地の太極旗（幅 W・高さ H、3:2）を描く。図の決まり：円の直径＝高さの半分、四隅の卦は対角線の上"""
    im = Image.new('RGB', (W, H), WHITE); d = ImageDraw.Draw(im)
    cx, cy, D = W / 2, H / 2, H / 2; R = D / 2
    ang = math.atan2(H, W)                       # 対角線（左上→右下）の向き
    ux, uy = math.cos(ang), math.sin(ang)        # 軸（左上→右下）
    nx, ny = uy, -ux                             # 軸に直角で右上向き
    def circle(x, y, r, c): d.ellipse([x - r, y - r, x + r, y + r], fill=c)
    circle(cx, cy, R, BLUE)
    half = [(cx + R * math.cos(t) , cy + R * math.sin(t)) for t in [ang - math.pi + k * math.pi / 60 for k in range(61)]]
    d.polygon(half, fill=RED)                    # 軸より右上の半分が赤
    circle(cx - ux * R / 2, cy - uy * R / 2, R / 2, RED)   # 左上に赤のふくらみ（赤の頭は左、青の頭は右）
    circle(cx + ux * R / 2, cy + uy * R / 2, R / 2, BLUE)  # 右下に青のふくらみ
    # 四卦：棒の長さ D/2、太さ D/12、間 D/24。円の中心から卦の内側まで D*3/4
    bl, bw, gap = D / 2, D / 12, D / 24
    def trigram(dirx, diry, pattern):            # pattern は内側から外側へ（True＝切れていない棒）
        px, py = -diry, dirx                     # 棒の向き（卦の方向に直角）
        for i, solid in enumerate(pattern):
            dist = D * 3 / 4 + i * (bw + gap) + bw / 2
            mx, my = cx + dirx * dist, cy + diry * dist
            segs = [(-bl / 2, bl / 2)] if solid else [(-bl / 2, -gap / 2), (gap / 2, bl / 2)]
            for a, b in segs:
                pts = [(mx + px * a + dirx * s * bw / 2, my + py * a + diry * s * bw / 2) for s in (-1, 1)]
                pts += [(mx + px * b + dirx * s * bw / 2, my + py * b + diry * s * bw / 2) for s in (1, -1)]
                d.polygon(pts, fill=BLACK)
    trigram(-ux, -uy, [True, True, True])        # 左上 ☰（건）
    trigram(ux, uy, [False, False, False])       # 右下 ☷（곤）
    trigram(ux, -uy, [False, True, False])       # 右上 ☵（감）。もう一方の対角線（右上→左下）の上
    trigram(-ux, uy, [True, False, True])        # 左下 ☲（리）
    return im

def kr_icon(src, box):
    """box＝日本の国旗の白い部分（192 px のときの座標）。大きさに合わせて描き替える"""
    im = Image.open(os.path.join(JP, src)).convert('RGBA'); s = im.size[0] / 192
    x0, y0, x1, y1 = [round(v * s) for v in box]
    big = taegukgi((x1 - x0) * 8, (y1 - y0) * 8).resize((x1 - x0, y1 - y0), Image.LANCZOS)
    im.paste(big, (x0, y0)); return im

BOX = (20, 138, 76, 175)   # 2026-12-17 に日本版の favicon-192.png で測った（茶色の縁の内側）
os.makedirs(OUT, exist_ok=True)
i192 = kr_icon('favicon-192.png', BOX); i192.save(os.path.join(OUT, 'favicon-192.png'))
kr_icon('apple-touch-icon.png', BOX).convert('RGB').save(os.path.join(OUT, 'apple-touch-icon.png'))
i192.resize((48, 48), Image.LANCZOS).save(os.path.join(OUT, 'favicon.ico'), sizes=[(48, 48)])
# SNS で共有したときの画像（1200×630）：日本版の ogp.png の左の絵の国旗を太極旗にし、右の茶色の欄に韓国語の名前を書く
from PIL import ImageFont
og = Image.open(os.path.join(JP, 'ogp.png')).convert('RGB')
og.paste(taegukgi(187 * 8, 125 * 8).resize((187, 125), Image.LANCZOS), (62, 452))   # 2026-12-17 に測った白い部分
d = ImageDraw.Draw(og); BG, CREAM = (66, 36, 21), (236, 219, 191)
d.rectangle([630, 0, 1200, 630], fill=BG)
F = lambda size: ImageFont.truetype(os.path.join(ROOT, 'font_src', 'Gaegu-Bold.ttf'), size)
def center(text, y, font, fill=CREAM):
    w = d.textlength(text, font=font); d.text((915 - w / 2, y), text, font=font, fill=fill); return w
center('해외파 일정', 185, F(100))
f2 = F(58); w = d.textlength('소금풋볼', font=f2)
d.rounded_rectangle([915 - w / 2 - 22, 330, 915 + w / 2 + 22, 405], radius=14, outline=CREAM, width=4)
center('소금풋볼', 332, f2)
center('해외파 한국 선수의 경기 일정과 기록', 452, F(32))
center('kr.shioya-soft.com', 540, F(30), (190, 165, 135))
og.save(os.path.join(OUT, 'ogp.png'), optimize=True)
taegukgi(600, 400).save(os.path.join(ROOT, 'data_raw', 'taegukgi_check.png'))   # 形の確認用（公開しない）
print('ok')
