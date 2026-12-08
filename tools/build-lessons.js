// Rebuilds the lesson and opening sets in public/dojo.json.
// usage: node tools/build-lessons.js <poople_dojo_data.json>   (the data file supplies each word's commonness rank and difficulty)
const fs = require('fs'), path = require('path');
const src = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const out = path.join(__dirname, '../public/dojo.json'), dojo = JSON.parse(fs.readFileSync(out, 'utf8'));
const W = new Set(fs.readFileSync(path.join(__dirname, '../words.txt'), 'utf8').split(/\s+/).filter(Boolean));
const nb = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && W.has(y)) r.push(y); } return r; };
const D = new Map([['POOP', 0]]), q = ['POOP'];
for (const x of q) for (const y of nb(x)) if (!D.has(y)) { D.set(y, D.get(x) + 1); q.push(y); }
const closer = w => nb(w).filter(y => D.get(y) === D.get(w) - 1);
const rank = w => (src.words[w] ? src.words[w].rank : W.size / 2), diff = w => (src.words[w] ? src.words[w].diff : 0.5);
const order = ws => [...new Set(ws)].sort((a, b) => diff(a) - diff(b) || (a < b ? -1 : 1));
const R = q.filter(w => D.get(w) >= 2), pick = f => order(R.filter(f));
const V = new Set('AEIOU'), pat = w => [...w].map(c => (V.has(c) ? 'V' : 'C')).join('');
const old = { ...dojo.decision_making, ...dojo.openings, ...Object.assign({}, ...Object.values(dojo.lessons || {})) };
const sets = {
  ...Object.fromEntries(['letter_Q', 'letter_X', 'letter_Z', 'letter_J', 'letter_V', 'plural_S_ending_dist4plus', 'vowel_starting', 'super_hubs_top50_by_shortest_paths', 'gateway_words_top30',
    'one_way_down', 'long_haul_dist8plus', 'distance_5', 'distance_6', 'distance_7'].map(k => [k, old[k]])),
  ...Object.fromEntries(['CVCV', 'CVVC', 'CCVC', 'VCVC'].map(p => ['pattern_' + p, pick(w => pat(w) === p)])),
  ends_E: pick(w => w[3] === 'E'), ends_Y: pick(w => w[3] === 'Y'), ends_O: pick(w => w[3] === 'O'), starts_Y: pick(w => w[0] === 'Y'),
  double_letters: pick(w => /(.)\1/.test(w)), no_vowels: pick(w => ![...w].some(c => V.has(c))),
};
// Tiers come from a measured difficulty, easiest first: the cost of a word's easiest shortest line (each step costs how obscure the
// next word is plus how few of the neighbours are closer), averaged over the set, plus the same cost counting each step once per set.
const memo = new Map(), step = (x, y) => rank(y) / W.size + 0.5 * (1 - closer(x).length / nb(x).length);
const best = w => { if (w === 'POOP') return [0, []]; if (!memo.has(w)) memo.set(w, closer(w).map(y => [step(w, y) + best(y)[0], [y, ...best(y)[1]]]).sort((a, b) => a[0] - b[0])[0]); return memo.get(w); };
const score = ws => {
  const seen = new Set(); let raw = 0, once = 0;
  for (const w of ws) { raw += best(w)[0]; let x = w; for (const y of best(w)[1]) { if (!seen.has(x + y)) { seen.add(x + y); once += step(x, y); } x = y; } }
  return (raw + once) / ws.length;
};
const ranked = Object.keys(sets).sort((a, b) => score(sets[a]) - score(sets[b])), per = Math.ceil(ranked.length / 4);
dojo.lessons = Object.fromEntries(['novice', 'intermediate', 'expert', 'master'].map((t, i) => [t, Object.fromEntries(ranked.slice(i * per, (i + 1) * per).map(k => [k, sets[k]]))]));
// Rare first word: the opening has to start with an obscure word (last quarter of the list by commonness).
const obscure = w => rank(w) >= 0.75 * W.size;
dojo.openings = { forced_one_neighbor: old.forced_one_neighbor, two_door_two_neighbors: old.two_door_two_neighbors, rare_first_word: pick(w => D.get(w) >= 5 && closer(w).every(obscure)) };
delete dojo.decision_making;
fs.writeFileSync(out, JSON.stringify(dojo));
for (const [t, s] of Object.entries(dojo.lessons)) console.log(t + ':', Object.entries(s).map(([k, v]) => `${k} (${v.length}, ${score(v).toFixed(2)})`).join(', '));
console.log('openings:', Object.entries(dojo.openings).map(([k, v]) => `${k} (${v.length})`).join(', '));
