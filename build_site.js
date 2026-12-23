// build_site.js
// 韓国版（海外でプレーする韓国人選手の日程・成績）のページを public/ に作る。API は使わない。
//   読むもの：data/players_kr.json（名簿）、names_ko.js（ハングル表記）、
//            日程＝各チームの今季の全試合（日本版の data_raw/fixtures_team か、この韓国版の data_raw/fixtures_team）、
//            成績＝data/stats/<試合番号>.json（tools/fetch_stats.js）。無い選手は名簿の API 集計（リーグ戦のみ）を出す。
//   作るもの：public/index.html（어제・오늘・내일の試合と選手一覧）、public/player/index.html、public/player/<slug>/index.html、public/sitemap.xml
// 使い方：node build_site.js

const fs = require('fs');
const path = require('path');
const { TEAM_KO, LEAGUE_KO, PLAYER_KO } = require('./names_ko');
const C = require('./site_config');

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const JP_FIX = path.join(ROOT, '..', 'Shioya_football2', 'data_raw', 'fixtures_team');
const KR_FIX = path.join(ROOT, 'data_raw', 'fixtures_team');
const STATS_DIR = path.join(ROOT, 'data', 'stats');

const FINISHED = ['FT', 'AET', 'PEN'];
const CANCELLED = ['PST', 'CANC', 'ABD', 'AWD', 'WO'];
const LIVE = ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE'];
const FRIENDLY_LEAGUES = [667, 10]; // クラブの親善試合・国際親善試合は出さない
const CALENDAR_LEAGUES = [253, 169, 292]; // 暦年のリーグ（MLS・中国・Kリーグ）。Jリーグは 2026年8月から秋春制
const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토'];
const POS_KO = { Goalkeeper: '골키퍼', Defender: '수비수', Midfielder: '미드필더', Attacker: '공격수' };

