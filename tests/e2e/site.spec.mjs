// 웹 화면 자동 테스트: 페이지 열림 · 화면 넘침 · 계산 결과 · 이상 입력 · 보안(?s= 링크)
import { test, expect } from '@playwright/test';

const PAGES = ['index.html', 'bank.html', 'idscan.html', 'rules.html', 'policy.html', 'privacy.html',
  'calc/index.html', 'calc/loan.html', 'calc/prepay.html', 'calc/rent.html', 'calc/broker.html', 'calc/saving.html',
  'calc/annual.html', 'calc/acqtax.html', 'calc/salary.html', 'calc/area.html', 'calc/apply.html', 'calc/date.html', 'calc/gongsi.html', 'calc/silga.html'];
const BAD = /\bNaN\b|\bundefined\b|Infinity|\[object Object\]/;

// 시작 화면·공지 창은 건너뜀
//  공지 창은 notice.json 을 받은 뒤 0.3초 늦게 뜸 → 테스트가 입력하는 도중에 뜨면 뒤 화면이 잠겨 입력이 안 먹어 가끔 실패했음
//  그래서 테스트에서는 공지 창(#noticeDlg)을 아예 열지 않음 (notice.json 을 막아도 페이지 안 기본 공지가 뜨므로 여는 동작 자체를 막음)
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { sessionStorage.setItem('splashSeen', '1'); } catch (e) {}
    const open = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function () { if (this.id !== 'noticeDlg') return open.call(this); };
  });
});
const closeDialogs = page => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const visibleText = page => page.evaluate(() => document.body.innerText);

