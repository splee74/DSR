// DSR 계산기 핵심 계산 함수 검증 · 기대값은 load.mjs 의 ref(교과서 공식)로 따로 계산
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadIndex, ref, near } from './load.mjs';

const C = loadIndex();
const approx = (a, b, msg) => assert.ok(near(a, b, 1e-9), `${msg}: ${a} ≠ ${b}`);

test('원리금균등: DSR 연 원리금 = 첫 1년 월 상환액 × 12', () => {
  // 3억(만원 단위 30000) · 4% · 30년
  approx(C.annualPay(30000, 4, 30, 'equal'), ref.pmt(30000, 4, 360) * 12, '3억 4% 30년');
  approx(C.annualPay(10000, 5.5, 10, 'equal'), ref.pmt(10000, 5.5, 120) * 12, '1억 5.5% 10년');
  // 월 상환액 손계산 확인: 1억 · 연 6% · 12개월 → 8,606,643원
  assert.equal(Math.round(ref.pmt(100000000, 6, 12)), 8606643);
});

test('원금균등: (원금 + 총이자) ÷ 대출기간', () => {
  const L = 30000, y = 30;
  approx(C.annualPay(L, 4, y, 'principal'), (L + ref.principalTotalInterest(L, 4, y * 12)) / y, '3억 4% 30년');
});

test('금리 0%: 원금 ÷ 기간 (나눗셈 0 오류 없음)', () => {
  approx(C.annualPay(12000, 0, 10, 'equal'), 1200, '원리금균등');
  approx(C.annualPay(12000, 0, 10, 'principal'), 1200, '원금균등');
});

test('대출기간이 0·1년 미만이어도 1개월로 계산 (Infinity 없음)', () => {
  for (const y of [0, 0.01]) {
    const v = C.annualPay(1000, 5, y, 'equal');
    assert.ok(Number.isFinite(v) && v > 0, `기간 ${y}년 → ${v}`);
  }
});

test('거치: 1/3 이하면 남은 기간으로 분할, 초과면 만기일시 간주', () => {
  const L = 30000;
  // 30년 중 거치 1년 → 29년 분할
  approx(C.dsrPay(L, 4, 30, 'equal', 1), ref.pmt(L, 4, 29 * 12) * 12, '거치 1년');
  // 10년 중 거치 5년 (> 1/3) → 원금 ÷ min(10, 10) + 연 이자
  approx(C.dsrPay(L, 4, 10, 'equal', 5), L / 10 + L * 0.04, '거치 5년 간주');
  // 거치가 대출기간 이상이면 (기간−1)년으로 줄임
  assert.equal(C.graceOf(50, 10), 9);
});

test('월 상환 예정표: 실제 금리 · 원리금균등 1회차 = 공식 값, 잔액 감소', () => {
  const rows = C.schedule(30000, 4, 30, 'equal', 6);
  assert.equal(rows.length, 6);
  approx(rows[0].total, ref.pmt(30000, 4, 360), '1회차 합계');
  approx(rows[0].int, 30000 * 0.04 / 12, '1회차 이자');
  assert.ok(rows[5].bal < rows[0].bal);
  // 원금균등: 매달 원금 같음
  const p = C.schedule(12000, 3, 10, 'principal', 3);
  approx(p[0].prin, 100, '원금균등 원금'); approx(p[2].prin, 100, '원금균등 원금');
});

test('스트레스 금리는 DSR 산정에만: 실제 월 상환액에는 들어가지 않음', () => {
  // 화면 코드와 같은 흐름: 산정용 = 실제 + 가산, 예정표 = 실제
  const rate = 4, add = C.DEFAULTS.stress.variable, L = 30000;
  const real = C.schedule(L, rate, 30, 'equal', 1)[0].total;
  approx(real, ref.pmt(L, rate, 360), '예정표는 실제 금리');
  approx(C.dsrPay(L, rate + add, 30, 'equal', 0), ref.pmt(L, rate + add, 360) * 12, 'DSR 산정은 가산 금리');
});

test('스트레스 DSR · 최대 가능 금액 역산', () => {
  // 연소득 6천만 · 3억 · 실제 4% + 수도권 변동 가산 → DSR
  const inc = 6000, L = 30000, s = 4 + C.DEFAULTS.stress.variable;
  const newS = C.dsrPay(L, s, 30, 'equal', 0);
  const sdsr = newS / inc * 100;
  approx(sdsr, ref.pmt(L, s, 360) * 12 / inc * 100, 'SDSR');
  // 최대 금액: 연소득 × 40% ÷ (1만원당 연 원리금)
  const unit = C.dsrPay(1, s, 30, 'equal', 0);
  const max = inc * 0.4 / unit;
  approx(C.dsrPay(max, s, 30, 'equal', 0) / inc * 100, 40, '역산한 금액의 DSR = 40%');
});

