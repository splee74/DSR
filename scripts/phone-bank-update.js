// DSR 은행 대출금리 수집 — 안드로이드 "HTTP Shortcuts" 앱의 스크립트 바로가기용 (누를 때만 실행)
//
// findsr.kr 금리표(주담대·전세)에서 6대 은행 금리를 읽어 rates.json 에 저장. 국내 IP 인 휴대폰에서 직접 조회.
// 받는 법: 은행금리비교 화면 → [관리자] → [은행 대출금리 버튼 스크립트 복사] (토큰이 채워진 채로 복사됨)
// 규칙은 fetch-bank-rates.mjs 와 같음:
//  · 주담대 "매매" 줄: 변동 = 3개월/6개월/1년, 주기 = 5년 주기, 혼합 = 5년 혼합
//  · 전세: 주택보증(hf)·안심전세(hug)·서울보증(sgi), 변동 = 3개월/6개월/1년, 고정 = 2년
//  · 변동은 그 은행의 변동 주기(term) 칸 우선, 비었으면 값 있는 첫 칸 · 소수 셋째 자리는 버림
//  · 바꾸는 것은 금리와 기준일만 (수수료·기준금리 종류·주기·취급중단·추가 은행은 그대로)
//  · 아직 오늘 금리 전(흐리게 가려진) 은행 · 빈 칸 · 취급중단은 건너뜀 · 09시 전에는 저장 안 함
const TOKEN = '__TOKEN__';
const REPO = 'splee74/DSR', PATH = 'rates.json';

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
const GH = { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'dsr1-bank-phone' };
const API = 'https://api.github.com/repos/' + REPO + '/contents/' + PATH;

/* ── findsr.kr 금리표 읽기 ── */
const BANKS = { '국민은행': 'kb', '우리은행': 'woori', '신한은행': 'shinhan', '하나은행': 'hana', '기업은행': 'ibk', '농협은행': 'nh' };
const NAMES = { kb: '국민', woori: '우리', shinhan: '신한', hana: '하나', ibk: '기업', nh: '농협' };
const TERM_COL = { 3: '3개월', 6: '6개월', 12: '1년' };
const VAR_COLS = ['3개월', '6개월', '1년'];
const PAGES = [
  { name: '주담대', prod: 'mort', url: 'https://findsr.kr/new1/board_ver3_view_test9.html',
    rows: { '매매': { variable: 'V', periodic: '5년 주기', mixed: '5년 혼합' } } },
  { name: '전세', prod: 'jeonse', url: 'https://findsr.kr/new1/js.html',
    rows: { '주택보증': { hfVar: 'V', hfFix: '2년' }, '안심전세': { hugVar: 'V', hugFix: '2년' }, '서울보증': { sgiVar: 'V', sgiFix: '2년' } } }
];
const TNAME = { variable: '변동', periodic: '주기', mixed: '혼합', hfVar: 'HF변동', hfFix: 'HF고정', hugVar: 'HUG변동', hugFix: 'HUG고정', sgiVar: 'SGI변동', sgiFix: 'SGI고정' };
const clean = s => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const num = s => { const v = parseFloat(String(s).replace(/[^\d.]/g, '')); return v > 0 && v < 20 ? Math.floor(v * 100 + 1e-6) / 100 : null; };
const first = function () { for (let i = 0; i < arguments.length; i++) if (arguments[i] != null) return arguments[i]; return null; };
function all(re, s) { const out = []; let m; re.lastIndex = 0; while ((m = re.exec(s))) out.push(m); return out; }

function parse(html) {   // 은행별 { 줄이름: { 칸이름: 금리 } } — 가려진 은행은 { blinded: true }
  const out = {};
  Object.keys(BANKS).forEach(name => {
    const id = BANKS[name], i = html.indexOf('<!-- ' + name + ' -->');
    if (i < 0) return;
    const end = html.indexOf('<!-- ', i + 10), blk = end < 0 ? html.slice(i) : html.slice(i, end);
    const cls = (blk.match(/<div class="(bank[^"]*)"/) || [])[1] || '';
    if (/blind/.test(cls)) { out[id] = { blinded: true }; return; }
    const heads = all(/<div class="pc">([\s\S]*?)<\/div>/g, blk).map(m => clean(m[1]));
    const rows = {};
    all(/<div class="dr-lbl">([\s\S]*?)<\/div>([\s\S]*?)(?=<div class="dr[ "]|<div class="det-|$)/g, blk).forEach(m => {
      const cells = all(/<span class="rv"[^>]*?value="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g, m[2]).map(c => first(num(c[1]), num(clean(c[2]))));
      if (cells.length && cells.length === heads.length) { const o = {}; heads.forEach((h, j) => o[h] = cells[j]); rows[clean(m[1])] = o; }
    });
    if (Object.keys(rows).length) out[id] = rows;
  });
  return out;
}

