# App Review への返事（1.0.0、Guideline 2.1 Information Needed、2026-12-19）

Apple から「アプリをよく理解するために情報が欲しい」と言われた（断られたのではなく、質問）。
下の英文を App Store Connect の App Review のメッセージで返信し、同じ文を「App Review に関する情報」のメモ欄にも貼る（Apple の指示）。
画面の録画（実機）を添付する。

## 返事の英文（そのまま貼る）

```
Hello App Review team,

Thank you for reviewing our app. Please find the requested information below. A screen recording captured on a physical iPhone is attached.

1. Screen recording
The attached recording was captured on a physical iPhone running the latest iOS. It starts from launching the app and shows the typical flow: the home screen (today's matches), a player page, adding a player to favorites, the favorites section on the home screen, the standings (switching leagues), the performance ranking, the player list, and the menu (light/dark mode and text size).
The app has no account registration, no login, no user-generated content, and no paid content or In-App Purchase.

2. Purpose and target audience
"해외파 일정" (Overseas Players Schedule) is a free app for Korean football fans who follow Korean players playing in Europe and the MLS (e.g. Son Heung-min, Lee Kang-in, Kim Min-jae). Matches abroad are often played late at night or early morning in Korea, and the information is scattered across many leagues and websites. The app gathers each Korean player's upcoming matches in Korea Standard Time, results, season stats, league standings and a weekly/monthly/season performance ranking in one place, in Korean. Results are hidden until the user taps a button, so fans who watch replays later are not spoiled.

3. How to use the main features
No login, setup or sample files are needed. All features are available right after launch.
- Home: today's, tomorrow's and yesterday's matches of teams with Korean players. Tap "결과" on a finished match to show the score.
- Player page: tap a player's name (orange tag) on any match card or in "선수 목록" (Player list).
- Favorites (app-only feature): on a player page, tap the "즐겨찾기" (Favorite) button below the title. The player's next match appears in the "즐겨찾기 선수" section at the top of the home screen, and that player's match cards are highlighted. Favorites are stored only on the device.
- Bottom menu: "오늘의 경기" (Today's matches), "활약 순위" (Performance ranking), "순위표" (Standings; tap a league name to switch), "선수 목록" (Player list).
- Menu button (top left): site index, light/dark mode, and text size.

4. External services
- API-Football (API-Sports): football data provider for fixtures, results, player statistics and standings. We have a subscription and use the data under their terms. The data is fetched once every morning on our server side and published as pages; the app itself does not call the API.
- GitHub Pages and Cloudflare: hosting and delivery of the content pages (kr.shioya-soft.com), which the app loads.
- No authentication service, payment processor, advertising SDK, analytics SDK or AI service is used in the app.

5. Regional differences
The app functions identically in all regions. The content is in Korean, and all match times are shown in Korea Standard Time.

6. Regulated industry / third-party material
The app does not operate in a regulated industry. It shows factual sports data (fixtures, results, statistics and standings) provided by API-Football under our subscription, written as text. The app does not contain team logos, player photos, match videos or broadcast content.

7. In-App Purchase
None. The app is completely free, with no In-App Purchase, subscriptions or ads.

Best regards,
Shioya Soft
```

## 画面の録画のしかた（塩谷さんの iPhone で）

1. iPhone にこのアプリを入れる：App Store Connect →「TestFlight」→ 左の「内部テスト」の「＋」でグループを作り、自分（Yuto Hori のアカウント）をテスターに足し、ビルド 1.0.0（1）を入れる。iPhone に「TestFlight」アプリ（App Store で無料）を入れ、届いた招待から「インストール」。
2. iPhone の「設定」→「コントロールセンター」に「画面収録」があるか確かめる（無ければ足す）。
3. 一度アプリを終了しておく（ホーム画面から始めるため）。
4. コントロールセンターの画面収録を押し、3秒後に録画が始まったら、ホーム画面から「해외파 일정」を開く。
5. 次の順に、ゆっくり操作する（韓国語の意味：선수 목록＝選手一覧、즐겨찾기＝お気に入り、오늘의 경기＝今日の試合、순위표＝順位表、활약 순위＝活躍ランキング、결과＝結果）（全部で1〜2分）：
   1. トップを少し下へ動かして、今日・明日・昨日の試合を見せる
   2. 終わった試合の「결과」を押してスコアを見せる
   3. 試合の枠のオレンジ色の選手の名前を押して、選手ページへ
   4. 「☆ 즐겨찾기」を押す（「★ 즐겨찾기 해제」に変わる）
   5. 下のメニューの「오늘의 경기」でトップへ → 一番上の「즐겨찾기 선수」に選手が出て、その選手の試合の枠が太くなっているのを見せる
   6. 「순위표」→ 上のリーグの名前（例：분데스리가）を押して切り替え
   7. 「활약 순위」→ 少し下へ動かす
   8. 「선수 목록」→ 少し下へ動かす
   9. 左上の ☰ → 「다크」を押して色が変わるのを見せる →「기기 설정」に戻して閉じる
6. 画面の上の赤い印（または コントロールセンター）で録画を止める。写真アプリに保存される。
7. Mac に送り（AirDrop など）、App Store Connect の返信に添付する。

録画の中に、通知やほかのアプリの個人的な内容が映らないよう、録画の前に「集中モード」（おやすみモードなど）を入れておくとよい。

## 1回目の録画（2026-12-19 14:49、25秒）を確かめた結果
- 良かった所：選手一覧 → キム・ミンジェ → お気に入り登録 → トップのお気に入りの欄 → 活躍ランキング → 順位表 → ☰ のダーク → お気に入り解除、まで入っている。通知・個人の情報は映っていない（最後のコントロールセンターに携帯会社の名前が出るだけ）。
- 足りない所：Apple の条件「録画はアプリの起動から始める」に合っていない（アプリを開いた後から始まっている）。→ ホーム画面から始めて撮り直す。
- 返事の英文から「☆」を外した（説明文と同じく、記号が弾かれるおそれがあるため）。

## 2回目の録画（2026-12-19 14:52、31秒）を確かめた結果 → これで出してよい
- ホーム画面から「해외파 일정」のアイコンを押して起動している（Apple の条件に合う）。
- トップ → ☰（ライト・ダーク）→ 選手一覧 → キム・ミンジェ → お気に入り登録 → トップの「즐겨찾기 선수」→ 活躍ランキング → 順位表 → 選手一覧 → お気に入り解除 → ☰、まで入っている。
- 通知・個人の情報は映っていない。ホーム画面のアプリのアイコンとメールの未読の数（12,396）が見えるが、個人を特定する情報ではない。
- 気づいた小さなこと（審査には関係ない）：画面を移る間の「불러오는 중」の画面だけ、上の帯の字が手書き風でなく端末の字になる（アプリに入れた枠ページに、手書き風のフォントを入れていないため）。直すなら、枠ページにフォントの最初の分を入れる。
