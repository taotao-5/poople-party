// Leaderboard scoring, shared by the browser (to show your own numbers) and the server (to rank accounts).
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.SCORE = make(); })(this, function () {
  const XP_MAX = 1000;
  // Dojo XP: every word of every lesson, drill, opening and endgame set is worth its distance from POOP,
  // scaled so that everything Complete is XP_MAX. Complete earns a word in full, Practicing half.
  function xpTable(d, DIST) {
    const sets = {}, w = x => DIST.get(x) || 0;
    for (const tier of Object.values(d.lessons)) for (const k of Object.keys(tier)) sets['lessons.' + k] = tier[k];
    for (const k of Object.keys(d.drills)) sets['drills.' + k] = d.drills[k];
    for (const k of Object.keys(d.openings)) sets['openings.' + k] = d.openings[k];
    sets.eg = [...new Set(Object.values(d.endgames).flatMap(g => g.all))];
    let total = 0;
    for (const ws of Object.values(sets)) for (const x of ws) total += w(x);
    return { sets, total, w };
  }
  function dojoXp(T, st) {
    let got = 0;
    if (st && typeof st === 'object') for (const k of Object.keys(T.sets)) {
      const s = st[k];
      if (s && typeof s === 'object') for (const x of T.sets[k]) got += s[x] === 'g' ? T.w(x) : s[x] === 'y' ? T.w(x) / 2 : 0;
    }
    return T.total ? Math.round(got / T.total * XP_MAX * 100) / 100 : 0;
  }
  // Unlimited: `done` is a string of 0/1, one per start word in alphabetical order; `cycles` counts full passes.
  function unlimited(u, n) {
    const done = u && typeof u.done === 'string' && u.done.length === n && /^[01]*$/.test(u.done) ? u.done : '0'.repeat(n);
    const cycles = u && Number.isInteger(u.cycles) && u.cycles > 0 ? Math.min(u.cycles, 100000) : 0;
    let c = 0; for (let i = 0; i < n; i++) if (done[i] === '1') c++;
    return { done, cycles, left: n - c, total: cycles * n + c };
  }
  // Party score, 1 to 1000: 35% win rate, 25% rounds solved, 20% shortest-path rate, 20% speed.
  const FAST = 0.5; // words per second that earns the whole speed share
  function party(s) {
    if (!s || !(s.games > 0)) return 0;
    const r = (a, b) => (b > 0 ? Math.max(0, Math.min(1, a / b)) : 0);
    const parts = { win: r(s.wins, s.games), solve: r(s.solved, s.rounds), path: r((s.words || 0) - (s.pover || 0), s.words || 0), speed: r((s.words || 0) / ((s.ms || 0) / 1000 || Infinity), FAST) };
    return Math.max(1, Math.round(1000 * (0.35 * parts.win + 0.25 * parts.solve + 0.2 * parts.path + 0.2 * parts.speed)));
  }
  // Progress merge: a is this browser's saved progress, b the account's copy (both JSON text or objects).
  // The result keeps whichever side is further along, field by field; a is returned unchanged where b adds nothing.
  const obj = x => { if (typeof x === 'string') { try { x = JSON.parse(x); } catch { x = null; } } return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; };
  const RANK = { r: 1, y: 2, g: 3 };
  function mergeDojo(a, b) {
    a = JSON.parse(JSON.stringify(obj(a))); b = obj(b);
    for (const [k, v] of Object.entries(b)) if (!(k in a) && !['st', 'unl', 'fav', 'run'].includes(k)) a[k] = v;
    for (const [set, ws] of Object.entries(obj(b.st))) {
      const mine = (a.st = obj(a.st))[set] = obj(a.st[set]);
      for (const [w, g] of Object.entries(obj(ws))) if (RANK[g] && !(RANK[mine[w]] >= RANK[g])) mine[w] = g;
    }
    // Unlimited: the higher lap wins; on the same lap a word solved on either side is solved.
    const cyc = u => (u && Number.isInteger(u.cycles) && u.cycles > 0 ? u.cycles : 0), bits = u => (u && typeof u.done === 'string' && /^[01]*$/.test(u.done) ? u.done : '');
    if (b.unl && (cyc(b.unl) > cyc(a.unl) || !bits(a.unl))) { if (bits(b.unl)) a.unl = { done: bits(b.unl), cycles: cyc(b.unl) }; }
    else if (b.unl && cyc(b.unl) === cyc(a.unl) && bits(b.unl).length === bits(a.unl).length) {
      const x = bits(a.unl), y = bits(b.unl); let done = '';
      for (let i = 0; i < x.length; i++) done += x[i] === '1' || y[i] === '1' ? '1' : '0';
      if (done !== x) a.unl = done.includes('0') ? { done, cycles: cyc(a.unl) } : { done: '0'.repeat(done.length), cycles: cyc(a.unl) + 1 };
    }
    for (const [w, f] of Object.entries(obj(b.fav))) if (Array.isArray(f)) {
      const m = (a.fav = obj(a.fav))[w] || (a.fav[w] = [0, 0]);
      for (const i of [0, 1]) if (f[i] > (m[i] || 0)) m[i] = f[i];
    }
    // A half-finished run of a set: the one further in.
    for (const [id, r] of Object.entries(obj(b.run))) { const m = (a.run = obj(a.run))[id]; if (r && r.i > 0 && !(m && m.i >= r.i)) a.run[id] = r; }
    return a;
  }
  function mergeDaily(a, b) {
    a = JSON.parse(JSON.stringify(obj(a))); b = obj(b);
    const n = v => (typeof v === 'number' ? v : 0);
    for (const k of ['max', 'played']) if (n(b[k]) > n(a[k])) a[k] = b[k];
    if (n(b.last) > n(a.last) || (n(b.last) === n(a.last) && n(b.streak) > n(a.streak))) { a.last = b.last; a.streak = b.streak; }
    const len = d => (Array.isArray(d.path) ? d.path.length : 0);
    if (n(b.day) > n(a.day) || (n(b.day) === n(a.day) && !a.done && (b.done || len(b) > len(a)))) { a.day = b.day; a.path = b.path; a.done = b.done; }
    return a;
  }
  return { XP_MAX, xpTable, dojoXp, unlimited, party, mergeDojo, mergeDaily };
});
