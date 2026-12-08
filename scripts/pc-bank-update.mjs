// 은행 대출금리(주담대·전세) PC 자동 수집 (Windows 작업 스케줄러에서 실행)
//
// GitHub Actions(.github/workflows/bank-rates.yml)도 같은 일을 하지만, findsr.kr 이 해외 IP를 막거나
// GitHub 예약 실행이 빠지는 날을 대비해 국내 IP 인 이 PC에서도 수집해 GitHub에 올림. 값이 같으면 아무것도 안 함.
//
// 작업 폴더(%LOCALAPPDATA%\dsr-bank-bot)에 저장소를 따로 받아서 사용 → 평소 작업 폴더는 건드리지 않음.
// 등록: pwsh -ExecutionPolicy Bypass -File scripts\register-pc-bank-task.ps1
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const REMOTE = 'https://github.com/splee74/DSR.git';
const DIR = path.join(process.env.LOCALAPPDATA || process.env.HOME, 'dsr-bank-bot');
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
      out = execFileSync(process.execPath, ['scripts/fetch-bank-rates.mjs'], { cwd: DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) { out = (e.stdout || '') + (e.stderr || ''); }
    const saved = (out.match(/^저장: .*$/m) || [''])[0], failed = (out.match(/^실패: .*$/m) || [''])[0];
    if (!git('status', '--porcelain', '--', 'rates.json')) { log('변경 없음', failed); break; }
    git('commit', '-q', '-am', '은행 금리 자동 업데이트 (PC 수집)');
    try {
      git('push', '-q', 'origin', 'HEAD:main');
      log('올림 완료 —', saved.slice(0, 600), failed);
      break;
    } catch (e) {
      log(`올리기 실패 (${i}/3) — 그사이 다른 변경이 있어 다시 시도:`, String(e.stderr || e.message).trim());
    }
  }
} catch (e) {
  log('오류:', String(e.stderr || e.message).trim());
  process.exit(1);
}
