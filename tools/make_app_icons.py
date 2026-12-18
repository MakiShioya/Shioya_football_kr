# tools/make_app_icons.py
# 韓国版アプリ（iOS）のアイコンと起動の絵（2026-12-19）。
# ・アイコン：日本版アプリのアイコン（Shioya_football2/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png、1024px）の
#   日本の国旗の部分を、サイトのアイコンと同じく太極旗に描き替える（太極旗の描き方は tools/make_icons.py の taegukgi をそのまま使う）
# ・起動の絵：上の帯の色（#290F0E）一色（ViewController.swift の地の色と同じ）
# 使い方：/Users/makishioya/Shioya_football_kr/.venv/bin/python tools/make_app_icons.py   （pillow）
import os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# make_icons.py の「部品」の部分（taegukgi など。BOX = の前まで）だけを読み込む（全部動かすとサイトのアイコンも書き直すため）
src = open(os.path.join(ROOT, 'tools', 'make_icons.py'), encoding='utf-8').read()
exec(src.split('\nBOX = ')[0])

JP_ICON = os.path.join(ROOT, '..', 'Shioya_football2', 'ios', 'App', 'App', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon-512@2x.png')
if not os.path.exists(JP_ICON):  # worktree の中から動かしたとき
    JP_ICON = '/Users/makishioya/Shioya_football2/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'
ASSETS = os.path.join(ROOT, 'ios', 'App', 'App', 'Assets.xcassets')

im = Image.open(JP_ICON).convert('RGB')
x0, y0, x1, y1 = 101, 735, 406, 938   # 2026-12-19 に 1024px のアイコンで測った国旗の白い部分（茶色の縁の内側）
im.paste(taegukgi((x1 - x0) * 8, (y1 - y0) * 8).resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))
im.save(os.path.join(ASSETS, 'AppIcon.appiconset', 'AppIcon-512@2x.png'))  # App Store のアイコンは透明を使えないので RGB

splash = Image.new('RGB', (2732, 2732), (0x29, 0x0F, 0x0E))
for name in ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']:
    splash.save(os.path.join(ASSETS, 'Splash.imageset', name), optimize=True)
print('アイコンと起動の絵を書きました')
