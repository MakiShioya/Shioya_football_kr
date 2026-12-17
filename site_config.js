// site_config.js
// 韓国版の設定。
// 名前（2026-12-17 塩谷さん）：主な名前は「해외파 일정」（海外組の日程）、サブタイトルのブランド名は「소금풋볼」（塩＋フットボール。「しおや」の塩から。
// 「しおや」をそのまま訳すと日本のサービスに見えるため使わない）。소금풋볼は「いいかもしれない」の段階＝仮決定。
module.exports = {
    SITE: 'https://kr.shioya-soft.com',
    SITE_NAME: '해외파 일정',
    BRAND: '소금풋볼',
    FULL_NAME: '해외파 일정 · 소금풋볼',
    TAGLINE: '해외파 한국 축구 선수 경기 일정·기록',
    // NAVER Search Advisor の所有確認（<meta name="naver-site-verification" content="…"> の content。秘密情報ではない）。空なら出さない
    // Google アナリティクス 4 の測定 ID（G- で始まる。秘密情報ではない）。空なら計測しない。kr.shioya-soft.com でだけ動く（2026-12-17〜）
    GA_ID: 'G-JBS2N7V70G', // GA4 のプロパティ「しおやフットボール 韓国版」（2026-12-17 塩谷さんが作成）
    NAVER_SITE_VERIFICATION: '01a4eeb641a1be0473f8ce7afa597ae8c9029823',
};
