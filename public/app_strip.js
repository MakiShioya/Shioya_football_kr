// app_strip.js（韓国版）：下のメニューの下に、iPhone アプリへの案内を1行だけ出す（2026-12-23〜）
// 日本版の engage.js の appStrip を写したもの。今日の予定より上には何も足さない（画面の一番下だけ）。
// 出すのは Web を iPhone で見ている人だけ。アプリの中・Android・パソコン・iPad では出さない（アプリは iPhone 用）。
// 手元で見た目を確かめるときは、住所に ?appstrip=1 を付ける。広告をこの場所に出すようになったら外す。
(function () {
    var APP_STORE_URL = 'https://apps.apple.com/kr/app/id6849218643';
    var force = /[?&]appstrip=1/.test(location.search);
    function show() {
        var root = document.documentElement;
        if (root.hasAttribute('data-app') || document.getElementById('app-strip') || !document.querySelector('.bottom-menu')) return;
        if (!force && !/iPhone|iPod/.test(navigator.userAgent || '')) return;
        var a = document.createElement('a');
        a.id = 'app-strip';
        a.href = APP_STORE_URL;
        a.rel = 'noopener';
        a.setAttribute('aria-label', '해외파 일정 iPhone 앱을 App Store에서 보기');
        // バッジは Apple の公式の画像（韓国語・黒）。形・色は変えない。高さは決まりの下限の 40px
        a.innerHTML = '<img class="as-icon" src="/apple-touch-icon.png" alt="" width="36" height="36">'
            + '<span class="as-text"><b>해외파 일정</b><span>iPhone 앱 (무료)</span></span>'
            + '<img class="as-badge" src="/app-store-badge-ko.svg" alt="App Store에서 다운로드" height="40">';
        // 押された数を数える（ga.js が動いている本番だけ。日本版と同じ名前）
        a.addEventListener('click', function () { if (window.gtag) window.gtag('event', 'app_link_click', { place: 'strip' }); });
        root.classList.add('has-app-strip');
        document.body.appendChild(a);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
