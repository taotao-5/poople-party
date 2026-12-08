// Records test vectors from the website's own code into roblox/tests/vectors.json.
// The Luau tests (roblox/tests/run.luau) replay them, so the Roblox rules cannot drift from the website's.
// usage: node tools/roblox-vectors.js          (CI records a fresh file on every run, then runs the Luau tests against it)
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const WebSocket = require('ws');
const SCORE = require('../public/score.js');
const root = path.join(__dirname, '..');
const PORT = 3998, TARGET = 'POOP';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const words = [...new Set(fs.readFileSync(path.join(root, 'words.txt'), 'utf8').toUpperCase().split(/\s+/).filter(w => /^[A-Z]{4}$/.test(w)))];
const W = new Set(words);
const nbs = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && W.has(y)) r.push(y); } return r; };

// Games to play. Each round lists [player, action]; actions: opt (shortest path), detour (+2 words), giveup, timer (let the clock run out).
const GAMES = [
  { name: 'fastest', n: 3, settings: { mode: 'fastest', target: 2 }, rounds: [[[1, 'opt']], [[0, 'giveup'], [2, 'detour']], [[1, 'opt']]] },
  { name: 'fastest all give up', n: 2, settings: { mode: 'fastest', target: 1 }, rounds: [[[0, 'giveup'], [1, 'giveup']], [[0, 'opt']]] },
  { name: 'ranked', n: 3, settings: { mode: 'ranked', target: 7 }, rounds: [[[2, 'opt'], [0, 'detour'], [1, 'giveup']], [[0, 'opt'], [2, 'opt'], [1, 'opt']], [[1, 'opt'], [2, 'giveup'], [0, 'giveup']]] },
  { name: 'ranked auto target', n: 2, settings: null, mode: 'ranked', rounds: [[[0, 'opt'], [1, 'opt']], [[1, 'opt'], [0, 'giveup']]] },
  { name: 'shortest', n: 3, settings: { mode: 'shortest', target: 2, timeLimit: 5 }, rounds: [[[0, 'detour'], [1, 'opt'], [2, 'opt']], [[0, 'detour'], [1, 'giveup'], [2, 'giveup']], [[1, 'opt'], [0, 'timer']]] },
  { name: 'golf', n: 2, settings: { mode: 'golf', rounds: 3, timeLimit: 5 }, rounds: [[[0, 'opt'], [1, 'detour']], [[0, 'giveup'], [1, 'opt']], [[0, 'detour'], [1, 'timer']]] },
  { name: 'fts first only', n: 2, settings: { mode: 'fts', target: 4, bonusTime: 5 }, rounds: [[[0, 'opt'], [1, 'giveup']], [[1, 'detour'], [0, 'timer']]] },
  { name: 'fts beaten', n: 3, settings: { mode: 'fts', target: 2, bonusTime: 5 }, rounds: [[[0, 'detour'], [1, 'opt'], [2, 'opt']], [[0, 'opt'], [1, 'detour'], [2, 'giveup']], [[2, 'detour'], [1, 'detour'], [0, 'giveup']], [[1, 'opt'], [0, 'opt'], [2, 'opt']]] },
  { name: 'undo off', n: 2, settings: { mode: 'ranked', target: 3, undo: false }, rounds: [[[0, 'undo'], [0, 'opt'], [1, 'opt']]] },
  { name: 'undo on', n: 2, settings: { mode: 'golf', rounds: 1, timeLimit: 5 }, rounds: [[[0, 'undo'], [0, 'opt'], [1, 'giveup']]] },
];

