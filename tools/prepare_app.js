// prepare_app.js：アプリに入れる物（app/）をそろえる（npx cap copy / sync の前に自動で動く。package.json）。2026-12-19
// app/ に手で置いているのは枠ページ（index.html・page.html）だけ。色と形・☰ のメニューは Web と同じ物を使うので、
// public/ の theme.js・style.css・match_fit.js を写す（写した物は git 管理外）。
// 枠ページが本番からページを取ってくる前の一瞬と、電波の無いときの知らせに使う。取ってきたページは本番の物を使う。
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
for (const f of ['theme.js', 'style.css', 'match_fit.js']) {
    fs.copyFileSync(path.join(ROOT, 'public', f), path.join(ROOT, 'app', f));
}
console.log('[prepare_app] public の theme.js・style.css・match_fit.js を app/ に写しました');
