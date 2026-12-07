/* 비공개 테스트 테스터 모집 (안드로이드 웹 사용자만)
   - 안드로이드 휴대폰 브라우저로 들어오면: 테스터 참여(그룹 가입 → 테스트 참여 → 앱 설치)를 마쳐야 사용 가능
   - 아이폰·PC, 설치한 앱(TWA) 안, 관리자 기기에서는 안 뜸
   - (예전 TWA 앱 1.0.0 은 크롬과 저장공간을 같이 써서 브라우저에서도 안 떴음. 1.1.0 앱은 저장공간이 따로라 브라우저에서는 1~3번을 한 번 눌러야 사라짐)
   - 테스터 12명이 모이면 ON 을 false 로 바꾸면 끝 */
(() => {
  const ON = true;
  const PKG = 'kr.co.dsr1.app';
  const LINKS = {
    group: 'https://groups.google.com/g/dsr1-tester',
    optin: 'https://play.google.com/apps/testing/' + PKG,
    store: 'https://play.google.com/store/apps/details?id=' + PKG,
  };
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  // 설치한 앱(TWA)으로 열면 첫 화면의 referrer 가 android-app://패키지 → 기억해 둠
  if (document.referrer.indexOf('android-app://' + PKG) === 0) ls('dsrApp', '1');
  // 앱 1.1.0 부터는 앱 안 화면(WebView)으로 열림 → 앱이 넣어 주는 DSRApp·UA 표시로 확인 (앱 안에서는 절대 안 뜸)
  if (window.DSRApp || /DSR1App\//.test(navigator.userAgent)) { ls('dsrApp', '1'); return; }

  if (!ON) return;
  if (!/Android/i.test(navigator.userAgent)) return;   // 아이폰·PC 는 그대로 사용
  if (ls('dsrApp') || ls('dsrTester') || ls('bankAdminToken')) return;

  const STEPS = [
    ['group', '테스터 그룹 가입', '열린 화면에서 <b>[그룹 가입]</b>을 눌러 주세요'],
    ['optin', '테스트 참여 신청', '<b>[테스터 되기]</b>를 눌러 주세요'],
    ['store', '앱 설치', '플레이스토어에서 <b>[설치]</b>를 눌러 주세요'],
  ];
  const done = new Set((ls('dsrTesterSteps') || '').split(',').filter(Boolean));

  const css = `
#tgate{position:fixed;inset:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;background:#f4f6fa;color:#1b2333;font-family:inherit;overflow:auto}
#tgate::backdrop{background:#f4f6fa}
#tgate .tg-in{outline:none;max-width:440px;margin:0 auto;padding:28px 20px 32px}
#tgate h2{margin:0 0 10px;font-size:21px;font-weight:800;line-height:1.35;word-break:keep-all}
#tgate .tg-lead{margin:0 0 18px;font-size:14.5px;line-height:1.6;color:#4a5468;word-break:keep-all}
#tgate a.tg-step{display:grid;grid-template-columns:34px 1fr auto;gap:2px 12px;align-items:center;padding:14px 16px;margin-bottom:10px;background:#fff;border:1.5px solid #dfe4ee;border-radius:12px;color:inherit;text-decoration:none}
#tgate .tg-n{font-style:normal;grid-row:1/3;width:34px;height:34px;border-radius:50%;background:#2f6fde;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px}
#tgate .tg-step b.tg-t{font-size:16px;font-weight:800}
#tgate .tg-step span{grid-column:2;font-size:13px;color:#6b7488}
#tgate .tg-go{font-style:normal;grid-row:1/3;grid-column:3;font-size:13px;font-weight:700;color:#2f6fde}
#tgate :focus:not(:focus-visible){outline:none}
#tgate a.tg-step.ok{border-color:#2fa36b;background:#f1fbf5}
#tgate a.tg-step.ok .tg-n{background:#2fa36b}
#tgate a.tg-step.ok .tg-go{color:#2fa36b}
#tgate .tg-note{margin:14px 0 18px;padding:12px 14px;border-radius:10px;background:#fff6e0;font-size:13px;line-height:1.6;color:#6a5310;word-break:keep-all}
#tgate .tg-done{width:100%;padding:15px;border:0;border-radius:12px;background:#2f6fde;color:#fff;font:inherit;font-size:16px;font-weight:800;cursor:pointer}
#tgate .tg-done:disabled{background:#b9c3d6;cursor:default}
#tgate .tg-foot{margin:14px 0 0;text-align:center;font-size:12.5px;color:#8a92a3}`;

  function open() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    const d = document.createElement('dialog'); d.id = 'tgate';
    d.innerHTML = `<div class="tg-in" tabindex="-1" autofocus>
  <h2>안드로이드 앱 출시를 위해<br>잠깐만 도와주세요 🙏</h2>
  <p class="tg-lead">DSR계산기가 구글 플레이 정식 출시를 앞두고 있어요. 출시하려면 테스터가 필요해서, 안드로이드 사용자분들께 테스트 참여를 부탁드리고 있어요. 1분이면 끝나고, 참여 후에는 지금처럼 그대로 쓰시면 됩니다.</p>
  ${STEPS.map(([k, t, s], i) => `<a class="tg-step" data-k="${k}" href="${LINKS[k]}" target="_blank" rel="noopener"><i class="tg-n">${i + 1}</i><b class="tg-t">${t}</b><span>${s}</span><em class="tg-go">열기 ›</em></a>`).join('')}
  <div class="tg-note">· 1번에서 가입한 구글 계정과 휴대폰 플레이스토어 계정이 같아야 2·3번이 열려요.<br>· 설치한 앱은 <b>14일 동안 지우지 말아 주세요.</b><br>· 무료이고, 개인정보는 받지 않아요.</div>
  <button type="button" class="tg-done" disabled>1~3번을 모두 눌러 주세요</button>
  <p class="tg-foot">아이폰은 참여 없이 그대로 쓸 수 있어요</p>
</div>`;
    document.body.appendChild(d);
    const btn = d.querySelector('.tg-done');
    const paint = () => {
      d.querySelectorAll('.tg-step').forEach(a => {
        const ok = done.has(a.dataset.k);
        a.classList.toggle('ok', ok);
        a.querySelector('.tg-go').textContent = ok ? '✓ 완료' : '열기 ›';
      });
      const all = STEPS.every(([k]) => done.has(k));
      btn.disabled = !all;
      btn.textContent = all ? '참여 완료! 계산기 쓰러 가기' : '1~3번을 모두 눌러 주세요';
    };
    d.addEventListener('click', e => {
      const a = e.target.closest('.tg-step'); if (!a) return;
      done.add(a.dataset.k); ls('dsrTesterSteps', [...done].join(','));
      if (window.gtag) gtag('event', 'tester_step', { step: a.dataset.k });
      setTimeout(paint, 300);
    });
    let finished = false;
    btn.addEventListener('click', () => {
      finished = true; ls('dsrTester', '1');
      if (window.gtag) gtag('event', 'tester_done');
      d.close(); d.remove();
    });
    // 뒤로/ESC 로 닫히지 않게: 막고, 그래도 닫히면 다시 띄움
    d.addEventListener('cancel', e => e.preventDefault());
    d.addEventListener('close', () => { if (!finished) setTimeout(() => d.isConnected && !d.open && d.showModal(), 0); });
    paint();
    if (window.gtag) gtag('event', 'tester_gate_show');
    // 다른 창(공지 등)이 먼저 떠 있으면 닫고 이 안내를 띄움
    document.querySelectorAll('dialog[open]').forEach(x => { if (x !== d) x.close(); });
    d.showModal();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open();
})();