// ---------- 小さな道具 ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
function addDays(ymd, n) { return new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n)).toISOString().slice(0, 10); }
function kst(iso) {
    const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
    const p = n => String(n).padStart(2, '0');
    return { ymd: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`, md: `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEK_KO[d.getUTCDay()]})`,
        time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}
// 試合の「その日」（2026-12-17〜、日本版と同じ考え方）：한국 시간 새벽 6시 전에 시작하는 경기は前の日の夜の試合として扱う
// （ヨーロッパの夜の試合が、朝の更新の時点では「어제」の試合になるため）。表示は「새벽 4:00(18일)」のように実際の日付を添える
function keve(iso) {
    const t = kst(iso), h = +t.time.slice(0, 2), early = h < 6;
    return { ymd: early ? addDays(t.ymd, -1) : t.ymd, early, dawn: `새벽 ${h}:${t.time.slice(3)}`, day: t.day, time: t.time };
}
const todayKst = keve(new Date().toISOString()).ymd;
// ハングル表記の無いチームは英語のまま出し、data/missing_teams.json に書き出す（毎朝のログにも数を出す。2026-12-17〜）
const MISSING_TEAMS = new Map();
const teamKo = (id, name) => TEAM_KO[id] || (MISSING_TEAMS.set(id, name), name);
const leagueKo = (id, name) => LEAGUE_KO[id] || name;
// URL は「姓-名」のローマ字（API の名前が「Lee Kang-In」の形ならそのまま。「S. Park」のような略記なら姓名の欄から）
const slugOf = p => (p.apiName.includes('.') ? `${p.lastname}-${p.firstname}` : p.apiName).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function writeIfChanged(file, content) {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
    return true;
}

// ---------- データ ----------
const players = readJson(path.join(ROOT, 'data', 'players_kr.json')).players.map(p => ({
    ...p, nameKo: PLAYER_KO[p.id] || p.nameKo || p.apiName, slug: slugOf(p)
}));
const playersByTeam = new Map();
for (const p of players) { if (!playersByTeam.has(p.teamId)) playersByTeam.set(p.teamId, []); playersByTeam.get(p.teamId).push(p); }

// チームの今季の全試合（試合番号で重複を除く）
// ファイル：<チーム番号>.json（今季）。MLS は来季の日程を <チーム番号>_2027.json にも取る（tools/fetch_schedule.js）
const fixtures = new Map();
for (const teamId of playersByTeam.keys()) {
    const main = [path.join(KR_FIX, `${teamId}.json`), path.join(JP_FIX, `${teamId}.json`)].filter(fs.existsSync)
        .sort((a, b) => (readJson(b).fetchedAt || '').localeCompare(readJson(a).fetchedAt || ''))[0];
    if (!main) { console.log(`[Warn] 日程が無いチーム: ${teamId}`); continue; }
    const extra = fs.existsSync(KR_FIX) ? fs.readdirSync(KR_FIX).filter(f => f.startsWith(`${teamId}_`)).map(f => path.join(KR_FIX, f)) : [];
    for (const f of [main, ...extra]) { const J = readJson(f); const fetched = Date.parse(J.fetchedAt) || 0; for (const x of J.response || []) {
        if (FRIENDLY_LEAGUES.includes(x.league.id)) continue;
        fixtures.set(x.fixture.id, {
            lastCheck: fetched, // この試合の日時を最後に確かめた時刻（時刻が「予定」かどうかの判定に使う）
            id: x.fixture.id, utc: x.fixture.date, status: x.fixture.status.short, leagueId: x.league.id, leagueName: x.league.name, round: x.league.round,
            home: { id: x.teams.home.id, name: x.teams.home.name }, away: { id: x.teams.away.id, name: x.teams.away.name },
            gh: x.goals.home, ga: x.goals.away, venue: x.fixture.venue && x.fixture.venue.name
        });
    } }
}

// 試合の結果・状態は、日本版が毎朝取る「世界中の全試合」（public/data/matches/matches_*.json）の方が新しいので、上書きする（2026-12-17〜）。
// チームの全日程（fixtures_team）は有料版の間だけ取り直すので、無料版に戻った後も結果が出るように。API は使わない。
// 2026-12-22〜：日程に無い試合（カップ戦の次の回、欧州カップの決勝トーナメント、リーグ後半のグループ、MLS の新シーズン）も、
// 韓国人選手のいるチームの試合なら足す（日本版がリーグ番号を残している試合だけ。無料版に戻ると、新しい試合はここからしか入らない＝前日の朝）
{
    const JP_MATCHES = path.join(ROOT, '..', 'Shioya_football2', 'public', 'data', 'matches');
    const since = addDays(todayKst, -45).replace(/-/g, '');
    let n = 0, added = 0;
    if (fs.existsSync(JP_MATCHES)) for (const f of fs.readdirSync(JP_MATCHES).filter(f => /^matches_\d{8}\.json$/.test(f) && f.slice(8, 16) >= since).sort()) {
        const day = Date.parse(`${f.slice(8, 12)}-${f.slice(12, 14)}-${f.slice(14, 16)}T00:00:00Z`);
        for (const x of readJson(path.join(JP_MATCHES, f)).response?.matches || []) {
            const h = x.score?.fullTime?.home ?? null, a = x.score?.fullTime?.away ?? null;
            const m = fixtures.get(x.fixtureId);
            if (!m) {
                if (!x.leagueId || !x.status || FRIENDLY_LEAGUES.includes(x.leagueId) || !(playersByTeam.has(x.homeTeam?.id) || playersByTeam.has(x.awayTeam?.id))) continue;
                fixtures.set(x.fixtureId, { lastCheck: day, id: x.fixtureId, utc: x.utcDate, status: x.status, leagueId: x.leagueId, leagueName: x.competition?.name, round: x.round || null,
                    home: { id: x.homeTeam.id, name: x.homeTeam.name }, away: { id: x.awayTeam.id, name: x.awayTeam.name }, gh: h, ga: a, venue: x.venue?.name || null, daily: true });
                added++;
                continue;
            }
            if (!x.status) continue;
            // 写しを取った日より前の一覧は、まだ結果の無い試合に結果があるときだけ使う（延期の後に日が決まった試合を、古い「延期」で上書きしない）
            const newer = day >= (m.lastCheck || 0) - 2 * 86400e3 || m.daily;
            if (!newer && !(FINISHED.includes(x.status) && !FINISHED.includes(m.status))) continue;
            if (m.status !== x.status || m.gh !== h || m.ga !== a || m.utc !== x.utcDate) n++;
            Object.assign(m, { status: x.status, gh: h, ga: a, utc: x.utcDate || m.utc, lastCheck: Math.max(m.lastCheck || 0, day), daily: true });
        }
    }
    if (n) console.log(`[Build] 日本版の試合データで結果を更新した試合 ${n}`);
    if (added) console.log(`[Build] 日本版の試合データから足した、日程に無かった試合 ${added}`);
}

// 無料版に戻った後（2027-01-16〜）：日本版の confirm_schedule.js が試合番号で確かめた日時（延期・時刻の変更）を重ねる（2026-12-22〜）。
// 写しや毎朝の一覧より後に確かめた分だけ使う
const JP_RAW = path.join(ROOT, '..', 'Shioya_football2', 'data_raw');
{
    let n = 0;
    let ov = {};
    try { ov = readJson(path.join(JP_RAW, 'schedule_overrides.json')).fixtures || {}; } catch (e) { /* まだ無い */ }
    for (const [id, o] of Object.entries(ov)) {
        const m = fixtures.get(Number(id));
        const checked = Date.parse(o.checkedAt);
        if (!m || !o.utcDate || !(checked > (m.lastCheck || 0))) continue;
        if (m.utc !== o.utcDate || m.status !== o.status) n++;
        Object.assign(m, { utc: o.utcDate, status: o.status, lastCheck: checked, byId: true, daily: false });
    }
    if (n) console.log(`[Build] 試合番号で確かめた日時で直した試合 ${n}`);
}

// 時刻がまだ「予定」（仮）の試合に印を付ける（tent。画面では時刻の後ろに「(예정)」）。日本版の build_schedule.js と同じ決まり：
//   ・API の状態が TBD、または
//   ・最後に確かめたのがキックオフの14日より前で、その節の試合の7割以上が同じ時刻（リーグがまだ時刻を割り振っていない仮置き）。
//     節の情報（日本版の data_raw/league_fixtures）が無い大会は、14日より前に確かめたきりなら予定
{
    const DAY = 86400e3, share = new Map();
    const dir = path.join(JP_RAW, 'league_fixtures');
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
        let L; try { L = readJson(path.join(dir, f)); } catch (e) { continue; }
        const rounds = {};
        for (const x of L.fixtures || []) if (x.round) (rounds[x.round] = rounds[x.round] || []).push(x.date);
        for (const [round, dates] of Object.entries(rounds)) {
            if (dates.length < 4) continue;
            const c = {}; for (const d of dates) c[d] = (c[d] || 0) + 1;
            const [time, k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
            share.set(`${L.league}|${round}`, { share: k / dates.length, time: Date.parse(time) });
        }
    }
    for (const m of fixtures.values()) {
        const kick = Date.parse(m.utc), r = share.get(`${m.leagueId}|${m.round}`);
        const placeholder = r ? r.share >= 0.7 : true;
        const moved = m.byId && r && r.share >= 0.7 && kick !== r.time;
        m.tent = m.status === 'TBD' || (!m.daily && !moved && kick - (m.lastCheck || 0) > 14 * DAY && placeholder);
    }
}
// 日本版の confirm_schedule.js に、韓国人選手のいるチームのこれからの試合を知らせる（data_raw/schedule_watch.json。git 管理外）。
// 日本版に無いチーム（MLS・トルコなど）の試合の日時も、試合番号で確かめてもらうため。書くのは下の「載せない大会」を除いた後
function writeScheduleWatch(list) {
    const since = Date.now() - 45 * 86400e3;
    const out = list.filter(m => Date.parse(m.utc) >= since && !FINISHED.includes(m.status) && !['CANC', 'ABD', 'AWD', 'WO'].includes(m.status) && !LIVE.includes(m.status))
        .map(m => ({ id: m.id, utc: m.utc, status: m.status, lastCheck: new Date(m.lastCheck || 0).toISOString(), leagueId: m.leagueId, round: m.round || null,
            label: `${m.leagueName} ${m.home.name} vs ${m.away.name}` }));
    const f = path.join(ROOT, 'data_raw', 'schedule_watch.json');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify({ generatedAt: new Date().toISOString(), fixtures: out }), 'utf8');
}

// 試合ごとの成績（null＝API に選手の成績が無い試合）
const statsByFixture = new Map();
if (fs.existsSync(STATS_DIR)) for (const f of fs.readdirSync(STATS_DIR)) { const j = readJson(path.join(STATS_DIR, f)); statsByFixture.set(j.fixtureId, j.noData ? null : j.rows); }

// 選手の成績が出ない大会（終わった試合がすべて「成績なし」だった大会。国内カップ戦の多く）は、日程ごと載せない。
// 成績が出る大会の中の「成績なし」の試合（EL の予選など）も載せない（2026-12-17 塩谷さん：情報が不完全なものは載せない）
const compStat = new Map();
for (const m of fixtures.values()) {
    if (!FINISHED.includes(m.status) || !statsByFixture.has(m.id)) continue;
    const c = compStat.get(m.leagueId) || { ok: 0, none: 0 };
    statsByFixture.get(m.id) === null ? c.none++ : c.ok++;
    compStat.set(m.leagueId, c);
}
const NO_STATS_LEAGUES = [...compStat].filter(([, c]) => c.ok === 0 && c.none > 0).map(([id]) => id);
const hidden = m => NO_STATS_LEAGUES.includes(m.leagueId) || (FINISHED.includes(m.status) && statsByFixture.get(m.id) === null);
const allFixtures = [...fixtures.values()].filter(m => !hidden(m)).sort((a, b) => a.utc.localeCompare(b.utc));
writeScheduleWatch(allFixtures);
console.log(`[Build] 載せない大会: ${NO_STATS_LEAGUES.map(id => leagueKo(id, id)).join('、') || 'なし'}`);
const koreanTeamsIn = m => [m.home.id, m.away.id].filter(id => playersByTeam.has(id));

// 選手ごとの今季の期間。秋春のリーグは 2026-27。暦年のリーグ（MLS）は、リーグ戦が最後に終わった年（来季の開幕までは前のシーズンを出す）
function calendarYear(p) {
    const done = allFixtures.filter(m => m.leagueId === p.leagueId && FINISHED.includes(m.status) && (m.home.id === p.teamId || m.away.id === p.teamId));
    return done.length ? kst(done[done.length - 1].utc).year : kst(new Date().toISOString()).year;
}
const seasonRange = p => CALENDAR_LEAGUES.includes(p.leagueId) ? [`${calendarYear(p)}-01-01`, `${calendarYear(p)}-12-31`] : ['2026-07-01', '2027-06-30'];
const seasonLabel = p => CALENDAR_LEAGUES.includes(p.leagueId) ? String(calendarYear(p)) : '2026-27';

function playerData(p) {
    const [from, to] = seasonRange(p);
    const mine = allFixtures.filter(m => (m.home.id === p.teamId || m.away.id === p.teamId) && kst(m.utc).ymd >= from && kst(m.utc).ymd <= to);
    const past = mine.filter(m => FINISHED.includes(m.status)).reverse();
    // これからの試合は、シーズンをまたいでも出す（MLS の来季の開幕戦など）
    const upcoming = allFixtures.filter(m => (m.home.id === p.teamId || m.away.id === p.teamId) && !FINISHED.includes(m.status) && !CANCELLED.includes(m.status) && kst(m.utc).ymd >= todayKst);
    // stat：null＝まだ取っていない、{noData}＝API に成績が無い試合、{minutes:0}＝出場なし
    const records = past.map(m => ({ m, stat: !statsByFixture.has(m.id) ? null : statsByFixture.get(m.id) === null ? { noData: true, minutes: 0 }
        : (statsByFixture.get(m.id).find(r => r.playerId === p.id) || { minutes: 0, none: true }) }));
    const known = records.filter(r => r.stat);
    const total = { apps: 0, goals: 0, assists: 0, minutes: 0 };
    for (const r of known) if (r.stat.minutes > 0) { total.apps++; total.goals += r.stat.goals; total.assists += r.stat.assists; total.minutes += r.stat.minutes; }
    const fromMatches = known.length > 0 && known.length === records.length;
    const noDataCount = records.filter(r => r.stat && r.stat.noData).length;
    return { past, upcoming, records, total: fromMatches ? total : { apps: p.apps, goals: p.goals, assists: p.assists }, fromMatches, noDataCount };
}
const built = players.map(p => ({ ...p, d: playerData(p) }));

// ---------- 순위표（2026-12-17〜）----------
// 数字は日本版が毎朝、全試合の結果から計算している順位（../Shioya_football2/public/data/standings/standings.json）をそのまま使う（API は使わない）。
// 出すのは、韓国人選手の所属クラブがある大会だけ。大会の設定（出場枠・降格の範囲・勝点の調整）も日本版の standings_config.js から読む
const JP_ROOT = path.join(ROOT, '..', 'Shioya_football2');
let STND = {}, STCFG = { STANDINGS: {}, POINT_ADJUST: {} };
try { STND = readJson(path.join(JP_ROOT, 'public', 'data', 'standings', 'standings.json')); STCFG = require(path.join(JP_ROOT, 'standings_config.js')); }
catch (e) { console.log(`[Warn] 日本版の順位が読めないので、順位表は作りません：${e.message}`); }
const ST_ORDER = ['PL', 'PD', 'BL1', 'SA1', 'FL1', 'ELC', 'BL2', 'PPL', 'DED', 'BSA', 'SPL', 'DSL', 'SSL', 'ABL', 'CL', 'EL', 'ECL'];
const ST_SLUG = { PL: 'premier-league', PD: 'laliga', BL1: 'bundesliga', SA1: 'serie-a', FL1: 'ligue-1', ELC: 'championship', BL2: '2-bundesliga', PPL: 'primeira-liga', DED: 'eredivisie', BSA: 'belgian-pro-league', SPL: 'scottish-premiership', DSL: 'danish-superliga', SSL: 'swiss-super-league', ABL: 'austrian-bundesliga', CL: 'champions-league', EL: 'europa-league', ECL: 'conference-league' };
// 出場枠などの名前（日本版の表示名 → 한국어）
const ZONE_KO = { 'CL出場圏': '챔피언스리그 진출권', 'CL予選出場圏': '챔피언스리그 예선 진출권', 'EL出場圏': '유로파리그 진출권', 'ECL出場圏': '컨퍼런스리그 진출권',
    '自動昇格圏': '자동 승격', '昇格プレーオフ': '승격 플레이오프', '残留プレーオフ': '잔류 플레이오프', '降格圏': '강등권', '上位グループ': '상위 스플릿', '下位グループ': '하위 스플릿',
    'ベスト16に進む': '16강 직행', 'プレーオフに進む': '녹아웃 플레이오프' };
// 勝点の調整の説明（日本版の POINT_ADJUST と同じクラブ。チーム番号 → 한국어）
const ADJUST_KO = { 41: '사우샘프턴: 징계로 승점 4점 감점', 863: '유베 스타비아: 징계로 승점 4점 감점', 554: '안데를레흐트: 12월 1일 판정으로 승점 1점 취소' };
const stCodes = ST_ORDER.filter(c => STND[c] && STCFG.STANDINGS[c] && STND[c].rows.some(r => playersByTeam.has(r.id)));
const stName = c => leagueKo(STCFG.STANDINGS[c].id, c);
// 順位表のボタンの名前（2026-12-18 塩谷さん：5大リーグ以外は知名度が低いので「国名＋N부」、欧州カップは CL・EL・ECL。見出しは正式名。日本版の STANDINGS_BUTTON と同じ考え方）
const ST_BUTTON = { ELC: '잉글랜드 2부', BL2: '독일 2부', PPL: '포르투갈 1부', DED: '네덜란드 1부', BSA: '벨기에 1부', SPL: '스코틀랜드 1부',
    DSL: '덴마크 1부', SSL: '스위스 1부', ABL: '오스트리아 1부', CL: 'CL', EL: 'EL', ECL: 'ECL' };
const stButton = c => ST_BUTTON[c] || stName(c);
const stZone = (c, rank) => (STCFG.STANDINGS[c].zones || []).find(z => rank >= z[0] && rank <= z[1]);
// その大会での、チームの今の順位（選手ページに出す）
function rankOf(teamId) {
    for (const c of stCodes) { const r = STND[c].rows.find(x => x.id === teamId); if (r && r.p > 0 && !['CL', 'EL', 'ECL'].includes(c)) return { c, r }; }
    return null;
}

// ---------- 画面の部品 ----------
const LEAGUE_ORDER_IDS = [39, 140, 78, 135, 61, 2, 40, 79, 94, 88, 144, 179, 119, 207, 218, 203, 253, 307, 98, 99, 169, 305, 301];
const leagueRank = id => { const i = LEAGUE_ORDER_IDS.indexOf(id); return i < 0 ? 999 : i; };
const playerLink = (p, up) => `<a href="${up}player/${p.slug}/">${esc(p.nameKo)}</a>`;
// 時刻：日付の見出しがある所（その日の欄）では「새벽 4:00(18일)」、日付つきのカードでは「새벽 4:00」
const timeKo = (iso, withDate) => { const e = keve(iso); return e.early ? (withDate ? e.dawn : `${e.dawn}(${e.day}일)`) : e.time; };
// 時刻がまだ仮の試合（m.tent）は「(예정)」を添える（2026-12-22〜）
const tentKo = m => m.tent && !FINISHED.includes(m.status) && !LIVE.includes(m.status) && !CANCELLED.includes(m.status) ? ' (예정)' : '';
const scoreText = (m, withDate = false) => FINISHED.includes(m.status) || LIVE.includes(m.status) ? `${m.gh ?? '-'} - ${m.ga ?? '-'}` : (CANCELLED.includes(m.status) ? '연기/취소' : timeKo(m.utc, withDate));

// 大会の種類（対戦カードの左の帯の色）：欧州カップ／リーグ戦／それ以外（国内カップなど）
const EURO_IDS = [2, 3, 848];
const compKind = id => EURO_IDS.includes(id) ? 'eu' : (LEAGUE_ORDER_IDS.includes(id) ? 'lg' : 'cup');
// チーム名を「·」「・」の後ろで区切った塊に（2行になるとき、言葉の途中で折り返さないように）
const segName = t => esc(t).split(' ').map(w => w.split(/(?<=[·・])/).map(x => `<span class="seg">${x}</span>`).join('')).join(' '); // 空白は塊の外に残す（見える空白にする）
// 韓国人選手の名札（4人以上なら2人＋「외 N명」）
function plates(ps, up) {
    if (!ps.length) return '';
    const shown = ps.length > 3 ? 2 : ps.length;
    return ps.slice(0, shown).map(p => `<a href="${up}player/${p.slug}/">${esc(p.nameKo)}</a>`).join('') + (ps.length > shown ? `<span>외 ${ps.length - shown}명</span>` : '');
}
// 対戦カード（日本版の「案A2」と同じ形。2026-12-18）
function matchCard(m, up, withDate = false) {
    const t = kst(m.utc);
    const krTeams = koreanTeamsIn(m);
    const side = id => krTeams.includes(id) ? (playersByTeam.get(id) || []) : [];
    const kr = krTeams.flatMap(id => playersByTeam.get(id));
    const live = LIVE.includes(m.status) ? '<span class="live-badge">경기 중</span>' : '';
    // 結果のネタバレ防止（2026-12-18 塩谷さん）：終わった試合・試合中はスコアと成績を隠し、「결과」を押すと見せる（日本版と同じ）
    const center = FINISHED.includes(m.status) || LIVE.includes(m.status)
        ? `<span class="m-chip m-score">${m.gh ?? '-'} - ${m.ga ?? '-'}</span><button type="button" class="spoiler-btn" onclick="this.closest('.match-card').classList.add('show-score')">${LIVE.includes(m.status) ? '스코어' : '결과'}</button>`
        : (CANCELLED.includes(m.status) ? '<span class="m-state">연기/취소</span>' : '<span class="m-chip">VS</span>');
    const statLine = statsByFixture.get(m.id) ? kr.map(p => {
        const r = statsByFixture.get(m.id).find(x => x.playerId === p.id);
        if (!r || !r.minutes) return `${esc(p.nameKo)} 미출전`;
        const bits = [`${r.minutes}분`];
        if (r.goals) bits.push(`<b class="g">${r.goals}골</b>`);
        if (r.assists) bits.push(`<b class="a">${r.assists}도움</b>`);
        if (r.rating) bits.push(`평점 ${parseFloat(r.rating).toFixed(1)}`);
        return `${esc(p.nameKo)} ${bits.join(' ')}`;
    }).join(' ／ ') : '';
    const hp = plates(side(m.home.id), up), ap = plates(side(m.away.id), up);
    return `
        <div class="match-card" data-pl="${kr.map(p => p.slug).join(' ')}"><div class="m-strip m-${compKind(m.leagueId)}"></div><div class="m-in">
            <div class="m-top"><span class="m-time">${withDate ? `${t.year}.${t.md} ` : ''}${timeKo(m.utc, withDate)}${tentKo(m)}</span>${live}<span class="m-comp">${esc(leagueKo(m.leagueId, m.leagueName))}</span></div>
            <div class="m-row"><span class="m-name">${segName(teamKo(m.home.id, m.home.name))}</span><span class="m-center">${center}</span><span class="m-name">${segName(teamKo(m.away.id, m.away.name))}</span></div>${hp || ap ? `
            <div class="m-pls"><div class="m-kr">${hp}</div><div></div><div class="m-kr">${ap}</div></div>` : ''}${statLine ? `
            <div class="m-stat">${statLine}</div>` : ''}
        </div></div>`;
}

// 共通の CSS・JS の読み込みに付ける版の印（Cloudflare が CSS・JS を長く残すため。変えたら上げる）
const ASSET_V = '2026122301';
const CSS = `
/* 色：しおやソフトの19色だけ（2026-12-18 韓国版にも。元の一覧は日本版と同じ companion/reference/design-palette.md）。
   ページでは役割の色（--bg など）だけを使う。ライト＝1番の地、ダーク＝2番の地（theme.js が html の data-mode を決める） */
