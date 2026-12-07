/* 안드로이드 앱(WebView) 안에서만 동작: 공유·저장을 앱 기능으로 연결
   - 앱은 window.DSRApp 을 넣어 줌 (dsr-android/MainActivity.java 의 Bridge)
   - 앱 안 WebView 에는 navigator.share(파일 공유)가 없고, blob 파일 다운로드도 안 됨
     → 아래에서 같은 이름으로 채워 두면 기존 페이지 코드(공유·저장 버튼)가 그대로 동작
   - 브라우저(크롬·사파리·PC)에서는 아무 일도 하지 않음 */
(() => {
  const A = window.DSRApp;
  if (!A) return;
  document.documentElement.classList.add('in-app');

  const b64 = blob => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  const err = (name, msg) => { const e = new Error(msg); e.name = name; return e; };

  // 파일 공유: 파일이 있으면 파일, 없으면 글·주소
  navigator.canShare = data => !!data && (!data.files || [...data.files].every(f => f instanceof Blob));
  navigator.share = async (data = {}) => {
    const files = data.files ? [...data.files] : [];
    if (files.length) {
      const list = await Promise.all(files.map(async (f, i) => ({ b64: await b64(f), name: f.name || `file${i + 1}`, mime: f.type || 'application/octet-stream' })));
      const ok = list.length === 1 ? A.shareFile(list[0].b64, list[0].name, list[0].mime) : A.shareFiles(JSON.stringify(list));
      if (!ok) throw err('NotAllowedError', '공유 실패');
      return;
    }
    if (!A.shareText(data.text || '', data.url || '', data.title || '')) throw err('NotAllowedError', '공유 실패');
  };

  // 파일 저장: <a download> (blob·같은 사이트 파일) → 앱이 다운로드 폴더에 저장
  async function save(a) {
    try {
      const res = await fetch(a.href);
      const blob = await res.blob();
      const name = a.getAttribute('download') || decodeURIComponent(new URL(a.href, location.href).pathname.split('/').pop() || 'file');
      A.saveFile(await b64(blob), name, blob.type || 'application/octet-stream');
    } catch (e) { alert('저장하지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
  }
  const isSavable = a => a && a.hasAttribute('download') && a.href &&
    (/^(blob|data):/.test(a.href) || new URL(a.href, location.href).origin === location.origin);
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { isSavable(this) ? save(this) : click.call(this); };
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[download]');
    if (isSavable(a)) { e.preventDefault(); save(a); }
  }, true);
})();
