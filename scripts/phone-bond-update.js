// DSR 금융채 금리 예비 수집 — 안드로이드 "HTTP Shortcuts" 앱의 스크립트 바로가기용
//
// KOFIA(금융투자협회)가 해외 서버(GitHub)를 막아, 국내 IP 인 휴대폰에서 직접 조회해 base-rates.json 에 저장.
// 평소엔 PC 작업 스케줄러(pc-bond-update.mjs)가 하고, PC가 꺼져 있을 때 이 버튼을 누름.
// 받는 법: 은행금리비교 화면 → [관리자] → [휴대폰 예비 버튼 스크립트 복사] (토큰이 채워진 채로 복사됨)
// 계산 방식은 fetch-base-rates.mjs 의 bonds() 와 같음 (빠진 평일 최대 14일 채움, 이력 200일 보관).
const TOKEN = '__TOKEN__';
const REPO = 'splee74/DSR', PATH = 'base-rates.json', KEEP_DAYS = 200;

/* ── 날짜 ── */
const pad = n => (n < 10 ? '0' : '') + n;
const kstNow = () => new Date(Date.now() + 9 * 3600 * 1000);
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());

/* ── UTF-8 ⇄ base64 (앱 내장 함수의 글자 처리 방식이 문서에 없어 직접 구현) ── */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8Bytes(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | c >> 6, 0x80 | c & 63);
    else if (c < 0x10000) out.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63);
    else out.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63);
  }
  return out;
}
function utf8String(b) {
  let s = '';
  for (let i = 0; i < b.length;) {
    const x = b[i++]; let c;
    if (x < 0x80) c = x;
    else if (x < 0xe0) c = (x & 31) << 6 | b[i++] & 63;
    else if (x < 0xf0) c = (x & 15) << 12 | (b[i++] & 63) << 6 | b[i++] & 63;
    else c = (x & 7) << 18 | (b[i++] & 63) << 12 | (b[i++] & 63) << 6 | b[i++] & 63;
    if (c >= 0x10000) { c -= 0x10000; s += String.fromCharCode(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); }
    else s += String.fromCharCode(c);
  }
  return s;
}
function toB64(str) {
  const b = utf8Bytes(str); let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = b[i] << 16 | (b[i + 1] || 0) << 8 | (b[i + 2] || 0);
    s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < b.length ? B64[n >> 6 & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '=');
  }
  return s;
}
function fromB64(s) {
  s = s.replace(/[^A-Za-z0-9+/]/g, ''); const b = [];
  for (let i = 0; i < s.length; i += 4) {
    const n = B64.indexOf(s[i]) << 18 | B64.indexOf(s[i + 1]) << 12 | (B64.indexOf(s[i + 2]) & 63) << 6 | B64.indexOf(s[i + 3]) & 63;
    b.push(n >> 16 & 255);
    if (i + 2 < s.length) b.push(n >> 8 & 255);
    if (i + 3 < s.length) b.push(n & 255);
  }
  return utf8String(b);
}

/* ── 접속 ── */
function req(url, opt) {
  const r = sendHttpRequest(url, Object.assign({ charset: 'UTF-8' }, opt || {}));
  if (r.status === 'networkError' || !r.response) throw new Error(url.split('/')[2] + ' 접속 실패 — 인터넷 연결을 확인하세요. ' + (r.networkError || ''));
  return { code: r.response.statusCode, body: r.response.body };
}
const GH = { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'dsr1-bond-phone' };
const API = 'https://api.github.com/repos/' + REPO + '/contents/' + PATH;

function bondDay(day) {   // 특정 날짜의 금융채 I(은행채) 무보증 AAA 시가평가 — 휴일이면 null
  const body = '<?xml version="1.0" encoding="utf-8"?><message><proframeHeader><pfmAppName>BIS-KOFIABOND</pfmAppName><pfmSvcName>BISBndSrtPrcSrchSO</pfmSvcName><pfmFnName>selectDay</pfmFnName></proframeHeader><systemHeader></systemHeader><BISBndSrtPrcDayDTO><standardDt>' + day.replace(/-/g, '') + '</standardDt><reportCompCd>A20000</reportCompCd><applyGbCd>C02</applyGbCd><val1>A10002</val1><val2>A10003</val2><val3>A10004</val3><val4>A10005</val4><val5>A10006</val5></BISBndSrtPrcDayDTO></message>';
  const r = req('https://www.kofiabond.or.kr/proframeWeb/XMLSERVICES/', {
    method: 'POST', body: body, headers: { 'Content-Type': 'application/xml; charset=UTF-8', Referer: 'https://www.kofiabond.or.kr/',
      'User-Agent': 'Mozilla/5.0 (Linux; Android) DSR calculator; dsr1.co.kr' }   // User-Agent 가 없으면 KOFIA가 빈 응답을 줌
  });
  if (r.code !== 200) throw new Error('금융투자협회 응답 오류 (' + r.code + ')');
  const g = (row, tag) => ((row.match(new RegExp('<' + tag + '>([^<]*)</' + tag + '>')) || [])[1] || '').trim();
  // 휴일은 "<dbio_total_count_>0" 으로 옴. 빈 응답을 휴일로 착각하면 그날이 영영 비므로 오류로 처리
  if (/<dbio_total_count_>\s*0\s*</.test(r.body)) return null;
  const row = r.body.split('<BISBndSrtPrcDayDTO>').slice(1).find(x => g(x, 'largeCategoryMrk').indexOf('금융채 I') === 0 && g(x, 'typeNmMrk') === '무보증' && g(x, 'creditRnkMrk') === 'AAA');
  if (!row) throw new Error(day + ' 금융투자협회 응답에 금융채 자료가 없습니다 (' + r.body.length + '자). 잠시 뒤 다시 눌러 주세요.');
  const at = k => { const x = parseFloat(g(row, k)); return x > 0.3 && x < 15 ? x : undefined; };
  const v = { bond3: at('val1'), bond6: at('val2'), bond12: at('val4'), bond24: at('val6'), bond5: at('val10') };
  if (v.bond5 === undefined) throw new Error(day + ' 금융채 5년 값 이상');
  return v;
}