:root {
  --c1:#D5CBB7; --c2:#290F0E; --c3:#7E9963; --c4:#BFA75F; --c5:#876399; --c6:#639995; --c7:#994C4C;
  --c8:#576637; --c9:#9B8030; --c10:#573866; --c11:#336662; --c12:#812727; --c13:#B4A380; --c14:#84795A;
  --c15:#655534; --c16:#202020; --c17:#BD8311; --c18:#96430F; --c19:#CA2524;
  --bg:var(--c1); --text:var(--c2); --sub:var(--c15); --line:var(--c13); --accent:var(--c18); --mark:var(--c18);
  --link:var(--c11); --good:var(--c8); --live:var(--c12); --alert:var(--c19); --on-color:var(--c1);
  --frame:var(--c2); --chip-bg:var(--c2); --chip-text:var(--c1); --band-bg:var(--c2); --band-text:var(--c1);
  --plate-bg:var(--c17); --plate-text:var(--c2); --plate-line:var(--c2); --btn-bg:var(--c2); --btn-text:var(--c1);
  --overlay:rgba(41, 15, 14, 0.7);
}
html[data-mode="dark"] {
  --bg:var(--c2); --text:var(--c1); --sub:var(--c13); --line:var(--c15); --accent:var(--c4); --mark:var(--c17);
  --link:var(--c6); --good:var(--c3); --live:var(--c7); --frame:var(--c13); --chip-bg:var(--c1); --chip-text:var(--c2);
  --band-bg:var(--c16); --btn-bg:var(--c1); --btn-text:var(--c2);
}
/* 文字の大きさ（theme.js の shioya_text） */
html[data-text="l"] { font-size:115%; } html[data-text="xl"] { font-size:130%; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--text); font-family: "Gaegu", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif; line-height:1.6; word-break:keep-all; }
a { color:var(--link); }

/* 上の帯：こげ茶の帯に紙色の字。☰ は theme.js が左に足す */
.top-bar { position:sticky; top:0; z-index:100; background:var(--band-bg); color:var(--band-text); padding:calc(9px + env(safe-area-inset-top)) 50px 9px; text-align:center; }
.top-bar a { color:var(--band-text); text-decoration:none; }
.top-bar .name { font-size:1.1rem; font-weight:700; line-height:1.3; }
.top-bar .brand { font-size:0.75rem; font-weight:600; margin-left:6px; border:1.5px solid var(--band-text); border-radius:4px; padding:0 5px; vertical-align:2px; }
.top-bar .tag { font-size:0.75rem; }
.menu-icon-btn { position:absolute; left:12px; top:calc(50% + env(safe-area-inset-top) / 2); transform:translateY(-50%); width:30px; height:30px; padding:0; background:transparent; border:2px solid var(--band-text); border-radius:6px; color:var(--band-text); font-size:1rem; line-height:1; cursor:pointer; display:flex; align-items:center; justify-content:center; }

main { width:94%; max-width:640px; margin:0 auto; padding-bottom:calc(6rem + env(safe-area-inset-bottom)); }
h1 { font-size:1.25rem; margin:16px 0 6px; }
h2 { font-size:1.05rem; margin:20px 0 6px; padding-bottom:4px; border-bottom:2px solid var(--frame); }
.lead { color:var(--sub); font-size:0.9rem; margin:0 0 10px; }
.crumb { font-size:0.8rem; color:var(--sub); margin-top:10px; }
.empty { color:var(--sub); font-size:0.9rem; padding:8px 0; }
.note { font-size:0.75rem; color:var(--sub); }

/* 対戦カード（日本版の「案A2」と同じ形）：太い枠、左に大会の種類の帯（유럽＝6・리그＝3・컵 등＝4）、
   チーム名は左右の半分の真ん中、真ん中に VS／スコア、韓国人選手は名札 */
.match-card { display:flex; margin:6px 0; overflow:hidden; border:2px solid var(--frame); border-radius:7px; }
.m-strip { width:8px; flex:none; border-right:2px solid var(--frame); }
.m-eu { background:var(--c6); } .m-lg { background:var(--c3); } .m-cup { background:var(--c4); }
.m-in { flex:1; min-width:0; padding:3px 8px 5px; }
.m-top { display:flex; align-items:baseline; gap:8px; font-size:0.78rem; color:var(--sub); line-height:1.5; }
.m-time { color:var(--text); flex:none; }
.m-comp { flex:none; white-space:nowrap; }
.live-badge { display:inline-block; padding:0 6px; border-radius:4px; background:var(--live); color:var(--on-color); font-size:0.72rem; line-height:1.5; }
.m-row { display:grid; grid-template-columns:minmax(0,1fr) 3.5rem minmax(0,1fr); align-items:center; }
.m-name { text-align:center; white-space:nowrap; overflow:hidden; font-size:0.95rem; font-weight:700; line-height:1.35; padding:0 2px; }
.m-name.two-line { white-space:normal; }
.m-name .seg { display:inline-block; }
.m-center { text-align:center; }
.m-score { display:none !important; } .show-score .m-score { display:inline-block !important; } .show-score .spoiler-btn { display:none; }
.match-card:not(.show-score) .m-stat { display:none; }
.spoiler-btn { background:none; border:2px solid var(--frame); color:var(--text); border-radius:6px; padding:0 6px; font-size:0.78rem; line-height:1.4; cursor:pointer; font-family:inherit; }
.m-chip { display:inline-block; background:var(--chip-bg); color:var(--chip-text); border-radius:5px; font-size:0.85rem; padding:0 6px; line-height:1.5; white-space:nowrap; font-weight:700; }
.m-state { font-size:0.75rem; color:var(--sub); white-space:nowrap; }
.m-pls { display:grid; grid-template-columns:minmax(0,1fr) 3.5rem minmax(0,1fr); margin-top:2px; }
.m-kr { display:flex; flex-wrap:wrap; gap:3px; justify-content:center; }
.m-kr a, .m-kr span { font-size:0.75rem; line-height:1.3; padding:0 4px; white-space:nowrap; background:var(--plate-bg); color:var(--plate-text); border:2px solid var(--plate-line); border-radius:4px; text-decoration:none; }
.m-stat { margin-top:3px; padding-top:2px; border-top:1px solid var(--line); font-size:0.78rem; color:var(--sub); text-align:center; }
.g { color:var(--good); } .a { color:var(--good); }

/* 成績の数字・プロフィール・表 */
.stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; text-align:center; }
.stats div { border:2px solid var(--frame); border-radius:7px; padding:8px 4px; }
.stats b { display:block; font-size:1.4rem; }
.stats span { font-size:0.78rem; color:var(--sub); }
.prof { width:100%; border-collapse:collapse; font-size:0.9rem; }
.prof th, .prof td { border-bottom:1px solid var(--line); padding:6px 8px; text-align:left; }
.prof th { width:30%; color:var(--sub); font-weight:600; }
table.list { width:100%; border-collapse:collapse; font-size:0.85rem; }
table.list th { background:var(--band-bg); color:var(--band-text); padding:5px 4px; font-weight:600; }
table.list td { border-bottom:1px solid var(--line); padding:6px 4px; text-align:center; }
table.list td.l { text-align:left; }

/* 切り替え（주간・월간・시즌）と順位表のリーグ：枠のボタン、選んでいる物は塗る */
.tabs { display:flex; gap:5px; margin:12px 0 0; }
.tabs a, .tabs b { flex:1; text-align:center; padding:4px 0; border:2px solid var(--frame); border-radius:6px; font-size:0.9rem; text-decoration:none; color:var(--text); font-weight:400; }
.tabs b { background:var(--chip-bg); color:var(--chip-text); }
.stbar { display:flex; flex-wrap:wrap; gap:6px; margin:10px 0; }
.stbar a { font-size:0.82rem; padding:3px 9px; border-radius:6px; border:2px solid var(--frame); color:var(--text); text-decoration:none; }
.stbar a.on { background:var(--chip-bg); color:var(--chip-text); }
.group { margin:6px 0 10px; }
.group h3 { font-size:0.92rem; margin:10px 0 2px; color:var(--sub); font-weight:400; }
.group a { display:inline-block; margin:2px 10px 2px 0; }

/* 順位表：韓国人選手の所属クラブは、行を塗らずクラブ名の前に四角の印（日本版と同じ） */
table.st td, table.st th { padding:5px 2px; white-space:nowrap; } table.st td.l { white-space:normal; min-width:5.5em; }
table.st tr.kr td.l::before { content:""; display:inline-block; width:0.6em; height:0.6em; margin-right:4px; background:var(--accent); border:1.5px solid var(--frame); vertical-align:1px; }
table.st tr.kr td.l { font-weight:700; }
table.st .rk { border-left:5px solid transparent; font-weight:700; } table.st .fm b { font-weight:700; margin:0 1px; }
.fw { color:var(--good); } .fd { color:var(--sub); } .fl { color:var(--c7); } .mu, .md { display:block; font-size:0.65rem; font-weight:400; } .mu { color:var(--good); } .md { color:var(--c7); }
.tw { overflow-x:auto; } .stl { scroll-margin-top:60px; } .stl[hidden] { display:none !important; }
.key { display:inline-block; border-left:5px solid; padding-left:5px; margin:0 8px 4px 0; }
.z-cl { border-left-color:var(--c11) !important; } .z-cl2 { border-left-color:var(--c5) !important; } .z-el { border-left-color:var(--c18) !important; } .z-ecl { border-left-color:var(--c8) !important; }
.z-up { border-left-color:var(--c11) !important; } .z-po { border-left-color:var(--c18) !important; } .z-low { border-left-color:var(--c14) !important; } .z-downpo { border-left-color:var(--c9) !important; } .z-down { border-left-color:var(--c7) !important; }
footer { text-align:center; font-size:0.78rem; color:var(--sub); margin:30px 0 20px; }