for (const p of PAGES) {
  test(`열림 · 스크립트 오류 없음 · 가로 넘침 없음: ${p}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(p);
    await page.waitForLoadState('networkidle').catch(() => {});
    await closeDialogs(page);
    expect(errors, '스크립트 오류').toEqual([]);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, '가로 스크롤(px)').toBeLessThanOrEqual(1);
    expect(await visibleText(page)).not.toMatch(BAD);
  });
}

// 원리금균등 월 상환액 (테스트 안에서 따로 계산)
const pmt = (L, pctYear, n) => { const r = pctYear / 1200; return r ? L * r * (1 + r) ** n / ((1 + r) ** n - 1) : L / n; };

test('주택구입자금: 스트레스 DSR 값이 공식 계산과 같음 (수도권·변동·원리금균등·30년)', async ({ page }) => {
  await page.goto('index.html');
  await closeDialogs(page);
  await page.check('input[name=mRegion][value=metro]', { force: true });
  await page.check('input[name=mRtype][value=variable]', { force: true });
  await page.check('input[name=mMethod][value=equal]', { force: true });
  await page.selectOption('#mYears', '30');
  await page.fill('#income', '6000');
  await page.fill('#mPrice', '100000');
  await page.fill('#mAmt', '40000');
  await page.fill('#mRate', '4');
  await page.locator('#mRate').dispatchEvent('input');
  const stress = await page.evaluate(() => S.stress.variable);
  const expected = pmt(40000, 4 + stress, 360) * 12 / 6000 * 100;
  const txt = await page.locator('#results').innerText();
  expect(txt).toContain(expected.toFixed(2) + '%');
  // 월 상환 예정표 1회차는 실제 금리(4%) 기준
  const first = Math.round(pmt(40000, 4, 360) * 10000).toLocaleString() + '원';
  expect(txt).toContain(first);
  expect(txt).not.toMatch(BAD);
});

test('주택구입자금: 이상 입력(빈칸·0·음수·문자·아주 큰 수)에도 NaN·Infinity 가 보이지 않음', async ({ page }) => {
  await page.goto('index.html');
  await closeDialogs(page);
  const cases = [['', '', '', ''], ['0', '0', '0', '0'], ['-5000', '-1', '-1', '-3'], ['abc', 'x', '!', 'e'],
    ['999999999999', '999999999999', '999999999999', '99'], ['5000', '50000', '30000', '0.001']];
  for (const [inc, price, amt, rate] of cases) {
    await page.fill('#income', inc); await page.fill('#mPrice', price); await page.fill('#mAmt', amt);
    await page.fill('#mRate', /^[\d.-]*$/.test(rate) ? rate : '');
    await page.locator('#mRate').dispatchEvent('input');
    const txt = await page.locator('#results').innerText();
    expect(txt, JSON.stringify([inc, price, amt, rate])).not.toMatch(BAD);
    expect(txt).not.toMatch(/-\d[\d,]*만원|-\d[\d,]*원/);   // 음수 금액
  }
});

test('보안: ?s= 링크에 스크립트를 넣어도 실행되지 않음', async ({ page }) => {
  let fired = false;
  page.on('dialog', d => { fired = true; d.dismiss(); });
  await page.exposeFunction('__pwned', () => { fired = true; });
  const evil = '"><img src=x onerror="window.__pwned()">';
  const st = { t: 'mort', v: { custName: '<img src=x onerror="window.__pwned()">' },
    l: [{ type: 'credit', amt: evil, rate: evil, years: evil, months: evil }, { type: '<script>', amt: '1' }] };
  const b64u = Buffer.from(JSON.stringify(st), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await page.goto('index.html?s=' + b64u);
  await page.waitForTimeout(800);
  expect(fired, '주입한 스크립트가 실행됨').toBe(false);
  expect(await page.locator('#results img[src="x"]').count()).toBe(0);
  // 잘못된 대출 종류는 버리고, 숫자가 아닌 금액은 비움
  expect(await page.evaluate(() => loans.length)).toBe(1);
  expect(await page.evaluate(() => loans[0].amt)).toBe('');
  // 고객명은 글자 그대로 보임
  expect(await page.locator('#results .rp-meta').innerText()).toContain('<img');
});

test('계산기 모음: 숫자 칸에 이상값을 넣어도 NaN·Infinity 가 보이지 않음', async ({ page }) => {
  for (const p of ['calc/loan.html', 'calc/prepay.html', 'calc/rent.html', 'calc/broker.html', 'calc/saving.html',
    'calc/annual.html', 'calc/acqtax.html', 'calc/salary.html', 'calc/area.html', 'calc/apply.html', 'calc/date.html']) {
    await page.goto(p);
    for (const v of ['0', '-1', '999999999999', '0.0001', '']) {
      await page.evaluate(val => {
        document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=hidden])').forEach(el => {
          el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }, v);
      expect(await visibleText(page), `${p} · 입력 ${JSON.stringify(v)}`).not.toMatch(BAD);
    }
  }
});

test('소득 연환산: 월급 × 12 + 상여 · 받은 급여 합계 ÷ 개월 × 12', async ({ page }) => {
  await page.goto('calc/annual.html');
  await page.fill('#pay', '3000000');
  await expect(page.locator('#heroV')).toHaveText('36,000,000원');
  await page.fill('#bonus', '5000000');
  await expect(page.locator('#heroV')).toHaveText('41,000,000원');
  await page.check('input[name=mode][value=sum]', { force: true });
  await page.fill('#sum', '10000000');
  await expect(page.locator('#heroV')).toHaveText('40,000,000원');      // 3개월
  await page.click('.step button[data-d="1"]');
  await expect(page.locator('#heroV')).toHaveText('30,000,000원');      // 4개월
});

test('주택가격 단위 경고 · 하단 1·2금융 최대 금액 나란히 표시', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html');
  await closeDialogs(page);
  await page.fill('#income', '8000');
  await page.fill('#mAmt', '45000');
  await page.fill('#mPrice', '1170');
  await expect(page.locator('#mPriceWarn')).toBeVisible();
  await expect(page.locator('#mPriceWarn')).toContainText('1,170만원');
  await page.fill('#mPrice', '117000');
  await expect(page.locator('#mPriceWarn')).toBeHidden();
  await expect(page.locator('#mbMK')).toHaveText('1금융 최대 (40%)');
  await expect(page.locator('#mbMK2')).toHaveText('2금융 최대 (50%)');
  await expect(page.locator('#mbM2')).toBeVisible();
  const over = await page.evaluate(() => { return document.querySelector('#mbBox2').getBoundingClientRect().right - document.querySelector('#btnPdf').getBoundingClientRect().left; });
  expect(over).toBeLessThanOrEqual(0);
});

test('전세: 지방 1주택 한도(SGI 3억 · HUG 2억) · DSR은 본인 소득만', async ({ page }) => {
  await page.goto('index.html');
  await closeDialogs(page);
  const r = await page.evaluate(() => {
    const pick = (n, v) => { document.querySelector(`input[name=${n}][value=${v}]`).checked = true; };
    const set = (id, v) => { document.querySelector(id).value = v; };
    tab = 'jeonse'; set('#income', '10000'); set('#jDeposit', '60000'); set('#jAmt', '20000'); set('#jRate', '4');
    const out = {}, run = () => { recalc(); return document.querySelector('#mbM').textContent; };
    pick('jHouse', 'one'); pick('jRegion', 'local'); pick('jGuar', 'sgi'); out.sgi = run();
    pick('jGuar', 'hug'); out.hug = run(); out.warn = document.querySelector('#results').textContent.includes('HUG 보증은 전세보증금');
    pick('jHouse', 'none'); out.hugNone = run();
    pick('jHouse', 'one'); pick('jRegion', 'cap'); pick('jGuar', 'sgi'); set('#income', '5000');
    document.querySelector('#spouseOn').checked = true; set('#spouse', '5000'); run(); out.dsr = document.querySelector('#mbV').textContent;
    return out;
  });
  expect(r).toEqual({ sgi: '3억원', hug: '2억원', warn: true, hugNone: '3억 2,000만원', dsr: '22.00%' });
});

for (const [day, nps, card] of [['2026-12-31T23:00:00+09:00', 9.5, 40.9], ['2027-01-01T00:10:00+09:00', 10, 42.4]]) {
  test(`인정·신고소득 기준율 자동 전환: ${day}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(day));
    await page.goto('index.html');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => [S.inc.npsRate, S.inc.cardRate])).toEqual([nps, card]);
  });
}

