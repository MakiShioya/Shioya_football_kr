// tools/fetch_stats.js
// 韓国人選手のいるチームの「終わった試合」の選手成績（fixtures/players?fixture=）を取り、
// 韓国人選手の行だけを data/stats/<試合番号>.json に保存する（返事全体は data_raw/fixture_players/ に。git 管理外）。
// 取った試合は取り直さない。試合の一覧は日本版の public/data/matches/matches_YYYYMMDD.json（世界中の全試合）から。
// 使い方：node tools/fetch_stats.js --from 2026-08-01 [--to 2026-12-16] [--limit 50] [--dry]
// 毎朝は daily_update.sh が --from 30日前 --to 昨日 --limit 40 で呼ぶ（取れなかった試合は次の朝に持ち越す）

const fs = require('fs');
const path = require('path');
const { apiGet, status, used } = require('./api');

const ROOT = path.join(__dirname, '..');
const MATCHES_DIR = path.join(ROOT, '..', 'Shioya_football2', 'public', 'data', 'matches');
const STATS_DIR = path.join(ROOT, 'data', 'stats');
const RAW_DIR = path.join(ROOT, 'data_raw', 'fixture_players');
const FINISHED = ['FT', 'AET', 'PEN'];
// 残しておく回数。有料版（〜2027-01-16）は 200。無料版（1日100回を日本版と分け合う）では1回の上限も小さくする（2026-12-17〜）
const KEEP_REMAINING = 200;
const FREE_LIMIT = 8, FREE_KEEP = 10;

const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : def; };
const ymd = s => s.replace(/-/g, '');
const yesterday = new Date(Date.now() + 9 * 3600e3 - 86400e3).toISOString().slice(0, 10);
const FROM = ymd(arg('--from', yesterday)), TO = ymd(arg('--to', yesterday));
const LIMIT = parseInt(arg('--limit', '50'), 10);
const NO_DATA_BEFORE = ymd(new Date(Date.now() + 9 * 3600e3 - 3 * 86400e3).toISOString().slice(0, 10));
const markNoData = m => fs.writeFileSync(path.join(STATS_DIR, `${m.fixtureId}.json`), JSON.stringify({ fixtureId: m.fixtureId, day: m.day, noData: true, rows: [] }), 'utf8');

const players = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'players_kr.json'), 'utf8')).players;
// --teams 1616,1595 で対象のチームを絞れる（暦年のリーグの前半だけ取るときなど）
const TEAM_FILTER = arg('--teams', null);
const teamIds = new Set(players.map(p => p.teamId).filter(id => !TEAM_FILTER || TEAM_FILTER.split(',').map(Number).includes(id)));
const byId = new Map(players.map(p => [p.id, p]));

function targets() {
    const list = [];
    for (const f of fs.readdirSync(MATCHES_DIR).filter(f => /^matches_\d{8}\.json$/.test(f)).sort()) {
        const d = f.slice(8, 16);
        if (d < FROM || d > TO) continue;
        for (const m of JSON.parse(fs.readFileSync(path.join(MATCHES_DIR, f), 'utf8')).response.matches || []) {
            if (!FINISHED.includes(m.status)) continue;
            if (!teamIds.has(m.homeTeam.id) && !teamIds.has(m.awayTeam.id)) continue;
            if (fs.existsSync(path.join(STATS_DIR, `${m.fixtureId}.json`))) continue;
            list.push({ ...m, day: d });
        }
    }
    // 日本版の試合ファイルは「試合前」の状態のまま残っている試合がある（その日の取得が無かった日など）ので、
    // 各チームの今季の全試合のファイル（毎朝・取るたびに新しい状態）からも、終わった試合を拾う（2026-12-17〜）
    const seen = new Set(list.map(m => m.fixtureId));
    for (const teamId of teamIds) {
        const f = [path.join(ROOT, 'data_raw', 'fixtures_team', `${teamId}.json`), path.join(ROOT, '..', 'Shioya_football2', 'data_raw', 'fixtures_team', `${teamId}.json`)].find(fs.existsSync);
        if (!f) continue;
        for (const x of JSON.parse(fs.readFileSync(f, 'utf8')).response || []) {
            if (!FINISHED.includes(x.fixture.status.short) || [667, 10].includes(x.league.id) || seen.has(x.fixture.id)) continue;
            const d = ymd(new Date(new Date(x.fixture.date).getTime() + 9 * 3600e3).toISOString().slice(0, 10));
            if (d < FROM || d > TO || fs.existsSync(path.join(STATS_DIR, `${x.fixture.id}.json`))) continue;
            seen.add(x.fixture.id);
            list.push({ fixtureId: x.fixture.id, homeTeam: { name: x.teams.home.name }, awayTeam: { name: x.teams.away.name }, day: d });
        }
    }
    return list;
}

async function main() {
    const list = targets();
    console.log(`取っていない終わった試合: ${list.length}（${FROM}〜${TO}）。この回の上限 ${LIMIT}`);
    // --mark-nodata：今取り直して成績の無かった試合（3日より前）に、API を使わずに印だけ付ける（2026-12-17 の一括取得の後始末用）
    if (process.argv.includes('--mark-nodata')) { fs.mkdirSync(STATS_DIR, { recursive: true }); const old = list.filter(m => m.day <= NO_DATA_BEFORE); old.forEach(markNoData); console.log(`印を付けた試合: ${old.length}`); return; }
    if (process.argv.includes('--dry') || !list.length) return;
    const st = await status();
    const free = st.plan === 'Free';
    const limit = free ? Math.min(LIMIT, FREE_LIMIT) : LIMIT, keep = free ? FREE_KEEP : KEEP_REMAINING;
    console.log(`プラン ${st.plan}・残り ${st.remaining}・この回は最大 ${limit} 回（${keep} 回は残す）`);
    fs.mkdirSync(STATS_DIR, { recursive: true });
    fs.mkdirSync(RAW_DIR, { recursive: true });
    for (const m of list) {
        if (used() >= limit || (st.remaining !== null && st.remaining - used() < keep)) { console.log(`上限で止めました（${used()}回）`); break; }
        const data = await apiGet(`fixtures/players?fixture=${m.fixtureId}`);
        // 成績がまだ出ていない試合は保存しない（次の回に取り直す）
        // 試合から3日たっても無ければ、API に成績が無い試合（下部リーグとのカップ戦など）として印を付け、もう取らない
        if (!(data.response || []).length) {
            console.log(`  成績なし: ${m.fixtureId} ${m.homeTeam.name} vs ${m.awayTeam.name}`);
            if (m.day <= NO_DATA_BEFORE) markNoData(m);
            continue;
        }
        fs.writeFileSync(path.join(RAW_DIR, `${m.fixtureId}.json`), JSON.stringify(data.response), 'utf8');
        const rows = [];
        for (const t of data.response || []) for (const p of t.players || []) {
            if (!byId.has(p.player.id)) continue;
            const s = p.statistics[0] || {};
            rows.push({ playerId: p.player.id, teamId: t.team.id, minutes: s.games?.minutes || 0, rating: s.games?.rating || null,
                substitute: s.games?.substitute, goals: s.goals?.total || 0, assists: s.goals?.assists || 0 });
        }
        fs.writeFileSync(path.join(STATS_DIR, `${m.fixtureId}.json`), JSON.stringify({ fixtureId: m.fixtureId, day: m.day, rows }), 'utf8');
    }
    console.log(`使った回数: ${used()}`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