function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}`);
  const c = { ws, s: null, send: m => ws.send(JSON.stringify(m)) };
  ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'state') c.s = m; });
  c.me = () => c.s.players.find(p => p.id === c.s.you);
  c.until = async f => { for (let i = 0; i < 2000; i++) { if (c.s && f(c.s)) return; await sleep(5); } throw new Error('timeout waiting for state'); };
  return new Promise(r => ws.on('open', () => r(c)));
}
function solve(start) {
  const prev = new Map([[start, null]]), q = [start];
  for (const x of q) for (const y of nbs(x)) if (!prev.has(y)) { prev.set(y, x); q.push(y); }
  const p = []; for (let x = TARGET; x !== start; x = prev.get(x)) p.unshift(x);
  return p;
}
const snap = (c, ids) => ({
  state: c.s.state, round: c.s.round, gameOver: c.s.gameOver, winners: c.s.winners.map(id => ids.indexOf(id)).sort(), shortest: c.s.shortest, target: c.s.settings.target,
  first: c.s.first ? { p: ids.indexOf(c.s.first.id), len: c.s.first.len } : null,
  players: ids.map(id => { const p = c.s.players.find(q => q.id === id); return { score: p.score, roundPoints: p.roundPoints, status: p.status, count: p.count, path: p.path }; }),
});

async function game(g) {
  const cs = [await client()];
  cs[0].send({ t: 'create', name: 'A' });
  await cs[0].until(s => s.code);
  for (let i = 1; i < g.n; i++) { const c = await client(); c.send({ t: 'join', name: 'ABCD'[i], code: cs[0].s.code }); await c.until(s => s.code); cs.push(c); }
  await cs[0].until(s => s.players.length === g.n);
  const sent = g.settings ? { playerLimit: 4, mode: 'fastest', timeLimit: 60, bonusTime: 30, target: 5, rounds: 5, undo: true, ...g.settings } : { ...cs[0].s.settings, mode: g.mode };
  cs[0].send({ t: 'settings', settings: sent });
  await cs[0].until(s => s.settings.mode === sent.mode && (!g.settings || s.settings.target === sent.target));
  const ids = cs[0].s.players.map(p => p.id), out = { name: g.name, n: g.n, settings: sent, lobbyTarget: cs[0].s.settings.target, rounds: [] };
  cs[0].send({ t: 'start' });
  for (let r = 0; r < g.rounds.length; r++) {
    for (const c of cs) await c.until(s => s.state === 'playing' && s.round === r + 1);
    const start = cs[0].s.startWord, ops = [];
    const op = async (i, m, done) => { ops.push({ p: i, ...m }); cs[i].send(m); await cs[i].until(done); };
    for (const [i, act] of g.rounds[r]) {
      const c = cs[i];
      if (c.s.state !== 'playing') break;
      const len = () => c.me().path.length, last = () => c.me().path[len() - 1];
      if (act === 'giveup') await op(i, { t: 'giveup' }, s => c.me().status === 'gaveup' || s.state !== 'playing');
      else if (act === 'timer') { ops.push({ t: 'timer' }); await c.until(s => s.state === 'roundEnd'); }
      else if (act === 'undo') {
        const w = nbs(last())[0], n = len();
        await op(i, { t: 'word', word: w }, () => len() === n + 1);
        ops.push({ p: i, t: 'undo' }); c.send({ t: 'undo' }); await sleep(60);
      } else {
        if (act === 'detour') { const w = nbs(start)[0]; await op(i, { t: 'word', word: w }, () => last() === w); await op(i, { t: 'word', word: start }, () => last() === start && len() === 3); }
        for (const w of solve(last())) await op(i, { t: 'word', word: w }, s => last() === w || s.state !== 'playing');
      }
    }
    if (cs[0].s.state === 'playing') { ops.push({ t: 'timer' }); }
    for (const c of cs) await c.until(s => s.state === 'roundEnd' && s.round === r + 1);
    out.rounds.push({ start, ops, end: snap(cs[0], ids) });
    if (cs[0].s.gameOver) {
      for (const c of cs) await c.until(s => s.state === 'gameEnd');
      out.final = ids.map(id => { const st = { ...cs[0].s.players.find(p => p.id === id).stats }; delete st.time; delete st.best; return st; });
      break;
    }
  }
  cs.forEach(c => c.ws.close());
  return out;
}

function rules() {
  const D = new Map([[TARGET, 0]]), N = new Map(), q = [TARGET];
  for (let h = 0; h < q.length; h++) { const x = q[h]; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (W.has(y) && !D.has(y)) { D.set(y, D.get(x) + 1); N.set(y, x); q.push(y); } } }
  const starts = q.filter(w => D.get(w) >= 2);
  const pool = starts.filter(w => D.get(w) >= 4 && D.get(w) <= 7).sort(), gcd = (a, b) => (b ? gcd(b, a % b) : a);
  let k = 7919; while (gcd(k, pool.length) !== 1) k++;
  const daily = n => pool[(((n * k + 1234) % pool.length) + pool.length) % pool.length];
  const dayNo = t => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(t)).split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 8)) / 864e5) + 1; };
  const closer = w => nbs(w).filter(y => D.get(y) === D.get(w) - 1);
  const cnt = new Map([[TARGET, 1]]), count = x => { if (!cnt.has(x)) cnt.set(x, closer(x).reduce((a, y) => a + count(y), 0)); return cnt.get(x); };
  const sample = starts.filter((_, i) => i % 37 === 0);
  const times = ['2026-12-08T06:00:00Z', '2026-12-08T05:59:59Z', '2027-03-14T07:59:00Z', '2027-03-14T08:01:00Z', '2027-07-04T04:59:00Z', '2027-07-04T05:01:00Z', '2027-11-07T06:59:00Z', '2027-11-07T07:01:00Z', '2028-02-29T12:00:00Z', '2031-01-01T05:59:00Z'].map(s => Date.parse(s) / 1000);
  const dojo = JSON.parse(fs.readFileSync(path.join(root, 'public/dojo.json'), 'utf8')), T = SCORE.xpTable(dojo, D);
  const keys = Object.keys(T.sets), st = {};
  keys.forEach((k, i) => { st[k] = {}; T.sets[k].forEach((w, j) => { const v = 'gyr-'[(i + j) % 4]; if (v !== '-') st[k][w] = v; }); });
  const N0 = starts.length, bits = Array.from({ length: N0 }, (_, i) => (i % 3 ? '0' : '1')).join('');
  const parties = [null, { games: 0 }, { games: 1, wins: 1, rounds: 3, solved: 3, words: 12, pover: 0, ms: 20000 }, { games: 4, wins: 1, rounds: 20, solved: 11, words: 70, pover: 9, ms: 400000 }, { games: 2, wins: 0, rounds: 5, solved: 0, words: 0, pover: 0, ms: 0 }, { games: 7, wins: 3, rounds: 30, solved: 22, words: 110, pover: 31, ms: 150500 }];
  return {
    words: words.length, reach: D.size, starts: starts.length, startsHead: starts.slice(0, 40),
    sample: sample.map(w => ({ w, d: D.get(w), next: N.get(w), closer: closer(w), lines: count(w) })),
    daily: Array.from({ length: 60 }, (_, i) => daily(i * 7 + 1)), days: times.map(t => [t, dayNo(t * 1000)]),
    xp: { total: T.total, sets: keys.length, st, value: SCORE.dojoXp(T, st), one: SCORE.dojoXp(T, { [keys[0]]: { [T.sets[keys[0]][0]]: 'g' } }) },
    unlimited: [[null, N0], [{ done: bits, cycles: 2 }, N0], [{ done: 'x', cycles: 1.5 }, N0], [{ done: '0101', cycles: 0 }, 4]].map(([u, n]) => ({ u, n, r: SCORE.unlimited(u, n) })),
    party: parties.map(s => ({ s, v: SCORE.party(s) })),
  };
}

(async () => {
  // A fixed seed is not possible (the server picks start words itself), so the file records the words it picked.
  const srv = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, PORT, COUNTDOWN_MS: 30, ROUND_END_MS: 80, GRACE_MS: 30, ACCOUNTS_TEST: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    await sleep(600);
    const games = [];
    for (const g of GAMES) games.push(await game(g));
    fs.writeFileSync(path.join(root, 'roblox/tests/vectors.json'), JSON.stringify({ rules: rules(), games }, null, 1) + '\n');
    console.log(`wrote ${games.length} games to roblox/tests/vectors.json`);
  } finally { srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
