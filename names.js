// Username filter for account usernames and guest lobby names.
// Lookalike characters are mapped to letters before matching, and separators and repeated letters are ignored.
const LOOK = { '0': 'o', '3': 'e', '4': 'a', '5': 's', '6': 'g', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '+': 't', '€': 'e', '£': 'l', '(': 'c', '<': 'c', '{': 'c', '[': 'c' };
// Matched anywhere in the name.
const ANY = ['fuck', 'fuk', 'phuck', 'phuk', 'fvck', 'fuq', 'fcuk', 'shit', 'shyt', 'bitch', 'biatch', 'cunt', 'kunt', 'nigg', 'niga', 'nibba', 'fagg', 'fagot', 'faget', 'retard', 'whore', 'slut', 'penis', 'vagina', 'pussy', 'pusy', 'dick', 'cock', 'kock', 'boner', 'dildo', 'porn', 'sex', 'seks', 'rape', 'rapist', 'molest', 'pedo', 'paedo', 'nazi', 'hitler', 'kkk', 'jizz', 'cumshot', 'tits', 'titty', 'tittie', 'boob', 'anus', 'asshole', 'ashole', 'asswipe', 'jackass', 'dumbass', 'badass', 'bastard', 'wank', 'twat', 'chink', 'kike', 'tranny', 'dyke', 'beaner', 'wetback', 'blowjob', 'handjob', 'orgasm', 'horny', 'nude', 'killyourself', 'suicide', 'damn', 'piss', 'douche', 'milf', 'hentai', 'semen', 'sperm', 'testicle', 'scrotum', 'clit', 'queef', 'skank', 'negro', 'jigaboo', 'towelhead', 'raghead', 'terrorist', 'cocaine', 'heroin'];
// Ordinary words that contain one of the above.
const SAFE = ['essex', 'sussex', 'sextet', 'sexton', 'unisex', 'middlesex', 'grape', 'drape', 'scrape', 'trapeze', 'therapist', 'cocktail', 'cockpit', 'cockatoo', 'cockatiel', 'peacock', 'hancock', 'hitchcock', 'cockroach', 'cockney', 'dickens', 'dickinson', 'dickson', 'benedick', 'heroine', 'torpedo', 'pedometer', 'milford', 'nudel', 'chinkara', 'swank', 'titsworth', 'damnation', 'pissarro', 'clitheroe', 'shitake', 'mishit', 'niagara', 'semenov', 'denigrate', 'rapeseed', 'scunthorpe', 'booboo', 'atwater', 'fukuda', 'fukushima', 'fukuoka', 'shital', 'shitzu'];
// Blocked only when they are the whole name.
const WHOLE = ['ass', 'asses', 'arse', 'fag', 'fags', 'fuc', 'fu', 'fku', 'stfu', 'gtfo', 'wtf', 'lmfao', 'hoe', 'hoes', 'ho', 'dik', 'bich', 'cum', 'anal', 'spic', 'coon', 'gook', 'meth', 'crap', 'isis', 'thot', 'kys', 'hell', 'homo', 'lesbo', 'tit', 'sexy', 'xxx', 'weed', 'kill', 'die'];
// Each letter may be repeated ("fuuuck"); a doubled letter in the list must be at least doubled ("bob" is not "boob").
const rx = (w, whole) => new RegExp((whole ? '^' : '') + w.replace(/(.)\1*/g, (m, c) => c + (m.length > 1 ? '{2,}' : '+')) + (whole ? '$' : ''), 'g');
const R = { any: ANY.map(w => rx(w)), whole: [...WHOLE].map(w => rx(w, true)) };
// "1", "!" and "|" can stand for i or l; "v" for u; "ph" for f; "z" for s; "y" for i.
function forms(raw) {
  const s = String(raw).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const out = new Set();
  for (const one of ['i', 'l']) {
    const base = [...s].map(c => ('1!|¡'.includes(c) ? one : LOOK[c] || c)).join('').replace(/[^a-z]/g, '');
    for (const a of [base, base.replace(/v/g, 'u'), base.replace(/ph/g, 'f'), base.replace(/z/g, 's')]) out.add(a);
  }
  return [...out];
}
// A match counts unless it sits inside one of the ordinary words.
function hit(f, list) {
  for (const r of list) {
    r.lastIndex = 0;
    for (let m; (m = r.exec(f));) {
      const a = m.index, b = a + m[0].length;
      if (!SAFE.some(s => { for (let j = f.indexOf(s); j >= 0; j = f.indexOf(s, j + 1)) if (j <= a && j + s.length >= b) return true; return false; })) return true;
      r.lastIndex = a + 1;
    }
  }
  return false;
}
// Returns null when the name is fine, or the reason it is refused.
function nameProblem(raw) {
  for (const f of forms(raw)) {
    if (!f) continue;
    const test = r => { r.lastIndex = 0; return r.test(f); };
    if (R.whole.some(test) || hit(f, R.any)) return 'That name is not allowed';
  }
  return null;
}
module.exports = { nameProblem };
