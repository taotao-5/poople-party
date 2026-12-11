// Precomputes node positions for the Poople graph page into public/graph.json: for all words and for each endgame family,
// one layout with dots sized by connections (all / p) and one with dots sized by total lines (allL / pl).
// usage: npm i --no-save d3-force && node tools/build-graph.js
const fs = require('fs'), path = require('path'), d3 = require('d3-force');
const words = [...new Set(fs.readFileSync(path.join(__dirname, '../words.txt'), 'utf8').toUpperCase().split(/\s+/).filter(w => /^[A-Z]{4}$/.test(w)))];
const W = new Set(words), idx = new Map(words.map((w, i) => [w, i]));
const nb = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && W.has(y)) r.push(y); } return r; };
const deg = new Map(words.map(w => [w, nb(w).length]));
// Dot sizes; keep in sync with public/graph.js.
const radDeg = w => (w === 'POOP' ? 110 : 3 + 0.8 * deg.get(w));
// Lines through a word: shortest lines to POOP from any start word that pass through it.
const DIST = new Map([['POOP', 0]]); { const q = ['POOP']; for (const x of q) for (const y of nb(x)) if (!DIST.has(y)) { DIST.set(y, DIST.get(x) + 1); q.push(y); } }
const reach = [...DIST.keys()], down = new Map([['POOP', 1]]), up = new Map(), lines = new Map();
for (const w of reach) if (w !== 'POOP') down.set(w, nb(w).reduce((a, y) => a + (DIST.get(y) === DIST.get(w) - 1 ? down.get(y) : 0), 0));
for (const w of [...reach].reverse()) up.set(w, nb(w).reduce((a, y) => a + (DIST.get(y) === DIST.get(w) + 1 ? up.get(y) : 0), 1));
for (const w of reach) if (w !== 'POOP') lines.set(w, up.get(w) * down.get(w));
const topLines = Math.max(...lines.values());
const radLines = w => (w === 'POOP' ? 110 : 3 + 30 * Math.pow((lines.get(w) || 0) / topLines, 0.3));

function sim(ws, pin, rad) {
  const set = new Set(ws), nodes = ws.map(w => ({ w, r: rad(w), ...(w === pin ? { fx: 0, fy: 0 } : {}) }));
  const links = []; for (const w of ws) for (const y of nb(w)) if (w < y && set.has(y)) links.push({ source: w, target: y });
  const s = d3.forceSimulation(nodes).stop()
    .force('link', d3.forceLink(links).id(n => n.w).distance(l => 10 + l.source.r + l.target.r).strength(l => 1 / Math.min(l.source.r, l.target.r)))
    .force('charge', d3.forceManyBody().strength(n => -12 - n.r * 3).distanceMax(700))
    .force('collide', d3.forceCollide(n => n.r + 3).iterations(2))
    .force('x', d3.forceX().strength(0.04)).force('y', d3.forceY().strength(0.04));
  s.tick(500);
  return nodes;
}
// The piece holding POOP goes in the middle; other pieces ring it, and words with no links form the outermost ring.
function layout(ws, rad) {
  const set = new Set(ws), seen = new Set(), comps = [];
  for (const w of ws) if (!seen.has(w)) { const q = [w]; seen.add(w); for (const x of q) for (const y of nb(x)) if (set.has(y) && !seen.has(y)) { seen.add(y); q.push(y); } comps.push(q); }
  comps.sort((a, b) => b.includes('POOP') - a.includes('POOP') || b.length - a.length);
  const pos = new Map(), ext = ns => Math.max(...ns.map(n => Math.hypot(n.x, n.y) + n.r));
  const main = sim(comps[0], 'POOP', rad); for (const n of main) pos.set(n.w, [n.x, n.y]);
  let R = ext(main) + 40;
  const ring = (items, size) => {
    if (!items.length) return;
    const total = items.reduce((a, it) => a + size(it), 0), r = Math.max(R + Math.max(...items.map(size)) / 2, total / (2 * Math.PI));
    let a = 0;
    for (const it of items) { const da = size(it) / total * 2 * Math.PI; it.place(r * Math.cos(a + da / 2), r * Math.sin(a + da / 2)); a += da; }
    R = r + Math.max(...items.map(size)) / 2 + 30;
  };
  const small = comps.slice(1).filter(c => c.length > 1).map(c => { const ns = sim(c, null, rad), e = ext(ns); return { e, place: (x, y) => { for (const n of ns) pos.set(n.w, [n.x + x, n.y + y]); } }; });
  ring(small, it => it.e * 2 + 24);
  ring(comps.slice(1).filter(c => c.length === 1).map(c => ({ place: (x, y) => pos.set(c[0], [x, y]) })), () => 26);
  return ws.flatMap(w => pos.get(w).map(Math.round));
}

const dojo = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/dojo.json'), 'utf8'));
const out = { words, all: layout(words, radDeg), allL: layout(words, radLines), fams: {} };
for (const g of Object.values(dojo.endgames)) for (const f of Object.values(g.families)) {
  const ws = ['POOP', ...f.all];
  out.fams[f.root] = { i: ws.map(w => idx.get(w)), p: layout(ws, radDeg), pl: layout(ws, radLines) };
}
fs.writeFileSync(path.join(__dirname, '../public/graph.json'), JSON.stringify(out));
