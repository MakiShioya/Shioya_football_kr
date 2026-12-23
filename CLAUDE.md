# 韓国版しおやフットボール（Shioya_football_kr）— Claude 用の地図

海外でプレーする韓国人サッカー選手の試合日程・成績を韓国語で見せる Web サイト（2026-12-17 開始・同日公開）。対象は欧州のリーグと MLS（29人。J1・中国などは無料版に戻った後に続けられないため外した）。
公開先は https://kr.shioya-soft.com/（公開リポジトリ MakiShioya/Shioya_football_kr → GitHub Actions → GitHub Pages。DNS は Cloudflare の CNAME kr → makishioya.github.io、DNS のみ。Search Console は shioya-soft.com のドメイン単位の登録に含まれる。NAVER Search Advisor にも登録済み）。広告はまだ載せていない。サイト名は「해외파 일정 · 소금풋볼」（仮決定。`site_config.js`）。
日本版（`/Users/makishioya/Shioya_football2`）とは別のフォルダ・別のリポジトリ。移籍情報・配信情報のような手で追うものは作らない方針。

## データの流れ

```
日本版が毎朝取る public/data/matches/matches_*.json（世界中の全試合）── fetch_stats.js が「韓国人のいるチームの終わった試合」を拾う
日本版の data_raw/fixtures_team/<チーム番号>.json（欧州の日本人チームの今季の全試合）── 同じチームならそのまま使う
   ▼
tools/fetch_schedule.js ──► data_raw/fixtures_team/（日本版が今日取っていないチームの今季の全試合。Jリーグはシーズン 2027。有料版の間だけ）
tools/fetch_stats.js    ──► data/stats/<試合番号>.json（韓国人選手の行だけ）、data_raw/fixture_players/（返事全体）
tools/scan_nationality.js ─► data_raw/players_league/（16リーグ以外の名簿。国籍つき）
tools/build_roster.js   ──► data/roster_draft.json（＋ --write で data/players_kr.json）
build_site.js           ──► public/index.html・public/player/<姓-名>/・public/player/index.html・sitemap.xml・style.css
```

## ファイル

