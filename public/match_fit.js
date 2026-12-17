// match_fit.js（韓国版）：対戦カードの長いチーム名を、入る大きさまで小さくする（2026-12-18〜）
// 日本版（Shioya_football2/public/match_card.js）の fitMatchNames を写したもの。カードの HTML は build_site.js の matchCard が作る。
(function (root) {
    // 長いチーム名：入る大きさまで字を小さくし、10px より小さくなるなら2行にする（2行でも入らなければ 10px まで小さく）
    function fitMatchNames(scope) {
        if (typeof document === 'undefined') return;
        var els = (scope || document).querySelectorAll('.match-card .m-name');
        for (var i = 0; i < els.length; i++) {
            var e = els[i];
            e.classList.remove('two-line');
            e.style.fontSize = '';
            if (!e.clientWidth) continue; // 見えていない
            var base = parseFloat(getComputedStyle(e).fontSize), size = base;
            // 2行にする境目：標準の字（14px）では 10px（塩谷さんの決めた値）。文字を大きくしている人には、その大きさの 72% で
            // （大きく見たい人のチーム名が小さくなりすぎないように）
            var min = Math.max(10, base * 0.72);
            while (e.scrollWidth > e.clientWidth + 0.5 && size > min) { size -= 0.5; e.style.fontSize = size + 'px'; }
            if (e.scrollWidth > e.clientWidth + 0.5) {
                e.classList.add('two-line');
                size = base; e.style.fontSize = '';
                while ((e.scrollWidth > e.clientWidth + 0.5 || e.scrollHeight > e.clientHeight + 0.5) && size > min) { size -= 0.5; e.style.fontSize = size + 'px'; }
            }
        }
    }

    root.fitMatchNames = fitMatchNames;

    // ブラウザでは、最初から入っている試合（Web版・日別アーカイブ）にも当てる。字が読み込まれた後・画面の幅が変わった後にも
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
        var run = function () { fitMatchNames(document); };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
        var timer = null;
        window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(run, 150); });
    }
})(window);
