// 금융채 금리 PC 자동 수집 (Windows 작업 스케줄러에서 실행)
//
// 왜 PC에서? 2026-11-28 무렵부터 금융투자협회(KOFIA) 채권정보센터가 해외 IP 접속을 막아
// GitHub Actions(미국 서버)에서는 "UND_ERR_CONNECT_TIMEOUT" 으로 매번 실패함.
// 국내 IP 인 이 PC에서는 정상 접속되므로, 여기서 수집해 GitHub에 올림.
//
// 작업 폴더(%LOCALAPPDATA%\dsr-rates-bot)에 저장소를 따로 받아서 사용 → 평소 작업 폴더는 건드리지 않음.
// PC가 꺼져 있던 날은 다음에 켜졌을 때 최대 14일치 빠진 평일을 자동으로 채움.
// 등록: pwsh -ExecutionPolicy Bypass -File scripts\register-pc-bond-task.ps1
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REMOTE = 'https://github.com/splee74/DSR.git';
const DIR = path.join(process.env.LOCALAPPDATA || process.env.HOME, 'dsr-rates-bot');
const LOG = DIR + '.log';

const log = (...a) => {
  const line = `[${new Date().toLocaleString('ko-KR')}] ${a.join(' ')}`;
  console.log(line);
  try {
    const old = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').slice(-400).join('\n') : '';
    fs.writeFileSync(LOG, old + line + '\n');
  } catch {}
};
const git = (...args) => execFileSync('git', args, { cwd: DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

try {
  if (!fs.existsSync(path.join(DIR, '.git'))) {
    log('작업 폴더 준비:', DIR);
    execFileSync('git', ['clone', '--depth', '20', REMOTE, DIR], { stdio: 'ignore' });
  }
  for (let i = 1; i <= 3; i++) {
    git('fetch', '-q', 'origin', 'main');
    git('reset', '-q', '--hard', 'origin/main');   // 항상 최신 상태에서 시작 (이 폴더는 자동 수집 전용)
    let out = '';
    try {
      out = execFileSync(process.execPath, ['scripts/fetch-base-rates.mjs', 'bond'], { cwd: DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
    if (!git('status', '--porcelain', '--', 'base-rates.json')) { log('변경 없음', out.replace(/\s+/g, ' ').trim()); break; }
    const j = JSON.parse(fs.readFileSync(path.join(DIR, 'base-rates.json'), 'utf8'));
    git('commit', '-q', '-am',`기준금리 업데이트 (PC 수집) — 금융채 ${j.bond5 && j.bond5.date}`);
    try {
      git('push', '-q', 'origin', 'HEAD:main');
      log('올림 완료: 금융채 5년', j.bond5 && j.bond5.rate, j.bond5 && j.bond5.date, j.errors ? '(일부 실패: ' + j.errors.join(' / ') + ')' : '');
      break;
    } catch (e) {
      log(`올리기 실패 (${i}/3) — 그사이 다른 변경이 있어 다시 시도:`, String(e.stderr || e.message).trim());
    }
  }
} catch (e) {
  log('오류:', String(e.stderr || e.message).trim());
  process.exit(1);
}
