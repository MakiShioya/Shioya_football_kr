import type { CapacitorConfig } from '@capacitor/cli';

// 韓国版のアプリ（2026-12-19 塩谷さんと決めた）。アプリに入れるのは app/ の枠ページだけで、
// どのページも開くたびに本番（kr.shioya-soft.com）から取ってくる（app/page.html・public/theme.js の appUrl）。
const config: CapacitorConfig = {
  appId: 'com.shioyasoft.football.kr',
  appName: '해외파 일정',
  webDir: 'app'
};

export default config;