function run() {
  if (TOKEN.indexOf('__') === 0) throw new Error('토큰이 없습니다. 관리자 화면에서 스크립트를 다시 복사하세요.');
  const now = kstNow(), today = ymd(now);
  if (now.getUTCHours() < 9) throw new Error('09시 전에는 사이트에 아직 전날 금리가 떠 있어 저장하지 않습니다. 오전 중에 다시 눌러 주세요.');

  const g = req(API + '?ref=main', { headers: GH });
  if (g.code === 401 || g.code === 403) throw new Error('GitHub 토큰이 만료되었거나 권한이 없습니다. 관리자 화면에서 다시 등록 후 스크립트를 다시 복사하세요.');
  if (g.code !== 200) throw new Error('GitHub 읽기 실패 (' + g.code + ')');
  const meta = JSON.parse(g.body), r = JSON.parse(fromB64(meta.content));

  const changes = [], notes = [];
  let okPages = 0;
  PAGES.forEach(pg => {
    const res = req(pg.url, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android) DSR calculator; dsr1.co.kr' } });
    if (res.code !== 200) { notes.push(pg.name + ': 사이트 응답 오류 (' + res.code + ')'); return; }
    const got = parse(res.body), ids = Object.keys(got), read = ids.filter(id => !got[id].blinded), wait = ids.filter(id => got[id].blinded);
    if (!ids.length) { notes.push(pg.name + ': 금리를 하나도 읽지 못함 (사이트 구조가 바뀌었을 수 있음)'); return; }
    okPages++;
    if (wait.length) notes.push(pg.name + ' 아직 오늘 금리 전: ' + wait.map(id => NAMES[id]).join(', '));
    Object.keys(pg.rows).forEach(rowName => {
      const map = pg.rows[rowName];
      Object.keys(map).forEach(t => {
        const col = map[t], set = r.data && r.data[pg.prod] && r.data[pg.prod][t];
        if (!set || !set.banks) return;
        let touched = false;
        read.forEach(id => {
          const row = got[id][rowName];
          if (!row) return;
          const b = set.banks[id] || (set.banks[id] = {});
          if (b.stop) return;
          const v = col === 'V' ? first(row[TERM_COL[b.term]], first.apply(null, VAR_COLS.map(c => row[c]))) : first(row[col]);
          if (v == null) return;
          touched = true;
          if (b.rate !== v) { changes.push(pg.name + ' ' + TNAME[t] + ' ' + NAMES[id] + ' ' + (b.rate == null ? '-' : b.rate) + ' → <b>' + v + '</b>'); b.rate = v; }
        });
        if (touched && (set.asof !== today || set.sample)) { set.asof = today; set.sample = false; }
      });
    });
  });
  if (!okPages) throw new Error(notes.join('<br>'));
  const tail = notes.length ? '<br><br>' + notes.join('<br>') : '';
  const next = JSON.stringify(r, null, 1);
  if (next === fromB64(meta.content).replace(/\n$/, '') ) return { msg: '바뀐 금리가 없습니다.' + tail };

  r.updated = new Date().toISOString();
  const p = req(API, {
    method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, GH),
    body: JSON.stringify({ message: '은행 금리 업데이트 (휴대폰 수집)', content: toB64(JSON.stringify(r, null, 1)), sha: meta.sha, branch: 'main' })
  });
  if (p.code === 409 || p.code === 422) throw new Error('그사이 다른 곳에서 금리가 저장되었습니다. 버튼을 한 번 더 눌러 주세요.');
  if (p.code !== 200 && p.code !== 201) throw new Error('GitHub 저장 실패 (' + p.code + ')');
  return { msg: '저장했습니다. 사이트에는 1~2분 뒤 반영됩니다.<br>기준일: <b>' + today + '</b><br><br>' + (changes.length ? changes.join('<br>') : '금리 변동 없음 (기준일만 오늘로)') + tail };
}

try { showDialog(run().msg, '은행 대출금리 수집'); }
catch (e) { showDialog('⚠ ' + e.message, '은행 대출금리 수집 실패'); }
