// Start-word picking, the language filter and favourite-endgame counting, shared by the browser and the server.
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.PICK = make(); })(this, function () {
  const TARGET = 'POOP', RECENT = 5, TRIES = 40;
  const DEFAULT_BAD = ['ANAL', 'ANUS', 'ARSE', 'BOOB', 'CLIT', 'COCK', 'DICK', 'JIZZ', 'NAZI', 'PISS', 'PORN', 'SEXY', 'SHIT', 'TITS', 'WANK'];
  // The site owner can change the list from the admin panel; every picker then forgets what it worked out from the old one.
  const BAD = new Set(DEFAULT_BAD), resets = [];
  const setBad = list => { BAD.clear(); for (const w of list) BAD.add(w); for (const f of resets) f(); };
  const mask = (w, on) => (on && BAD.has(w) ? '****' : w);
  // DIST: Map word -> steps to POOP.
  return Object.assign(function (DIST) {
    const closerMemo = new Map();
    const closer = w => {
      let r = closerMemo.get(w);
      if (r) return r;
      r = [];
      const d = DIST.get(w);
      for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
        const y = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1);
        if (DIST.get(y) === d - 1) r.push(y);
      }
      closerMemo.set(w, r);
      return r;
    };
    // Language filter: a word stays only if it is clean and some shortest line from it uses clean words only,
    // so a filtered game never needs more steps than an unfiltered one.
    const okMemo = new Map([[TARGET, true]]);
    resets.push(() => { okMemo.clear(); okMemo.set(TARGET, true); });
    const clean = w => {
      if (!okMemo.has(w)) okMemo.set(w, DIST.has(w) && !BAD.has(w) && closer(w).some(clean));
      return okMemo.get(w);
    };
    const cleanPath = w => { const p = [w]; while (p[p.length - 1] !== TARGET) p.push(closer(p[p.length - 1]).find(clean)); return p; };
    // Semi-random: the "middle" of a word is every word on its shortest lines after the start and before the
    // last two words ahead of POOP. Two starts are similar when most of the smaller middle is in the other,
    // so a shared ending or root alone never counts. A start 3 steps or fewer from POOP has no middle, so
    // its whole line (every word after the start and before POOP) is compared instead. A start that lies on
    // another's shortest lines is always similar to it.
    const SHORT = 3;
    const midMemo = new Map(), lineMemo = new Map();
    const line = w => {
      let s = lineMemo.get(w);
      if (!s) { s = new Set(); for (const c of closer(w)) if (c !== TARGET) { s.add(c); for (const x of line(c)) s.add(x); } lineMemo.set(w, s); }
      return s;
    };
    const part = w => (DIST.get(w) <= SHORT ? line(w) : mid(w));
    // Two short starts with exactly the same lines (JUMP and HUMP) never follow each other.
    const same = (a, b) => { if (a === b) return true; if (DIST.get(a) > SHORT || DIST.get(b) > SHORT) return false; const A = line(a), B = line(b); if (A.size !== B.size) return false; for (const x of A) if (!B.has(x)) return false; return true; };
    const mid = w => {
      let s = midMemo.get(w);
      if (!s) { s = new Set(); for (const c of closer(w)) if (DIST.get(c) >= 3) { s.add(c); for (const x of mid(c)) s.add(x); } midMemo.set(w, s); }
      return s;
    };
    const bodyMemo = new Map();
    const body = w => { let s = bodyMemo.get(w); if (!s) { s = new Set([...line(w)].filter(x => DIST.get(x) >= 2)); bodyMemo.set(w, s); } return s; };
    const similar = (a, b) => {
      if (a === b) return true;
      // One start sits on the other's shortest lines (CEDE goes through COME).
      if (line(a).has(b) || line(b).has(a)) return true;
      const sa = DIST.get(a) <= SHORT, sb = DIST.get(b) <= SHORT;
      // A short start against a long one: both whole lines, less the last word before POOP.
      let A = sa === sb ? part(a) : body(a), B = sa === sb ? part(b) : body(b);
      if (A.size > B.size) [A, B] = [B, A];
      if (!A.size) return false;
      let n = 0; for (const x of A) if (B.has(x)) n++;
      return n * 2 > A.size;
    };
    const fresh = (w, recent) => !recent.some(r => similar(w, r));
    // One start from pool, avoiding lines like the last few given. recent is updated in place.
    function pick(pool, recent, trueRandom) {
      let w = pool[Math.floor(Math.random() * pool.length)];
      if (!trueRandom) {
        for (let i = 0; i < TRIES && !fresh(w, recent); i++) w = pool[Math.floor(Math.random() * pool.length)];
        const last = recent[recent.length - 1];
        if (last && same(w, last)) { const rest = pool.filter(x => !same(x, last)); if (rest.length) w = rest[Math.floor(Math.random() * rest.length)]; }
      }
      recent.push(w); while (recent.length > RECENT) recent.shift();
      return w;
    }
    // Shuffles q, then (unless trueRandom) moves words back so similar lines are not close together.
    function shuffle(q, trueRandom) {
      for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
      if (trueRandom) return q;
      for (let i = 1; i < q.length; i++) {
        const recent = q.slice(Math.max(0, i - RECENT), i);
        let j = i;
        while (j < Math.min(q.length, i + TRIES) && !fresh(q[j], recent)) j++;
        // Nothing fresh nearby: at least never put two identical short lines next to each other.
        if (j === Math.min(q.length, i + TRIES)) { j = i; while (j < q.length && same(q[j], q[i - 1])) j++; }
        if (j < q.length && j !== i) [q[i], q[j]] = [q[j], q[i]];
      }
      return q;
    }
    // Favourite endgames: the bigames (words two steps from POOP) on the shortest lines from w.
    const bgMemo = new Map();
    const bigames = w => {
      let s = bgMemo.get(w);
      if (!s) { s = new Set(); if (DIST.get(w) === 2) s.add(w); else for (const c of closer(w)) for (const x of bigames(c)) s.add(x); bgMemo.set(w, s); }
      return s;
    };
    // A finished path counts toward favourites only when the player had a choice: several bigames were on
    // shortest lines, or they went through one that was not. fav: { WORD: [used, offered] }.
    function countFav(fav, path) {
      const start = path[0], used = path[path.length - 3];
      if (path[path.length - 1] !== TARGET || !(DIST.get(start) >= 3) || DIST.get(used) !== 2) return false;
      const opts = bigames(start);
      if (opts.size < 2 && opts.has(used)) return false;
      for (const o of new Set([...opts, used])) { const f = fav[o] || (fav[o] = [0, 0]); f[1]++; if (o === used) f[0]++; }
      return true;
    }
    return { closer, clean, cleanPath, similar, pick, shuffle, bigames, countFav };
  }, { BAD, DEFAULT_BAD, setBad, mask, RECENT,
    // Ranked by how often a bigame was chosen when it was an option, steadied so one lucky use does not top the list.
    topFav(fav, n) {
      return Object.entries(fav || {}).filter(([w, f]) => /^[A-Z]{4}$/.test(w) && Array.isArray(f) && f[0] > 0)
        .map(([w, f]) => ({ word: w, used: f[0], offered: f[1], rate: f[0] / (f[1] + 2) }))
        .sort((a, b) => b.rate - a.rate || b.used - a.used || (a.word < b.word ? -1 : 1)).slice(0, n || 5);
    } });
});
