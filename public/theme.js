// theme.js（韓国版）：画面の色（ライト・ダーク）・文字の大きさを決め、☰ のメニュー（サイトの目次）を作る（2026-12-18〜）
// 日本版（Shioya_football2/public/theme.js）を写して、文字を韓国語に、目次を韓国版のページにしたもの。直すときは両方を見る。
// どのページも <head> の中で、common.css より前にふつうの <script>（defer なし）で読み込む。
// 描く前に決めるので、ちらつかない。
//   ・shioya_mode  … 'auto'（端末に合わせる。初めの値）/ 'light' / 'dark'
//   ・shioya_theme … ショップの着せ替え（'theme-default' / 'theme-grass' / 'theme-midnight'）。
//                    いつもの色以外を着ている間は、着せ替えの色が優先
//   ・shioya_text  … 文字の大きさ 'm'（標準。初めの値）/ 'l'（大）/ 'xl'（特大）。html の文字の大きさを 100% / 115% / 130% に
//                    （2026-12-17 塩谷さん「文字を大きく見たい人のために、大きさを切り替えるボタンを」）
// 切り替えは ☰ のメニューの中。☰ の無いページ（マイページ・選手別ページなど）には、上のバーに ☰ を足し、メニューも作る。
// ☰ のメニューは「サイトの目次」も兼ねる（SITE_INDEX。2026-12-17 塩谷さんと決めた。導線の地図は docs/navigation-map.md）。
(function () {
    var root = document.documentElement;
    var KEY_MODE = 'shioya_mode';
    var KEY_THEME = 'shioya_theme';
    var KEY_TEXT = 'shioya_text';
    var THEME_NAMES = { 'theme-grass': 'スタジアム・グリーン', 'theme-midnight': 'ミッドナイト' };
    // ブラウザの上の帯（theme-color）に使う色。上のバーの帯（common.css の --band-bg）と同じ
    var BAR = { light: '#290F0E', dark: '#202020', 'theme-grass': '#576637', 'theme-midnight': '#573866' };
    var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    // サイトの目次（☰ のメニュー）。アドレスは「/」から書く（Web もアプリも public が一番上なので、どの深さのページからでも同じ）
    var SITE_INDEX = [
        ['경기', [['/', '오늘의 경기'], ['/standings/', '순위표']]],
        ['선수', [['/player/', '선수 목록'], ['/ranking/', '주간 활약 순위'], ['/ranking/month/', '월간 순위'], ['/ranking/season/', '시즌 순위']]],
        ['기타', [['/about/', '이 사이트에 대하여'], ['/privacy/', '개인정보처리방침'], ['/terms/', '이용약관']]]
    ];
    function samePage(a, b) {
        var norm = function (p) { return p.replace(/_web\.html$/, '.html').replace(/\/index\.html$/, '/'); };
        return norm(a) === norm(b);
    }

    function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function write(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 保存できない環境では、その場だけ */ } }

    function getMode() {
        var m = read(KEY_MODE);
        return (m === 'light' || m === 'dark') ? m : 'auto';
    }
    function getTheme() {
        var t = read(KEY_THEME);
        return THEME_NAMES[t] ? t : 'theme-default';
    }
    function getText() {
        var t = read(KEY_TEXT);
        return (t === 'l' || t === 'xl') ? t : 'm';
    }

    function apply() {
        var mode = getMode();
        var dark = mode === 'dark' || (mode === 'auto' && mq && mq.matches);
        root.setAttribute('data-mode', dark ? 'dark' : 'light');
        var theme = getTheme();
        if (theme !== 'theme-default') root.setAttribute('data-theme', theme);
        else root.removeAttribute('data-theme');
        var text = getText();
        if (text !== 'm') root.setAttribute('data-text', text); else root.removeAttribute('data-text');

        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', BAR[theme] || (dark ? BAR.dark : BAR.light));
        refreshSwitch();
        // 文字の大きさが変わったら、長いチーム名の大きさを測り直す（match_card.js）
        if (window.fitMatchNames && document.body) window.fitMatchNames(document);
    }

    // ☰ のメニューの中の「画面の色」「文字の大きさ」の、選んでいる物に印
    function refreshSwitch() {
        var mode = getMode(), text = getText(), theme = getTheme();
        var btns = document.querySelectorAll('#modeSwitch button[data-mode]');
        for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-mode') === mode);
        var tbtns = document.querySelectorAll('#textSwitch button[data-text]');
        for (var j = 0; j < tbtns.length; j++) tbtns[j].classList.toggle('on', tbtns[j].getAttribute('data-text') === text);
        var note = document.querySelector('#modeSwitch .mode-switch-note');
        if (note) {
            note.textContent = THEME_NAMES[theme] ? '' : '';
            note.style.display = THEME_NAMES[theme] ? 'block' : 'none';
        }
    }

    // ☰ の無いページに、上のバーの ☰ とメニューを足す
    function ensureMenu() {
        if (!document.getElementById('navModal')) {
            var ov = document.createElement('div');
            ov.id = 'navModal';
            ov.className = 'modal-overlay';
            ov.innerHTML = '<div class="modal-content">'
                + '<button class="modal-close-btn" type="button" aria-label="닫기">×</button>'
                + '<div style="font-size: 1.1rem; margin: 0.6em 0 14px;">메뉴</div>'
                + '<a href="https://shioya-soft.com/" target="_blank" rel="noopener noreferrer" class="modal-link">Shioya Soft</a>'
                + '</div>';
            ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.modal-close-btn')) ov.style.display = 'none'; });
            document.body.appendChild(ov);
        }
        if (!window.openNavModal) window.openNavModal = function () { document.getElementById('navModal').style.display = 'flex'; };
        if (!window.closeNavModal) window.closeNavModal = function () { document.getElementById('navModal').style.display = 'none'; };

        var bar = document.querySelector('.top-bar');
        if (bar && !bar.querySelector('.menu-icon-btn:not(.back-btn)')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'menu-icon-btn' + (bar.querySelector('.back-btn') ? ' menu-right' : '');
            btn.setAttribute('aria-label', '메뉴');
            btn.textContent = '☰';
            btn.addEventListener('click', function () { window.openNavModal(); });
            bar.insertBefore(btn, bar.firstChild);
        }
    }

    function addSwitches() {
        var modal = document.querySelector('#navModal .modal-content');
        if (!modal || document.getElementById('modeSwitch')) return;
        var firstLink = modal.querySelector('.modal-link');
        var put = function (el) { if (firstLink) modal.insertBefore(el, firstLink); else modal.appendChild(el); };

        // サイトの目次（今いるページは塗る）
        var idx = document.createElement('nav');
        idx.id = 'siteIndex';
        idx.className = 'site-index';
        idx.setAttribute('aria-label', '사이트 목차');
        var here = location.pathname;
        idx.innerHTML = SITE_INDEX.map(function (g) {
            return '<div class="si-group">' + g[0] + '</div><div class="si-grid">'
                + g[1].map(function (l) { return '<a href="' + l[0] + '"' + (samePage(l[0], here) ? ' class="is-here" aria-current="page"' : '') + '>' + l[1] + '</a>'; }).join('')
                + '</div>';
        }).join('');
        put(idx);

        var box = document.createElement('div');
        box.id = 'modeSwitch';
        box.className = 'mode-switch';
        box.innerHTML = '<div class="mode-switch-title">화면 색상</div>'
            + '<div class="mode-switch-row">'
            + '<button type="button" data-mode="auto">기기 설정</button>'
            + '<button type="button" data-mode="light">라이트</button>'
            + '<button type="button" data-mode="dark">다크</button>'
            + '</div><div class="mode-switch-note"></div>';
        box.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-mode]');
            if (!b) return;
            write(KEY_MODE, b.getAttribute('data-mode'));
            apply();
        });
        put(box);

        var tbox = document.createElement('div');
        tbox.id = 'textSwitch';
        tbox.className = 'mode-switch';
        tbox.innerHTML = '<div class="mode-switch-title">글자 크기</div>'
            + '<div class="mode-switch-row text-size-row">'
            + '<button type="button" data-text="m">보통</button>'
            + '<button type="button" data-text="l">크게</button>'
            + '<button type="button" data-text="xl">아주 크게</button>'
            + '</div>';
        tbox.addEventListener('click', function (e) {
            var b = e.target.closest('button[data-text]');
            if (!b) return;
            write(KEY_TEXT, b.getAttribute('data-text'));
            apply();
        });
        put(tbox);
        refreshSwitch();
    }

    // 下のメニューで、今いるページに印を付ける
    function markCurrentMenu() {
        var here = location.pathname.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
        var links = document.querySelectorAll('.bottom-menu a.menu-btn');
        for (var i = 0; i < links.length; i++) {
            var p = links[i].pathname.replace(/\/$/, '/index.html').replace(/_web\.html$/, '.html');
            if (p === here) links[i].classList.add('is-current');
        }
    }

    window.ShioyaTheme = {
        getMode: getMode,
        setMode: function (m) { write(KEY_MODE, m); apply(); },
        getText: getText,
        setText: function (t) { write(KEY_TEXT, t); apply(); },
        // ショップで着せ替えを選んだとき・ログインで保存された着せ替えを読んだとき
        setTheme: function (id) { write(KEY_THEME, id || 'theme-default'); apply(); },
        apply: apply
    };

    apply();
    if (mq) {
        if (mq.addEventListener) mq.addEventListener('change', apply);
        else if (mq.addListener) mq.addListener(apply);
    }
    // ほかのタブで切り替えたとき
    window.addEventListener('storage', function (e) { if (e.key === KEY_MODE || e.key === KEY_THEME || e.key === KEY_TEXT) apply(); });

    var ready = function () { ensureMenu(); addSwitches(); markCurrentMenu(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
})();