test('3년치 소득 자동 계산: 20%·30% 경계 · 빈칸 · 배우자 · 되돌리기 · 초기화', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html');
  await closeDialogs(page);
  await page.fill('#income', '6500');
  await page.check('#y3On');
  await expect(page.locator('#y31')).toHaveValue('6,500');
  const inc = page.locator('#income');
  for (const [a, b, c, want] of [
    ['6500', '4500', '4000', '5,000'],   // 44% → 3년 평균이 작음
    ['6500', '4500', '6000', '5,500'],   // 44% → 2년 평균이 작음
    ['6500', '4500', '', ''],            // 30% 초과인데 2년 전 소득 없음
    ['6000', '5000', '', '6,000'],       // 정확히 20%
    ['6001', '5000', '', '5,500'],       // 20% 초과
    ['6500', '5000', '1000', '5,750'],   // 정확히 30%
    ['6501', '5000', '1000', '4,167'],   // 30% 초과
    ['3000', '5000', '5000', '3,000'],   // 감소
    ['6500', '', '', ''],
  ]) {
    await page.fill('#y31', a); await page.fill('#y32', b); await page.fill('#y33', c);
    await expect(inc, `${a}/${b}/${c}`).toHaveValue(want);
  }
  await expect(page.locator('#y3Calc')).toContainText('1년 전 소득을 넣어야');
  await page.fill('#y32', '4500'); await page.fill('#y33', '4000');
  await page.check('#spouseOn'); await page.check('#spY3On');
  await page.fill('#spY31', '4000'); await page.fill('#spY32', '4000');
  await expect(page.locator('#incSum strong')).toHaveText('9,000만원');
  await page.fill('#mPrice', '80000'); await page.fill('#mAmt', '20000'); await page.fill('#mRate', '4');
  await expect(page.locator('#results')).toContainText('본인 3년 평균');
  expect(await page.evaluate(() => lastIncome('me') + lastIncome('sp'))).toBe(10500);   // 서민 판정은 실제 최근 소득
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  // 다른 페이지에 갔다 와도 유지
  await page.reload();
  await expect(inc).toHaveValue('5,000');
  await expect(page.locator('#y33')).toHaveValue('4,000');
  // 소득 유형을 바꾸면 숨김 → 체크를 풀면 최근 1년 소득으로 되돌아가고 직접 입력 가능
  await page.check('input[name=incType][value=신고소득]', { force: true });
  await expect(page.locator('#y3Box')).toBeHidden();
  await page.check('input[name=incType][value=증빙소득]', { force: true });
  await expect(inc).toHaveValue('5,000');
  await page.uncheck('#y3On');
  await expect(inc).toHaveValue('6,500');
  await expect(inc).toBeEditable();
  await page.check('#y3On');
  await closeDialogs(page);
  await page.click('#btnReset'); await page.click('#btnReset');
  await expect(page.locator('#y3On')).not.toBeChecked();
  await expect(page.locator('#y31')).toHaveValue('');
  await expect(inc).toHaveValue('');
});