/* 下のメニュー：帯に枠のボタン、今いるページは紙色で塗る（theme.js が印を付ける） */
.bottom-menu { position:fixed; bottom:0; left:0; right:0; z-index:100; display:flex; gap:6px; padding:8px calc(8px + env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) calc(8px + env(safe-area-inset-left)); background:var(--band-bg); }
.menu-btn { flex:1; min-height:2.4rem; padding:2px 0; border:2px solid var(--band-text); border-radius:6px; color:var(--band-text); font-size:0.78rem; display:flex; align-items:center; justify-content:center; text-align:center; text-decoration:none; line-height:1.25; }
.menu-btn.is-current { background:var(--band-text); color:var(--band-bg); }

/* iPhone アプリへの案内（app_strip.js。下のメニューの下の 55px。2026-12-23〜） */
#app-strip { position:fixed; left:0; right:0; bottom:env(safe-area-inset-bottom); height:55px; z-index:101; display:flex; align-items:center; justify-content:center; gap:10px; padding:0 12px; color:var(--band-text); text-decoration:none; }
#app-strip .as-icon { width:36px; height:36px; border-radius:8px; flex:none; }
#app-strip .as-text { display:flex; flex-direction:column; line-height:1.3; text-align:left; min-width:0; }
#app-strip .as-text b { font-weight:normal; font-size:0.8rem; white-space:nowrap; }
#app-strip .as-text span { font-size:0.68rem; white-space:nowrap; }
#app-strip .as-badge { height:40px; width:auto; flex:none; }
.has-app-strip .bottom-menu { padding-bottom:calc(55px + env(safe-area-inset-bottom)); }
.has-app-strip main { padding-bottom:calc(6rem + 50px + env(safe-area-inset-bottom)); }

/* ☰ のメニュー（日本版と同じ形） */
.modal-overlay { display:none; position:fixed; inset:0; background:var(--overlay); z-index:200; justify-content:center; align-items:center; }
.modal-content { background:var(--bg); color:var(--text); border:2px solid var(--frame); border-radius:12px; padding:20px; width:90%; max-width:22rem; text-align:center; position:relative; max-height:86vh; overflow-y:auto; }
.modal-close-btn { position:absolute; top:5px; right:10px; background:transparent; border:none; font-size:1.5rem; color:var(--sub); cursor:pointer; }
.modal-link { display:inline-block; margin:10px 6px 0; color:var(--sub); font-size:0.75rem; text-decoration:underline; }
.site-index { text-align:left; margin:0 0 6px; padding-bottom:12px; border-bottom:1px solid var(--line); }
.si-group { font-size:0.75rem; color:var(--sub); margin:10px 0 4px; }
.si-grid { display:grid; grid-template-columns:1fr 1fr; gap:5px; }
.si-grid a { display:block; padding:5px 4px; border:2px solid var(--frame); border-radius:6px; color:var(--text); text-decoration:none; font-size:0.85rem; text-align:center; line-height:1.3; }
.si-grid a.is-here { background:var(--chip-bg); color:var(--chip-text); }
.mode-switch { margin:6px 0 16px; text-align:left; }
.mode-switch-title { font-size:0.85rem; color:var(--sub); margin-bottom:6px; }
.mode-switch-row { display:flex; border:2px solid var(--frame); border-radius:8px; overflow:hidden; }
.mode-switch-row button { flex:1; padding:6px 0; border:none; background:none; color:var(--text); font-size:0.85rem; cursor:pointer; white-space:nowrap; font-family:inherit; }
.mode-switch-row button + button { border-left:2px solid var(--frame); }
.mode-switch-row button.on { background:var(--chip-bg); color:var(--chip-text); }
.mode-switch-note { display:none; }

/* ---- アプリ（iOS）だけ（theme.js が <html data-app="1"> と class="app-wait" を付ける。2026-12-19。日本版 common.css と同じ考え方） ---- */
html[data-app] .web-only { display:none !important; }
html:not([data-app]) .app-only { display:none !important; }
html[data-app] body > :not(.top-bar):not(.bottom-menu):not(.modal-overlay) { transition:opacity 0.15s ease; }
html.app-wait body > :not(.top-bar):not(.bottom-menu):not(.modal-overlay) { visibility:hidden; opacity:0; }
html.app-wait body::after { content:""; position:fixed; left:50%; top:40%; width:28px; height:28px; margin:-14px 0 0 -14px; border:3px solid var(--line); border-top-color:var(--accent); border-radius:50%; animation:app-spin 0.9s linear infinite; z-index:50; }
html.app-wait body::before { content:"불러오는 중"; position:fixed; left:0; right:0; top:calc(40% + 26px); text-align:center; color:var(--sub); font-size:0.85rem; z-index:50; }
@keyframes app-spin { to { transform:rotate(360deg); } }
html[data-app] a:active, html[data-app] button:active { opacity:0.55; }
/* お気に入りの選手（즐겨찾기。アプリだけ。端末に保存。theme.js が動かす） */
.fav-btn { display:inline-block; margin:2px 0 8px; padding:4px 12px; border:2px solid var(--frame); border-radius:6px; background:none; color:var(--text); font-size:0.85rem; font-family:inherit; cursor:pointer; }
.fav-btn.on { background:var(--chip-bg); color:var(--chip-text); }
.fav-list .fav-row { padding:6px 0; border-bottom:1px solid var(--line); }
.fav-list .fav-row .note { display:block; }
.match-card.is-fav { border-color:var(--accent); border-width:3px; }
`;

function shell({ title, description, canonical, up, body, jsonLd }) {
    return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="${esc(C.FULL_NAME)}">
<meta property="og:locale" content="ko_KR">
<meta property="og:image" content="${C.SITE}/ogp.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">${C.NAVER_SITE_VERIFICATION ? `
<meta name="naver-site-verification" content="${esc(C.NAVER_SITE_VERIFICATION)}">` : ''}${jsonLd ? `
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''}
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" type="image/png" href="/favicon-192.png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#290F0E">
<script src="/theme.js?v=${ASSET_V}"></script>
<link rel="stylesheet" href="${up}style.css?v=${ASSET_V}">
<script src="/match_fit.js?v=${ASSET_V}" defer></script>
<script src="/ga.js" defer></script>
<script src="/app_strip.js?v=${ASSET_V}" defer></script>
</head>
<body>
<header class="top-bar"><a href="${up}"><div class="name">${esc(C.SITE_NAME)} <span class="brand">${esc(C.BRAND)}</span></div><div class="tag">${esc(C.TAGLINE)}</div></a></header>
<main>
${body}
<footer><a href="${up}">오늘의 경기</a> ／ <a href="${up}ranking/">활약 순위</a> ／ <a href="${up}standings/">순위표</a> ／ <a href="${up}player/">선수 목록</a> ／ <a href="${up}about/">이 사이트에 대하여</a> ／ <a href="${up}privacy/">개인정보처리방침</a> ／ <a href="${up}terms/">이용약관</a><br>경기 시간은 모두 한국 시간(KST)입니다. 데이터: API-Football<br>운영: <a href="https://shioya-soft.com/">Shioya Soft</a></footer>
</main>
<nav class="bottom-menu" aria-label="주요 메뉴"><a class="menu-btn" href="/">오늘의 경기</a><a class="menu-btn" href="/ranking/">활약 순위</a><a class="menu-btn" href="/standings/">순위표</a><a class="menu-btn" href="/player/">선수 목록</a></nav>
</body>
</html>
`;
}

// ---------- トップ ----------
function dayBlock(label, ymd) {
    const ms = allFixtures.filter(m => keve(m.utc).ymd === ymd);
    const t = kst(`${ymd}T03:00:00Z`);
    return `<h2>${label} · ${t.month}월 ${t.day}일(${WEEK_KO[new Date(ymd + 'T00:00:00Z').getUTCDay()]})</h2>
${ms.length ? ms.map(m => matchCard(m, '')).join('') : '<div class="empty">한국 선수 소속 팀의 경기가 없습니다.</div>'}`;
}
function playerGroups(up) {
    const groups = new Map();
    for (const p of built.slice().sort((a, b) => leagueRank(a.leagueId) - leagueRank(b.leagueId))) {
        const k = p.leagueId;
        if (!groups.has(k)) groups.set(k, { name: leagueKo(p.leagueId, p.league), list: [] });
        groups.get(k).list.push(p);
    }
    return [...groups.values()].map(g => `<div class="group"><h3>${esc(g.name)}</h3>${g.list.map(p => playerLink(p, up)).join('')}</div>`).join('');
}
// お気に入りの選手（アプリだけ。2026-12-19 塩谷さん：App Store の審査で「サイトを包んだだけ」と見られないよう、アプリにだけある機能として）
// 選んだ選手（端末の localStorage 'kr_fav'）の次の試合を、トップの一番上に出す。中身は全員分をここに入れておき、theme.js が選んだ人だけ見せる
function favBlock() {
    const rows = built.map(p => {
        const n = p.d.upcoming[0];
        const next = n ? (() => { const t = kst(n.utc); const home = n.home.id === p.teamId; return `다음 경기 ${t.month}/${t.day} ${timeKo(n.utc, true)}${tentKo(n)} · ${esc(home ? teamKo(n.away.id, n.away.name) : teamKo(n.home.id, n.home.name))} (${home ? '홈' : '원정'})`; })() : '예정된 경기 정보가 아직 없습니다.';
        return `<div class="fav-row" data-fav-row="${p.slug}" hidden><a href="player/${p.slug}/">${esc(p.nameKo)}</a> · ${esc(teamKo(p.teamId, p.team))}<span class="note">${next}</span></div>`;
    }).join('');
    return `<section class="app-only fav-list" id="favList"><h2>즐겨찾기 선수</h2>${rows}<div class="empty" id="favEmpty">선수 페이지의 「☆ 즐겨찾기」를 누르면 여기에 다음 경기가 표시됩니다.</div></section>`;
}
function indexPage() {
    const body = `
<h1>해외파 경기 일정 (오늘·내일·어제)</h1>
${favBlock()}
${dayBlock('오늘', todayKst)}
${dayBlock('내일', addDays(todayKst, 1))}
${dayBlock('어제', addDays(todayKst, -1))}
${closedWeeks.length ? `<h2>지난주 활약 순위 (${weekLabel(closedWeeks[0])})</h2>
<ol>${rankingOf(closedWeeks[0]).slice(0, 3).map(e => { const p = playerById.get(e.id); return `<li>${playerLink(p, '')} · ${esc(teamKo(p.teamId, p.team))} · 점수 ${e.score.toFixed(2)}${e.goals ? ` · ${e.goals}골` : ''}${e.assists ? ` · ${e.assists}도움` : ''}</li>`; }).join('')}</ol>
<p class="note"><a href="ranking/">TOP${RANK_SIZE} 전체 보기</a> ／ <a href="ranking/month/">월간 순위</a> ／ <a href="ranking/season/">시즌 순위</a></p>` : ''}
<h2>선수별 페이지</h2>
${playerGroups('')}`;
    return shell({ title: `해외파 경기 일정 | ${C.FULL_NAME}`, description: `손흥민·이강인·김민재 등 해외파 한국 선수 ${built.length}명의 오늘 경기 일정과 결과를 한국 시간으로 확인하세요.`,
        canonical: `${C.SITE}/`, up: '', body, jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', name: C.FULL_NAME, alternateName: [C.SITE_NAME, C.BRAND], url: `${C.SITE}/`, inLanguage: 'ko' } });
}

// ---------- 選手 ----------
function ageOf(birth) {
    if (!birth) return '';
    const [y, m, d] = birth.split('-').map(Number);
    const [ty, tm, td] = todayKst.split('-').map(Number);
    return ty - y - ((tm < m || (tm === m && td < d)) ? 1 : 0);
}
function recordRow(r, p) {
    const m = r.m, t = kst(m.utc), home = m.home.id === p.teamId;
    const opp = home ? teamKo(m.away.id, m.away.name) : teamKo(m.home.id, m.home.name);
    const my = home ? m.gh : m.ga, op = home ? m.ga : m.gh;
    const res = my > op ? '승' : my < op ? '패' : '무';
    let st = '<span class="note">기록 준비 중</span>';
    if (r.stat && r.stat.noData) st = '<span class="note">기록 없음</span>';
    else if (r.stat) st = r.stat.minutes > 0 ? `${r.stat.minutes}분${r.stat.goals ? ` <b class="g">${r.stat.goals}골</b>` : ''}${r.stat.assists ? ` <b class="a">${r.stat.assists}도움</b>` : ''}` : '미출전';
    return `<tr><td>${t.month}/${t.day}</td><td class="l">${esc(opp)} (${home ? '홈' : '원정'})<br><span class="note">${esc(leagueKo(m.leagueId, m.leagueName))}</span></td><td>${res} ${my}-${op}</td><td>${st}</td><td>${r.stat && r.stat.minutes > 0 && parseFloat(r.stat.rating) > 0 ? parseFloat(r.stat.rating).toFixed(1) : "-"}</td></tr>`;
}
function playerPage(p) {
    const d = p.d, team = teamKo(p.teamId, p.team), lg = leagueKo(p.leagueId, p.league);
    const next = d.upcoming.slice(0, 5);
    const body = `
