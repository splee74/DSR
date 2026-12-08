/* 비공개 테스트 테스터 모집 (안드로이드 웹 사용자만)
   - 안드로이드 휴대폰 브라우저로 들어오면: tester.html 로 보냄 → 테스터 참여(그룹 가입 → 테스터 되기 → 앱 다운받기)를 마쳐야 사용 가능
   - 아이폰·PC, 설치한 앱(TWA) 안, 관리자 기기에서는 안 뜸
   - (예전 TWA 앱 1.0.0 은 크롬과 저장공간을 같이 써서 브라우저에서도 안 떴음. 1.1.0 앱은 저장공간이 따로라 브라우저에서는 1~3번을 한 번 눌러야 사라짐)
   - 테스터 12명이 모이면 ON 을 false 로 바꾸면 끝 */
(() => {
  const ON = true;
  const PKG = 'kr.co.dsr1.app';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  // 설치한 앱(TWA)으로 열면 첫 화면의 referrer 가 android-app://패키지 → 기억해 둠
  if (document.referrer.indexOf('android-app://' + PKG) === 0) ls('dsrApp', '1');
  // 앱 1.1.0 부터는 앱 안 화면(WebView)으로 열림 → 앱이 넣어 주는 DSRApp·UA 표시로 확인 (앱 안에서는 절대 안 뜸)
  if (window.DSRApp || /DSR1App\//.test(navigator.userAgent)) { ls('dsrApp', '1'); return; }

  if (!ON) return;
  if (!/Android/i.test(navigator.userAgent)) return;   // 아이폰·PC 는 그대로 사용
  if (ls('dsrApp') || ls('dsrTester') || ls('bankAdminToken')) return;

  // 안내는 별도 페이지(tester.html)로 이동. 마치면 보던 화면으로 돌아옴 (replace: 뒤로 눌러도 다시 안 걸림)
  const page = new URL('tester.html', document.currentScript ? document.currentScript.src : location.href);
  page.searchParams.set('back', location.href);
  location.replace(page.href);
})();
