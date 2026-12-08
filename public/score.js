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
  return { XP_MAX, xpTable, dojoXp, unlimited, party };
});
