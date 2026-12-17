// tools/scan_nationality.js
// 日本版の data_raw/players_league（16リーグ）に入っていないリーグの選手を国籍つきで取り、
// 返事をそのまま data_raw/players_league/<リーグ番号>_<ページ>.json に保存する（git 管理外）。
// 取ったページは取り直さない。韓国籍の選手は最後に一覧で出す。
//
// 使い方（API キーを環境変数 API_SPORTS_KEY に読み込んでから）：
//   node tools/scan_nationality.js
// 有料版（Pro）の期間中だけ使う（無料版はシーズン 2022〜2024 しか取れない）。

const fs = require('fs');
const path = require('path');

const API_KEY = process.env.API_SPORTS_KEY;
const API_BASE = 'https://v3.football.api-sports.io';
const RAW_DIR = path.join(__dirname, '..', 'data_raw', 'players_league');
const LIMIT = 80;           // この回の上限（2回目：Jリーグの取り直し。見込み約40回）。超えそうなら止めて相談する
const KEEP_REMAINING = 200; // 1日の枠のうち、日本版のために残す回数

// リーグ番号: [名前, シーズン]（API は始まった年で呼ぶ。暦年のリーグはその年）
const LEAGUES = {
    203: ['Turkey Super Lig', 2026],
    253: ['MLS', 2026],
    307: ['Saudi Pro League', 2026],
    // Jリーグは 2026年8月から秋春制。API ではこのシーズンが 2027（2026 は2〜6月の特別シーズン。2026-12-17 確認）
    98:  ['J1 League', 2027],
    99:  ['J2 League', 2027],
    169: ['China Super League', 2026],
    305: ['Qatar Stars League', 2026],
    301: ['UAE Pro League', 2026],
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
let remaining = null, used = 0;

async function apiGet(q) {
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            const res = await fetch(`${API_BASE}/${q}`, { headers: { 'x-apisports-key': API_KEY }, signal: AbortSignal.timeout(30000) });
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

async function main() {
    if (!API_KEY) { console.log('API_SPORTS_KEY がありません'); process.exit(1); }
    const st = await apiGet('status');
    const r = st.response || {};
    remaining = (r.requests && r.requests.limit_day - r.requests.current) ?? null;
    console.log(`[Status] プラン: ${r.subscription && r.subscription.plan} / 今日の残り: ${remaining}`);
    if (!r.subscription || r.subscription.plan === 'Free') { console.log('無料版なので何もしません'); return; }

    fs.mkdirSync(RAW_DIR, { recursive: true });
    for (const [lid, [lname, season]] of Object.entries(LEAGUES)) {
        let page = 1, total = 1;
        while (page <= total) {
            const f = path.join(RAW_DIR, `${lid}_${page}.json`);
            let j;
            if (fs.existsSync(f)) j = JSON.parse(fs.readFileSync(f, 'utf8'));
            else {
                if (used >= LIMIT || (remaining !== null && remaining - used < KEEP_REMAINING)) {
                    console.log(`[Stop] ${lname} の ${page} ページ目で止めました（この回 ${used}回）`);
                    return summary();
                }
                const data = await apiGet(`players?league=${lid}&season=${season}&page=${page}`);
                j = { league: lname, season, fetchedAt: new Date().toISOString(), paging: data.paging, response: data.response };
                fs.writeFileSync(f, JSON.stringify(j), 'utf8');
            }
            total = (j.paging && j.paging.total) || 1;
            page++;
        }
        console.log(`[Done] ${lname}: ${total}ページ（ここまで ${used}回）`);
    }
    summary();
}

function summary() {
    console.log(`\n[Info] この回に使った回数: ${used}`);
    for (const f of fs.readdirSync(RAW_DIR).sort()) {
        const j = JSON.parse(fs.readFileSync(path.join(RAW_DIR, f), 'utf8'));
        for (const x of j.response || []) {
            const n = x.player.nationality || '';
            if (!/Korea Republic|South Korea/.test(n)) continue;
            for (const s of x.statistics || []) console.log(`  ${x.player.id} ${x.player.name} | ${s.team.name} | ${s.league.name} | 出場 ${s.games.appearences ?? '-'}`);
        }
    }
}

main().catch(e => { console.error(e.message); process.exit(1); });
