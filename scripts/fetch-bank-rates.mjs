// 은행별 주택담보대출 금리 자동 수집 → rates.json (mort: 변동 · 5년 주기 · 5년 혼합)
//  출처: findsr.kr 아파트담보대출 금리표 (https://findsr.kr/new1/board_ver3_view_test9.html)
//   · 은행마다 [3개월 · 6개월 · 1년 · 3년 · 5년 주기 · 5년 혼합 · 만기 고정] 칸, "매매" 줄 값을 사용
//   · 변동 = 3개월/6개월/1년 중 값이 있는 칸, 주기 = "5년 주기" 칸, 혼합 = "5년 혼합" 칸 (기업은행처럼 다른 이름이면 건너뜀)
//  바꾸는 것: 금리(rate)와 기준일(asof)만. 중도상환수수료·기준금리 종류·변동 주기·취급중단 표시·관리자가 추가한 은행은 그대로 둠.
//  · 그 은행이 아직 오늘 금리를 올리지 않아 흐리게 가려진 상태면 건너뜀 (어제 값 유지)
//  · 칸이 비어 있으면 기존 값 유지 · 취급중단 상품은 건드리지 않음
//  · 한 은행도 못 읽으면(사이트 구조 변경 등) 아무것도 바꾸지 않고 실패로 끝냄
// 실행: node scripts/fetch-bank-rates.mjs   (바뀐 게 있으면 rates.json 저장)
import fs from 'node:fs';

const URL_ = 'https://findsr.kr/new1/board_ver3_view_test9.html';
const FILE = new URL('../rates.json', import.meta.url);
const BANKS = { '국민은행': 'kb', '우리은행': 'woori', '신한은행': 'shinhan', '하나은행': 'hana', '기업은행': 'ibk', '농협은행': 'nh' };
const pad = n => String(n).padStart(2, '0');
const k = new Date(Date.now() + 9 * 3600 * 1000);   // 한국 시간
const today = `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`;
const wait = ms => new Promise(r => setTimeout(r, ms));

async function get() {
  let last;
  for (let i = 0; i < 4; i++) {
    if (i) { console.error(`  ↻ 다시 시도 ${i}/3 (${last.message})`); await wait([0, 10, 30, 60][i] * 1000); }
    try {
      const r = await fetch(URL_, { headers: { 'User-Agent': 'Mozilla/5.0 (DSR calculator; dsr1.co.kr)' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r.text();
      last = new Error('HTTP ' + r.status);
    } catch (e) { last = new Error(e.message + (e.cause ? ' — ' + (e.cause.code || e.cause.message) : '')); }
  }
  throw last;
}

/* 은행 한 곳의 칸 제목과 "매매" 줄 값 읽기 */
function parse(html) {
  const out = {};
  for (const [name, id] of Object.entries(BANKS)) {
    const i = html.indexOf(`<!-- ${name} -->`);
    if (i < 0) continue;
    const end = html.indexOf('<!-- ', i + 10);
    const blk = html.slice(i, end < 0 ? undefined : end);
    const cls = (blk.match(/<div class="(bank[^"]*)"/) || [])[1] || '';
    if (/blind/.test(cls)) { out[id] = { blinded: true }; continue; }
    const heads = [...blk.matchAll(/<div class="pc">([\s\S]*?)<\/div>/g)].map(m => m[1].replace(/<br\s*\/?>/g, ' ').replace(/\s+/g, ' ').trim());
    const row = blk.match(/<div class="dr-lbl">매매<\/div>([\s\S]*?)<div class="dr(?: |")/);
    if (heads.length !== 7 || !row) continue;
    const vals = [...row[1].matchAll(/<span class="rv"[^>]*value="([^"]*)"/g)].map(m => { const v = parseFloat(m[1]); return v > 0 && v < 20 ? v : null; });
    if (vals.length !== 7) continue;
    const col = h => { const j = heads.indexOf(h); return j < 0 ? null : vals[j]; };
    out[id] = { variable: col('3개월') ?? col('6개월') ?? col('1년'), periodic: col('5년 주기'), mixed: col('5년 혼합') };
  }
  return out;
}

const html = await get();
const got = parse(html);
const read = Object.keys(got).filter(id => !got[id].blinded);
console.log('읽음:', JSON.stringify(got));
if (!read.length) {
  if (Object.keys(got).length) { console.log('모든 은행이 아직 오늘 금리 업데이트 전 — 다음에 다시 확인'); process.exit(0); }
  console.error('은행 금리를 하나도 읽지 못함 (사이트 구조가 바뀌었을 수 있음)'); process.exit(1);
}

const r = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const changes = [];
for (const t of ['variable', 'periodic', 'mixed']) {
  const set = r.data?.mort?.[t];
  if (!set || !set.banks) continue;
  let touched = false;
  for (const id of read) {
    const v = got[id][t], b = set.banks[id] || (set.banks[id] = {});
    if (v == null || b.stop) continue;   // 빈 칸 → 기존 값 유지, 취급중단 → 그대로
    touched = true;
    if (b.rate !== v) { changes.push(`${t}.${id} ${b.rate ?? '-'}→${v}`); b.rate = v; }
  }
  if (touched && (set.asof !== today || set.sample)) { set.asof = today; set.sample = false; changes.push(`${t} 기준일 ${today}`); }
}
if (!changes.length) { console.log('변경 없음'); process.exit(0); }
r.updated = new Date().toISOString();
fs.writeFileSync(FILE, JSON.stringify(r, null, 1));
console.log('저장:', changes.join(' · '));
