// FUSE CRYSTAL 순위표 API (Cloudflare Worker + D1)
//  GET  /top?board=score|daily:YYYYMMDD&limit=20&pid=...  → {top:[{nick,score,best,ts}], total, me:{rank,score}|null}
//  POST /submit {ver,board,seed,nick,pid,score,log}       → 서버가 입력 기록으로 판을 다시 돌려 점수가 맞을 때만 저장
import { replay, LOGIC_VER } from './logic.gen.js';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const ymd = d => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
function boardOk(board, forSubmit) {
  if (board === 'score') return true;
  const m = /^daily:(\d{8})$/.exec(board); if (!m) return false; if (!forSubmit) return true;
  const now = Date.now(); return [-1, 0, 1].map(k => ymd(new Date(now + k * 864e5))).includes(+m[1]); // 시간대 차이 ±1일 허용
}
// 목록 정렬(점수 내림차순, 같으면 먼저 기록한 사람 우선)과 같은 기준으로 순위 계산
async function rankOf(DB, board, score, ts) { return (await DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=? AND (score>? OR (score=? AND ts<?))').bind(board, score, score, ts).first()).n + 1; }
async function total(DB, board) { return (await DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board=?').bind(board).first()).n; }
export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    const u = new URL(req.url);
    try {
      if (u.pathname === '/top' && req.method === 'GET') {
        const board = u.searchParams.get('board') || ''; if (!boardOk(board, false)) return json({ error: 'board' }, 400);
        const lim = Math.max(1, Math.min(50, +u.searchParams.get('limit') || 20));
        const top = (await env.DB.prepare('SELECT nick,score,best,ts FROM scores WHERE board=? ORDER BY score DESC, ts ASC LIMIT ?').bind(board, lim).all()).results;
        let me = null; const pid = clean(u.searchParams.get('pid'), 40);
        if (pid) { const r = await env.DB.prepare('SELECT score,ts FROM scores WHERE board=? AND pid=?').bind(board, pid).first(); if (r) me = { score: r.score, rank: await rankOf(env.DB, board, r.score, r.ts) }; }
        return json({ top, total: await total(env.DB, board), me });
      }
      if (u.pathname === '/submit' && req.method === 'POST') {
        if (+(req.headers.get('content-length') || 0) > 80000) return json({ error: 'too big' }, 413);
        const b = await req.json();
        if (b.ver !== LOGIC_VER) return json({ error: 'version', need: LOGIC_VER }, 409);
        const board = String(b.board || ''), nick = clean(b.nick, 10), pid = clean(b.pid, 40), seed = b.seed | 0;
        if (!boardOk(board, true) || !nick || pid.length < 8) return json({ error: 'bad request' }, 400);
        if (board.startsWith('daily:') && seed !== +board.slice(6)) return json({ error: 'seed' }, 400);
        if (!Array.isArray(b.log) || b.log.length > 4000) return json({ error: 'log' }, 400);
        const r = replay(seed, b.log); if (!r) return json({ error: 'log' }, 400);
        if (r.score !== b.score) return json({ error: 'mismatch', server: r.score }, 422);
        if (r.score <= 0) return json({ error: 'zero' }, 400);
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO scores(board,pid,nick,score,best,chains,seed,log,ts) VALUES(?,?,?,?,?,?,?,?,?)
            ON CONFLICT(board,pid) DO UPDATE SET score=excluded.score,best=excluded.best,chains=excluded.chains,seed=excluded.seed,log=excluded.log,ts=excluded.ts
            WHERE excluded.score>scores.score`).bind(board, pid, nick, r.score, r.best, r.chains, seed, JSON.stringify(b.log), Date.now()),
          env.DB.prepare('UPDATE scores SET nick=? WHERE board=? AND pid=?').bind(nick, board, pid),
        ]);
        const mine = await env.DB.prepare('SELECT score,ts FROM scores WHERE board=? AND pid=?').bind(board, pid).first();
        return json({ ok: true, score: r.score, best: mine.score, improved: mine.score === r.score, rank: await rankOf(env.DB, board, mine.score, mine.ts), total: await total(env.DB, board) });
      }
      return json({ error: 'not found' }, 404);
    } catch (e) { return json({ error: 'server' }, 500); }
  },
};