function run() {
  if (TOKEN.indexOf('__') === 0) throw new Error('토큰이 없습니다. 관리자 화면에서 스크립트를 다시 복사하세요.');
  const g = req(API + '?ref=main', { headers: GH });
  if (g.code === 401 || g.code === 403) throw new Error('GitHub 토큰이 만료되었거나 권한이 없습니다. 관리자 화면에서 다시 등록 후 스크립트를 다시 복사하세요.');
  if (g.code !== 200) throw new Error('GitHub 읽기 실패 (' + g.code + ')');
  const meta = JSON.parse(g.body), prev = JSON.parse(fromB64(meta.content));

  const today = ymd(kstNow());
  const h5 = (prev.history || {}).bond5 || [];
  const last = [prev.bond5 && prev.bond5.date, h5.length && h5[h5.length - 1].date].filter(Boolean).sort().pop();
  const start = new Date(Math.max(Date.parse(last || today) + 86400000, Date.parse(today) - 13 * 86400000));
  const days = [];
  for (const d = start; ymd(d) <= today; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6 !== 0) days.push(ymd(d));
  if (!days.length) return { msg: '이미 최신입니다.<br>마지막 금융채: <b>' + last + '</b>' };

  const next = Object.assign({}, prev), history = Object.assign({}, prev.history || {});
  const hist = { bond24: (history.bond24 || []).slice(), bond5: (history.bond5 || []).slice() };
  const got = [], none = [];
  days.forEach(dd => {
    const v = bondDay(dd);
    if (!v) { none.push(dd); return; }
    got.push(dd + '  5년 ' + v.bond5 + '%');
    if (!prev.bond5 || prev.bond5.date <= dd) for (const k in v) if (v[k] !== undefined) next[k] = { rate: v[k], date: dd };
    ['bond24', 'bond5'].forEach(k => { if (v[k] !== undefined && !hist[k].some(p => p.date === dd)) hist[k].push({ date: dd, rate: v[k] }); });
  });
  if (!got.length) return { msg: '새로 공시된 금융채 금리가 없습니다.<br>(' + none.join(', ') + ' — 오늘 값은 보통 저녁에 나옵니다)' };

  Object.assign(history, hist);
  const cut = ymd(new Date(kstNow().getTime() - KEEP_DAYS * 86400000));
  for (const k in history) history[k] = history[k].filter(p => p.date >= cut || k.indexOf('cofix') === 0).sort((a, b) => a.date.localeCompare(b.date));
  next.history = history;
  next.updated = kstNow().toISOString().replace('Z', '+09:00');
  delete next.errors;

  const p = req(API, {
    method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, GH),
    body: JSON.stringify({ message: '기준금리 업데이트 (휴대폰 수집) — 금융채 ' + next.bond5.date, content: toB64(JSON.stringify(next, null, 1) + '\n'), sha: meta.sha, branch: 'main' })
  });
  if (p.code === 409 || p.code === 422) throw new Error('그사이 다른 곳에서 금리가 저장되었습니다. 버튼을 한 번 더 눌러 주세요.');
  if (p.code !== 200 && p.code !== 201) throw new Error('GitHub 저장 실패 (' + p.code + ')');
  return { msg: '저장했습니다. 사이트에는 1~2분 뒤 반영됩니다.<br><br>' + got.join('<br>') + (none.length ? '<br><br>자료 없음(공휴일 등): ' + none.join(', ') : '') };
}

try { showDialog(run().msg, '금융채 금리 수집'); }
catch (e) { showDialog('⚠ ' + e.message, '금융채 금리 수집 실패'); }