test('기존 대출 DSR 산정 (금감원 DSR 산정 방식: 신용 5년 · 비주택담보 10년 등)', () => {
  const d = C.DEFAULTS.deem;
  approx(C.loanCalc({ type: 'credit', amt: '5000', rate: '6' }).dsr, 5000 / d.credit + 300, '신용대출');
  approx(C.loanCalc({ type: 'minus', amt: '3000', rate: '7' }).dsr, 3000 / d.credit + 210, '마이너스 한도');
  approx(C.loanCalc({ type: 'jeonse', amt: '20000', rate: '4' }).dsr, 800, '전세대출 이자만');
  approx(C.loanCalc({ type: 'deposit', amt: '1000', rate: '3' }).dsr, 30, '예적금담보 이자만');
  approx(C.loanCalc({ type: 'other', amt: '10000', rate: '5' }).dsr, 10000 / d.nonhouse + 500, '비주택담보');
  approx(C.loanCalc({ type: 'mort', amt: '20000', rate: '4', years: '20', method: 'equal' }).dsr, ref.pmt(20000, 4, 240) * 12, '기존 주담대 원리금균등');
  approx(C.loanCalc({ type: 'mort', amt: '20000', rate: '4', years: '20', method: 'principal' }).dsr, 20000 / 20 + 800, '기존 주담대 원금균등');
  approx(C.loanCalc({ type: 'direct', amt: '1200', rate: '0', months: '12' }).dsr, 1200, '할부 12개월 0%');
});

test('입력값 이상: 문자·빈칸·쉼표·음수', () => {
  assert.equal(C.num(''), 0);
  assert.equal(C.num('abc'), 0);
  assert.equal(C.num('1,234'), 1234);
  assert.equal(C.num(undefined), 0);
  const c = C.loanCalc({ type: 'credit', amt: '', rate: '' });
  assert.equal(c.dsr, 0);
  assert.equal(C.loanCalc({ type: '없는종류', amt: '100', rate: '1' }).dsr, 0);
});

test('금액 표시: 억·만원 변환과 이상값', () => {
  assert.equal(C.korMan(32000), '3억 2,000만원');
  assert.equal(C.korMan(10000), '1억원');
  assert.equal(C.korMan(999.9), '999만원');   // 만원 미만 버림
  assert.equal(C.korMan(0), '0원');
  assert.equal(C.korMan(-500), '0원');
  assert.equal(C.korMan(Infinity), '제한 없음');
  assert.equal(C.korMan(NaN), '—', 'NaN 이 "제한 없음"으로 보이면 안 됨');
  assert.equal(C.won(1.5), '15,000원');
});

test('HTML 이스케이프', () => {
  assert.equal(C.escA('"><img src=x onerror=alert(1)>'), '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(C.escA(null), '');
});

// 금융위 3단계 스트레스 DSR 시행방안(2025.5.20) <표3> · 고정기간 5년 ÷ 만기 비중별 적용비율
test('혼합형·주기형 스트레스: 고정 5년 ÷ 만기 비중에 따라 적용비율이 바뀜 (수도권 3.0 · 지방 0.75)', () => {
  const S3 = 3.0, S2 = 0.75;   // 수도권·규제지역 하한 3.0%p, 지방 2단계 0.75%p
  const cases = [
    // [만기, 수도권 혼합, 수도권 주기, 지방 혼합, 지방 주기]
    [30, S3 * .8, S3 * .4, S2 * .6, S2 * .3],   // 16.7% → 30% 미만
    [15, S3 * .6, S3 * .3, S2 * .4, S2 * .2],   // 33% → 30~50%
    [10, S3 * .4, S3 * .2, S2 * .2, S2 * .1],   // 50% → 50~70%
    [7, 0, 0, 0, 0]                              // 71% → 70% 이상 미적용
  ];
  for (const [y, mm, mp, lm, lp] of cases) {
    approx(C.stressOf('mixed', false, y), mm, `수도권 혼합 ${y}년`);
    approx(C.stressOf('periodic', false, y), mp, `수도권 주기 ${y}년`);
    approx(C.stressOf('mixed', true, y), lm, `지방 혼합 ${y}년`);
    approx(C.stressOf('periodic', true, y), lp, `지방 주기 ${y}년`);
    approx(C.stressOf('variable', false, y), S3, `변동 ${y}년`);
  }
});