| ファイル | 役割 |
|---|---|
| `site_config.js` | URL・サイト名・キャッチコピー |
| `public/theme.js` | ライト・ダーク（端末の設定に合わせる）・文字の大きさ・☰ のメニュー（サイトの目次）。日本版の theme.js を写して韓国語にしたもの（2026-12-18）。目次のページを足したら `SITE_INDEX` も直す |
| `public/app_strip.js` | 下のメニューの下に iPhone アプリへの案内（アイコン・名前・公式バッジ `app-store-badge-ko.svg`）を出す（2026-12-23〜）。Web の iPhone だけ。アプリの中・Android・パソコンでは出さない。見た目は build_site.js の CSS（`#app-strip`・`.has-app-strip`）、確かめるときは `?appstrip=1`。広告をこの場所に出すようになったら外す |
| `public/match_fit.js` | 対戦カードの長いチーム名を入る大きさまで小さくする（10px 未満なら2行）。日本版の match_card.js の fitMatchNames を写したもの |
| 色・形の決まり | しおやソフトの19色だけ（元の一覧は `/Users/makishioya/companion/reference/design-palette.md`）。build_site.js の CSS で役割の色（--bg・--text・--sub・--line・--frame など）を使う。箱の入れ子をやめ、太い枠・色の帯・名札（Refind Self の雰囲気）。CSS・JS を変えたら build_site.js の `ASSET_V` を上げる（Cloudflare が長く残すため） |
| `names_ko.js` | 選手・チーム・リーグのハングル表記（キーは API の番号）。2026-12-17 に韓国の資料と照合済み（docs/names_check.md） |
| `data/players_kr.json` | 名簿（番号・所属・リーグ・名簿の時点の API 集計） |
| `build_site.js` | ページを作る（API は使わない） |
| 無料版に戻った後の日程（2027-01-16〜。2026-12-22 に作った） | 日程の写し（data_raw/fixtures_team）は最後に取った日のままになる。build_site.js が、(1) 日本版の毎朝の一覧（matches_*.json）から、韓国人選手のいるチームの新しい試合を足す（日本版が `leagueId` を残している試合。新しい試合は前日の朝に初めて載る）、(2) 日本版の `confirm_schedule.js` が試合番号で確かめた日時（日本版の data_raw/schedule_overrides.json）を重ねる、(3) 時刻がまだ仮の試合に「(예정)」を付ける（決まりは日本版の build_schedule.js と同じ）。確かめてほしい試合は、build_site.js が `data_raw/schedule_watch.json`（git 管理外）に書き、日本版が次の朝に読む（1日20回までを日本版と分け合う） |
| `tools/api.js` | API を呼ぶ部品。キーは環境変数 `API_SPORTS_KEY`（`~/.config/shioya_football/api_sports.env` を読み込む。中身は表示しない） |
| `data_raw/` | API の返事（git 管理外・非公開） |
| `tools/build_font_slices.py` | 手書き風のハングルフォント Gaegu（OFL。元は `font_src/`、ttf は git 管理外）を `public/font/split/gaegu-<400|700>.<番号>.woff2` に分け、`data/font_faces.css`（build_site.js が style.css の先頭に入れる）を作る。Gaegu のハングルは 2,350字（よく使う字の全部）で、全部どこかのファイルに入るので、選手が増えても作り直さなくてよい。実行は `.venv/bin/python tools/build_font_slices.py`（.venv に fonttools・brotli） |
| 순위표・試合の日付 | `/standings/` は日本版の `public/data/standings/standings.json` と `standings_config.js` を読んで作る（API なし。2026-12-17〜）。試合結果も日本版の `matches_*.json` で上書きする。朝6時前の試合は前日の試合（`keve()`、表示「새벽 5:00(18일)」） |
| robots.txt | build_site.js の `AI_TRAIN_BOTS` で AI の学習用のロボットを断る（日本版と同じ一覧。2026-12-18〜）。利用規約は /terms/（build_site.js の termsPage） |
| `daily_update.sh` | 毎朝の更新（日本版の 09:01 の更新が終わるのを最大40分待つ → 日程 → 成績（30日前〜昨日、1回最大40回。無料版では8回・10回は残す。取れない分は次の朝）→ ページ生成 → public と data を commit・pull --rebase・push）。ログ `daily_update.log`。**追跡ファイルに未コミットの変更を残すと pull --rebase が止まり、公開が止まる** |
| `tools/launchd/com.shioyasoft.football-kr.update.plist` | 毎朝 09:30 に daily_update.sh を動かす launchd の設定（~/Library/LaunchAgents に入れて使う） |

## iOS アプリ（2026-12-23 App Store で公開。1.0.0、App ID 6849218643）

- 名前「해외파 일정」、bundle ID `com.shioyasoft.football.kr`、Capacitor（`capacitor.config.ts`、`ios/App/`、webDir は `app/`）。広告・ログインなし、iPhone だけ。
- アプリに入れるのは `app/` の枠ページだけ。どのページも開くたびに本番から取ってきて表示する（`app/page.html`、`public/theme.js` の `appUrl`・`shioyaGo`）。**枠の中で動くのは本番の theme.js なので、theme.js を変えたらアプリより先に Web を公開し、シミュレーターでも確認する。**
- アプリだけの機能：お気に入りの選手（즐겨찾기。localStorage `kr_fav`。選手ページのボタン、トップの「즐겨찾기 선수」、対戦カードの `data-pl`）。アプリだけの見た目は `html[data-app]`・`.app-only`（build_site.js の CSS）。
- 手順・試し方・掲載文の下書きは `docs/app-store.md`。

## 手元での確認

```
node build_site.js
python3 -m http.server 8765 --bind 127.0.0.1 --directory public   # http://127.0.0.1:8765/
```

## 注意

- 日本版のリポジトリに何も書かない（追跡ファイルに未コミットの変更があると、日本版の 09:01 の自動 push が止まる）。読むだけ。
- API は日本版と同じ契約。有料版（Pro）は 2027-01-16 20:30 まで。無料版（1日100回）に戻ったら日本版と分け合うので、続け方は塩谷さんと相談。
- Jリーグは 2026年8月から秋春制。API ではそのシーズンが 2027（2026 は2〜6月の特別シーズン）。
- 作業記録は `docs/worklog.md`。