<div class="crumb"><a href="../../">홈</a> › <a href="../">선수 목록</a> › ${esc(p.nameKo)}</div>
<h1>${esc(p.nameKo)} 경기 일정·기록</h1>
<button type="button" class="fav-btn app-only" data-fav="${p.slug}">☆ 즐겨찾기</button>
<table class="prof">
<tr><th>이름</th><td>${esc(p.nameKo)} (${esc(p.nameEn)})</td></tr>
<tr><th>소속</th><td>${esc(team)}</td></tr>
<tr><th>리그</th><td>${esc(lg)}</td></tr>${(() => { const x = rankOf(p.teamId); return x ? `<tr><th>현재 순위</th><td><a href="../../standings/#${ST_SLUG[x.c]}">${esc(stName(x.c))} ${x.r.rank}위</a> (${x.r.p}경기 · 승점 ${x.r.pts})</td></tr>` : ''; })()}
<tr><th>포지션</th><td>${esc(POS_KO[p.position] || p.position || '')}</td></tr>
${p.birth ? `<tr><th>생년월일</th><td>${esc(p.birth.replace(/-/g, '.'))} (만 ${ageOf(p.birth)}세)</td></tr>` : ''}
</table>
<h2>${seasonLabel(p)} 시즌 기록</h2>
<div class="stats"><div><b>${d.total.apps}</b><span>출전</span></div><div><b>${d.total.goals}</b><span>골</span></div><div><b>${d.total.assists}</b><span>도움</span></div></div>
<p class="note">${d.fromMatches ? '리그·컵 대회 합계.' : `${esc(lg)} 기록만 (API-Football 집계). 경기별 기록은 준비 중입니다.`}</p>
${rankSummary(p)}
<h2>다음 경기</h2>
${next.length ? next.map(m => matchCard(m, '../../', true)).join('') : '<div class="empty">예정된 경기 정보가 아직 없습니다.</div>'}
<h2>최근 경기</h2>
${d.records.length ? `<table class="list"><tr><th>날짜</th><th>상대</th><th>결과</th><th>기록</th><th>평점</th></tr>${d.records.slice(0, 15).map(r => recordRow(r, p)).join('')}</table>` : '<div class="empty">이번 시즌 경기가 아직 없습니다.</div>'}
<h2>같은 리그의 한국 선수</h2>
<div class="group">${built.filter(o => o.leagueId === p.leagueId && o.id !== p.id).map(o => playerLink(o, '../../')).join('') || '<span class="note">없음</span>'}</div>`;
    const url = `${C.SITE}/player/${p.slug}/`;
    return shell({ title: `${p.nameKo} 경기 일정·기록 (${team}) | ${C.FULL_NAME}`,
        description: `${p.nameKo}(${team}) 선수의 다음 경기 일정(한국 시간)과 ${seasonLabel(p)} 시즌 출전·골·도움 기록.`,
        canonical: url, up: '../../', body,
        jsonLd: { '@context': 'https://schema.org', '@type': 'ProfilePage', url, mainEntity: { '@type': 'Person', name: p.nameKo, alternateName: p.nameEn, nationality: 'KR',
            affiliation: { '@type': 'SportsTeam', name: team } } } });
}
function playerIndexPage() {
    const rows = built.slice().sort((a, b) => leagueRank(a.leagueId) - leagueRank(b.leagueId))
        .map(p => `<tr><td class="l">${playerLink(p, '../')}</td><td class="l">${esc(teamKo(p.teamId, p.team))}<br><span class="note">${esc(leagueKo(p.leagueId, p.league))}</span></td><td>${p.d.total.apps}</td><td>${p.d.total.goals}</td><td>${p.d.total.assists}</td></tr>`).join('');
    const body = `
<div class="crumb"><a href="../">홈</a> › 선수 목록</div>
<h1>해외파 한국 선수 목록</h1>
<table class="list"><tr><th>선수</th><th>소속</th><th>출전</th><th>골</th><th>도움</th></tr>${rows}</table>`;
    return shell({ title: `해외파 한국 선수 목록 | ${C.FULL_NAME}`, description: `해외 리그에서 뛰는 한국 선수 ${built.length}명의 소속 팀과 이번 시즌 기록.`, canonical: `${C.SITE}/player/`, up: '../', body });
}


// ---------- 今週の活躍ランキング（TOP10） ----------
// 2026-12-17 塩谷さん：ベスト11の代わりに TOP10（ポジションの係数を考えずに済む）。リーグの難しさは日本版のように考える。
// 出場時間の下限は設けない（終盤に入って2点取ったヒーローも選ばれるように。短い出場で点に絡まなければ評価点は7.0前後にとどまる）。
// 週＝火曜〜月曜（韓国時間）。週末の試合が月曜の朝に終わるので、火曜の朝にその週が締まる。
// 点数＝試合ごとの「評価点（API-Football の rating）× 大会の係数」。その週で一番良かった試合の点数で並べる（日本版のベスト11と同じ考え方）。
// 同じ点なら、その週の得点＋アシストの多い順、次に出場時間の長い順。
const RANK_SIZE = 10;
// 大会の係数（API のリーグ番号）。日本版 generate_best11.js の LEAGUE_MULTIPLIER と同じ値に、欧州カップ・その他のリーグを足した
const LEAGUE_MULTIPLIER = {
    39: 1.10, 140: 1.09, 78: 1.08, 135: 1.07, 61: 1.06, 40: 1.04, 144: 1.03, 94: 1.02, 88: 1.01, 179: 1.00,
    2: 1.10, 3: 1.05, 848: 1.02,                 // チャンピオンズリーグ・ヨーロッパリーグ・カンファレンスリーグ
    79: 1.02, 203: 1.02, 218: 1.00, 207: 1.00, 119: 1.00, 253: 1.00, // ドイツ2部・トルコ・オーストリア・スイス・デンマーク・MLS
};
const OTHER_MULTIPLIER = 0.95; // 国内カップ戦など（日本版で係数の無い大会と同じ）
const multOf = leagueId => LEAGUE_MULTIPLIER[leagueId] ?? OTHER_MULTIPLIER;
const weekStartOf = ymd => { const d = new Date(ymd + 'T00:00:00Z'); return addDays(ymd, -((d.getUTCDay() + 5) % 7)); }; // 火曜
const playerById = new Map(built.map(p => [p.id, p]));
const weeks = new Map(); // 火曜の日付 → Map(選手番号 → 集計)
for (const m of allFixtures) {
    if (!FINISHED.includes(m.status) || !statsByFixture.get(m.id)) continue;
    const day = kst(m.utc).ymd, wk = weekStartOf(day);
    if (!weeks.has(wk)) weeks.set(wk, new Map());
    for (const r of statsByFixture.get(m.id)) {
        if (!playerById.has(r.playerId) || !(r.minutes > 0)) continue;
        const w = weeks.get(wk);
        const e = w.get(r.playerId) || { id: r.playerId, minutes: 0, goals: 0, assists: 0, score: 0, best: null, games: [] };
        e.minutes += r.minutes; e.goals += r.goals; e.assists += r.assists;
        const rt = parseFloat(r.rating);
        const sc = rt > 0 ? rt * multOf(m.leagueId) : 0;
        if (sc > e.score) { e.score = sc; e.best = m.id; }
        e.games.push({ m, r, sc });
        w.set(r.playerId, e);
    }
}
function rankingOf(wk) {
    const list = [...(weeks.get(wk) || new Map()).values()].filter(e => e.score > 0);
    list.sort((a, b) => (b.score - a.score) || ((b.goals + b.assists) - (a.goals + a.assists)) || (b.minutes - a.minutes));
    return list.slice(0, RANK_SIZE);
}
// 締まった週（月曜まで終わった週）だけ。今日が火曜なら先週まで
const thisWeek = weekStartOf(todayKst);
const closedWeeks = [...weeks.keys()].filter(wk => wk < thisWeek && rankingOf(wk).length >= 5).sort().reverse(); // 5人未満の週（シーズン前など）は出さない
const weekLabel = wk => { const a = kst(wk + 'T03:00:00Z'), b = kst(addDays(wk, 6) + 'T03:00:00Z'); return `${a.month}월 ${a.day}일~${b.month}월 ${b.day}일`; };
function gameLine(g, p) {
    const m = g.m, home = m.home.id === p.teamId;
    const opp = home ? teamKo(m.away.id, m.away.name) : teamKo(m.home.id, m.home.name);
    const bits = [`${g.r.minutes}분`];
    if (g.r.goals) bits.push(`<b class="g">${g.r.goals}골</b>`);
    if (g.r.assists) bits.push(`<b class="a">${g.r.assists}도움</b>`);
    if (parseFloat(g.r.rating) > 0) bits.push(`평점 ${parseFloat(g.r.rating).toFixed(1)} × ${multOf(m.leagueId).toFixed(2)} = ${g.sc.toFixed(2)}`);
    return `${g.best ? '★ ' : ''}vs ${esc(opp)} (${esc(leagueKo(m.leagueId, m.leagueName))}) ${bits.join(' ')}`;
}
function rankingPage(wk, up, isLatest) {
    const list = rankingOf(wk);
    const rows = list.map((e, i) => {
        const p = playerById.get(e.id);
        return `<tr><td><b>${i + 1}</b></td><td class="l">${playerLink(p, up)}<br><span class="note">${esc(teamKo(p.teamId, p.team))}</span></td><td><b>${e.score.toFixed(2)}</b></td><td>${e.goals}</td><td>${e.assists}</td><td>${e.minutes}분</td></tr>
<tr><td></td><td class="l note" colspan="5">${e.games.map(g => gameLine({ ...g, best: e.games.length > 1 && g.m.id === e.best }, p)).join('<br>')}</td></tr>`;
    }).join('');
    const idx = closedWeeks.indexOf(wk);
    const prev = closedWeeks[idx + 1], next = closedWeeks[idx - 1];
    const nav = `<p class="note">${prev ? `<a href="${up}ranking/${prev}/">← ${weekLabel(prev)}</a>` : ''}${prev && next ? ' ／ ' : ''}${next ? `<a href="${up}ranking/${next}/">${weekLabel(next)} →</a>` : ''}</p>`;
    const top = list[0] ? playerById.get(list[0].id) : null;
    const body = `
