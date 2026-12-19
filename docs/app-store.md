# 韓国版 iOS アプリ（해외파 일정）を App Store に出す手順書

2026-12-19 作成。日本版（しおやフットボール 2.0.0、2026-12-18 配信）の手順（`/Users/makishioya/Shioya_football2/docs/worklog.md` の「アプリを App Store に出す手順（次回用のまとめ）」）を、韓国版に合わせて書き直したもの。

## 決まっていること（2026-12-19 塩谷さんと決めた）

| 項目 | 内容 |
|---|---|
| bundle ID | `com.shioyasoft.football.kr` |
| App Store の名前 | 해외파 일정 · 소금풋볼（同じ名前が他にあれば相談） |
| ホーム画面の名前 | 해외파 일정（Info.plist の CFBundleDisplayName） |
| 版 | 1.0.0（ビルド番号 1） |
| 価格 | 無料 |
| 配信する国 | 全世界 |
| 主な言語 | 韓国語 |
| カテゴリ | スポーツ |
| 広告・ログイン | どちらも無し |
| 端末 | iPhone だけ（iPad 用のスクリーンショットを要らなくするため。`TARGETED_DEVICE_FAMILY = 1`） |
| アプリだけの機能 | 즐겨찾기（お気に入りの選手）。選手ページの「☆ 즐겨찾기」で端末に保存し、トップの一番上に次の試合を出し、その選手の試合の枠を太くする（審査 4.2「サイトを包んだだけ」への対策） |
| チーム | SHIOYA SOFT（MT5W977FX5） |

## アプリの作り（どこに何があるか）

- `capacitor.config.ts`：appId・アプリの名前・`webDir: 'app'`。
- `app/index.html`・`app/page.html`：アプリに入れる枠ページ。どのページも開くたびに本番（kr.shioya-soft.com）から取ってきて、`<base>` を足して表示する（日本版の「やり方B」を全部のページに）。電波が無いときは「불러오지 못했습니다…／다시 시도」。
- `tools/prepare_app.js`：`npx cap copy` / `sync` の前に自動で動き、`public/` の theme.js・style.css・match_fit.js を `app/` に写す（電波が無いときの見た目用。写した物は git 管理外）。
- `public/theme.js`：アプリの中でのリンクの振り分け（`appUrl`・`shioyaGo`）、読み込み中の画面（`app-wait`）、お気に入りの選手。**枠の中で動くのは本番の theme.js なので、ここを変えたらアプリより先に Web を公開する。**
- `build_site.js`：アプリだけの CSS（`html[data-app]`）、選手ページの「☆ 즐겨찾기」ボタン、トップの「즐겨찾기 선수」（全員分を入れておき、theme.js が選んだ人だけ見せる）、対戦カードの `data-pl`（その試合の韓国人選手）、上の帯のノッチ対策（`env(safe-area-inset-top)`）、プライバシーポリシーの「3. iPhone 앱」。
- `ios/App/App/ViewController.swift`：ズーム禁止、画面を移るときの写し（写しはタップを通す）、左の端からなぞって前の画面へ、`-screenshotMode`。
- `ios/App/App/SceneDelegate.swift`：最初の画面を ViewController に。
- `tools/make_app_icons.py`：アイコン（日本版アプリのアイコンの国旗を太極旗に）と起動の絵（#290F0E 一色）を作る。

## 今の状況（2026-12-19 01:10）

- Web 側は公開済み（main ddc1bee。本番の theme.js にアプリ用の部分、/privacy/ に「3. iPhone 앱」）。
- 本番に向けたアプリをシミュレーターで確認済み。
- スクリーンショット 5枚（1206×2622、時刻 9:41 にそろえた）：`/Users/makishioya/Shioya_football_kr/data_raw/app-store-screenshots/`（git 管理外）。1-top（お気に入りあり）・2-player・3-standings・4-ranking・5-players。
- アーカイブ：`~/Library/Developer/Xcode/Archives/2026-12-19/해외파 일정 1.0.0.xcarchive`（bundle ID com.shioyasoft.football.kr、1.0.0（1）、ITSAppUsesNonExemptEncryption=false を確認）。署名は開発用の「*」のプロファイルなので、配布用の署名は Organizer の Distribute App で自動で付く。
- 2026-12-19 01:11 アップロード済み（Organizer の画面で Xcode が App Store Connect に App を作った＝B の 1〜3 は済み）。「iOS 27 SDK が 2027年4月から必要」の予告が出たが、今回は影響なし。
- 2026-12-19 深夜 審査へ提出済み（塩谷さん）。結果待ち。
- 2026-12-19 15:00 審査の質問に返信（英文＋実機の録画）、ビルド 2 で出し直し済み。結果待ち。返信だけでは審査は止まったまま（「却下済み」扱い）なので、出し直しが要る。
- 審査から Guideline 2.1 の質問（実機の録画と7項目）→ 返事の英文と録画のしかたは docs/app-review-reply.md。次の新しいアプリでは、提出の時点でメモ欄に7項目を書き、録画も付けておく。
- 次回の注意：審査の連絡先の電話番号は +81 から（先頭の 0 を取る）。説明文に「■」「☆」は使えない。Distribute App で App を作る画面が出たら、Name・SKU・言語を直す。

