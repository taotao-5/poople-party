(() => {
  const TARGET = 'POOP';
  const app = document.getElementById('app');
  const kb = document.getElementById('kb');
  const ICON = {
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
    loop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12c-2-2.7-4-4-6-4a4 4 0 0 0 0 8c2 0 4-1.3 6-4zm0 0c2 2.7 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.3-6 4z"/></svg>',
    nodes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="8" r="2.5"/><circle cx="11" cy="18" r="2.5"/><path d="M7.4 6.5l9.2 1.1M6.2 8.2l3.7 7.6M17.6 10.1l-5.2 6"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 5h6a3 3 0 0 1 3 3 3 3 0 0 1 3-3h6v13h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3H3z"/></svg>',
    drill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
    door: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.6v16.2a.6.6 0 0 1-.7.5L5 20V5.6a1 1 0 0 1 .8-1l6-1.5a1 1 0 0 1 1.2 1z"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
    lv1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V16"/><path d="M9.7 20V12" opacity=".25"/><path d="M14.4 20V8" opacity=".25"/><path d="M19.1 20V4" opacity=".25"/></svg>', lv2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V16"/><path d="M9.7 20V12"/><path d="M14.4 20V8" opacity=".25"/><path d="M19.1 20V4" opacity=".25"/></svg>', lv3: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V16"/><path d="M9.7 20V12"/><path d="M14.4 20V8"/><path d="M19.1 20V4" opacity=".25"/></svg>', lv4: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V16"/><path d="M9.7 20V12"/><path d="M14.4 20V8"/><path d="M19.1 20V4"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 14v7M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.1 14c.2-1 .7-1.7 1.4-2.5A6 6 0 1 0 7.5 11.5c.7.8 1.2 1.5 1.4 2.5"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  };
  const MODES = {
    fastest: ['Fastest', 'Everyone races to POOP. Reaching it sooner is better.'],
    shortest: ['Shortest', 'Reach POOP in the fewest words within the time limit.'],
    golf: ['Golf', 'Your word count is added to your score each round. Lowest total wins.'],
    competitive: ['Competitive', 'First to POOP wins unless someone finishes with a shorter path in the bonus time.'],
  };
  // Fastest and Shortest can be scored two ways.
  const SCORING = {
    ranked: { fastest: 'With n players, 1st to finish scores n, 2nd scores n-1, and so on.', shortest: 'With n players, the shortest path scores n, the next shortest n-1, and so on.' },
    wta: { fastest: 'The first player to reach POOP wins the round and scores 1 point.', shortest: 'The fewest words to reach POOP scores 1 point. Ties all score.' },
  };
  const SCORE_NAMES = { ranked: 'Ranked', wta: 'Winner-take-all' };
  const scored = m => m === 'fastest' || m === 'shortest';
  const isRanked = s => scored(s.mode) && s.scoring === 'ranked';
  const modeName = s => (MODES[s.mode] || [s.mode])[0] + (scored(s.mode) ? ' · ' + SCORE_NAMES[s.scoring === 'ranked' ? 'ranked' : 'wta'] : '');
  const MINS = 2;

  let ws = null, S = null, offset = 0;
  let name = localStorage.getItem('poople-name') || '';
  // One page serves three routes: / (menu), /play (lobbies) and /dojo. Old invite links (/?code=XXXX) open /play.
  let ROUTE = location.pathname.replace(/\/+$/, '') === '/dojo' ? 'dojo' : location.pathname.replace(/\/+$/, '') === '/daily' ? 'daily' : location.pathname.replace(/\/+$/, '') === '/leaderboards' ? 'lb' : location.pathname.replace(/\/+$/, '') === '/unlimited' ? 'unl' : location.pathname.replace(/\/+$/, '') === '/play' || /[?&]code=/.test(location.search) ? 'play' : 'home';
  let linkCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), copied = false, confirmLeave = false, leaveTimer = 0;
  const leaveBtn = () => `<button class="btn leave-btn ${confirmLeave ? 'danger' : ''}" id="leavegame">${confirmLeave ? 'Tap again to leave' : 'Leave game'}</button>`;
  const inviteLink = () => location.origin + '/play?code=' + S.code;
  const setUrl = code => { try { history.replaceState(null, '', code ? '/play?code=' + code : '/play'); } catch {} };
  if (ROUTE === 'play' && location.pathname !== '/play') setUrl(linkCode);
  // Owner-only hint: available only to the site owner's signed-in account; the server checks the account.
  // No visible control: the ` key toggles it, and it follows the current word while on.
  let hint = null, hintOn = false, hintAsked = '';
  try { localStorage.removeItem('poople-key'); } catch {}
  let typed = '', error = '', msg = '', msgTimer = 0, shake = false, settingsOpen = false, spec = false, lastKey = '';

  const chatEl = document.getElementById('chat'), chatLog = document.getElementById('chat-log');
  const chatInput = document.getElementById('chat-input'), chatUnread = document.getElementById('chat-unread');
  const chatPeek = document.getElementById('chat-peek');
  let unread = 0, peekTimer = 0;
  let session = null, reconnecting = false, retryTimer = 0, downSince = 0, syncTimer = 0;
  try { session = JSON.parse(sessionStorage.getItem('poople-session')); } catch {}
  const saveSession = v => { session = v; if (v) sessionStorage.setItem('poople-session', JSON.stringify(v)); else sessionStorage.removeItem('poople-session'); };
  // Words entered locally that the server has not confirmed yet, so typing never waits on the network.
  let opt = null, sentSeq = 0, sentTyped = '', WORDS = null;
  fetch('/words.txt').then(r => r.text()).then(t => { WORDS = new Set(t.split(/\s+/)); buildGraph(); openDojo(); openDaily(); }).catch(() => {});
  // Practice: solo, runs entirely in the browser. Sets come from dojo.json; progress is kept in localStorage.
  let P = null, NEXT = null, DIST = null, STARTS = [], TREE = null, CTREE = null, EG = null;
  const CIDX = {}, CUSTOM = { label: 'Custom practice', custom: true, wide: true, icon: 'sliders', desc: 'Build your own set from families, bigames and a step range' };
  let dojo = { st: {}, run: {}, rnd: {}, hideLong: false };
  const MAXD = 11;
  try { Object.assign(dojo, JSON.parse(localStorage.getItem('poople-dojo')) || {}); } catch {}
  const sk = n => n.id.startsWith('eg.') ? 'eg' : n.id;
  for (const k of Object.keys(dojo.st)) if (k.startsWith('eg.')) { dojo.st.eg = Object.assign(dojo.st.eg || {}, dojo.st[k]); delete dojo.st[k]; }
  // v2: endgame sets now hold every word with a shortest line through them, so half-finished endgame runs are dropped.
  if (dojo.v !== 2) { for (const k of Object.keys(dojo.run)) if (k.startsWith('eg.')) delete dojo.run[k]; dojo.v = 2; }
  // v3: decision making and most opening sets became lessons (progress moves with them); the opening rule changed, so opening progress is dropped.
  if (dojo.v !== 3) {
    const LESSON = /^(decision_making\.|openings\.(one_way_down|long_haul_dist8plus|distance_[567])$)/;
    for (const m of [dojo.st, dojo.run, dojo.rnd]) for (const k of Object.keys(m)) {
      if (LESSON.test(k)) m['lessons.' + k.slice(k.indexOf('.') + 1)] = m[k];
      if (LESSON.test(k) || (k.startsWith('openings.') && m !== dojo.rnd)) delete m[k];
    }
    dojo.v = 3;
  }
  const C = dojo.custom = Object.assign({ sel: {}, min: 1, max: MAXD, undo: true }, dojo.custom);
  dojo.rnd.custom = true;
  // Unlimited: every start word once, in random order, with no repeats until all are solved without Hint or Skip.
  let DOJO = null, xpt = null, USORT = null;
  const XPT = () => xpt || (xpt = DOJO && DIST ? SCORE.xpTable(DOJO, DIST) : null);
  const myXp = () => (XPT() ? SCORE.dojoXp(XPT(), dojo.st) : 0);
  const usort = () => USORT || (USORT = [...STARTS].sort());
  const unl = () => SCORE.unlimited(dojo.unl, STARTS.length);
  const xpLine = () => (XPT() ? `<div class="xpline"><span><b>${myXp()}</b> / ${SCORE.XP_MAX} Dojo XP</span><span class="pbar"><i class="g" style="width:${myXp() / SCORE.XP_MAX * 100}%"></i></span></div>` : '');
  PA.fav = () => dojo.fav || null;
  PA.scores = () => (STARTS.length ? { xp: myXp(), unl: unl().total, gold: unl().cycles > 0, n: STARTS.length } : null);
  const saveDojo = () => { try { localStorage.setItem('poople-dojo', JSON.stringify(dojo)); PA.changed(); } catch {} };
  const LONG = 8, OPEN = 4, GRADE = { g: 'Complete', y: 'Practicing', r: 'Missed' };
  const SETNAMES = {
    roots: 'Roots', bigames: 'Bigames', trigames: 'Trigames', quadgames: 'Quadgames', oo: 'OO words',
    forced_one_neighbor: 'One neighbor (forced)', two_door_two_neighbors: 'Two neighbors (two doors)', rare_first_word: 'Rare first word',
    one_way_down: 'One way down', long_haul_dist8plus: 'Long haul (8+ steps)', distance_5: 'Distance 5', distance_6: 'Distance 6', distance_7: 'Distance 7',
    letter_Q: 'Letter Q', letter_X: 'Letter X', letter_Z: 'Letter Z', letter_J: 'Letter J', letter_V: 'Letter V',
    plural_S_ending_dist4plus: 'Plurals ending in S (4+ steps)', vowel_starting: 'Vowel starts',
    super_hubs_top50_by_shortest_paths: 'Super hubs (top 50)', gateway_words_top30: 'Gateway words (top 30)',
    pattern_CVCV: 'CVCV words', pattern_CVVC: 'CVVC words', pattern_CCVC: 'CCVC words', pattern_VCVC: 'VCVC words',
    ends_E: 'Ends in E', ends_Y: 'Ends in Y', ends_O: 'Ends in O', starts_Y: 'Starts with Y', double_letters: 'Double letters', no_vowels: 'No vowels (A E I O U)',
  };
  function buildGraph() {
    DIST = new Map([[TARGET, 0]]); NEXT = new Map();
    const q = [TARGET];
    for (let h = 0; h < q.length; h++) {
      const x = q[h];
      for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
        const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1);
        if (WORDS.has(y) && !DIST.has(y)) { DIST.set(y, DIST.get(x) + 1); NEXT.set(y, x); q.push(y); }
      }
    }
    STARTS = q.filter(w => DIST.get(w) >= 2);
    KP = PICK(DIST);
  }
  // Start-word picking and the language filter (pick.js). FILTER() is this player's language filter setting.
  let KP = null;
  const urecent = [];
  const FILTER = () => PS.get('filter'), okWord = w => !FILTER() || KP.clean(w);
  const hiddenNote = (n, what) => (n ? `<div class="fnote">Language filter: ${n} word${n === 1 ? ' is' : 's are'} hidden${what || ''}.</div>` : '');
  const pathFrom = w => { if (FILTER() && KP && KP.clean(w)) return KP.cleanPath(w); const r = [w]; while (r[r.length - 1] !== TARGET) r.push(NEXT.get(r[r.length - 1])); return r; };
  function closer(w) {
    const r = [];
    for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
      const y = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1);
      if (DIST.get(y) === DIST.get(w) - 1) r.push(y);
    }
    return r;
  }
  // Endgame sets and Custom practice: the bigame (or root) a word is being studied under, so hints and
  // shown lines go through it. A word under several ticked boxes may go through any of them.
  function viaOf(set, w) {
    if (!set) return [];
    const ls = set.custom ? Object.keys(C.sel).filter(id => C.sel[id] && CIDX[id] && !CIDX[id].kids).map(id => CIDX[id])
      : set.id.startsWith('eg.') && CIDX[set.id.slice(3)] ? cleaves(CIDX[set.id.slice(3)]) : [];
    return ls.filter(l => l.words.includes(w)).map(l => l.words.length === 1 && l.id.endsWith('.root') ? l.words[0] : l.label);
  }
  const through = (w, via) => via.includes(w) || closer(w).some(c => through(c, via));
  const stepVia = (w, via) => (via.length && closer(w).find(c => through(c, via))) || NEXT.get(w);
  const pathVia = (w, via) => { if (!via.length || !through(w, via)) return pathFrom(w); const r = [w]; while (r[r.length - 1] !== TARGET) r.push(stepVia(r[r.length - 1], via)); return r; };
  // A new category in dojo.json shows up in its menu without code changes.
  function buildTree(d) {
    EG = d.endgames; DOJO = d;
    const set = (id, label, words, x) => ({ id, label, words, ...x });
    const sets = (key, o, x) => Object.keys(o).map(k => set(key + '.' + k, SETNAMES[k] || k.replace(/_/g, ' '), o[k], x));
    const tier = (k, i) => ({ label: k[0].toUpperCase() + k.slice(1), icon: 'lv' + (i + 1), desc: Object.keys(d.lessons[k]).length + ' sets', children: sets('lessons', d.lessons[k]) });
    const eg = g => ({ label: g, children: [
      set('eg.' + g, g === 'NP' ? 'Study all NP' : 'Study all P subfamilies', d.endgames[g].all, { long: true }),
      ...Object.entries(d.endgames[g].families).map(([k, f]) => ({ label: g === 'NP' ? `${k} (${f.root})` : k, children: [
        set(`eg.${g}.${k}`, 'Study all ' + f.root, f.all, { long: true }),
        ...Object.keys(f.bigames).map(b => set(`eg.${g}.${k}.${b}`, b, f.bigames[b], { long: true }))] }))] });
    CTREE = Object.entries(d.endgames).map(([g, G]) => ({ id: g, label: g, full: g, words: G.all, kids: Object.entries(G.families).map(([k, f]) => {
      const fl = g === 'NP' ? `${k} (${f.root})` : k;
      return { id: `${g}.${k}`, label: fl, full: `${g} › ${fl}`, words: f.all, kids: [
        { id: `${g}.${k}.root`, label: f.root + ' (root)', full: `${fl} › ${f.root} (root)`, words: [f.root] },
        ...Object.entries(f.bigames).map(([b, ws]) => ({ id: `${g}.${k}.${b}`, label: b, full: `${fl} › ${b}`, words: ws }))] };
    }) }));
    (function index(ns) { for (const n of ns) { CIDX[n.id] = n; if (n.kids) index(n.kids); } })(CTREE);
    TREE = { label: 'Poople Dojo', children: [
      { label: 'Poople solver', solver: true, icon: 'search', desc: 'Find every shortest line for a word' },
      { label: 'Practice', icon: 'target', desc: 'Lessons, drills, openings and endgames', boxes: true, children: [
        { label: 'Lessons', icon: 'book', desc: 'Novice to master', boxes: true, children: Object.keys(d.lessons).map(tier) },
        { label: 'Drills', icon: 'drill', desc: 'Roots, bigames and the words around POOP', children: sets('drills', d.drills) },
        { label: 'Openings', icon: 'door', desc: 'Get out of a hard start', children: sets('openings', d.openings, { opening: true }) },
        { label: 'Endgames', icon: 'flag', desc: 'NP families and P subfamilies', children: [eg('NP'), eg('P')] }, CUSTOM] },
      { label: 'Poople graph', graph: true, icon: 'nodes', desc: 'Every word and how they connect' }], boxes: true };
  }
  fetch('/dojo.json').then(r => r.json()).then(buildTree).then(openDojo).catch(() => {});
  function openDojo() {
    if ((ROUTE !== 'dojo' && ROUTE !== 'unl') || P || !STARTS.length || !TREE) return;
    P = { nav: [TREE], view: 'menu', solved: 0 };
    if (ROUTE === 'unl') { P.home = true; P.set = P.run = null; newWord(); }
    render();
  }
  // Daily Poople: one start word per US Central day, the same for everyone. Result and streak are kept in this browser.
  const DAY0 = Date.UTC(2026, 11, 8);
  let D = null, dstore = {};
  try { dstore = JSON.parse(localStorage.getItem('poople-daily')) || {}; } catch {}
  const saveDaily = () => { try { localStorage.setItem('poople-daily', JSON.stringify(dstore)); PA.changed(); } catch {} };
  const dayNo = () => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date()).split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - DAY0) / 864e5) + 1; };
  function dailyWord(n) {
    // Days 1 to 4 drew from words 4 to 7 steps out; from day 5 (12 Dec 2026) every daily word is 5 or more steps from POOP.
    const pool = STARTS.filter(w => (n < 5 ? DIST.get(w) >= 4 && DIST.get(w) <= 7 : DIST.get(w) >= 5)).sort(), gcd = (a, b) => (b ? gcd(b, a % b) : a);
    let k = 7919; while (gcd(k, pool.length) !== 1) k++;
    return pool[(((n * k + 1234) % pool.length) + pool.length) % pool.length];
  }
  function openDaily() {
    if (ROUTE !== 'daily' || !STARTS.length) return;
    const n = dayNo(), start = dailyWord(n);
    if (dstore.day !== n || dstore.path[0] !== start) { dstore.day = n; dstore.path = [start]; dstore.done = false; saveDaily(); }
    D = { n, start, copied: false }; typed = ''; msg = ''; render();
  }
  const dstreak = () => (dstore.last >= dayNo() - 1 ? dstore.streak || 0 : 0);
  const dshare = () => `Poople #${D.n} ${dstore.path.length - 1}/${DIST.get(D.start)}\n${dstore.path.map(w => [...w].map((c, i) => (c === TARGET[i] ? '🟫' : '⬜')).join('')).join('\n')}\n\n${location.origin}/daily`;
  function daily() {
    const path = dstore.path, last = path[path.length - 1], n = path.length - 1, best = DIST.get(D.start), done = dstore.done;
    return `<div class="game"><div class="main">
      <div class="heading">${D.start} → POOP</div>
      <div class="sub">Daily Poople #${D.n} · streak ${dstreak()}${dstore.max ? ` · best ${dstore.max}` : ''}</div>
      ${done ? '' : `<div class="actions"><button class="btn" id="d-undo" ${n ? '' : 'disabled'}>${ICON.undo} Undo</button></div>`}
      <div class="board" id="board">${path.map(w => tiles(w)).join('')}${done ? '' : tiles(typed, { input: true, shake })}</div>
      <div class="msg">${esc(msg)}</div>
      ${hintOn && !done ? `<div class="hintpath">${DIST.get(last)} to go: ${pathFrom(last).slice(1).map(mk).join(' → ')}</div>` : ''}
      ${done ? `<div class="done">Solved in ${n} · ${n === best ? 'that is the shortest path!' : `shortest is ${best}: ${pathFrom(D.start).map(mk).join(' → ')}`}</div>
        <div class="sub">A new word arrives at midnight US Central.</div>
        <button class="btn primary" id="d-share" style="margin-top:14px">${D.copied ? 'Copied!' : 'Share result'}</button>
        <a class="btn" href="/solve/${D.start.toLowerCase()}" style="margin-top:8px">See every shortest line</a>
        <a class="btn" href="/play" style="margin-top:8px">Play with friends</a>` : ''}
      <a class="btn leave-btn" href="/" style="margin-top:22px">‹ Home</a>
    </div></div>`;
  }
  function dclick(b) {
    if (b.id === 'board') { if (!PS.get('kb')) { kb.style.pointerEvents = 'auto'; kb.focus(); } return; }
    if (b.id === 'd-undo' && !dstore.done && dstore.path.length > 1) { dstore.path.pop(); typed = ''; saveDaily(); render(); }
    if (b.id === 'd-share') {
      const text = dshare(), ok = () => { D.copied = true; render(); setTimeout(() => { if (D) { D.copied = false; render(); } }, 1500); };
      if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ text }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, () => {});
    }
  }
  function dkey(k) {
    if (dstore.done) return;
    if (dstore.day !== dayNo()) return openDaily();
    const last = dstore.path[dstore.path.length - 1];
    if (k === 'Enter') {
      if (typed.length < 4) return flash('Not enough letters');
      let d = 0; for (let i = 0; i < 4; i++) if (typed[i] !== last[i]) d++;
      if (d !== 1) return flash('Change exactly one letter');
      if (!WORDS.has(typed)) return flash('Not in word list');
      dstore.path.push(typed);
      if (typed === TARGET) {
        dstore.done = true; dstore.streak = dstore.last === D.n - 1 ? (dstore.streak || 0) + 1 : 1; dstore.last = D.n;
        dstore.max = Math.max(dstore.max || 0, dstore.streak); dstore.played = (dstore.played || 0) + 1;
      }
      typed = ''; msg = ''; saveDaily(); render();
    } else if (k === 'Backspace') { typed = typed.slice(0, -1); render(); }
    else if (/^[a-zA-Z]$/.test(k) && typed.length < 4) { typed += k.toUpperCase(); render(); }
  }
  const wordsOf = n => (n.long && dojo.hideLong ? n.words.filter(w => DIST.get(w) < LONG) : n.words).filter(okWord);
  const hiddenIn = n => (FILTER() ? n.words.filter(w => !KP.clean(w)).length : 0);
  function tally(n) {
    const st = dojo.st[sk(n)] || {}, c = { g: 0, y: 0, r: 0 };
    for (const w of wordsOf(n)) if (st[w]) c[st[w]]++;
    return c;
  }
  const leaves = n => (n.words ? 1 : !n.children ? 0 : n.children.reduce((a, c) => a + leaves(c), 0));
  const bar = (c, t) => `<span class="pbar">${['g', 'y', 'r'].map(k => (c[k] ? `<i class="${k}" style="width:${(100 * c[k]) / t}%"></i>` : '')).join('')}</span>`;
  const crumbs = () => P.nav.map(n => esc(n.label)).join(' › ');

  function startRun(n, kind, fresh) {
    const rnd = !!dojo.rnd[n.id], hl = !!(n.long && dojo.hideLong), sig = n.sig + (FILTER() ? 'f' : '');
    let run = kind === 'all' ? dojo.run[n.id] : null;
    if (fresh || !run || run.rnd !== rnd || run.hl !== hl || run.sig !== sig || run.i >= run.q.length) {
      const st = dojo.st[sk(n)] || {};
      const q = wordsOf(n).filter(w => kind === 'all' || st[w] === kind);
      if (rnd) KP.shuffle(q, PS.get('random'));
      run = { kind, rnd, hl, sig, q, i: 0, c: { g: 0, y: 0, r: 0 } };
      if (kind === 'all') dojo.run[n.id] = run;
      saveDojo();
    }
    if (!run.q.length) { P.view = 'menu'; return; }
    P.set = n; P.run = run; P.xp0 = myXp(); newWord();
  }
  function newWord() {
    typed = ''; msg = '';
    if (P.set && P.run.i >= P.run.q.length) { P.view = 'summary'; return; }
    let start;
    if (P.set) start = P.run.q[P.run.i];
    else {
      const u = unl(), all = usort(), cur = P.g && P.g.start;
      let pool = all.filter((w, i) => u.done[i] === '0' && w !== cur && okWord(w));
      if (!pool.length) pool = all.filter((w, i) => u.done[i] === '0' && okWord(w));
      // Only filtered words are left: nothing more to give until the filter is turned off.
      if (!pool.length) { P.view = 'play'; P.g = { start: TARGET, path: [TARGET], done: true, empty: true, hints: 0, byHint: [] }; return; }
      start = KP.pick(pool, urecent, PS.get('random'));
    }
    P.view = 'play';
    P.g = { start, path: [start], done: false, hints: 0, byHint: [], skipped: false, grade: null };
  }
  function finish(skipped) {
    const g = P.g; g.done = true; g.skipped = !!skipped; typed = ''; msg = '';
    if (!P.set) {
      P.solved++;
      // Favourite endgames: counted only when the solve had a real choice of bigame.
      if (!skipped && !g.hints) { dojo.fav = dojo.fav || {}; KP.countFav(dojo.fav, g.path); }
      // Only a solve with no Hint counts; anything else leaves the word in the pool.
      if (!skipped && !g.hints) {
        const u = unl(), i = usort().indexOf(g.start);
        let done = u.done.slice(0, i) + '1' + u.done.slice(i + 1), cycles = u.cycles;
        g.counted = true;
        if (!done.includes('0')) { done = '0'.repeat(done.length); cycles++; g.gold = true; }
        dojo.unl = { done, cycles }; saveDojo();
      }
      return;
    }
    const ideal = !skipped && (g.own != null ? g.own === DIST.get(g.start) - OPEN : g.path.length - 1 === DIST.get(g.start));
    g.grade = skipped ? 'r' : ideal && !g.hints ? 'g' : 'y';
    (dojo.st[sk(P.set)] = dojo.st[sk(P.set)] || {})[g.start] = g.grade;
    if (P.set.custom) (P.run.res = P.run.res || {})[g.start] = g.grade;
    P.run.c[g.grade]++; P.run.i++; saveDojo();
  }
  function pmove(w) {
    const g = P.g;
    g.path.push(w); typed = ''; msg = '';
    if (P.set && P.set.opening && DIST.get(g.start) > OPEN && DIST.get(w) <= OPEN) { g.own = g.path.length - 1; g.path.push(...pathFrom(w).slice(1)); finish(); }
    else if (w === TARGET) finish();
    render();
  }

  function pmenu() {
    const node = P.nav[P.nav.length - 1];
    if (node.words) return psetPage(node);
    if (node.custom) return pcustom();
    if (node.boxes) return `<div class="center"><div class="title sm">${crumbs()}</div>
      <div class="boxes${node.children.filter(c => !c.wide).length === 3 ? ' three' : ''}">${node.children.map((c, i) => `<button class="mbox${c.wide ? ' wide' : ''}" data-i="${i}">${ICON[c.icon]}<b>${esc(c.label)}</b><span>${esc(c.desc)}</span></button>`).join('')}</div>
      ${xpLine()}<button class="btn" id="p-back">${node === TREE ? 'Exit dojo' : '‹ Back'}</button></div>`;
    const rows = node.children.map((c, i) => {
      const t = c.words && wordsOf(c).length, k = c.words && tally(c);
      return `<button class="mrow" data-i="${i}"><span class="mlabel">${esc(c.label)}</span>
        <span class="mcount">${c.words ? `${k.g} / ${t}` : leaves(c) + ' sets'}</span>${c.words ? bar(k, t) : ''}</button>`;
    }).join('');
    return `<div class="center"><div class="title sm">${crumbs()}</div>
      <div class="subtitle">Green words out of total</div>
      <div class="card">${rows}<button class="btn" id="p-back">‹ Back</button></div>${xpLine()}</div>`;
  }
  // Custom: tick endgame families and bigames, pick a step range, choose whether undo is allowed.
  // Every chosen word is played once in random order; grades are kept apart from the other sets.
  const cleaves = n => (n.kids ? n.kids.flatMap(cleaves) : [n]);
  const inRange = w => DIST.get(w) >= C.min && DIST.get(w) <= C.max;
  const cpool = () => [...new Set(Object.keys(C.sel).filter(id => C.sel[id] && CIDX[id]).flatMap(id => CIDX[id].words))].filter(inRange);
  const csig = () => JSON.stringify([Object.keys(C.sel).filter(id => C.sel[id]).sort(), C.min, C.max]);
  // The widest fully ticked boxes, used to break the end-of-run score down.
  function ccats() {
    const out = [], walk = n => { const ls = cleaves(n), on = ls.filter(l => C.sel[l.id]).length; if (on === ls.length) out.push(n); else if (on) n.kids.forEach(walk); };
    CTREE.forEach(walk);
    return out;
  }
  const cfill = () => `left:${(C.min - 1) * 100 / (MAXD - 1)}%;right:${(MAXD - C.max) * 100 / (MAXD - 1)}%`;
  function pcustom() {
    const open = P.copen = P.copen || {};
    const row = (n, depth) => {
      const ls = cleaves(n), on = ls.filter(l => C.sel[l.id]).length;
      return `<div class="crow" style="padding-left:${depth * 24}px">${n.kids ? `<button class="ctog" data-ct="${n.id}" aria-label="Expand">${open[n.id] ? '▾' : '▸'}</button>` : '<span class="ctog"></span>'}
        <label><input type="checkbox" data-cc="${n.id}" ${on === ls.length ? 'checked' : ''} ${on && on < ls.length ? 'data-some' : ''}>${esc(n.label)}</label><span class="mcount">${n.words.length}</span></div>`
        + (n.kids && open[n.id] ? n.kids.map(k => row(k, depth + 1)).join('') : '');
    };
    const pool = cpool(), st = dojo.st.custom || {}, k = { g: 0, y: 0, r: 0 }, run = dojo.run.custom;
    for (const w of pool) if (st[w]) k[st[w]]++;
    const seen = k.g + k.y + k.r, mid = run && run.sig === csig() && run.i > 0 && run.i < run.q.length;
    return `<div class="center"><div class="title sm">${crumbs()}</div>
      <div class="subtitle">Tick the families and bigames to include. A word in several boxes is only added once.</div>
      <div class="card wide">
        <div class="ctree">${CTREE.map(n => row(n, 0)).join('')}</div>
        <div class="ctotal"><b id="c-total">${pool.length}</b> word${pool.length === 1 ? '' : 's'} in your set</div>
        <div class="field">Steps from POOP<b id="c-range">${C.min} – ${C.max}</b></div>
        <div class="dual"><i class="track"></i><i class="fill" id="c-fill" style="${cfill()}"></i>
          <input type="range" id="c-min" min="1" max="${MAXD}" value="${C.min}" style="z-index:${C.min > MAXD / 2 ? 2 : 0}" aria-label="Minimum steps"><input type="range" id="c-max" min="1" max="${MAXD}" value="${C.max}" aria-label="Maximum steps"></div>
        <label class="field">Undos allowed<input type="checkbox" id="c-undo" ${C.undo ? 'checked' : ''}></label>
        ${pool.length ? `${bar(k, pool.length)}<div class="legend"><span><i class="dot g"></i>Complete ${k.g}</span><span><i class="dot y"></i>Practicing ${k.y}</span><span><i class="dot r"></i>Missed ${k.r}</span><span><i class="dot"></i>New ${pool.length - seen}</span></div>` : ''}
        <button class="btn primary" id="c-start" ${pool.length ? '' : 'disabled'}>${mid ? `Continue (${run.i} / ${run.q.length})` : 'Start'}</button>
        ${mid ? '<button class="btn" id="c-restart">Start over</button>' : ''}
        ${seen ? `<button class="btn leave-btn ${P.confirm ? 'danger' : ''}" id="c-reset">${P.confirm ? 'Tap again to reset' : 'Reset progress for these words'}</button>` : ''}
        <button class="btn" id="p-back">‹ Back</button>
      </div></div>`;
  }
  const cstart = fresh => startRun({ id: 'custom', label: 'Custom practice', custom: true, words: cpool(), sig: csig(), noUndo: !C.undo }, 'all', fresh);
  function psetPage(n) {
    const ws = wordsOf(n), k = tally(n), seen = k.g + k.y + k.r, run = dojo.run[n.id];
    const mid = run && run.i > 0 && run.i < run.q.length && run.rnd === !!dojo.rnd[n.id] && run.hl === !!(n.long && dojo.hideLong) && run.sig === n.sig + (FILTER() ? 'f' : '');
    return `<div class="center"><div class="title sm">${crumbs()}</div>
      <div class="subtitle">${ws.length} word${ws.length === 1 ? '' : 's'}${n.opening ? ` · get within ${OPEN} steps of POOP, then the rest of the line is shown` : ''}</div>
      <div class="card">
        ${hiddenNote(hiddenIn(n), ' from this set')}
        ${bar(k, ws.length)}
        <div class="legend"><span><i class="dot g"></i>Complete ${k.g}</span><span><i class="dot y"></i>Practicing ${k.y}</span><span><i class="dot r"></i>Missed ${k.r}</span><span><i class="dot"></i>New ${ws.length - seen}</span></div>
        <label class="field">Random order<input type="checkbox" id="p-rnd" ${dojo.rnd[n.id] ? 'checked' : ''}></label>
        ${n.long && n.words.some(w => DIST.get(w) >= LONG) ? `<label class="field">Hide ${LONG}+ step words<input type="checkbox" id="p-long" ${dojo.hideLong ? 'checked' : ''}></label>` : ''}
        <button class="btn primary" id="p-start">${mid ? `Continue (${run.i} / ${run.q.length})` : 'Start'}</button>
        ${mid ? '<button class="btn" id="p-restart">Start over</button>' : ''}
        ${k.r ? `<button class="btn" id="p-missed">Review missed (${k.r})</button>` : ''}
        ${k.y ? `<button class="btn" id="p-prac">Review practicing (${k.y})</button>` : ''}
        ${seen ? `<button class="btn leave-btn ${P.confirm ? 'danger' : ''}" id="p-reset">${P.confirm ? 'Tap again to reset' : 'Reset progress for this set'}</button>` : ''}
        <button class="btn" id="p-back">‹ Back</button>
      </div>${xpLine()}</div>`;
  }
  function pplay() {
    const g = P.g, s = P.set, last = g.path[g.path.length - 1], n = g.path.length - 1, best = DIST.get(g.start);
    const was = s && (dojo.st[sk(s)] || {})[g.start];
    let res = '';
    const u = s ? null : unl(), N = STARTS.length, hid = s || !FILTER() ? 0 : STARTS.filter(w => !KP.clean(w)).length;
    if (g.empty) return `<div class="game"><div class="main"><div class="heading">Unlimited</div>${hiddenNote(hid, '. They are the only words left, so turn the filter off in Settings to finish')}<button class="btn leave-btn" id="p-exit" style="margin-top:22px">${P.lobby ? '‹ Back to lobby' : P.home ? '‹ Home' : '‹ Back to dojo'}</button></div></div>`;
    if (g.done && !s) res = `Solved in ${n}${g.hints ? ` with ${g.hints} hint${g.hints === 1 ? '' : 's'}` : ''} · ${n === best ? 'that is the shortest path!' : `shortest is ${best}: ${pathFrom(g.start).map(mk).join(' → ')}`}`
      + (g.gold ? `<div class="goldmsg">Every word solved! ${PA.name() ? 'Your username is now golden.' : 'Sign in to get a golden username.'}</div>` : g.counted ? '' : '<div class="sub">Hint used, so this word will come back.</div>');
    else if (g.done) {
      const why = g.skipped ? `skipped · shortest is ${best}: ${pathVia(g.start, viaOf(s, g.start)).map(mk).join(' → ')}`
        : g.own != null ? (g.own === best - OPEN ? `out of the opening in ${g.own}, the fewest possible` : `out of the opening in ${g.own}, fewest is ${best - OPEN}: ${pathVia(g.start, viaOf(s, g.start)).slice(0, best - OPEN + 1).map(mk).join(' → ')}`)
        : n === best ? `shortest path (${n})` : `took ${n}, shortest is ${best}: ${pathVia(g.start, viaOf(s, g.start)).map(mk).join(' → ')}`;
      res = `<i class="dot ${g.grade}"></i>${GRADE[g.grade]} · ${why}${!g.skipped && g.hints ? ' · Hint used' : ''}`;
    }
    return `<div class="game"><div class="main">
      <div class="heading">${mk(g.start)} → POOP</div>
      <div class="sub">${s ? `${g.done || !was ? '' : `<i class="dot ${was}"></i>`}${esc(s.label)} · ${g.done ? P.run.i : P.run.i + 1} / ${P.run.q.length}${P.run.kind === 'all' ? '' : ' · review'}` : `Unlimited · ${N - u.left} / ${N} words${u.cycles ? ` · completed ${u.cycles}×` : ''}`}</div>
      ${hiddenNote(hid, ' and will not be given')}
      <div class="actions three">
        <button class="btn" id="p-undo" ${!g.done && n && !(s && s.noUndo) ? '' : 'disabled'}>${ICON.undo} Undo</button>
        <button class="btn" id="p-hint" ${g.done ? 'disabled' : ''}>${ICON.bulb} Hint</button>
        <button class="btn" id="p-skip" ${g.done ? 'disabled' : ''}>${ICON.skip} Skip</button></div>
      <div class="board" id="board">${g.path.map(w => tiles(w)).join('')}${g.done ? '' : tiles(typed, { input: true, shake })}</div>
      <div class="msg">${esc(msg)}</div>
      ${hintOn && !g.done ? `<div class="hintpath">${DIST.get(last)} to go: ${pathFrom(last).slice(1).map(mk).join(' → ')}</div>` : ''}
      ${g.done ? `<div class="done">${res}</div><button class="btn primary" id="p-next" style="margin-top:14px">Next word (Enter)</button>` : ''}
      <button class="btn leave-btn" id="p-exit" style="margin-top:22px">${s ? '‹ Back to set' : P.lobby ? '‹ Back to lobby' : P.home ? '‹ Home' : '‹ Back to dojo'}</button>
    </div></div>`;
  }
  function psummary() {
    const c = P.run.c, s = P.set;
    return `<div class="center"><div class="title sm">${esc(s.label)}</div>
      <div class="subtitle">${P.run.kind === 'all' ? 'Set finished' : 'Review finished'} · ${P.run.q.length} word${P.run.q.length === 1 ? '' : 's'}</div>
      <div class="card">${bar(c, P.run.q.length)}
        <div class="legend"><span><i class="dot g"></i>Complete ${c.g}</span><span><i class="dot y"></i>Practicing ${c.y}</span><span><i class="dot r"></i>Missed ${c.r}</span></div>
        ${s.custom ? ccats().map(n => {
          const ws = n.words.filter(w => P.run.res && P.run.res[w]), k = { g: 0, y: 0, r: 0 };
          for (const w of ws) k[P.run.res[w]]++;
          return ws.length ? `<div class="mrow flat"><span class="mlabel">${esc(n.full)}</span><span class="mcount">${k.g} / ${ws.length}</span>${bar(k, ws.length)}</div>` : '';
        }).join('') : ''}
        ${s.custom ? '<div class="hint">Custom practice does not earn Dojo XP.</div>' : `<div class="xpgain"><b>+${Math.round((myXp() - P.xp0) * 100) / 100} XP</b> from this ${P.run.kind === 'all' ? 'set' : 'review'}</div>${xpLine()}`}
        <button class="btn primary" id="p-again">Go again (Enter)</button>
        <button class="btn" id="p-exit">‹ Back to set</button></div></div>`;
  }
  // Every shortest line from a word to POOP, capped so hub-heavy words stay readable.
  const SOLVER_MAX = 300;
  function lines(w) {
    const n = new Map([[TARGET, 1]]), count = x => { if (!n.has(x)) n.set(x, closer(x).reduce((a, y) => a + count(y), 0)); return n.get(x); };
    const out = [], walk = (x, pre) => {
      if (out.length >= SOLVER_MAX) return;
      if (x === TARGET) return void out.push(pre);
      for (const y of closer(x).sort()) walk(y, [...pre, y]);
    };
    walk(w, [w]);
    return { total: count(w), out };
  }
  function solved() {
    const w = (P.q || '').toUpperCase();
    if (w.length < 4) return '<div class="hint">Type a 4-letter word.</div>';
    if (!WORDS.has(w)) return `<div class="hint">${esc(w)} is not in the word list.</div>`;
    if (w === TARGET) return '<div class="hint">That is already POOP.</div>';
    if (!DIST.has(w)) return `<div class="hint">${esc(w)} cannot reach POOP.</div>`;
    const { total, out } = lines(w), d = DIST.get(w);
    return `<div class="sfound"><b>${d} word${d === 1 ? '' : 's'}</b> · ${total} shortest line${total === 1 ? '' : 's'}${total > out.length ? ` (showing the first ${out.length})` : ''}</div>
      <div class="slines">${out.map(l => `<div class="sline">${l.map(x => `<span>${x}</span>`).join('<i>→</i>')}</div>`).join('')}</div>
      <a class="slink" href="/solve/${w.toLowerCase()}">Open the page for ${w} ›</a>`;
  }
  const pgraph = () => `<div class="center gpage" id="g-root"><div class="title sm">Poople graph</div>
    <div class="subtitle">Hover a word to light up the words one and two steps away. Scroll to zoom, drag to move.</div>
    <div class="gmain"><div class="gbox"><canvas id="g-cv" role="img" aria-label="Map of every Poople word and the one-letter links between them. Use the word box below to list the shortest lines for a word."></canvas><div id="g-tip" hidden></div></div><div class="gside" id="g-side"></div></div>
    <div class="label">Show the shortest lines to POOP</div>
    <input class="input sword" id="p-q" aria-label="Four-letter word" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="WORD" value="${esc(P.q || '')}">
    <div class="hint" id="g-note"></div>
    <div id="p-res">${solved()}</div>
    <button class="btn" id="p-exit">‹ Back to dojo</button></div>`;
  const practice = () => (P.view === 'graph' ? pgraph() : P.view === 'play' ? pplay() : P.view === 'summary' ? psummary() : pmenu());
  function pclick(b) {
    const node = P.nav[P.nav.length - 1];
    if (b.dataset.i != null) {
      const c = node.children[b.dataset.i];
      if (c.graph) { P.view = 'graph'; P.q = ''; return render(); }
      if (c.solver) { location.href = '/solve'; return; }
      if (c.free) { P.set = P.run = null; newWord(); } else P.nav.push(c);
      return render();
    }
    if (b.dataset.ct) { P.copen[b.dataset.ct] = !P.copen[b.dataset.ct]; return render(); }
    if (b.id !== 'p-reset' && b.id !== 'c-reset') P.confirm = false;
    switch (b.id) {
      case 'p-back': if (P.nav.length > 1) P.nav.pop(); else { location.href = '/'; return; } break;
      case 'p-exit': if (P.home) { location.href = '/'; return; } P.view = 'menu'; typed = ''; msg = ''; break;
      case 'p-start': startRun(node, 'all'); break;
      case 'p-restart': startRun(node, 'all', true); break;
      case 'p-missed': startRun(node, 'r'); break;
      case 'p-prac': startRun(node, 'y'); break;
      case 'p-again': startRun(P.set, P.run.kind, true); break;
      case 'p-reset':
        if (!P.confirm) P.confirm = true;
        else { P.confirm = false; const st = dojo.st[sk(node)] || {}; for (const w of node.words) delete st[w]; delete dojo.run[node.id]; saveDojo(); }
        break;
      case 'c-start': cstart(); break;
      case 'c-restart': cstart(true); break;
      case 'c-reset':
        if (!P.confirm) P.confirm = true;
        else { P.confirm = false; const st = dojo.st.custom || {}; for (const w of cpool()) delete st[w]; delete dojo.run.custom; saveDojo(); }
        break;
      case 'p-next': newWord(); break;
      case 'p-skip': if (!P.g.done) { if (P.set) finish(true); else newWord(); } break;
      case 'p-undo': { const g = P.g; if (!g.done && g.path.length > 1 && !(P.set && P.set.noUndo)) { g.path.pop(); typed = ''; if (g.byHint[g.byHint.length - 1] === g.path.length) { g.byHint.pop(); g.hints--; } } break; }
      case 'p-hint': { const g = P.g; if (!g.done) { g.hints++; g.byHint.push(g.path.length); return pmove(stepVia(g.path[g.path.length - 1], viaOf(P.set, g.start))); } break; }
      case 'board': if (!PS.get('kb')) { kb.style.pointerEvents = 'auto'; kb.focus(); } return;
      default: return;
    }
    render();
  }
  function pkey(k) {
    if (P.view === 'summary') { if (k === 'Enter') { startRun(P.set, P.run.kind, true); render(); } return; }
    if (P.view !== 'play') return;
    const g = P.g;
    if (g.done) { if (k === 'Enter') { newWord(); render(); } return; }
    const last = g.path[g.path.length - 1];
    if (k === 'Enter') {
      if (typed.length < 4) return flash('Not enough letters');
      let d = 0; for (let i = 0; i < 4; i++) if (typed[i] !== last[i]) d++;
      if (d !== 1) return flash('Change exactly one letter');
      if (!WORDS.has(typed)) return flash('Not in word list');
      pmove(typed);
    } else if (k === 'Backspace') { typed = typed.slice(0, -1); render(); }
    else if (/^[a-zA-Z]$/.test(k) && typed.length < 4) { typed += k.toUpperCase(); render(); }
  }
  if (window.innerWidth <= 700) chatEl.classList.add('closed');
  function addChat(entries) {
    const empty = chatLog.querySelector('.empty'); if (empty && entries.length) empty.remove();
    for (const m of entries) {
      const d = document.createElement('div');
      if (m.sys) { d.className = 'sys'; d.textContent = m.text; }
      else { const w = document.createElement('span'); w.className = 'who'; w.textContent = m.name + ': '; d.append(w, m.text); }
      chatLog.append(d);
    }
    chatLog.scrollTop = chatLog.scrollHeight;
    const said = entries.filter(m => !m.sys);
    if (chatEl.classList.contains('closed') && said.length) {
      unread += said.length; showUnread();
      const m = said[said.length - 1];
      if (S && m.id !== S.you) {
        const b = document.createElement('b');
        b.textContent = m.name + ': '; chatPeek.replaceChildren(b, m.text); chatPeek.hidden = false;
        clearTimeout(peekTimer); peekTimer = setTimeout(() => { chatPeek.hidden = true; }, 4000);
      }
    }
  }
  function showUnread() { chatUnread.hidden = !unread; chatUnread.textContent = unread; }
  function resetChat() { chatPeek.hidden = true; chatLog.innerHTML = '<div class="empty">No messages yet</div>'; unread = 0; showUnread(); chatInput.value = ''; }
  function toggleChat() {
    chatPeek.hidden = true;
    if (!chatEl.classList.toggle('closed')) { unread = 0; showUnread(); chatLog.scrollTop = chatLog.scrollHeight; chatInput.focus(); }
    else chatInput.blur();
  }
  document.getElementById('chat-head').addEventListener('click', toggleChat);
  chatPeek.addEventListener('click', toggleChat);
  // Keep the open chat above the on-screen keyboard.
  const vv = window.visualViewport;
  if (vv) {
    const fit = () => {
      const st = document.documentElement.style;
      st.setProperty('--vvh', vv.height + 'px');
      st.setProperty('--kb', Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px');
    };
    vv.addEventListener('resize', () => { fit(); chatLog.scrollTop = chatLog.scrollHeight; }); vv.addEventListener('scroll', fit); fit();
  }
  document.getElementById('chat-form').addEventListener('submit', e => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (text) { send({ t: 'chat', text }); chatInput.value = ''; }
    chatInput.focus();
  });
  chatInput.addEventListener('keydown', e => { if (e.key === 'Escape') chatInput.blur(); });

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const me = () => S.players.find(p => p.id === S.you);
  const isHost = () => S.hostId === S.you;
  const golf = () => S.settings.mode === 'golf';
  const secsLeft = () => (S.endsAt ? Math.max(0, Math.ceil((S.endsAt - (Date.now() + offset)) / 1000)) : null);

  function connect(first) {
    resetChat();
    clearTimeout(retryTimer); clearTimeout(syncTimer);
    const sock = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    sock.onopen = () => sock.send(JSON.stringify(first));
    sock.onmessage = e => {
      if (ws !== sock) return;
      clearTimeout(syncTimer);
      const m = JSON.parse(e.data);
      if (m.t === 'state') {
        offset = m.now - Date.now();
        reconnecting = false; downSince = 0;
        const mine = m.players.find(p => p.id === m.you) || {};
        const key = [m.state, m.round, mine.status].join();
        if (key !== lastKey) { typed = ''; msg = ''; spec = false; lastKey = key; }
        if (m.state !== 'lobby') settingsOpen = false;
        if (created && m.hostId === m.you) setTimeout(firstSettings);
        mine.sp = mine.path;
        if (opt && m.state === 'playing' && mine.status === 'playing' && m.seq < sentSeq) { mine.path = opt; mine.count = opt.length - 1; }
        else { opt = null; sentSeq = Math.max(sentSeq, m.seq || 0); }
        S = m; render();
      } else if (m.t === 'session') { saveSession({ code: m.code, token: m.token }); linkCode = ''; setUrl(m.code); }
      else if (m.t === 'chat') { addChat(m.entries); }
      else if (m.t === 'typing') { const q = S && S.players.find(p => p.id === m.id); if (q) { q.typing = m.s; render(); } }
      else if (m.t === 'hint') { hint = m.path ? m : null; render(); }
      else if (m.t === 'invited') PA.invited(m);
      else if (m.t === 'error') { error = m.msg; saveSession(null); sock.close(); }
      else if (m.t === 'reject') { const p = S && me(); if (p && opt) { p.path = p.sp; p.count = p.sp.length - 1; opt = null; } flash(m.msg); }
    };
    sock.onclose = () => { if (ws === sock) lost(); };
  }
  function lost() {
    ws = null; clearTimeout(syncTimer);
    downSince = downSince || Date.now();
    if (session && Date.now() - downSince < 90000) {
      reconnecting = true; render();
      clearTimeout(retryTimer); retryTimer = setTimeout(resume, 1000);
    } else {
      if (S || reconnecting) error = error || 'Disconnected from lobby';
      S = null; reconnecting = false; opt = null; saveSession(null); setUrl(''); render();
    }
  }
  function resume() { opt = null; connect({ t: 'resume', code: session.code, token: session.token }); }
  // Mobile browsers can silently kill the socket while the tab is in the background.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !session) return;
    if (!ws) { clearTimeout(retryTimer); return resume(); }
    if (ws.readyState !== 1) return;
    send({ t: 'sync' });
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { const old = ws; ws = null; try { old.close(); } catch {} lost(); }, 3000);
  });
  const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  function flash(text) {
    msg = text; shake = true; render(); shake = false;
    clearTimeout(msgTimer); msgTimer = setTimeout(() => { msg = ''; render(); }, 1800);
  }

  function tiles(word, opts = {}) {
    let h = '';
    const hide = !opts.input && FILTER() && PICK.BAD.has(word);
    for (let i = 0; i < 4; i++) {
      const c = hide ? '*' : word[i] || '';
      const cls = opts.input ? (i === word.length ? 'cursor' : '') : (c === TARGET[i] ? 'hit' : 'filled');
      h += `<div class="tile ${cls}">${c}</div>`;
    }
    return `<div class="wrow ${opts.input ? 'inrow ' : ''}${opts.shake ? 'shake' : ''}">${h}</div>`;
  }
  const mk = w => PICK.mask(w, FILTER());
  const board = (path, small) => `<div class="board ${small ? 'small' : ''}">${path.map(w => tiles(w)).join('')}</div>`;

  function sorted() {
    const act = S.players.filter(p => !p.waiting).sort((a, b) => (golf() ? a.score - b.score : b.score - a.score));
    return [act, S.players.filter(p => p.waiting)];
  }
  const ENDED = { gaveup: '🏳️ Gave up', timeout: '⏱️ Out of time', unfinished: 'Did not finish' };
  function statusText(p) {
    if (p.offline) return 'Disconnected';
    if (p.waiting) return 'Joins next round';
    if (ENDED[p.status]) return ENDED[p.status];
    const mode = S.settings.mode;
    if (mode === 'shortest' && S.state !== 'roundEnd' && p.count == null) return p.status === 'finished' ? 'Finished' : '?';
    if (p.status === 'finished') return `Finished in ${p.count}`;
    return `${p.count} word${p.count === 1 ? '' : 's'}`;
  }
  function sidebar() {
    const [act, wait] = sorted();
    const row = p => `<div class="srow ${p.id === S.you ? 'me' : ''} ${p.waiting ? 'waiting' : ''}">
      <div class="score">${p.waiting ? '–' : p.score}</div>
      <div class="sinfo"><div class="sname">${nm(p)}${who(p)}${p.id === S.hostId ? ' <span class="tag">(host)</span>' : ''}${p.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
      <div class="sstat">${statusText(p)}</div></div>${kickBtn(p)}</div>`;
    return `<div class="side"><h3>${golf() ? 'Scores (low wins)' : 'Scores'}</h3>${act.map(row).join('')}${wait.map(row).join('')}${leaveBtn()}</div>`;
  }
  function goalText() {
    const s = S.settings;
    return golf() ? `Round ${S.round} of ${s.rounds}` : `Round ${S.round} · first to ${s.target}`;
  }

  // Leaderboards: signed-in accounts only, top 100 per board. Ranked is a placeholder until that mode exists.
  const LB = { tab: 'dojo', data: null, err: false };
  const LBS = {
    dojo: ['Dojo', 'Dojo XP, out of 1000. Every word marked Complete in the Dojo sets earns XP; longer words earn more.', v => v + ' XP'],
    unlimited: ['Unlimited', 'Words solved in Unlimited with no Hint or Skip. Solving every word turns a username golden.', v => v + (v === 1 ? ' word' : ' words')],
    party: ['Party', 'Party score from 1 to 1000, from multiplayer games: win rate, rounds solved, shortest paths and speed.', v => v],
    ranked: ['Ranked', '', null],
  };
  if (ROUTE === 'lb') fetch('/api/leaderboards').then(r => (r.ok ? r.json() : Promise.reject())).then(d => { LB.data = d; render(); }, () => { LB.err = true; render(); });
  function leaderboards() {
    const [, desc, fmt] = LBS[LB.tab], rows = LB.data && LB.data[LB.tab];
    const body = LB.tab === 'ranked' ? '<div class="lbsoon"><b>Coming soon</b><span>Ranked mode is not out yet.</span></div>'
      : LB.err ? '<div class="hint">Could not load the leaderboards.</div>'
      : !rows ? '<div class="hint">Loading…</div>'
      : !rows.length ? '<div class="hint">Nobody is on this board yet.</div>'
      : rows.map((r, i) => `<div class="lbrow ${r.name === PA.name() ? 'me' : ''}"><span class="lbrank">${i + 1}</span><span class="lbname">${nm(r)}</span><b>${fmt(r.v)}</b></div>`).join('');
    return `<div class="center"><div class="title sm">Leaderboards</div>
      <div class="lbtabs">${Object.keys(LBS).map(k => `<button class="${k === LB.tab ? 'on' : ''}" data-lb="${k}">${LBS[k][0]}</button>`).join('')}</div>
      <div class="subtitle">${desc}</div>
      <div class="card wide lb">${body}</div>
      <div class="hint">Signed-in accounts only. Sign in from the home page to appear here.</div>
      <a class="btn leave-btn" href="/" style="margin-top:18px">‹ Home</a></div>`;
  }
  function home() {
    if (reconnecting) return '<div class="center"><div class="title">Reconnecting…</div><div class="subtitle">Getting you back into your lobby</div></div>';
    const head = `<div class="logo">${tiles(TARGET)}</div>
      <div class="title">Poople Party</div>
      <div class="subtitle">Change one letter at a time to reach POOP. Race your friends.</div>`;
    if (ROUTE === 'daily') return '<div class="center"><div class="title sm">Daily Poople</div><div class="subtitle">Loading today\'s word…</div></div>';
    if (ROUTE === 'lb') return leaderboards();
    if (ROUTE === 'unl') return '<div class="center"><div class="title sm">Unlimited</div><div class="subtitle">Loading words…</div></div>';
    if (ROUTE === 'dojo') return '<div class="center"><div class="title sm">Poople Dojo</div><div class="subtitle">Loading practice sets…</div></div>';
    if (ROUTE === 'home') return `<div class="center">${head}
      <div class="boxes home"><a class="mbox" href="/dojo">${ICON.target}<b>Poople Dojo</b><span>Practice, Poople solver and the Poople graph</span></a>
      <a class="mbox" href="/play">${ICON.users}<b>Play</b><span>Create or join a lobby and race your friends</span></a>
      <a class="mbox" href="/daily">${ICON.cal}<b>Daily Poople</b><span>One word a day, the same for everyone</span></a>
      <a class="mbox" href="/unlimited">${ICON.loop}<b>Unlimited</b><span>Every word once, no repeats</span></a>
      <a class="mbox" href="/leaderboards">${ICON.trophy}<b>Leaderboards</b><span>Dojo XP, Unlimited and Party score</span></a></div>
      <div class="pnav"><a href="/how-to-play">How to play</a><a href="/solve">Poople solver</a></div><span class="privlink"><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></span></div>`;
    return `<div class="center">${head}
      <div class="playwrap"><div class="card">
        <label class="label" for="name">Display Name</label>
        <input class="input" id="name" aria-label="Display name" maxlength="16" placeholder="Enter a display name" value="${esc(PA.name() ? dname() : name)}">
        ${linkCode ? `<div class="invite">You've been invited to lobby <b>${linkCode}</b></div><button class="btn primary" id="join">Join lobby ${linkCode}</button><input type="hidden" id="code" value="${linkCode}"><button class="btn" id="nolink">Create my own lobby instead</button>` : `<button class="btn primary" id="create">Create lobby</button>
        <div class="divider"></div>
        <label class="label" for="code">Join a lobby</label>
        <div class="row"><input class="input" id="code" aria-label="Lobby code" maxlength="4" placeholder="Lobby code" autocapitalize="characters" style="text-transform:uppercase">
        <button class="btn" id="join">Join lobby</button></div>`}
        <div class="error">${esc(error)}</div>
        <a class="btn" href="/">‹ Home</a>
      </div><div class="pub"><h3>Public lobbies</h3><div id="pub">${pubList()}</div></div></div></div>`;
  }
  function pubList() {
    if (!pubs) return '<div class="pempty">Loading…</div>';
    if (!pubs.length) return '<div class="pempty">No public lobbies right now. Create one and set it to Public in the lobby settings.</div>';
    const row = l => {
      const full = l.players >= l.limit;
      return `<button class="prow ${full ? 'full' : ''}" data-join="${esc(l.code)}" ${full ? 'disabled' : ''}>
        <span class="ptop"><b>${esc(l.name)}</b><span class="pcode">${esc(l.code)}</span></span>
        <span class="pmeta">Host: ${esc(l.host)} · ${esc(modeName(l))}${l.inGame ? ' · ' + (l.mode === 'golf' ? `round ${l.round} of ${l.rounds}` : `round ${l.round}, first to ${l.target}`) : ''}</span>
        <span class="pbot"><span class="pcount">${l.players} / ${l.limit} players</span><span class="pill ${full ? 'fullpill' : 'on'}">${full ? 'Full' : l.inGame ? 'Spectate, play next round' : 'Join'}</span></span></button>`;
    };
    const group = (title, a) => a.length ? `<div class="pgroup">${title} (${a.length})</div>${a.map(row).join('')}` : '';
    return group('Waiting to start', pubs.filter(l => !l.inGame)) + group('Game in progress', pubs.filter(l => l.inGame));
  }
  let pubs = null;
  async function pollPubs() {
    if (ROUTE !== 'play' || S || reconnecting || document.hidden) return;
    try { pubs = await (await fetch('/api/lobbies')).json(); } catch { return; }
    const el = document.getElementById('pub');
    if (el) el.innerHTML = pubList();
  }
  setInterval(pollPubs, 4000); pollPubs();
  function summary() {
    const s = S.settings, m = s.mode;
    const parts = [modeName(s)];
    if (m === 'shortest' || m === 'golf') parts.push(`${s.timeLimit}s time limit`);
    if (m === 'competitive') parts.push(`${s.bonusTime}s bonus time`);
    parts.push(m === 'golf' ? `best of ${s.rounds} rounds` : `first to ${s.target}`);
    parts.push(`words ${s.minSteps === s.maxSteps ? s.minSteps : s.minSteps + ' to ' + s.maxSteps} steps away`);
    parts.push(`up to ${s.playerLimit} player${s.playerLimit === 1 ? '' : 's'}`, s.undo ? 'undo on' : 'undo off');
    return parts.join(' · ');
  }
  function lobby() {
    const p = me();
    return `<div class="center">
      <div class="code-box"><div class="hint">Lobby code — share it to invite players</div>
      <div class="code" id="copy" role="button" tabindex="0" aria-label="Lobby code ${S.code}, click to copy" title="Click to copy">${S.code}</div>
      <button class="btn" id="copylink">${copied ? 'Link copied!' : 'Copy invite link'}</button>${PA.canInvite() ? '<button class="btn" id="invfriends">Invite friends</button>' : ''}</div>
      <div class="lname"><b>${esc(S.settings.name || `${(S.players.find(q => q.id === S.hostId) || p).name}'s lobby`)}</b><span class="pill ${S.settings.public ? 'on' : ''}">${S.settings.public ? 'Public' : 'Private'}</span></div>
      <div class="plist">${S.players.map(q => `<div class="pitem"><div class="name">${nm(q)}${who(q)}${q.id === S.hostId ? ' <span class="tag">(host)</span>' : ''}${q.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
        <span class="pill ${q.ready && !q.offline ? 'on' : ''}">${q.offline ? 'Disconnected' : q.ready ? 'Ready' : 'Not ready'}</span>${kickBtn(q)}</div>`).join('')}</div>
      <div class="summary">${esc(summary())}</div>
      <div class="row" style="margin-top:22px">
        <button class="btn" id="ready">${p.ready ? 'Unready' : 'Ready'}</button>
        ${isHost() ? '<button class="btn primary" id="start">Start game</button>' : ''}
        <button class="btn" id="leave">Leave</button>
      </div>
      ${S.filter ? '<div class="fnote">A player has the language filter on, so strong swear words will not be given as start words.</div>' : ''}
      <button class="btn" id="unlimited" style="margin-top:14px">${ICON.loop} Play Unlimited while you wait</button>
      ${P && P.lobby ? `<div class="overlay" id="ov"><div class="modal epop">${pplay()}</div></div>` : ''}
      ${isHost() ? `<button class="btn primary settings-btn" id="menu">${ICON.gear} Lobby settings</button>` : '<div class="hint" style="margin-top:14px">Waiting for the host to start the game</div>'}
      ${settingsOpen && isHost() ? settingsModal() : ''}
    </div>`;
  }
  const kickBtn = q => (isHost() && q.id !== S.you ? `<button class="kick" data-kick="${q.id}" data-name="${esc(q.name)}" title="Remove ${esc(q.name)} from the lobby">Remove</button>` : '');
  const sfill = (lo, hi) => `left:${(lo - MINS) * 100 / (MAXD - MINS)}%;right:${(MAXD - hi) * 100 / (MAXD - MINS)}%`;
  function settingsModal() {
    const s = S.settings, m = s.mode;
    const num = (id, label, v, lo, hi) => `<label class="field">${label}<input class="input" type="number" id="s-${id}" min="${lo}" max="${hi}" value="${v}"></label>`;
    return `<div class="overlay" id="ov"><div class="modal">
      <h2>Lobby settings</h2>
      <label class="field">Public lobby<input type="checkbox" id="s-public" ${s.public ? 'checked' : ''}></label>
      <div class="modedesc">${s.public ? 'Listed on the Play page; anyone can join.' : 'Only people with the code or invite link can join.'}</div>
      <label class="field">Lobby name<input class="input" id="s-name" maxlength="24" placeholder="${esc(me().name)}'s lobby" value="${esc(s.name || '')}"></label>
      ${num('playerLimit', 'Player limit', s.playerLimit, 1, 8)}
      <label class="field">Game mode<select class="input" id="s-mode">${Object.keys(MODES).map(k => `<option value="${k}" ${k === m ? 'selected' : ''}>${MODES[k][0]}</option>`).join('')}</select></label>
      <div class="modedesc">${MODES[m][1]}</div>
      ${scored(m) ? `<label class="field">Scoring<select class="input" id="s-scoring">${Object.keys(SCORE_NAMES).map(k => `<option value="${k}" ${k === s.scoring ? 'selected' : ''}>${SCORE_NAMES[k]}</option>`).join('')}</select></label>
      <div class="modedesc">${SCORING[s.scoring === 'ranked' ? 'ranked' : 'wta'][m]}</div>` : ''}
      ${m === 'shortest' || m === 'golf' ? num('timeLimit', 'Time limit (seconds)', s.timeLimit, 5, 60) : ''}
      ${m === 'competitive' ? num('bonusTime', 'Bonus time limit (seconds)', s.bonusTime, 5, 60) : ''}
      ${m === 'golf' ? num('rounds', 'Best of (rounds)', s.rounds, 1, 100) : num('target', 'First to (points)', s.target, isRanked(s) ? 0 : 1, isRanked(s) ? 200 : 100)}
      ${isRanked(s) ? `<div class="modedesc">Currently, first place scores ${S.players.length} point${S.players.length === 1 ? '' : 's'}</div>` : ''}
      <div class="field">Start word steps from POOP<b id="s-range">${s.minSteps} – ${s.maxSteps}</b></div>
      <div class="dual"><i class="track"></i><i class="fill" id="s-fill" style="${sfill(s.minSteps, s.maxSteps)}"></i>
        <input type="range" id="s-minSteps" min="${MINS}" max="${MAXD}" value="${s.minSteps}" style="z-index:${s.minSteps > (MINS + MAXD) / 2 ? 2 : 0}" aria-label="Fewest steps"><input type="range" id="s-maxSteps" min="${MINS}" max="${MAXD}" value="${s.maxSteps}" aria-label="Most steps"></div>
      <label class="field">Undos allowed<input type="checkbox" id="s-undo" ${s.undo ? 'checked' : ''}></label>
      <label class="field" title="Off: start words with lines like the last few are skipped. On: any word can follow any word.">True random<input type="checkbox" id="s-random" ${s.trueRandom ? 'checked' : ''}></label>
      <button class="btn primary" id="closeSettings">Done</button>
    </div></div>`;
  }

  function game() {
    const p = me(), s = S.settings, t = secsLeft();
    let top = `<div class="heading">${S.startWord ? mk(S.startWord) + ' → POOP' : '&nbsp;'}</div><div class="sub">${esc(modeName(s))} · ${goalText()}</div>`;
    if (S.first) top += `<div class="banner">${esc(S.first.name)} finished in ${S.first.len}!</div>`;
    if (t != null && S.state === 'playing') top += `<div class="timer ${t <= 5 ? 'low' : ''}" id="timer">${t}</div>`;
    let body;
    if (p.waiting) body = `<div class="done">Spectating — you'll join the next round.</div>${S.state === 'playing' ? `<div class="boards spec">${specCards()}</div>` : ''}`;
    else {
      const playing = p.status === 'playing';
      body = `<div class="actions three">
        ${s.undo ? `<button class="btn" id="undo" ${playing && p.path.length > 1 ? '' : 'disabled'}>${ICON.undo} Undo</button>` : ''}
        <button class="btn" id="giveup" ${playing ? '' : 'disabled'}>${ICON.flag} Give up</button>
        <button class="btn" id="spectate" ${playing || S.state !== 'playing' ? 'disabled' : ''}>${ICON.eye} Spectate</button></div>
        <div class="board" id="board">${p.path.map(w => tiles(w)).join('')}${playing && p.path[p.path.length - 1] !== TARGET ? tiles(typed, { input: true, shake }) : ''}</div>
        <div class="msg">${esc(msg)}</div>
        ${hintOn && playing && hint && hint.from === p.path[p.path.length - 1] ? `<div class="hintpath">${hint.path.length - 1} to go: ${hint.path.slice(1).map(esc).map(mk).join(' → ')}</div>` : ''}
        ${playing ? '' : `<div class="done">${p.status === 'finished' ? `Finished in ${p.count}!` : '🏳️ You gave up.'} Waiting for the round to end…</div>`}`;
    }
    return `<div class="game">${sidebar()}<div class="main">${top}${body}</div></div>
      ${spec && S.state === 'playing' && !p.waiting && p.status !== 'playing' ? spectate() : ''}
      ${S.state === 'countdown' ? `<div class="count"><div class="sub">${goalText()}</div><div class="n" id="timer">${Math.max(1, t || 1)}</div></div>` : ''}`;
  }

  function specCards() {
    return sorted()[0].filter(p => p.path).map(p => `<div class="pboard">
      <div class="pname wide">${esc(p.name)}${p.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
      <div class="board small">${p.path.map(w => tiles(w)).join('')}${p.status === 'playing' && !p.offline ? tiles(p.typing || '', { input: true }) : ''}</div><div class="plen">${p.offline ? 'Disconnected' : p.status === 'finished' ? `Finished in ${p.count}` : ENDED[p.status] || `${p.count} word${p.count === 1 ? '' : 's'}`}</div></div>`).join('');
  }
  function spectate() {
    const cards = specCards();
    return `<div class="overlay" id="ov"><div class="modal wide">
      <div class="mhead"><button class="btn xbtn" id="closeSpec" aria-label="Close">✕</button><h2>Spectating</h2></div>
      <div class="boards">${cards}</div></div></div>`;
  }

  function roundEnd() {
    const [act] = sorted(), t = secsLeft();
    const winners = S.players.filter(p => S.winners.includes(p.id)).map(p => p.name);
    const title = `Round ${S.round} results${S.gameOver ? ' · final round' : ''}`;
    const cards = act.map(p => {
      const len = p.status === 'finished' ? `${p.count} word${p.count === 1 ? '' : 's'}` : ENDED[p.status] || ENDED.unfinished;
      return `<div class="pboard ${S.gameOver && S.winners.includes(p.id) ? 'win' : ''}">
        <div class="pname">${esc(p.name)}</div><div class="pts">+${p.roundPoints}</div>
        ${board(p.path, true)}<div class="plen">${len}</div><div class="ptotal"><b>${p.score}</b></div></div>`;
    }).join('');
    const foot = S.gameOver
      ? `<span class="hint">Final results in <b id="timer">${t}</b>s</span>${isHost() ? '<button class="btn primary" id="next">Final results</button>' : ''}`
      : `<span class="hint">Next round in <b id="timer">${t}</b>s</span>${isHost() ? '<button class="btn primary" id="next">Next round</button>' : ''}`;
    return `<div class="game">${sidebar()}<div class="main"></div></div>
      <div class="overlay"><div class="modal wide">
        <h2 class="center-text">${title}</h2>
        <div class="boards">${cards}</div>
        <div class="shortest"><div class="label">Shortest path (${S.shortest.length - 1} word${S.shortest.length === 2 ? '' : 's'})</div>
          <div class="board small"><div class="paths">${S.shortest.map(w => tiles(w)).join('')}</div></div></div>
        <div class="footer">${foot}${leaveBtn()}</div>
      </div></div>`;
  }

  function gameEnd() {
    const [act] = sorted(), secs = ms => (ms / 1000).toFixed(1) + 's';
    const winners = act.filter(p => S.winners.includes(p.id));
    const names = winners.map(p => esc(p.name)).join(' & ');
    const rank = p => 1 + act.filter(q => (golf() ? q.score < p.score : q.score > p.score)).length;
    const stat = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`;
    const rows = act.map(p => {
      const st = p.stats || {}, r = rank(p);
      return `<div class="rrow ${r === 1 ? 'win' : ''}">
        <div class="rank">${r}</div>
        <div class="rname">${nm(p)}${who(p)}${p.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
        <div class="rscore">${p.score}</div>
        <div class="stats">${stat(`${st.solved} / ${st.played}`, 'solved')}${stat(st.perfect, 'shortest paths')}${stat(st.firsts, 'first to finish')}${stat('+' + st.over, 'words over shortest')}${stat(st.solved ? secs(st.time / st.solved) : '–', 'avg time')}${stat(st.time ? (st.words / (st.time / 1000)).toFixed(2) : '–', 'words / sec')}</div></div>`;
    }).join('');
    const top = (f, label, fmt) => {
      const c = act.filter(p => p.stats && f(p.stats) != null);
      if (!c.length) return '';
      const best = c.reduce((a, b) => (f(b.stats) > f(a.stats) ? b : a));
      return f(best.stats) > 0 || fmt ? `<div class="award"><span>${label}</span><b>${esc(best.name)}</b><i>${fmt ? fmt(best.stats) : f(best.stats)}</i></div>` : '';
    };
    const awards = act.length > 1 ? top(s => (s.best == null ? null : -s.best), 'Fastest solve', s => secs(s.best)) + top(s => s.perfect, 'Most shortest paths') + top(s => s.firsts, 'Most first finishes') : '';
    return `<div class="center gameend">
      <div class="gotag">Game over</div>
      <div class="title">${ICON.trophy} ${names} win${winners.length === 1 ? 's' : ''}!</div>
      <div class="subtitle">${S.walkover ? 'Everyone else left · ' : ''}${esc(modeName(S.settings))} · ${S.round} round${S.round === 1 ? '' : 's'} played</div>
      ${awards ? `<div class="awards">${awards}</div>` : ''}
      <h3 class="rhead">Final rankings${golf() ? ' (low wins)' : ''}</h3>
      <div class="ranks">${rows}</div>
      <div class="footer">${isHost() ? '<button class="btn" id="next">Back to lobby</button><button class="btn primary" id="again">Play again</button>' : '<span class="hint">Waiting for the host to play again or return to the lobby</span>'}${leaveBtn()}</div>
    </div>`;
  }

  function render() {
    document.documentElement.classList.remove('boot');
    // Spectators see the row being typed, so tell the server whenever it changes during a party round.
    { const p = S && !P && !D && S.state === 'playing' && me(), now = p && p.status === 'playing' ? typed : ''; if (now !== sentTyped) { sentTyped = now; if (p && p.status === 'playing') send({ t: 'typing', s: now }); } }
    const focused = document.activeElement && document.activeElement.id;
    const keep = focused === 'name' || focused === 'code' ? { id: focused, v: document.activeElement.value } : null;
    const codeVal = (document.getElementById('code') || {}).value;
    chatEl.hidden = !S; if (!S) chatPeek.hidden = true;
    document.body.classList.toggle('noacct', !!(S || P || D || reconnecting));
    document.body.classList.toggle('ingame', !!(S && S.state !== 'lobby'));
    PA.setLobby(S ? { code: S.code, send } : null);
    // Unlimited opened from the lobby screen closes by itself as soon as the lobby screen goes away.
    if (P && P.lobby && (!S || S.state !== 'lobby')) { P = null; typed = ''; msg = ''; }
    app.innerHTML = D ? daily() : P && !P.lobby ? practice() : (!S ? home() : S.state === 'lobby' ? lobby() : S.state === 'roundEnd' ? roundEnd() : S.state === 'gameEnd' ? gameEnd() : game())
      + (S && reconnecting ? '<div class="net">Reconnecting…</div>' : '');
    if (P) { for (const e of app.querySelectorAll('[data-some]')) e.indeterminate = true; if (P.view === 'graph') PoopleGraph.mount(document.getElementById('g-root'), { words: WORDS, DIST, closer, endgames: EG, q: P.q }); }
    else if (!S && !reconnecting) {
      if (codeVal) document.getElementById('code').value = codeVal;
      if (keep) { const el = document.getElementById(keep.id); el.value = keep.v; el.focus(); }
    } else if (focused && focused.startsWith('s-')) {
      const el = document.getElementById(focused); if (el) el.focus();
    }
    if (hintOn && S && S.state === 'playing') {
      const p = me(), last = p && p.status === 'playing' && p.path[p.path.length - 1];
      if (last && last !== TARGET && last !== hintAsked) { hintAsked = last; send({ t: 'hint' }); }
    } else hintAsked = '';
    const b = document.getElementById('board');
    osk.hidden = !(PS.get('kb') && b && b.querySelector('.inrow'));
    document.body.classList.toggle('osk', !osk.hidden);
    if (b) b.lastElementChild.scrollIntoView({ block: 'nearest' });
  }

  // Settings for a lobby this player has just created: their last ones if they asked to keep them, and their True random choice.
  let created = false;
  function firstSettings() {
    created = false;
    let s = {};
    if (PS.get('keepLobby')) try { s = JSON.parse(localStorage.getItem('poople-lobby')) || {}; } catch {}
    // Settings saved before scoring was its own choice.
    if (s.mode === 'ranked') { s.mode = 'fastest'; s.scoring = 'ranked'; } else if (s.mode === 'fts') s.mode = 'competitive'; else if (s.mode && !s.scoring) s.scoring = 'wta';
    if (s.trueRandom === undefined && PS.get('random')) s.trueRandom = true;
    delete s.name;
    if (Object.keys(s).length) send({ t: 'settings', settings: s });
  }
  function readSettings() {
    const g = id => document.getElementById('s-' + id);
    const s = { ...S.settings };
    for (const k of ['playerLimit', 'timeLimit', 'bonusTime', 'rounds', 'target', 'minSteps', 'maxSteps']) if (g(k) && g(k).value !== '') s[k] = Number(g(k).value);
    s.mode = g('mode').value; if (g('scoring')) s.scoring = g('scoring').value; s.trueRandom = g('random').checked; s.undo = g('undo').checked; s.public = g('public').checked; s.name = g('name').value;
    try { localStorage.setItem('poople-lobby', JSON.stringify(s)); } catch {}
    return s;
  }
  let bid = localStorage.getItem('poople-bid');
  if (!bid) { bid = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); localStorage.setItem('poople-bid', bid); }
  PA.onChange(() => { if (!S && !P && !D && !reconnecting) render(); });
  document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'copy') { e.preventDefault(); e.target.click(); } });
  const VERIFIED = '<span class="vbadge" title="Signed-in account">✓</span>';
  const dname = () => localStorage.getItem('poople-dname') || PA.name();
  // Badge for signed-in players, plus the account username when the display name is something else.
  // Players who have finished every Unlimited word get a golden name.
  const nm = p => (p.gold ? `<span class="gold" title="Solved every word in Unlimited">${esc(p.name)}</span>` : esc(p.name));
  const who = p => (p.acct ? VERIFIED : '') + (p.user ? ` <span class="tag" title="Account username">@${esc(p.user)}</span>` : '');
  async function enter(kind, pick) {
    const auth = await PA.token();
    if (S || ws) return;
    name = document.getElementById('name').value.trim() || PA.name() || '';
    const code = pick || document.getElementById('code').value.trim().toUpperCase();
    if (!name) { error = 'Enter a display name first'; return render(); }
    if (kind === 'join' && code.length !== 4) { error = 'Enter a 4-letter lobby code'; return render(); }
    // A signed-in player's display name is kept apart from the guest name, and only while it differs from the username.
    if (!PA.name()) localStorage.setItem('poople-name', name);
    else if (name === PA.name()) localStorage.removeItem('poople-dname'); else localStorage.setItem('poople-dname', name);
    error = '';
    connect(kind === 'join' ? { t: 'join', name, code, bid, auth, filter: FILTER() } : { t: 'create', name, bid, auth, filter: FILTER() });
    created = kind !== 'join';
  }

  app.addEventListener('click', e => {
    const b = e.target.closest('button, #copy, #ov, #board');
    if (!b) return;
    if (D) return dclick(b);
    if (P && P.lobby) {
      if (b.id === 'p-exit' || (b.id === 'ov' && e.target === b)) { P = null; typed = ''; msg = ''; return render(); }
      return b.id === 'ov' ? undefined : pclick(b);
    }
    if (P) return pclick(b);
    if (b.id === 'ov') { if (e.target === b) { settingsOpen = false; spec = false; render(); } return; }
    if (b.dataset.lb) { LB.tab = b.dataset.lb; return render(); }
    if (b.dataset.join) return enter('join', b.dataset.join);
    if (b.dataset.kick) { if (confirm(`Remove ${b.dataset.name} from the lobby? They won't be able to rejoin.`)) send({ t: 'kick', id: b.dataset.kick }); return; }
    switch (b.id) {
      case 'create': return enter('create');
      case 'join': return enter('join');
      case 'copy': navigator.clipboard && navigator.clipboard.writeText(S.code); return;
      case 'invfriends': return PA.openFriends();
      case 'copylink':
        if (navigator.share && window.innerWidth <= 700) { navigator.share({ title: 'Poople Party', url: inviteLink() }).catch(() => {}); return; }
        navigator.clipboard && navigator.clipboard.writeText(inviteLink());
        copied = true; render(); setTimeout(() => { copied = false; if (S && S.state === 'lobby') render(); }, 1500); return;
      case 'nolink': linkCode = ''; error = ''; setUrl(''); return render();
      case 'unlimited': if (STARTS.length) { settingsOpen = false; P = { nav: [], view: 'play', solved: 0, lobby: true, set: null, run: null }; newWord(); render(); } return;
      case 'ready': return send({ t: 'ready' });
      case 'start': return send({ t: 'start' });
      case 'leavegame':
        if (!confirmLeave) { confirmLeave = true; clearTimeout(leaveTimer); leaveTimer = setTimeout(() => { confirmLeave = false; render(); }, 3000); return render(); }
        confirmLeave = false; clearTimeout(leaveTimer); // fall through
      case 'leave': setUrl(''); send({ t: 'leave' }); saveSession(null); S = null; error = ''; reconnecting = false; opt = null; clearTimeout(retryTimer); if (ws) ws.close(); else render(); return;
      case 'menu': settingsOpen = true; return render();
      case 'spectate': spec = true; return render();
      case 'closeSpec': spec = false; return render();
      case 'closeSettings': send({ t: 'settings', settings: readSettings() }); settingsOpen = false; return render();
      case 'undo': {
        const p = me(); typed = '';
        if (S.state !== 'playing' || p.status !== 'playing' || p.path.length < 2) return;
        opt = p.path.slice(0, -1); p.path = opt; p.count = opt.length - 1;
        send({ t: 'undo', n: ++sentSeq }); return render();
      }
      case 'giveup': return send({ t: 'giveup' });
      case 'next': return send({ t: 'next' });
      case 'again': return send({ t: 'again' });
      case 'board': if (!PS.get('kb')) { kb.style.pointerEvents = 'auto'; kb.focus(); } return;
    }
  });
  app.addEventListener('input', e => {
    if (e.target.id === 's-minSteps' || e.target.id === 's-maxSteps') {
      const a = document.getElementById('s-minSteps'), b = document.getElementById('s-maxSteps');
      if (e.target === a) a.value = Math.min(+a.value, +b.value); else b.value = Math.max(+a.value, +b.value);
      document.getElementById('s-range').textContent = `${a.value} – ${b.value}`;
      document.getElementById('s-fill').style.cssText = sfill(+a.value, +b.value);
      return;
    }
    if (e.target.id === 'c-min' || e.target.id === 'c-max') {
      const lo = e.target.id === 'c-min', v = +e.target.value;
      if (lo) C.min = Math.min(v, C.max); else C.max = Math.max(v, C.min);
      e.target.value = lo ? C.min : C.max;
      document.getElementById('c-range').textContent = `${C.min} – ${C.max}`;
      document.getElementById('c-fill').style.cssText = cfill();
      document.getElementById('c-total').textContent = cpool().length;
      return;
    }
    if (e.target.id !== 'p-q') return;
    P.q = e.target.value = e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase();
    document.getElementById('p-res').innerHTML = solved();
    if (P.view === 'graph') PoopleGraph.path(P.q);
  });
  app.addEventListener('change', e => {
    if (e.target.dataset.cc) { for (const l of cleaves(CIDX[e.target.dataset.cc])) C.sel[l.id] = e.target.checked; saveDojo(); return render(); }
    if (e.target.id === 'c-min' || e.target.id === 'c-max') { saveDojo(); return render(); }
    if (e.target.id === 'c-undo') { C.undo = e.target.checked; saveDojo(); return; }
    if (e.target.id === 'p-rnd') { const n = P.nav[P.nav.length - 1]; dojo.rnd[n.id] = e.target.checked; saveDojo(); return render(); }
    if (e.target.id === 'p-long') { dojo.hideLong = e.target.checked; saveDojo(); return render(); }
    if (e.target.id && e.target.id.startsWith('s-')) send({ t: 'settings', settings: readSettings() });
  });
  app.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'code') enter('join');
    else if (e.target.id === 'name') enter(document.getElementById('code').value.trim() ? 'join' : 'create');
  });

  // Built-in keyboard (Settings): shown under the board instead of the device's own keyboard.
  const osk = document.createElement('div'); osk.id = 'osk'; osk.hidden = true;
  osk.innerHTML = ['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<'].map(r => `<div>${[...r].map(c => (c === '>' ? '<button class="w" data-k="Enter">Enter</button>' : c === '<' ? '<button class="w" data-k="Backspace" aria-label="Backspace">⌫</button>' : `<button data-k="${c}">${c}</button>`)).join('')}</div>`).join('');
  document.body.append(osk);
  osk.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) key(b.dataset.k); });
  addEventListener('poople-settings', () => { if (S) send({ t: 'prefs', filter: FILTER() }); render(); });
  function key(k) {
    if (k === '`') { if (PA.owner()) { hintOn = !hintOn; render(); } return; }
    if (D) return dkey(k);
    if (P) return pkey(k);
    if (!S || S.state !== 'playing') return;
    const p = me();
    if (!p || p.status !== 'playing') return;
    const last = p.path[p.path.length - 1];
    if (last === TARGET) return;
    if (k === 'Enter') {
      if (typed.length < 4) return flash('Not enough letters');
      let d = 0; for (let i = 0; i < 4; i++) if (typed[i] !== last[i]) d++;
      if (d !== 1) return flash('Change exactly one letter');
      if (WORDS && !WORDS.has(typed)) return flash('Not in word list');
      opt = [...p.path, typed]; p.path = opt; p.count = opt.length - 1;
      send({ t: 'word', word: typed, n: ++sentSeq });
      typed = ''; msg = ''; render();
    } else if (k === 'Backspace') { typed = typed.slice(0, -1); render(); }
    else if (/^[a-zA-Z]$/.test(k) && typed.length < 4) { typed += k.toUpperCase(); render(); }
  }
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.matches && e.target.matches('input:not(#kb), select')) return;
    if (e.target === kb && e.key.length === 1) return; // handled by input event
    if (e.key === 'Enter' || e.key === 'Backspace' || e.key.length === 1) { key(e.key); if (e.key !== ' ') e.preventDefault(); }
  });
  kb.addEventListener('input', () => { for (const c of kb.value) key(c); kb.value = ''; });

  setInterval(() => {
    const el = document.getElementById('timer');
    if (el && S) {
      const t = secsLeft();
      if (t != null) { el.textContent = S.state === 'countdown' ? (t || 1) : t; if (S.state === 'playing') el.classList.toggle('low', t <= 5); }
    }
  }, 200);

  if (session && linkCode && linkCode !== session.code) saveSession(null);
  if (session && ROUTE === 'play') { reconnecting = true; resume(); }
  render();
})();
