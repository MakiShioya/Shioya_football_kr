// tools/fetch_schedule.js
// 韓国人選手のいるチームの今季の全試合（fixtures?team=&season=）を data_raw/fixtures_team/<チーム番号>.json に保存する。
// 日本版が毎朝取っているチーム（Shioya_football2/data_raw/fixtures_team）は、そちらが今日取った物ならそれを使い、API を呼ばない（古い物しか無ければ自分で取る）。
// 使い方：node tools/fetch_schedule.js [--dry]   （--dry は回数の見積もりだけ）

const fs = require('fs');
const path = require('path');
const { apiGet, status, used } = require('./api');

const ROOT = path.join(__dirname, '..');
const JP_DIR = path.join(ROOT, '..', 'Shioya_football2', 'data_raw', 'fixtures_team');
const KR_DIR = path.join(ROOT, 'data_raw', 'fixtures_team');
const players = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'players_kr.json'), 'utf8')).players;
const KEEP_REMAINING = 200;

// API のシーズン番号。Jリーグ（J1・J2）は 2026年8月からの秋春制シーズンが 2027、ほかは 2026（2026-12-17 確認）
const seasonOf = leagueId => [98, 99].includes(leagueId) ? 2027 : 2026;
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const jstDay = iso => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
function fetchedToday(f) {
    if (!fs.existsSync(f)) return false;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    return !!j.fetchedAt && jstDay(j.fetchedAt) === today;
}

async function main() {
    const teams = [...new Map(players.map(p => [p.teamId, [p.team, p.leagueId]])).entries()];
    // 日本版のファイルは毎朝取り直されるので、今日取った物があればそれを使う（日本版は欧州のチームだけ）。
    // 日本版が取るのをやめたチーム（名簿から外れたチーム。例：ストーク＝배준호）は古いファイルだけが残るので、自分で取る（2026-12-22。前は「ファイルがあれば取らない」で、12/16 から古いままだった）
    const need = teams.filter(([id]) => !fetchedToday(path.join(JP_DIR, `${id}.json`)) && !fetchedToday(path.join(KR_DIR, `${id}.json`)));
    console.log(`チーム ${teams.length}、API で取るのは ${need.length}（残りは日本版のファイルか今日取った物を使う）`);
    if (process.argv.includes('--dry')) return;
    const st = await status();
    if (st.plan === 'Free' || (st.remaining !== null && st.remaining - need.length < KEEP_REMAINING)) { console.log(`取りません（${st.plan}・残り ${st.remaining}）`); return; }
    fs.mkdirSync(KR_DIR, { recursive: true });
    for (const [id, [name, leagueId]] of need) {
        const data = await apiGet(`fixtures?team=${id}&season=${seasonOf(leagueId)}`);
        fs.writeFileSync(path.join(KR_DIR, `${id}.json`), JSON.stringify({ team: name, fetchedAt: new Date().toISOString(), response: data.response }), 'utf8');
    }
    // MLS（暦年）は来季の日程も取る（<チーム番号>_2027.json）。無料版に戻る 2027-01-16 までに API に出れば、全日程を保存しておける。
    // 出ていなければ空のまま（毎回 MLS のチーム数ぶん＝3回）
    for (const [id, [name, leagueId]] of teams) {
        if (leagueId !== 253) continue;
        const f = path.join(KR_DIR, `${id}_2027.json`);
        if (fetchedToday(f)) continue;
        const data = await apiGet(`fixtures?team=${id}&season=2027`);
        fs.writeFileSync(f, JSON.stringify({ team: name, season: 2027, fetchedAt: new Date().toISOString(), response: data.response }), 'utf8');
        console.log(`  MLS 来季の日程 ${name}: ${(data.response || []).length}試合`);
    }
    console.log(`使った回数: ${used()}`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