## 手元で試す（本番の theme.js が古い間）

1. 作業フォルダで `node build_site.js`（ページを作り直す。試した後は `git checkout -- public`（theme.js 以外）で戻す。毎朝の更新とぶつからないよう、生成したページはコミットしない）。
2. 手元に「/x/ を /x/index.html に直し、ACAO * を付ける」サーバーを立てる（日本版の `.claude/launch.json` の「kr-app-test」、8772番。中身は scratchpad の kr_cors_server.js）。
3. `npx cap copy ios` の後、**アプリに入れた複製** `ios/App/App/public/page.html` だけ `SITE` を `http://127.0.0.1:8772` に書き換えてビルド（`app/page.html` は本番の住所のまま）。
4. `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'id=<シミュレーター>' build` → シミュレーターで起動。
5. 試した後は `npx cap copy ios` で本番の住所に戻す。

## 提出の手順

### A. 私（Claude）がすること

1. 「公開して」をいただいたら、作業フォルダのブランチ `claude/kr-app` を main に入れて push（毎朝 09:30 の自動更新を避けた時間に。`git pull --rebase` してから）。本体のフォルダで `node build_site.js` を動かしてページを作り直し、`public` を commit・push（または翌朝の自動更新に任せる）。本番で `https://kr.shioya-soft.com/theme.js` にアプリ用の部分が入ったこと、`/privacy/` に「3. iPhone 앱」が出たことを確かめる。
2. 本番に向けたアプリでもう一度シミュレーターで確認（トップ・選手ページ・お気に入り・順位表・☰・電波が無いとき）。
3. App Store 用のスクリーンショットを撮る：iPhone 17 のシミュレーター（1206×2622）で `-screenshotMode` を付けて起動し、`xcrun simctl io <端末> screenshot` で3〜5枚（トップ（お気に入りあり）・選手ページ・順位表・活躍 순위 など）。
4. `npx cap copy ios`（tools/prepare_app.js が自動）→ アーカイブを作る：
   `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release -destination 'generic/platform=iOS' -archivePath "$HOME/Library/Developer/Xcode/Archives/<日付>/해외파 일정 1.0.0.xcarchive" archive`
   Organizer を開いた後に作り直したら `open <xcarchive>` で読み込み直す。

### B. 塩谷さんにしていただくこと

1. **bundle ID の登録**：Xcode の自動署名で登録されるはずです。アーカイブやアップロードで「bundle ID が無い」と言われたら、developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → 「+」→ App IDs → App → Bundle ID「Explicit」に `com.shioyasoft.football.kr`、説明は例えば「Shioya Football KR」で登録。
2. **App Store Connect で新しい App を作る**：マイ App → 「+」→ 新規 App
   - プラットフォーム：iOS
   - 名前：해외파 일정 · 소금풋볼
   - 主言語：韓国語
   - バンドル ID：com.shioyasoft.football.kr
   - SKU：例 `shioyafootball-kr`（自分用の管理番号。公開されない）
   - ユーザアクセス：フルアクセス
3. **アップロード**：Xcode の Organizer でアーカイブを選び「Distribute App」→ App Store Connect。「PLA Update available」が出たら developer.apple.com で規約に同意（持ち主だけができる操作）。
4. **App 情報**：カテゴリ「スポーツ」（副カテゴリは無しで可）、コンテンツ配信権「第三者のコンテンツを含む」かどうかの質問には、試合の日程・成績のデータ（API-Football の利用契約の範囲）を使っていることを踏まえて答える（迷ったら相談）。年齢制限の質問はすべて「なし」→ 4+ の見込み。
5. **価格および配信状況**：無料、配信する国はすべて。
6. **App のプライバシー**：
   - プライバシーポリシー URL：`https://kr.shioya-soft.com/privacy/`
   - データの収集：「データを収集しない」（アプリではアクセス解析が動かない＝ga.js は kr.shioya-soft.com の住所のときだけ動く。お気に入りは端末の中だけ）。
