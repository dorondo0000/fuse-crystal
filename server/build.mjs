// index.html 의 LOGIC 블록을 그대로 꺼내 서버용 모듈(logic.gen.js)로 만든다 — 클라이언트와 같은 규칙으로 재생 검증
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const src = html.split('/*LOGIC-BEGIN*/')[1].split('/*LOGIC-END*/')[0];
const replay = `
// 입력 기록 [tick, 0=swap|1=ignite, a, b] 로 스코어 어택 한 판을 처음부터 다시 돌려 점수를 계산
export function replay(seed, log) {
  const N = CFG.W * CFG.H, lim = CFG.T_START + CFG.T_SCORE + 5; let prev = 0;
  for (const q of log) {
    if (!Array.isArray(q) || q.length < 4) return null;
    const [tk, ty, a, b] = q;
    if (!Number.isInteger(tk) || tk < prev || tk > lim || (ty !== 0 && ty !== 1) || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || a >= N || b < 0 || b >= N) return null;
    prev = tk;
  }
  const m = new Match(seed, { score: true }); let k = 0, g = 0;
  while (m.winner < 0 && g++ < lim) {
    while (k < log.length && log[k][0] <= m.tick) { const q = log[k++]; m.input(0, q[1] === 0 ? { t: 'swap', a: q[2], b: q[3] } : { t: 'ignite', i: q[2] }, q[0]); }
    m.step(); for (const bb of m.boards) bb.events.length = 0;
  }
  if (m.winner < 0) return null;
  const s = m.boards[0].stats; return { score: s.score, best: s.best, chains: s.chains };
}
`;
fs.writeFileSync(new URL('./logic.gen.js', import.meta.url), '// 자동 생성 파일 — node build.mjs (원본: ../index.html LOGIC 블록)\n' + src + '\nexport { CFG, Match, LOGIC_VER };\n' + replay);
console.log('logic.gen.js written');
