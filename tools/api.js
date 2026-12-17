// tools/api.js
// API-Football を呼ぶ共通の部品。キーは環境変数 API_SPORTS_KEY から読む（ファイルには書かない）。
const API_BASE = 'https://v3.football.api-sports.io';
const sleep = ms => new Promise(r => setTimeout(r, ms));

let used = 0;
async function apiGet(q) {
    const key = process.env.API_SPORTS_KEY;
    if (!key) throw new Error('API_SPORTS_KEY がありません');
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API_BASE}/${q}`, { headers: { 'x-apisports-key': key }, signal: AbortSignal.timeout(30000) });
            const data = await res.json();
            if (q !== 'status') used++;
            if (data.errors && Object.keys(data.errors).length > 0) throw new Error(`APIエラー ${JSON.stringify(data.errors)}`);
            await sleep(300);
            return data;
        } catch (err) {
            if (String(err.message).startsWith('APIエラー') || attempt === 3) throw err;
            console.log(`  [Retry] ${err.message}`);
            await sleep(attempt * 10000);
        }
    }
}

// プランと今日の残り回数（status は回数に数えられない）
async function status() {
    const r = (await apiGet('status')).response || {};
    return { plan: r.subscription && r.subscription.plan, remaining: r.requests ? r.requests.limit_day - r.requests.current : null };
}

module.exports = { apiGet, status, used: () => used, sleep };
