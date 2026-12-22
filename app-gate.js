/* 안드로이드 휴대폰 브라우저 → 앱으로만 사용 (2026-12-22 플레이스토어 정식 출시)
   - 안드로이드 브라우저로 들어오면 화면을 가리고 [Play 스토어에서 설치] · [앱으로 열기] 안내
   - 아이폰·아이패드·PC, 설치한 앱 안(DSRApp·UA 표시), 관리자 기기(bankAdminToken)는 그대로 사용
   - privacy.html 등 이 파일을 넣지 않은 페이지는 누구나 볼 수 있음 */
(() => {
  // 스토어에 정식 공개(프로덕션 출시)되면 true 로 바꿈 — 그 전에는 차단 화면·시작 화면 설치 버튼 모두 안 보임
  const ON = false;
  window.DSRStoreLive = ON;
  if (!ON) return;
  const PKG = 'kr.co.dsr1.app';
  const STORE = 'https://play.google.com/store/apps/details?id=' + PKG;
  const ua = navigator.userAgent;
  if (window.DSRApp || /DSR1App\//.test(ua)) return;   // 앱 안
  if (!/Android/i.test(ua)) return;                      // 아이폰·PC
  try { if (localStorage.getItem('bankAdminToken')) return; } catch (e) {}

  const base = document.currentScript ? document.currentScript.src : location.href;
  const icon = new URL('icon-192.png', base).href;
  // 설치돼 있으면 앱이 열리고, 없으면 스토어로 (앱이 dsr1.co.kr 주소를 받음)
  const open = 'intent://' + location.host + location.pathname + location.search +
    '#Intent;scheme=https;package=' + PKG + ';S.browser_fallback_url=' + encodeURIComponent(STORE) + ';end';

  const root = document.documentElement;
  root.classList.add('dsr-gate');
  const st = document.createElement('style');
  st.textContent = 'html.dsr-gate body>:not(#dsrGate){display:none!important}html.dsr-gate,html.dsr-gate body{overflow:hidden!important}' +
    '#dsrGate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;background:#e9fbef;' +
    'font-family:Pretendard,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;color:#1d2b22;text-align:center}' +
    '#dsrGate .g-box{width:100%;max-width:360px;background:#fff;border-radius:22px;padding:30px 22px 24px;box-shadow:0 10px 30px #0b5d2e26}' +
    '#dsrGate img{width:84px;height:84px;border-radius:20px;box-shadow:0 4px 14px #0002}' +
    '#dsrGate h1{margin:16px 0 8px;font-size:21px;font-weight:800;word-break:keep-all}' +
    '#dsrGate p{margin:0 0 22px;font-size:15.5px;line-height:1.6;color:#4a5a50;word-break:keep-all}' +
    '#dsrGate a{display:flex;align-items:center;justify-content:center;gap:8px;min-height:54px;border-radius:14px;font-size:17px;font-weight:800;text-decoration:none}' +
    '#dsrGate .g-store{background:#03c75a;color:#fff;box-shadow:0 4px 14px #03c75a55}' +
    '#dsrGate .g-open{margin-top:10px;background:#fff;color:#00873c;border:2px solid #03c75a}' +
    '#dsrGate .g-url{margin-top:18px;font-size:13px;color:#7a8a80}';
  (document.head || root).appendChild(st);

  const put = () => {
    if (document.getElementById('dsrGate')) return;
    const g = document.createElement('div');
    g.id = 'dsrGate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', '앱 설치 안내');
    g.innerHTML = '<div class="g-box"><img src="' + icon + '" alt="" width="84" height="84">' +
      '<h1>DSR계산기는<br>앱으로 이용해 주세요</h1>' +
      '<p>안드로이드 휴대폰에서는 앱으로만 사용할 수 있어요.<br>Play 스토어에서 무료로 설치하세요.</p>' +
      '<a class="g-store" href="' + STORE + '">▶ Play 스토어에서 설치</a>' +
      '<a class="g-open" href="' + open + '">이미 설치했어요 · 앱으로 열기</a>' +
      '<div class="g-url">dsr1.co.kr</div></div>';
    document.body.appendChild(g);
    g.addEventListener('click', e => {
      const a = e.target.closest('a'); if (!a || !window.gtag) return;
      gtag('event', a.classList.contains('g-store') ? 'gate_store' : 'gate_open_app');
    });
  };
  if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
})();
