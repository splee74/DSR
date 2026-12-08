// 은행별 대출금리 자동 수집 → rates.json  (출처: findsr.kr 금리표)
//  · 주택담보대출  https://findsr.kr/new1/board_ver3_view_test9.html
//      칸 [3개월 · 6개월 · 1년 · 3년 · 5년 주기 · 5년 혼합 · 만기 고정], "매매" 줄 사용
//      변동 = 3개월/6개월/1년 중 하나, 주기 = "5년 주기", 혼합 = "5년 혼합" (기업은행처럼 다른 칸 이름이면 건너뜀)
//  · 전세대출      https://findsr.kr/new1/js.html
//      칸 [3개월 · 6개월 · 1년 · 2년], 줄 주택보증(hf) · 안심전세(hug) · 서울보증(sgi)
//      변동 = 3개월/6개월/1년 중 하나, 고정 = 2년
//  변동은 rates.json 에 적힌 그 은행의 변동 주기(term 3·6·12개월) 칸을 먼저 쓰고, 그 칸이 비었으면 값이 있는 첫 칸.
//  소수 셋째 자리 금리(예: 4.796)는 둘째 자리까지 버림(4.79) — 관리자가 넣던 방식과 같게.
//  바꾸는 것: 금리(rate)와 기준일(asof)만. 중도상환수수료·기준금리 종류·변동 주기·취급중단·관리자가 추가한 은행은 그대로.
//  · 그 은행이 아직 오늘 금리를 올리지 않아 흐리게 가려진 상태면 건너뜀 (어제 값 유지)
//  · 칸이 비어 있으면 기존 값 유지 · 취급중단 상품은 건드리지 않음
//  · 한 페이지에서 한 은행도 못 읽으면(사이트 구조 변경 등) 그 페이지는 바꾸지 않고, 둘 다 실패면 오류로 끝냄
// 실행: node scripts/fetch-bank-rates.mjs   (바뀐 게 있으면 rates.json 저장) — 자동 실행 없음, 필요할 때 PC에서 직접
// 휴대폰 버튼용은 scripts/phone-bank-update.js (같은 규칙)
import fs from 'node:fs';

const FILE = new URL('../rates.json', import.meta.url);
const BANKS = { '국민은행': 'kb', '우리은행': 'woori', '신한은행': 'shinhan', '하나은행': 'hana', '기업은행': 'ibk', '농협은행': 'nh' };
const TERM_COL = { 3: '3개월', 6: '6개월', 12: '1년' };
const VAR_COLS = ['3개월', '6개월', '1년'];
const PAGES = [
  { name: '주담대', prod: 'mort', url: 'https://findsr.kr/new1/board_ver3_view_test9.html',
    rows: { '매매': { variable: 'V', periodic: '5년 주기', mixed: '5년 혼합' } } },
  { name: '전세', prod: 'jeonse', url: 'https://findsr.kr/new1/js.html',
    rows: { '주택보증': { hfVar: 'V', hfFix: '2년' }, '안심전세': { hugVar: 'V', hugFix: '2년' }, '서울보증': { sgiVar: 'V', sgiFix: '2년' } } }
];
const pad = n => String(n).padStart(2, '0');
const k = new Date(Date.now() + 9 * 3600 * 1000);   // 한국 시간
const today = `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`;
// 자정~09시에는 사이트에 아직 전날 금리가 떠 있어 오늘 기준일로 잘못 저장될 수 있음 → 수집 안 함 (--force 로 무시)
if (k.getUTCHours() < 9 && !process.argv.includes('--force')) { console.log('09시 전이라 수집 안 함 (사이트에 아직 전날 금리)'); process.exit(0); }
const wait = ms => new Promise(r => setTimeout(r, ms));
const clean = s => s.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const num = s => { const v = parseFloat(String(s).replace(/[^\d.]/g, '')); return v > 0 && v < 20 ? Math.floor(v * 100 + 1e-6) / 100 : null; };

