// ga.js：アクセス解析（Google アナリティクス 4）。build_site.js が site_config.js の GA_ID から作る（手で直さない）
(function () {
    var GA_ID = "G-JBS2N7V70G";
    if (!GA_ID || location.hostname !== "kr.shioya-soft.com") return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
})();
