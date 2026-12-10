// 웹 화면 자동 테스트 · 이 PC 에 깔린 크롬을 씀 (브라우저 따로 내려받지 않음)
// 사이트 폴더(한 단계 위)를 http://127.0.0.1:8765 로 띄워 시험 · 운영 사이트에는 접속하지 않음
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8765', channel: 'chrome', headless: true, serviceWorkers: 'block' },
  webServer: { command: 'python -m http.server 8765 --bind 127.0.0.1 --directory ..', url: 'http://127.0.0.1:8765/index.html', reuseExistingServer: true, timeout: 20_000, stdout: 'ignore', stderr: 'ignore' },
  projects: [
    { name: '휴대폰', use: { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: 'PC', use: { viewport: { width: 1280, height: 900 } } }
  ]
});
