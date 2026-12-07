// Rebuilds the endgame sets in public/dojo.json.
// A bigame set holds the bigame plus every word with a shortest line through it; a family holds its root plus its bigame sets.
// usage: node tools/build-endgames.js <poople_dojo_data.json>   (the source file carries each word's difficulty)
const fs = require('fs'), path = require('path');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = path.join(__dirname, '../public/dojo.json'), dojo = JSON.parse(fs.readFileSync(out, 'utf8'));
const W = new Set(fs.readFileSync(path.join(__dirname, '../words.txt'), 'utf8').split(/\s+/).filter(Boolean));
const nb = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && W.has(y)) r.push(y); } return r; };
const D = new Map([['POOP', 0]]), q = ['POOP'];
for (const x of q) for (const y of nb(x)) if (!D.has(y)) { D.set(y, D.get(x) + 1); q.push(y); }
// Words missing from the source (THAT, first in its list) get the same formula with file index 0.
const diff = w => (src.words[w] ? src.words[w].diff : 0.3 * (1 - Math.min(nb(w).length, 12) / 12) + 0.2 * (D.get(w) - 1) / 10);
const order = ws => [...new Set(ws)].sort((a, b) => diff(a) - diff(b) || (a < b ? -1 : 1));
const memo = new Map(), via = x => { if (!memo.has(x)) { const s = new Set([x]); for (const y of nb(x)) if (D.get(y) === D.get(x) - 1) for (const r of via(y)) s.add(r); memo.set(x, s); } return memo.get(x); };
const all = q.filter(w => D.get(w) >= 2);
for (const g of Object.values(dojo.endgames)) {
  for (const f of Object.values(g.families)) {
    for (const b of Object.keys(f.bigames)) f.bigames[b] = order(all.filter(w => via(w).has(b)));
    f.all = order([f.root, ...Object.values(f.bigames).flat()]);
  }
  g.all = order(Object.values(g.families).flatMap(f => f.all));
}
fs.writeFileSync(out, JSON.stringify(dojo));