7. **バージョン 1.0.0 のページ**：下の「掲載する文の下書き」を貼る。スクリーンショットは「Dynamic Island搭載iPhone（中型）」の欄に 1206×2622 を3〜5枚。サポート URL・著作権を入れ、ビルドを選ぶ。輸出コンプライアンスは Info.plist の `ITSAppUsesNonExemptEncryption = false` で聞かれない見込み。
8. 「審査用に追加」→「審査へ提出」。審査メモには「サイトと同じ内容を表示する。アプリだけの機能として、選手のお気に入り登録（端末に保存）とトップへの表示がある。ログイン不要」と書いておくと伝わりやすい。

## 掲載する文の下書き（韓国語。2026-12-19 私の下書き。できれば韓国語の分かる方に一度見ていただく）

- **名前（30字まで）**：해외파 일정 · 소금풋볼
- **サブタイトル（30字まで）**：해외파 한국 선수 경기 일정·기록
- **プロモーション用テキスト（170字まで）**：
  손흥민·이강인·김민재 등 해외에서 뛰는 한국 선수들의 오늘 경기 일정과 결과를 한국 시간으로 한눈에. 좋아하는 선수를 즐겨찾기하면 다음 경기를 바로 볼 수 있습니다.
- **説明**：
  ```
  해외파 일정은 유럽 리그와 MLS에서 뛰는 한국 선수들의 경기 일정과 기록을 한국 시간으로 정리한 앱입니다. 매일 아침 자동으로 업데이트됩니다.

  [오늘의 경기]
  오늘·내일·어제 한국 선수 소속 팀의 경기를 한 화면에서 확인할 수 있습니다. 새벽 경기는 "새벽 4:30"처럼 알기 쉽게 표시합니다. 결과는 버튼을 눌러야 보이므로, 녹화로 보실 분도 안심하세요.

  [즐겨찾기]
  선수 페이지에서 "즐겨찾기" 버튼을 누르면, 홈 화면 맨 위에 그 선수의 다음 경기가 표시되고 경기 카드도 눈에 띄게 바뀝니다.

  [선수별 페이지]
  소속 팀, 리그 순위, 이번 시즌 출전·골·도움, 다음 경기와 최근 경기 기록을 볼 수 있습니다.

  [활약 순위]
  경기 평점에 리그·대회별 계수를 곱해 주간·월간·시즌 활약 순위를 매깁니다.

  [순위표]
  프리미어리그, 라리가, 분데스리가 등 한국 선수가 뛰는 리그와 유럽 대항전의 순위표를 볼 수 있습니다.

  회원 가입이나 로그인이 필요 없고, 광고도 없습니다.
  데이터: API-Football
  ```
- 注意：App Store Connect の説明文では「■」「☆」などの記号が「無効な文字」として弾かれた（2026-12-19）。見出しは [ ] にする。
- **キーワード（100字まで、カンマ区切り）**：해외축구,해외파,축구일정,경기일정,축구,프리미어리그,분데스리가,라리가,순위표,한국선수
  （選手の名前は、審査で「他人の名前や商標をキーワードに使った」と見られるおそれがあるので入れていない。説明文には出している）
- **サポート URL**：`https://kr.shioya-soft.com/about/`（運営者と問い合わせ先がある）
- **マーケティング URL**（任意）：`https://kr.shioya-soft.com/`
- **著作権**：2026 SHIOYA SOFT
- **このバージョンの最新情報**：1.0.0 は初めての版なので不要。

## 注意

- 本番の theme.js・ページの作り（build_site.js）を変えると、アプリの中の見た目もすぐ変わる（アプリを出し直さなくてよい）。逆に、アプリ用の部分（`appUrl`・`app-wait`・お気に入り）を壊すと、出ているアプリも壊れるので、theme.js を直したらシミュレーターでも確認する。
- Capacitor や iOS の部品の更新（`npm install`）は、作業フォルダで。`node_modules/` は git 管理外。
- 日本版の写し（ViewController.swift の写しのタップの扱いなど）を直したら、日本版にも同じ直しが要るか見る。
