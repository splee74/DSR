// index.html 의 계산 함수만 떼어 내 Node 에서 실행 (화면·DOM 없이)
// 규제 기본값(DEFAULTS)부터 기존 대출 계산(loanCalc)까지 잘라 vm 으로 돌림
import fs from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('../../', import.meta.url);
export const read = p => fs.readFileSync(new URL(p, ROOT), 'utf8');

export function loadIndex() {
  const html = read('index.html');
  const a = html.indexOf('const DEFAULTS = {');
  const b = html.indexOf('function loanRowHTML(');
  if (a < 0 || b < 0) throw new Error('index.html 구조가 바뀌어 계산 함수를 찾지 못함');
  const c = html.indexOf('const FIX_YEARS = '), d = html.indexOf('// 수도권·규제지역은 만기 상한');
  if (c < 0 || d < 0) throw new Error('index.html 구조가 바뀌어 스트레스 함수를 찾지 못함');
  const code = html.slice(a, b) + html.slice(c, d) + '\n;({ DEFAULTS, S, num, korMan, won, pct, escA, equalPay, annualPay, dsrPay, graceOf, graceDeemed, schedule, loanCalc, stressOf });';
  return vm.runInNewContext(code, { console });
}

// <script> 안쪽에서 start ~ end 사이를 떼어 내 실행 (계산기 모음 페이지용)
export function loadSlice(file, start, end, exportsExpr, ctx = {}) {
  const html = read(file);
  const a = html.indexOf(start), b = end ? html.indexOf(end, a) : html.length;
  if (a < 0 || b < 0) throw new Error(file + ' 에서 ' + start + ' 를 찾지 못함');
  return vm.runInNewContext(html.slice(a, b) + '\n;(' + exportsExpr + ');', { console, ...ctx });
}

// 기대값 계산용 (검증 대상 코드와 별개로 교과서 공식으로 직접 계산)
export const ref = {
  // 원리금균등 월 상환액: P = L·r(1+r)^n / ((1+r)^n − 1)
  pmt(L, annualPct, months) {
    const r = annualPct / 1200;
    if (r === 0) return L / months;
    const f = (1 + r) ** months;
    return L * r * f / (f - 1);
  },
  // 원금균등 총이자 = Σ (잔액 × r) = L·r·(n+1)/2
  principalTotalInterest(L, annualPct, months) {
    const r = annualPct / 1200;
    let bal = L, sum = 0;
    for (let m = 0; m < months; m++) { sum += bal * r; bal -= L / months; }
    return sum;
  }
};
export const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
