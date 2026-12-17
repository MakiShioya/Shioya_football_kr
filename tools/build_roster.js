// tools/build_roster.js
// 保存済みの名簿（API の players?league= の返事）から韓国籍の選手を抜き出し、data/roster_draft.json を作る。API は使わない。
//   ・日本版の data_raw/players_league（今季16リーグ）と players_league_2025（昨季）
//   ・この韓国版の data_raw/players_league（tools/scan_nationality.js で取った、16リーグ以外のリーグ）
// ハングル名は names_ko.js の表から付ける（無い選手は空欄＝下書きが必要）。
// 選手の公開用の名簿 players_kr.json は、塩谷さんの確認後にこの下書きから作る。

const fs = require('fs');
const path = require('path');
const { PLAYER_KO, TEAM_KO, LEAGUE_KO } = require('../names_ko');

const JP_RAW = path.join(__dirname, '..', '..', 'Shioya_football2', 'data_raw');
const KR_RAW = path.join(__dirname, '..', 'data_raw');
const isKorean = n => /^(Korea Republic|South Korea)$/.test(n || '');

function scan(dir, season) {
    const out = new Map();
    if (!fs.existsSync(dir)) return out;
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
        const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        for (const r of j.response || []) {
            const p = r.player;
            if (!isKorean(p.nationality)) continue;
            const e = out.get(p.id) || { id: p.id, apiName: p.name, firstname: p.firstname, lastname: p.lastname,
                birth: p.birth && p.birth.date, photo: p.photo, season, stats: [] };
            for (const s of r.statistics || []) {
                if (e.stats.some(x => x.teamId === s.team.id && x.leagueId === s.league.id)) continue;
                e.stats.push({ team: s.team.name, teamId: s.team.id, league: s.league.name, leagueId: s.league.id,
                    apps: s.games.appearences || 0, minutes: s.games.minutes || 0, position: s.games.position,
                    goals: s.goals.total || 0, assists: s.goals.assists || 0 });
            }
            out.set(p.id, e);
        }
    }
    return out;
}

const now = new Map([...scan(path.join(JP_RAW, 'players_league'), '2026-27'), ...scan(path.join(KR_RAW, 'players_league'), '2026')]);
const last = scan(path.join(JP_RAW, 'players_league_2025'), '2025-26');

// 今季の所属：出場の多いチーム（同じなら最後に出てくるもの）
const mainStat = e => e.stats.slice().sort((a, b) => (b.apps - a.apps) || (b.minutes - a.minutes))[0];

const roster = [...now.values()].map(e => {
    const m = mainStat(e);
    return {
        id: e.id, apiName: e.apiName, nameEn: `${e.firstname} ${e.lastname}`, nameKo: PLAYER_KO[e.id] || '',
        birth: e.birth, position: m.position, team: m.team, teamId: m.teamId, teamKo: TEAM_KO[m.teamId] || '',
        league: m.league, leagueId: m.leagueId, leagueKo: LEAGUE_KO[m.leagueId] || '',
        apps: m.apps, goals: m.goals, assists: m.assists, otherStats: e.stats.length > 1 ? e.stats.filter(s => s !== m) : undefined
    };
}).sort((a, b) => a.leagueId - b.leagueId || a.team.localeCompare(b.team));

// 昨季はいたが今季の名簿に無い選手（16リーグの外へ移った・引退など。所属を調べる必要あり）
const gone = [...last.values()].filter(e => !now.has(e.id)).map(e => ({ id: e.id, apiName: e.apiName, nameKo: PLAYER_KO[e.id] || '',
    lastTeam: mainStat(e).team, lastLeague: mainStat(e).league }));

fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'data', 'roster_draft.json'), JSON.stringify({ generatedAt: new Date().toISOString(), roster, notInCurrentData: gone }, null, 1), 'utf8');
// 載せるリーグ（2026-12-17 塩谷さん：欧州＋MLS）。Jリーグ・中国・カタールなどは、無料版に戻った後に
// 来季の日程や名簿が取れない／手間のわりに人数が少ないため載せない（下書きの roster_draft.json には残す）
const INCLUDE_LEAGUES = [39, 40, 140, 78, 79, 94, 119, 144, 179, 207, 218, 203, 61, 62, 135, 88, 141, 253];
const published = roster.filter(r => INCLUDE_LEAGUES.includes(r.leagueId));
if (!fs.existsSync(path.join(__dirname, '..', 'data', 'players_kr.json')) || process.argv.includes('--write'))
    fs.writeFileSync(path.join(__dirname, '..', 'data', 'players_kr.json'), JSON.stringify({ note: '2026-12-17 下書きから作成（ハングル表記は未確認）。欧州＋MLS', players: published.map(r => ({ id: r.id, apiName: r.apiName, nameEn: r.nameEn, firstname: r.nameEn.split(' ')[0], lastname: r.nameEn.split(' ').slice(1).join(' '), birth: r.birth, position: r.position, team: r.team, teamId: r.teamId, league: r.league, leagueId: r.leagueId, apps: r.apps, goals: r.goals, assists: r.assists })) }, null, 1), 'utf8');
console.log(`載せる ${published.length}人／見つかった ${roster.length}人。今季 ${roster.length}人（ハングル名なし ${roster.filter(r => !r.nameKo).length}人、チーム名なし ${roster.filter(r => !r.teamKo).length}、リーグ名なし ${roster.filter(r => !r.leagueKo).length}）`);
for (const r of roster) console.log(`  ${r.id}\t${r.apiName}\t${r.nameKo || '??'}\t${r.team}(${r.teamId}) ${r.teamKo || '??'}\t${r.league}(${r.leagueId}) ${r.leagueKo || '??'}\t出場${r.apps}`);
console.log(`昨季いて今季のデータに無い ${gone.length}人：`);
for (const g of gone) console.log(`  ${g.id}\t${g.apiName}\t${g.nameKo || '??'}\t昨季 ${g.lastTeam}・${g.lastLeague}`);
