#!/bin/bash
# 韓国版の毎朝の更新（2026-12-17〜）。launchd（~/Library/LaunchAgents/com.shioyasoft.football-kr.update.plist）から 09:30 に実行。
# 日本版（09:01）の後に動く：日本版が取った「世界中の全試合」と「チームの全日程」を読むため。
# 1) 日程を取る（日本版に無いチームだけ。有料版の間だけ）  2) 終わった試合の成績を取る（30日前〜昨日。上限 40 回、残りは次の朝）
# 3) ページを作る（API は使わない）
# できたページとデータを commit して push する（push すると GitHub Actions が公開する）。ログ：daily_update.log（git 管理外）
# API キーは ~/.config/shioya_football/api_sports.env から読む（このファイルには書かない）

cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
TODAY=$(date +%F)
echo "===== 韓国版の更新 開始 $(date '+%F %H:%M') ====="

# 日本版の今日の更新が終わるまで待つ（最大40分。Mac がスリープから起きたときは両方が同時に動くことがあるため）
JP_LOG=../Shioya_football2/cron_update.log
for i in $(seq 1 40); do
    grep -q "自動更新 終了 $TODAY" "$JP_LOG" 2>/dev/null && break
    [ "$i" = 1 ] && echo "[Wait] 日本版の更新が終わるのを待ちます"
    sleep 60
done
grep -q "自動更新 終了 $TODAY" "$JP_LOG" 2>/dev/null || echo "[Warn] 日本版の今日の更新が終わっていません（昨日までのデータで続けます）"

set -a; . "$HOME/.config/shioya_football/api_sports.env"; set +a

FROM=$(date -v-30d +%F)
YESTERDAY=$(date -v-1d +%F)
node tools/fetch_schedule.js || echo "[Error] 日程の取得に失敗しました"
node tools/fetch_stats.js --from "$FROM" --to "$YESTERDAY" --limit 40 || echo "[Error] 成績の取得に失敗しました"
node build_site.js || echo "[Error] ページの生成に失敗しました"

# 公開リポジトリ（MakiShioya/Shioya_football_kr）へ。リモートが無い間（公開前）は commit だけ
git add public data
if ! git rev-parse -q --verify HEAD >/dev/null; then
    echo "[Git] まだ最初の commit が無いので、commit しません"; git reset -q
elif git diff --cached --quiet; then
    echo "[Git] 変更なし"
else
    git commit -q -m "毎朝の更新 $TODAY" && echo "[Git] commit しました"
    if git remote get-url origin >/dev/null 2>&1; then
        for i in 1 2 3; do
            git pull -q --rebase origin main && git push -q origin main && { echo "[Push] 成功しました（$i 回目）"; break; }
            echo "[Push] 失敗（$i 回目）"; sleep 30
        done
    fi
fi

echo "===== 韓国版の更新 終了 $(date '+%F %H:%M') ====="