async function get(url) {
  let last;
  for (let i = 0; i < 4; i++) {
    if (i) { console.error(`  ↻ 다시 시도 ${i}/3 (${last.message})`); await wait([0, 10, 30, 60][i] * 1000); }
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (DSR calculator; dsr1.co.kr)' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.text();
      last = new Error('HTTP ' + r.status);
    } catch (e) { last = new Error(e.message + (e.cause ? ' — ' + (e.cause.code || e.cause.message) : '')); }
  }
  throw last;
}

/* 은행별 { 줄이름: { 칸이름: 금리 } } — 가려진 은행은 { blinded: true } */
function parse(html) {
  const out = {};
  for (const [name, id] of Object.entries(BANKS)) {
    const i = html.indexOf(`<!-- ${name} -->`);
    if (i < 0) continue;
    const end = html.indexOf('<!-- ', i + 10);
    const blk = html.slice(i, end < 0 ? undefined : end);
    const cls = (blk.match(/<div class="(bank[^"]*)"/) || [])[1] || '';
    if (/blind/.test(cls)) { out[id] = { blinded: true }; continue; }
    const heads = [...blk.matchAll(/<div class="pc">([\s\S]*?)<\/div>/g)].map(m => clean(m[1]));
    const rows = {};
    // 줄: <div class="dr"><div class="dr-lbl">이름</div> 칸들… (다음 줄 시작 전까지)
    for (const m of blk.matchAll(/<div class="dr-lbl">([\s\S]*?)<\/div>([\s\S]*?)(?=<div class="dr[ "]|<div class="det-|$)/g)) {
      const cells = [...m[2].matchAll(/<span class="rv"[^>]*?value="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g)].map(c => num(c[1]) ?? num(clean(c[2])));
      if (cells.length && cells.length === heads.length) rows[clean(m[1])] = Object.fromEntries(heads.map((h, j) => [h, cells[j]]));
    }
    if (Object.keys(rows).length) out[id] = rows;
  }
  return out;
}

const r = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const changes = [], fails = [];
let okPages = 0;
for (const pg of PAGES) {
  let got;
  try { got = parse(await get(pg.url)); } catch (e) { fails.push(`${pg.name}: 접속 실패 (${e.message})`); continue; }
  const read = Object.keys(got).filter(id => !got[id].blinded);
  console.log(`${pg.name} 읽음:`, JSON.stringify(got));
  if (!read.length) {
    if (Object.keys(got).length) { okPages++; console.log(`${pg.name}: 모든 은행이 아직 오늘 금리 업데이트 전`); }
    else fails.push(`${pg.name}: 은행 금리를 하나도 읽지 못함 (사이트 구조가 바뀌었을 수 있음)`);
    continue;
  }
  okPages++;
  for (const [rowName, map] of Object.entries(pg.rows)) {
    for (const [t, col] of Object.entries(map)) {
      const set = r.data?.[pg.prod]?.[t];
      if (!set || !set.banks) continue;
      let touched = false;
      for (const id of read) {
        const row = got[id][rowName];
        if (!row) continue;
        const b = set.banks[id] || (set.banks[id] = {});
        if (b.stop) continue;   // 취급중단 → 그대로
        const v = col === 'V' ? (row[TERM_COL[b.term]] ?? VAR_COLS.map(c => row[c]).find(x => x != null) ?? null) : (row[col] ?? null);
        if (v == null) continue;   // 빈 칸 → 기존 값 유지
        touched = true;
        if (b.rate !== v) { changes.push(`${pg.prod}.${t}.${id} ${b.rate ?? '-'}→${v}`); b.rate = v; }
      }
      if (touched && (set.asof !== today || set.sample)) { set.asof = today; set.sample = false; changes.push(`${pg.prod}.${t} 기준일 ${today}`); }
    }
  }
}
if (fails.length) console.error('실패:', fails.join(' / '));
if (changes.length) {
  r.updated = new Date().toISOString();
  fs.writeFileSync(FILE, JSON.stringify(r, null, 1));
  console.log('저장:', changes.join(' · '));
} else console.log('변경 없음');
if (!okPages) process.exit(1);