<div class="crumb"><a href="${up}">홈</a> › ${isLatest ? '활약 순위' : `<a href="${up}ranking/">활약 순위</a> › ${weekLabel(wk)}`}</div>
${rankTabs(up, 'week')}
<h1>해외파 활약 순위 TOP${RANK_SIZE} (${weekLabel(wk)})</h1>
<table class="list"><tr><th>순위</th><th>선수</th><th>점수</th><th>골</th><th>도움</th><th>출전</th></tr>${rows}</table>
<p class="note">점수 = 평점(API-Football) × 대회 계수. 그 주 가장 좋았던 경기(★)의 점수로 순위를 매깁니다.</p>
<p class="note">대회 계수: 프리미어리그·챔피언스리그 1.10, 라리가 1.09, 분데스리가 1.08, 유로파리그 1.05, 잉글랜드 2부 1.04, 벨기에 1부 1.03, 포르투갈 1부·독일 2부·튀르키예 1부·컨퍼런스리그 1.02, 스코틀랜드·오스트리아·스위스·덴마크 1부·MLS 1.00, 컵 대회 등 0.95.</p>
${nav}
<h2>지난 순위</h2>
<div class="group">${closedWeeks.map(w => `<a href="${up}ranking/${w}/">${weekLabel(w)}</a>`).join('')}</div>`;
    const url = isLatest ? `${C.SITE}/ranking/` : `${C.SITE}/ranking/${wk}/`;
    return shell({ title: `해외파 활약 순위 TOP${RANK_SIZE} (${weekLabel(wk)}) | ${C.FULL_NAME}`,
        description: `${weekLabel(wk)} 해외파 한국 선수 활약 순위.${top ? ` 1위 ${top.nameKo}` : ''} 평점·골·도움으로 정리했습니다.`, canonical: url, up, body });
}

// ---------- 月間・シーズンの活躍ランキング（2026-12-17〜） ----------
// 点数＝評価点のある試合の「評価点 × 大会の係数」の平均。試合数が基準に足りない選手も載せるが、点数を下げる（塩谷さんの決め方）：
//   補正 = 0.8 + 0.2 × (出た試合 ÷ 基準)（基準以上なら 1）。基準：月間は2試合、シーズンは所属チームの終わった試合の半分（切り上げ）
// 出場時間は問わない。載せるのは評価点のある試合が1つ以上ある全員。シーズンは 2026-07-01〜2027-06-30（MLS の選手もこの期間の試合で数える）
const SEASON_FROM = '2026-07-01', SEASON_TO = '2027-06-30', SEASON_LABEL = '2026-27';
const MONTH_MIN = 2;
const penaltyOf = (n, need) => n >= need ? 1 : 0.8 + 0.2 * n / need;
const dayOf = m => kst(m.utc).ymd;
const finishedWithStats = allFixtures.filter(m => FINISHED.includes(m.status) && statsByFixture.get(m.id));
function periodRanking(from, to, needOf) {
    const map = new Map();
    for (const m of finishedWithStats) {
        const d = dayOf(m); if (d < from || d > to) continue;
        for (const r of statsByFixture.get(m.id)) {
            if (!playerById.has(r.playerId) || !(r.minutes > 0)) continue;
            const e = map.get(r.playerId) || { id: r.playerId, minutes: 0, goals: 0, assists: 0, games: 0, rated: 0, sum: 0 };
            e.minutes += r.minutes; e.goals += r.goals; e.assists += r.assists; e.games++;
            const rt = parseFloat(r.rating);
            if (rt > 0) { e.rated++; e.sum += rt * multOf(m.leagueId); }
            map.set(r.playerId, e);
        }
    }
    const list = [...map.values()].filter(e => e.rated > 0).map(e => {
        const p = playerById.get(e.id), need = needOf(p);
        const avg = e.sum / e.rated, pen = penaltyOf(e.rated, need);
        return { ...e, need, avg, pen, score: avg * pen };
    });
    list.sort((a, b) => (b.score - a.score) || ((b.goals + b.assists) - (a.goals + a.assists)) || (b.minutes - a.minutes));
    return list;
}
// 月（1日〜月末。今月は昨日までの途中経過）
const monthEnd = ym => addDays(`${ym.slice(0, 4)}-${String(+ym.slice(5, 7) + 1).padStart(2, '0')}-01`.replace(/-13-01$/, '-01-01').replace(/^(\d{4})(?=-01-01$)/, y => ym.slice(5, 7) === '12' ? String(+y + 1) : y), -1);
const thisMonth = todayKst.slice(0, 7);
const months = [...new Set(finishedWithStats.map(m => dayOf(m).slice(0, 7)))].filter(ym => ym <= thisMonth)
    .filter(ym => periodRanking(`${ym}-01`, monthEnd(ym), () => MONTH_MIN).length >= 5).sort().reverse();
const monthLabel = ym => `${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월`;
// シーズンの基準：所属チームの、期間内の終わった試合（成績のある試合）の半分
const teamGamesInSeason = teamId => finishedWithStats.filter(m => (m.home.id === teamId || m.away.id === teamId) && dayOf(m) >= SEASON_FROM && dayOf(m) <= SEASON_TO).length;
const seasonNeed = p => Math.max(1, Math.ceil(teamGamesInSeason(p.teamId) / 2));

const rankTabs = (up, cur) => `<p class="tabs">${[['week', '주간', 'ranking/'], ['month', '월간', 'ranking/month/'], ['season', '시즌', 'ranking/season/']]
    .map(([k, label, href]) => k === cur ? `<b>${label}</b>` : `<a href="${up}${href}">${label}</a>`).join('')}</p>`;
const MULT_NOTE = `<p class="note">대회 계수: 프리미어리그·챔피언스리그 1.10, 라리가 1.09, 분데스리가 1.08, 유로파리그 1.05, 잉글랜드 2부 1.04, 벨기에 1부 1.03, 포르투갈 1부·독일 2부·튀르키예 1부·컨퍼런스리그 1.02, 스코틀랜드·오스트리아·스위스·덴마크 1부·MLS 1.00, 컵 대회 등 0.95.</p>`;
function periodTable(list, up) {
    return `<table class="list"><tr><th>순위</th><th>선수</th><th>점수</th><th>경기</th><th>골</th><th>도움</th></tr>${list.map((e, i) => {
        const p = playerById.get(e.id);
        const detail = `평균 ${e.avg.toFixed(2)}${e.pen < 1 ? ` × 보정 ${e.pen.toFixed(2)} (기준 ${e.need}경기 중 ${e.rated}경기)` : ''} · ${e.minutes}분`;
        return `<tr><td><b>${i + 1}</b></td><td class="l">${playerLink(p, up)}<br><span class="note">${esc(teamKo(p.teamId, p.team))}</span></td><td><b>${e.score.toFixed(2)}</b></td><td>${e.rated}</td><td>${e.goals}</td><td>${e.assists}</td></tr>
<tr><td></td><td class="l note" colspan="5">${detail}</td></tr>`;
    }).join('')}</table>`;
}
function monthPage(ym, up, isLatest) {
    const list = periodRanking(`${ym}-01`, monthEnd(ym), () => MONTH_MIN);
    const ongoing = ym === thisMonth, top = list[0] && playerById.get(list[0].id);
    const idx = months.indexOf(ym), prev = months[idx + 1], next = months[idx - 1];
    const nav = `<p class="note">${prev ? `<a href="${up}ranking/month/${prev}/">← ${monthLabel(prev)}</a>` : ''}${prev && next ? ' ／ ' : ''}${next ? `<a href="${up}ranking/month/${next}/">${monthLabel(next)} →</a>` : ''}</p>`;
    const body = `
<div class="crumb"><a href="${up}">홈</a> › <a href="${up}ranking/">활약 순위</a> › ${isLatest ? '월간' : `<a href="${up}ranking/month/">월간</a> › ${monthLabel(ym)}`}</div>
${rankTabs(up, 'month')}
<h1>해외파 월간 활약 순위 (${monthLabel(ym)})</h1>
${ongoing ? '<p class="lead">어제 경기까지의 중간 집계입니다.</p>\n' : ''}${periodTable(list, up)}
<p class="note">점수 = 평점(API-Football) × 대회 계수의 평균. ${MONTH_MIN}경기 미만이면 보정(0.8 + 0.2 × 출전 경기 ÷ ${MONTH_MIN})을 곱합니다.</p>
${MULT_NOTE}
${nav}
<h2>지난 순위</h2>
<div class="group">${months.map(m => `<a href="${up}ranking/month/${m}/">${monthLabel(m)}</a>`).join('')}</div>`;
    const url = isLatest ? `${C.SITE}/ranking/month/` : `${C.SITE}/ranking/month/${ym}/`;
    return shell({ title: `해외파 월간 활약 순위 (${monthLabel(ym)}) | ${C.FULL_NAME}`,
        description: `${monthLabel(ym)} 해외파 한국 선수 월간 활약 순위.${top ? ` 1위 ${top.nameKo}` : ''} 평점 평균·골·도움으로 정리했습니다.`, canonical: url, up, body });
}
function seasonPage(up) {
    const list = periodRanking(SEASON_FROM, todayKst, seasonNeed), top = list[0] && playerById.get(list[0].id);
    const body = `
<div class="crumb"><a href="${up}">홈</a> › <a href="${up}ranking/">활약 순위</a> › 시즌</div>
${rankTabs(up, 'season')}
<h1>해외파 시즌 활약 순위 (${SEASON_LABEL} 시즌)</h1>
${periodTable(list, up)}
<p class="note">점수 = 평점(API-Football) × 대회 계수의 평균(2026년 7월 이후 경기). 소속 팀 경기 수의 절반에 못 미치면 보정(0.8 + 0.2 × 출전 경기 ÷ 기준)을 곱합니다.</p>
${MULT_NOTE}`;
    return shell({ title: `해외파 시즌 활약 순위 (${SEASON_LABEL}) | ${C.FULL_NAME}`,
        description: `${SEASON_LABEL} 시즌 해외파 한국 선수 활약 순위.${top ? ` 1위 ${top.nameKo}` : ''} 평점 평균·골·도움으로 정리했습니다.`, canonical: `${C.SITE}/ranking/season/`, up, body });
}

// 選手ページの「활약 순위」：シーズンの順位、週間1位・月間1位の回数（シーズンで分けない累計。月間は終わった月だけ。集計の始まりを明記。2026-12-17〜）
let seasonListCache = null;
const firstWeekLabel = () => { const wk = closedWeeks[closedWeeks.length - 1]; return wk ? `${+wk.slice(0, 4)}년 ${weekLabel(wk).split('~')[0]}` : '-'; };
const firstMonthLabel = () => { const ym = months.filter(m => m !== thisMonth).slice(-1)[0]; return ym ? monthLabel(ym) : '-'; };
function rankSummary(p) {
    const up = '../../';
    seasonListCache = seasonListCache || periodRanking(SEASON_FROM, todayKst, seasonNeed);
    const i = seasonListCache.findIndex(e => e.id === p.id), e = seasonListCache[i];
    const weekWins = closedWeeks.filter(wk => (rankingOf(wk)[0] || {}).id === p.id);
    const monthWins = months.filter(ym => ym !== thisMonth && (periodRanking(`${ym}-01`, monthEnd(ym), () => MONTH_MIN)[0] || {}).id === p.id);
    const links = (list, href, label) => list.length ? ` <span class="note">(${list.map(x => `<a href="${up}${href(x)}">${label(x)}</a>`).join(', ')})</span>` : '';
    return `<h2>활약 순위</h2>
<table class="prof">
<tr><th>${SEASON_LABEL} 시즌</th><td>${e ? `<b>${i + 1}위</b> / ${seasonListCache.length}명 (점수 ${e.score.toFixed(2)})` : '평점 기록 없음'} <span class="note"><a href="${up}ranking/season/">시즌 순위 보기</a></span></td></tr>
<tr><th>주간 1위 (누적)</th><td><b>${weekWins.length}회</b>${links(weekWins, wk => `ranking/${wk}/`, wk => `${+wk.slice(0, 4)}년 ${weekLabel(wk)}`)}</td></tr>
<tr><th>월간 1위 (누적)</th><td><b>${monthWins.length}회</b>${links(monthWins, ym => `ranking/month/${ym}/`, monthLabel)}</td></tr>
</table>
<p class="note">주간은 ${firstWeekLabel()} 주부터, 월간은 ${firstMonthLabel()}부터 누적.</p>`;
}

// ---------- 書き出し ----------
let changed = 0;
// 手書き風フォント Gaegu の @font-face（tools/build_font_slices.py が作る。字ごとに分けたファイルを、使う字の分だけ読み込む）
const FONT_FACES = fs.existsSync(path.join(ROOT, 'data', 'font_faces.css')) ? fs.readFileSync(path.join(ROOT, 'data', 'font_faces.css'), 'utf8') : '';
changed += writeIfChanged(path.join(PUB, 'style.css'), FONT_FACES + CSS.trimStart());
changed += writeIfChanged(path.join(PUB, 'index.html'), indexPage());
changed += writeIfChanged(path.join(PUB, 'player', 'index.html'), playerIndexPage());
if (closedWeeks.length) {
    changed += writeIfChanged(path.join(PUB, 'ranking', 'index.html'), rankingPage(closedWeeks[0], '../', true));
    for (const wk of closedWeeks) changed += writeIfChanged(path.join(PUB, 'ranking', wk, 'index.html'), rankingPage(wk, '../../', false));
    for (const dir of fs.readdirSync(path.join(PUB, 'ranking'))) {
        const full = path.join(PUB, 'ranking', dir);
        if (fs.statSync(full).isDirectory() && !closedWeeks.includes(dir) && !['month', 'season'].includes(dir)) { fs.rmSync(full, { recursive: true }); changed++; }
    }
}
if (months.length) {
    changed += writeIfChanged(path.join(PUB, 'ranking', 'month', 'index.html'), monthPage(months[0], '../../', true));
    for (const ym of months) changed += writeIfChanged(path.join(PUB, 'ranking', 'month', ym, 'index.html'), monthPage(ym, '../../../', false));
    for (const dir of fs.readdirSync(path.join(PUB, 'ranking', 'month'))) {
        const full = path.join(PUB, 'ranking', 'month', dir);
        if (fs.statSync(full).isDirectory() && !months.includes(dir)) { fs.rmSync(full, { recursive: true }); changed++; }
    }
}
changed += writeIfChanged(path.join(PUB, 'ranking', 'season', 'index.html'), seasonPage('../../'));
for (const p of built) changed += writeIfChanged(path.join(PUB, 'player', p.slug, 'index.html'), playerPage(p));
// 名簿から外れた選手のページを消す
const keep = new Set(built.map(p => p.slug));
for (const dir of fs.readdirSync(path.join(PUB, 'player'))) {
    const full = path.join(PUB, 'player', dir);
    if (fs.statSync(full).isDirectory() && !keep.has(dir)) { fs.rmSync(full, { recursive: true }); changed++; }
}
// 「이 사이트에 대하여」（運営者・データの出どころ。2026-12-17〜）
function aboutPage() {
    const body = `<p class="crumb"><a href="../">홈</a> › 이 사이트에 대하여</p>
<h1>이 사이트에 대하여</h1>
<h2>어떤 사이트인가요</h2>
<p>${esc(C.FULL_NAME)}은 유럽 리그와 MLS에서 뛰는 한국 선수 ${players.length}명의 경기 일정과 기록을 한국 시간으로 정리한 사이트입니다. 매일 아침 자동으로 업데이트됩니다.</p>
<p>오늘·내일·어제 경기는 <a href="../">홈</a>에서, 선수별 일정과 시즌 기록은 <a href="../player/">선수 목록</a>에서, 주간·월간·시즌 활약 순위는 <a href="../ranking/">활약 순위</a>에서 볼 수 있습니다.</p>
<h2>데이터 출처와 주의 사항</h2>
<p>경기 일정·결과·선수 기록은 축구 데이터 서비스 API-Football(API-Sports)에서 가져옵니다. 평점도 이 서비스의 수치입니다. 데이터 사정으로 일부 경기 기록이 빠지거나, 다른 사이트와 숫자가 다를 수 있습니다.</p>
<p>활약 순위는 경기 평점에 리그·대회별 계수를 곱해 계산합니다. 자세한 기준은 <a href="../ranking/">활약 순위</a> 페이지에 적어 두었습니다.</p>
<h2>운영자 · 문의</h2>
<p>운영: <a href="https://shioya-soft.com/">Shioya Soft</a><br>문의: <a href="https://shioya-soft.com/support/">Shioya Soft 지원 페이지</a></p>`;
    return shell({ title: `이 사이트에 대하여 | ${C.FULL_NAME}`, description: `${C.FULL_NAME}의 운영자, 데이터 출처, 활약 순위 계산 방법을 소개합니다.`,
        canonical: `${C.SITE}/about/`, up: '../', body,
        jsonLd: { '@context': 'https://schema.org', '@type': 'AboutPage', name: '이 사이트에 대하여', url: `${C.SITE}/about/`, inLanguage: 'ko',
            publisher: { '@type': 'Organization', name: 'Shioya Soft', url: 'https://shioya-soft.com/' } } });
}
fs.mkdirSync(path.join(PUB, 'about'), { recursive: true });
changed += writeIfChanged(path.join(PUB, 'about', 'index.html'), aboutPage());
// 「개인정보처리방침」（プライバシーポリシー。Google アナリティクスを使うため。2026-12-17〜。塩谷さんの確認前の文案から）
function privacyPage() {
    const body = `<p class="crumb"><a href="../">홈</a> › 개인정보처리방침</p>
<h1>개인정보처리방침</h1>
<p>${esc(C.FULL_NAME)}(${esc(C.SITE)}, 이하 "사이트")는 Shioya Soft가 운영합니다. 사이트는 이용자의 개인정보를 소중히 여기며, 다음과 같이 처리합니다.</p>
<h2>1. 수집하는 정보</h2>
<p>사이트에는 회원 가입이나 로그인 기능이 없으며, 이름·이메일 주소 등 이용자를 직접 알아볼 수 있는 정보는 수집하지 않습니다.</p>
<h2>2. 방문 통계(Google 애널리틱스)</h2>
<p>사이트 이용 현황을 파악하고 개선하기 위해 Google LLC의 Google 애널리틱스를 사용합니다. Google 애널리틱스는 쿠키를 이용해 방문한 페이지, 머문 시간, 대략적인 지역, 기기·브라우저 종류, 유입 경로 등의 정보를 수집합니다. 이 정보로 개인을 식별하지 않으며, 수집된 정보는 Google의 서버(해외 포함)에서 저장·처리됩니다.</p>
<p>쿠키는 브라우저 설정에서 거부할 수 있으며, <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google 애널리틱스 차단 브라우저 부가 기능</a>으로 수집을 막을 수도 있습니다. Google의 데이터 처리에 대해서는 <a href="https://policies.google.com/technologies/partner-sites?hl=ko" rel="noopener">Google이 파트너 사이트의 정보를 사용하는 방법</a>과 <a href="https://policies.google.com/privacy?hl=ko" rel="noopener">Google 개인정보처리방침</a>을 확인해 주세요.</p>
<h2>3. iPhone 앱</h2>
<p>iPhone 앱 「${esc(C.SITE_NAME)}」은 사이트와 같은 내용을 보여 줍니다. 앱에서는 Google 애널리틱스를 사용하지 않으며, 이용자를 알아볼 수 있는 정보를 수집하지 않습니다. 즐겨찾기한 선수 목록은 이용자의 기기 안에만 저장되고, 운영자나 외부로 보내지지 않습니다. 앱을 삭제하면 함께 지워집니다.</p>
<h2>4. 외부 사이트</h2>
<p>사이트에서 연결되는 외부 사이트의 개인정보 처리는 각 사이트의 방침을 따릅니다.</p>
<h2>5. 방침의 변경</h2>
<p>이 방침을 바꿀 때는 이 페이지에 게시합니다.</p>
<h2>6. 문의</h2>
<p>운영: <a href="https://shioya-soft.com/">Shioya Soft</a><br>문의: info@shioya-soft.com</p>
<p>시행일: 2026년 12월 17일 ／ 개정일: 2026년 12월 19일 (iPhone 앱 항목 추가)</p>`;
    return shell({ title: `개인정보처리방침 | ${C.FULL_NAME}`, description: `${C.FULL_NAME}의 개인정보처리방침입니다. 방문 통계(Google 애널리틱스)와 쿠키의 사용에 대해 설명합니다.`,
        canonical: `${C.SITE}/privacy/`, up: '../', body });
}
fs.mkdirSync(path.join(PUB, 'privacy'), { recursive: true });
changed += writeIfChanged(path.join(PUB, 'privacy', 'index.html'), privacyPage());
// 「이용약관」（利用規約。しおやソフトの利用規約 第6条〈情報の自動取得・二次利用・AI の禁止〉を韓国版に合わせて韓国語にしたもの。2026-12-18〜）
function termsPage() {
    const body = `<p class="crumb"><a href="../">홈</a> › 이용약관</p>
<h1>이용약관</h1>
<p>이 이용약관(이하 "약관")은 Shioya Soft(이하 "운영자")가 운영하는 ${esc(C.FULL_NAME)}(${esc(C.SITE)}, 이하 "사이트")의 이용 조건을 정합니다. 이용자는 이 약관에 따라 사이트를 이용해 주시기 바랍니다.</p>
<h2>제1조(적용)</h2>
<p>1. 이 약관은 이용자와 운영자 사이의 사이트 이용에 관한 모든 관계에 적용됩니다.</p>
<p>2. "이용자"란 회원 가입 여부와 관계없이 사이트를 열람하거나 이용하는 모든 분(프로그램 등을 이용해 사이트에 접근하는 분을 포함합니다)을 말합니다.</p>
<p>3. 사이트에 관해서는 <a href="https://shioya-soft.com/terms/">Shioya Soft 이용약관</a>(일본어)보다 이 약관을 우선하여 적용합니다.</p>
<h2>제2조(사이트의 내용)</h2>
<p>1. 사이트는 해외에서 뛰는 한국 선수의 경기 일정, 경기 결과, 선수 기록, 순위표 등을 무료로 제공합니다.</p>
<p>2. 사이트의 정보는 API-Football(API-Sports)의 데이터를 바탕으로 합니다. 운영자는 정보의 정확성, 완전성, 최신성을 보증하지 않습니다. 경기 시간 등 중요한 정보는 각 구단과 대회의 공식 발표를 확인해 주세요.</p>
<h2>제3조(금지 사항)</h2>
<p>이용자는 사이트를 이용할 때 다음 행위를 해서는 안 됩니다.</p>
<ul>
<li>법령 또는 공서양속에 위반되는 행위</li>
<li>운영자 또는 제3자의 서버나 네트워크의 기능을 파괴하거나 방해하는 행위</li>
<li>사이트의 운영을 방해하거나 방해할 우려가 있는 행위</li>
<li>부정한 목적으로 사이트를 이용하는 행위</li>
<li>제4조에서 정한 사이트 정보의 자동 수집 및 2차 이용에 관한 제한을 위반하는 행위</li>
</ul>
<h2>제4조(정보의 자동 수집 및 2차 이용 금지)</h2>
<p>1. 이용자는 운영자의 사전 허락 없이 크롤러, 스크레이퍼, 봇 그 밖의 프로그램이나 도구를 이용하여 사이트에 게재된 정보(경기 일정, 경기 결과, 선수 기록, 순위표, 활약 순위 등을 포함합니다. 이하 "사이트의 정보")를 자동으로 수집, 복제해서는 안 됩니다. 사이트가 내부에서 읽어 들이는 데이터 파일을 직접 가져가는 행위도 같습니다.</p>
<p>2. 이용자는 수집 방법과 관계없이 운영자의 사전 허락 없이 사이트의 정보의 전부 또는 일부를 재배포, 전재, 판매하거나 다른 웹사이트·앱·데이터베이스 등에 게재하는 등의 방법으로 제3자에게 제공해서는 안 됩니다.</p>
<p>3. 이용자는 운영자의 사전 허락 없이 사이트의 정보를 기계 학습·인공지능(AI)의 학습, 평가 또는 조정이나 이를 위한 데이터 세트의 작성에 이용해서는 안 됩니다. 또한 사이트의 정보를 바탕으로 인공지능(AI)을 이용하여 문장, 답변, 요약 그 밖의 콘텐츠를 생성하여 제3자에게 표시하거나 발신해서는 안 됩니다.</p>
<p>4. 다음의 경우에는 제1항부터 제3항까지의 규정을 적용하지 않습니다.</p>
<ul>
<li>검색 엔진(Google, NAVER, Bing 등)이 검색 결과에 페이지를 표시할 목적으로 robots.txt의 지정에 따라 사이트를 수집하는 경우</li>
<li>인공지능(AI)을 이용한 검색 서비스 등이 그 이용자에게 사이트의 페이지를 안내할 목적으로 robots.txt의 지정에 따라 사이트를 읽어 들이는 경우. 다만 읽어 들인 사이트의 정보를 바탕으로 콘텐츠를 생성하여 표시하거나 발신하는 것(제3항 후단의 행위)은 허용하지 않습니다. 페이지의 제목과 URL을 보여 주며 사이트의 페이지로 안내하는 것은 괜찮습니다.</li>
<li>이용자가 일반적인 웹 브라우저로 개인적으로 열람하는 경우</li>
<li>SNS 등에서 페이지 링크를 공유할 때 그 서비스가 링크 표시를 위해 페이지를 읽어 들이는 경우</li>
<li>법령이 허용하는 범위에서 인용하는 경우(출처로 사이트 이름과 페이지 URL을 밝혀야 합니다)</li>
</ul>
<p>5. 운영자는 이 조를 위반한다고 판단한 경우 사전 통지 없이 해당 이용자의 사이트 접근을 제한하거나 차단할 수 있습니다.</p>
<p>6. 이 조에 관한 허락은 제9조의 문의처로 연락해 주세요.</p>
<h2>제5조(사이트 제공의 중단 등)</h2>
<p>운영자는 다음 사유가 있다고 판단한 경우 사전 통지 없이 사이트의 전부 또는 일부의 제공을 중단할 수 있습니다.</p>
<ul>
<li>시스템의 점검이나 갱신을 하는 경우</li>
<li>지진, 화재, 정전, 천재지변 등 불가항력으로 사이트를 제공하기 어려운 경우</li>
<li>컴퓨터나 통신 회선 등이 사고로 멈춘 경우</li>
<li>데이터 제공처의 사정으로 정보를 가져올 수 없는 경우</li>
</ul>
<h2>제6조(면책)</h2>
<p>1. 운영자는 사이트에 사실상 또는 법률상의 하자(정확성, 완전성, 유용성, 특정 목적 적합성, 보안 등에 관한 결함, 오류나 버그, 권리 침해 등을 포함합니다)가 없음을 명시적으로도 묵시적으로도 보증하지 않습니다.</p>
<p>2. 운영자는 사이트의 이용으로 이용자에게 생긴 손해에 대해 책임을 지지 않습니다. 다만 운영자의 고의 또는 중대한 과실로 생긴 손해는 그러하지 않습니다.</p>
<h2>제7조(약관의 변경)</h2>
<p>운영자는 필요한 경우 이 약관을 변경할 수 있습니다. 변경한 약관은 이 페이지에 게시한 때부터 효력이 생깁니다.</p>
<h2>제8조(준거법 및 관할)</h2>
<p>1. 이 약관은 일본 법을 준거법으로 합니다. 다만 이용자가 거주하는 나라의 법령에 이와 다른 강행 규정이 있는 경우에는 그에 따릅니다.</p>
<p>2. 사이트에 관한 분쟁은 운영자의 소재지를 관할하는 일본 지바지방재판소를 전속적 합의 관할 법원으로 합니다.</p>
<h2>제9조(운영자 및 문의처)</h2>
<p>운영: <a href="https://shioya-soft.com/">Shioya Soft</a><br>문의: info@shioya-soft.com</p>
<p>시행일: 2026년 12월 18일</p>`;
    return shell({ title: `이용약관 | ${C.FULL_NAME}`, description: `${C.FULL_NAME}의 이용약관입니다. 사이트 정보의 자동 수집, 재배포, AI 학습 등에 대한 제한을 정합니다.`,
        canonical: `${C.SITE}/terms/`, up: '../', body });
}
fs.mkdirSync(path.join(PUB, 'terms'), { recursive: true });
changed += writeIfChanged(path.join(PUB, 'terms', 'index.html'), termsPage());
// アクセス解析の読み込み（全ページが /ga.js を読む。kr.shioya-soft.com でだけ、GA_ID があるときだけ動く）
changed += writeIfChanged(path.join(PUB, 'ga.js'), `// ga.js：アクセス解析（Google アナリティクス 4）。build_site.js が site_config.js の GA_ID から作る（手で直さない）
(function () {
    var GA_ID = ${JSON.stringify(C.GA_ID || '')};
    if (!GA_ID || location.hostname !== ${JSON.stringify(new URL(C.SITE).host)}) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
})();
`);
function standingsPage() {
    const formKo = f => f.map(x => x === 'W' ? '<b class="fw">승</b>' : x === 'D' ? '<b class="fd">무</b>' : '<b class="fl">패</b>').join('');
    const move = r => !r.prev || r.prev === r.rank ? '' : r.prev > r.rank ? `<span class="mu">↑${r.prev - r.rank}</span>` : `<span class="md">↓${r.rank - r.prev}</span>`;
    const card = (c, i) => {
        const S = STND[c], zs = [...new Map((STCFG.STANDINGS[c].zones || []).map(z => [z[2], z])).values()];
        const adj = S.rows.filter(r => r.adjust && ADJUST_KO[r.id]).map(r => ADJUST_KO[r.id]);
        const rows = S.rows.map(r => {
            const z = stZone(c, r.rank), ps = playersByTeam.get(r.id) || [];
            return `<tr${ps.length ? ' class="kr"' : ''}><td class="rk${z ? ` z-${z[2]}` : ''}">${r.rank}${move(r)}</td><td class="l">${esc(teamKo(r.id, r.team))}${ps.length ? `<br>${ps.map(p => `<a href="../player/${p.slug}/">${esc(p.nameKo)}</a>`).join('·')}` : ''}</td><td>${r.p}</td><td><b>${r.pts}</b>${r.adjust ? '※' : ''}</td><td>${r.w}-${r.d}-${r.l}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="fm">${formKo(r.form)}</td></tr>`;
        }).join('\n');
        return `<section class="stl" id="${ST_SLUG[c]}" data-lg="${ST_SLUG[c]}"${i ? ' hidden' : ''}>
<h2>${esc(stName(c))}</h2>
<p class="note">${esc(stName(c))}에는 현재 한국 선수가 뛰는 클럽이 ${new Set(S.rows.filter(r => playersByTeam.has(r.id)).map(r => r.id)).size}곳 있습니다.</p>
<div class="tw"><table class="list st"><tr><th>순위</th><th>클럽</th><th>경기</th><th>승점</th><th>승-무-패</th><th>득실</th><th>최근 5경기</th></tr>
${rows}
</table></div>
<p class="note">${zs.map(z => `<span class="key z-${z[2]}">${esc(ZONE_KO[z[3]] || z[3])}</span>`).join(' ')}${adj.length ? `<br>※ ${adj.map(esc).join(' / ')}` : ''}</p>
</section>`;
    };
    const body = `<p class="crumb"><a href="../">홈</a> › 순위표</p>
<h1>해외 축구 순위표</h1>
<div class="stbar">${stCodes.map((c, i) => `<a href="#${ST_SLUG[c]}" data-lg="${ST_SLUG[c]}"${i ? '' : ' class="on"'}>${esc(stButton(c))}</a>`).join('')}</div>
${stCodes.map(card).join('\n')}
<p class="note">최근 5경기는 오른쪽이 가장 최근, ↑↓는 1주일 전 순위와의 차이입니다. 순위는 API-Football의 경기 결과로 이 사이트에서 계산했습니다.</p>
<script>
(function () {
    var tabs = document.querySelectorAll('.stbar a'), cards = document.querySelectorAll('.stl');
    function show(slug, scroll) {
        var ok = false;
        cards.forEach(function (c) { var m = c.getAttribute('data-lg') === slug; c.hidden = !m; if (m) ok = true; });
        if (!ok) return;
        tabs.forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-lg') === slug); });
        if (scroll) document.getElementById(slug).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    tabs.forEach(function (t) { t.addEventListener('click', function (e) { e.preventDefault(); show(t.getAttribute('data-lg'), true); history.replaceState(null, '', '#' + t.getAttribute('data-lg')); }); });
    if (location.hash) show(location.hash.slice(1), false);
    window.addEventListener('hashchange', function () { show(location.hash.slice(1), true); });
})();
</script>`;
    return shell({ title: `해외 축구 순위표 ${SEASON_LABEL} | 프리미어리그·라리가·분데스리가 등 ${stCodes.length}개 대회 | ${C.FULL_NAME}`,
        description: `${stCodes.map(stName).slice(0, 5).join('·')} 등 한국 선수가 뛰는 ${stCodes.length}개 대회의 ${SEASON_LABEL} 시즌 순위표. 승점·득실·최근 5경기·지난주 대비 순위 변동을 매일 아침 업데이트하고, 한국 선수 소속 클럽을 표시합니다.`,
        canonical: `${C.SITE}/standings/`, up: '../', body,
        jsonLd: { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
            { '@type': 'ListItem', position: 1, name: C.FULL_NAME, item: `${C.SITE}/` }, { '@type': 'ListItem', position: 2, name: '순위표', item: `${C.SITE}/standings/` }] } });
}
if (stCodes.length) { fs.mkdirSync(path.join(PUB, 'standings'), { recursive: true }); changed += writeIfChanged(path.join(PUB, 'standings', 'index.html'), standingsPage()); }

// 公開用：独自ドメイン（GitHub Pages が読む）と robots.txt
changed += writeIfChanged(path.join(PUB, 'CNAME'), new URL(C.SITE).host + '\n');
// robots.txt：検索エンジン（Google・NAVER など）は通し、AI の学習用のロボットは断る（日本版の Cloudflare が付ける一覧と同じ。利用規約 제4조 に合わせて。2026-12-18〜）
const AI_TRAIN_BOTS = ['Amazonbot', 'Applebot-Extended', 'Bytespider', 'CCBot', 'ClaudeBot', 'Diffbot', 'Google-Extended', 'GPTBot', 'omgili', 'anthropic-ai', 'Claude-Web', 'cohere-ai',
    'MistralAI-Training', 'meta-externalagent', 'GoogleOther', 'Baiduspider', 'PetalBot', 'AwarioSmartBot', 'AwarioRssBot', 'Google-CloudVertexBot', 'QualifiedBot', 'Cotoyogi',
    'ICC-Crawler', 'atlassian-bot', 'FishBot', 'BorderxBot', 'NavuBot', 'SemrushBot-SWA', 'WARDBot', 'magpie-crawler', 'KimiBot', 'CitibotSiteCrawler'];
changed += writeIfChanged(path.join(PUB, 'robots.txt'), `# 이용약관: ${C.SITE}/terms/\nUser-agent: *\nContent-Signal: search=yes,ai-train=no\nAllow: /\n\n${AI_TRAIN_BOTS.map(b => `User-agent: ${b}\nDisallow: /\n`).join('\n')}\nSitemap: ${C.SITE}/sitemap.xml\n`);

const urls = [`${C.SITE}/`, `${C.SITE}/player/`, `${C.SITE}/ranking/`, `${C.SITE}/about/`, ...(stCodes.length ? [`${C.SITE}/standings/`] : []), `${C.SITE}/ranking/month/`, `${C.SITE}/ranking/season/`, ...months.map(m => `${C.SITE}/ranking/month/${m}/`), ...closedWeeks.map(w => `${C.SITE}/ranking/${w}/`), ...built.map(p => `${C.SITE}/player/${p.slug}/`)];
changed += writeIfChanged(path.join(PUB, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`[Build] 選手 ${built.length}人、試合 ${allFixtures.length}件、成績のある試合 ${statsByFixture.size}件。変わったファイル ${changed}`);
fs.writeFileSync(path.join(ROOT, 'data', 'missing_teams.json'), JSON.stringify(Object.fromEntries([...MISSING_TEAMS].sort((a, b) => a[0] - b[0])), null, 1), 'utf8');
if (MISSING_TEAMS.size) console.log(`[Names] ハングル表記の無いチーム ${MISSING_TEAMS.size}（data/missing_teams.json）`);