test('소득 이력이 짧은 경우: 2~3년 · 1~2년 환산 · 1년 미만 차감', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('index.html');
  await closeDialogs(page);
  const inc = page.locator('#income'), calc = page.locator('#y3Calc');
  const hist = v => page.check(`input[name=y3H][value="${v}"]`, { force: true });
  await page.check('#y3On');
  await page.fill('#y31', '6500'); await page.fill('#y32', '4500');
  await expect(calc).toContainText('소득 이력에서');
  // 2~3년: 30% 초과도 2년 평균(예상), 30% 이하는 정해진 기준이라 예상 표시 없음
  await hist(2);
  await expect(page.locator('#y33')).toBeHidden();
  await expect(inc).toHaveValue('5,500');
  await expect(calc).toContainText('은행 확인 필요');
  await page.fill('#y32', '5000');
  await expect(inc).toHaveValue('5,750');
  await expect(calc).not.toContainText('은행 확인 필요');
  // 1~2년: 1년 전 소득을 환산해 비교
  await hist(1);
  await page.fill('#y31', '4200'); await page.fill('#y32', '2000');
  await expect(inc).toHaveValue('');
  await expect(calc).toContainText('근무 개월수를 넣어야');
  await page.selectOption('#y3M', '6');
  await expect(inc).toHaveValue('4,200');
  await expect(calc).toContainText('5.0%');
  await page.fill('#y31', '4800');           // 정확히 20%
  await expect(inc).toHaveValue('4,800');
  await page.fill('#y31', '6000');           // 50% → 환산한 4,000 과 평균
  await expect(inc).toHaveValue('5,000');
  await page.fill('#mPrice', '80000'); await page.fill('#mAmt', '20000'); await page.fill('#mRate', '4');
  await expect(page.locator('#results')).toContainText('본인 2년 평균(예상 · 은행 확인 필요)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  // 1년 미만: 환산 후 10% 차감, 체크하면 차감 안 함
  await hist(0);
  await expect(page.locator('#y32')).toBeHidden();
  await page.fill('#y31', '2000'); await page.selectOption('#y3M', '4');
  await expect(inc).toHaveValue('5,400');
  expect(await page.evaluate(() => lastIncome('me'))).toBe(6000);
  await page.check('#y3Keep');
  await expect(inc).toHaveValue('6,000');
  await page.reload();
  await expect(inc).toHaveValue('6,000');
  await expect(page.locator('#y3M')).toHaveValue('4');
  // 껐다 켜도 받은 합계가 환산 금액으로 바뀌지 않음
  await page.uncheck('#y3On');
  await expect(inc).toHaveValue('6,000');
  await page.check('#y3On');
  await expect(page.locator('#y31')).toHaveValue('2,000');
  // 배우자도 같은 방식
  await page.check('#spouseOn'); await page.check('#spY3On');
  await page.check('input[name=spY3H][value="0"]', { force: true });
  await page.fill('#spY31', '1500'); await page.selectOption('#spY3M', '6');
  await expect(page.locator('#spouse')).toHaveValue('2,700');
  await closeDialogs(page);
  await page.click('#btnReset'); await page.click('#btnReset');
  await expect(page.locator('input[name=y3H][value="3"]')).toBeChecked();
  await expect(page.locator('#y3M')).toHaveValue('');
});
