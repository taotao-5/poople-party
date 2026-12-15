const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const TARGET = 'POOP';
const COUNTDOWN_MS = Number(process.env.COUNTDOWN_MS || 3000);
const ROUND_END_MS = Number(process.env.ROUND_END_MS || 10000);
// How long a disconnected player keeps their seat (refresh, mobile tab switch).
const GRACE_MS = Number(process.env.GRACE_MS || 60000);
const GIVE_UP_PENALTY = 5;

const WORDS = new Set(fs.readFileSync(path.join(__dirname, 'words.txt'), 'utf8').toUpperCase().split(/\s+/).filter(w => /^[A-Z]{4}$/.test(w)));
WORDS.add(TARGET);
const WORD_LIST = [...WORDS].join('\n');

// BFS from POOP: distance and next step toward POOP for every reachable word.
const DIST = new Map([[TARGET, 0]]);
const NEXT = new Map();
(function bfs() {
  const q = [TARGET];
  for (let h = 0; h < q.length; h++) {
    const x = q[h];
    for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
      const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1);
      if (WORDS.has(y) && !DIST.has(y)) { DIST.set(y, DIST.get(x) + 1); NEXT.set(y, x); q.push(y); }
    }
  }
})();
const START_WORDS = [...DIST.keys()].filter(w => DIST.get(w) >= 2);
// Start-word picking: semi-random (similar lines kept apart) and the language filter.
const PICK = require('./public/pick'), K = PICK(DIST);
let CLEAN_STARTS = START_WORDS.filter(K.clean);

function shortestPath(word) {
  const p = [word];
  while (p[p.length - 1] !== TARGET) p.push(NEXT.get(p[p.length - 1]));
  return p;
}
function oneLetterApart(a, b) {
  let d = 0;
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) d++;
  return d === 1;
}

const MIN_STEPS = 2, MAX_STEPS = Math.max(...START_WORDS.map(w => DIST.get(w)));
const DEFAULT_SETTINGS = { playerLimit: 4, mode: 'fastest', scoring: 'ranked', timeLimit: 60, bonusTime: 30, target: 5, rounds: 5, minSteps: 3, maxSteps: MAX_STEPS, undo: true, public: false, name: '', trueRandom: false };
const MODES = ['fastest', 'shortest', 'golf', 'competitive'];
// Fastest and Shortest are scored either by place (ranked) or with one point for the winner (winner-take-all).
const isRanked = s => (s.mode === 'fastest' || s.mode === 'shortest') && s.scoring === 'ranked';
const clamp = (v, lo, hi, def) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };

const lobbies = new Map();
const { nameProblem } = require('./names');
// Signed-in visitors keep one socket open on every page so friends can see they are online and invite them.
const presence = new Map();
const ACC = require('./accounts')({
  online: uid => presence.has(uid),
  DIST, starts: START_WORDS,
  // Admin panel: what is happening on the server right now, and the owner's actions on lobbies.
  live: () => ({
    up: Math.round(process.uptime()), sockets: wss.clients.size, online: presence.size,
    lobbies: [...lobbies.values()].map(l => ({ code: l.code, name: l.settings.name, public: l.settings.public, mode: l.settings.mode, scoring: l.settings.mode === 'fastest' || l.settings.mode === 'shortest' ? l.settings.scoring : undefined, state: l.state, round: l.round,
      players: l.players.map(p => ({ id: p.id, name: p.name, user: p.uname || undefined, host: p.id === l.hostId || undefined, offline: p.offline || undefined })) })),
  }),
  closeLobby(code) {
    const l = lobbies.get(code);
    if (!l) return false;
    for (const p of [...l.players]) { send(p.ws, { t: 'error', msg: 'This lobby was closed by an admin' }); removePlayer(l, p, 'was removed'); }
    clearTimeout(l.timer); lobbies.delete(code);
    return true;
  },
  kick(code, id) {
    const l = lobbies.get(code), p = l && l.players.find(q => q.id === id);
    if (!p) return false;
    if (p.bid) l.banned.add(p.bid);
    if (p.uid) l.banned.add('u:' + p.uid);
    send(p.ws, { t: 'error', msg: 'You were removed from the lobby by an admin' });
    removePlayer(l, p, 'was removed by an admin');
    return true;
  },
  // A banned or renamed account leaves its lobbies and stops showing as online.
  dropUid(uid) {
    for (const l of [...lobbies.values()]) for (const p of l.players.filter(q => q.uid === uid)) { send(p.ws, { t: 'error', msg: 'You were removed from the lobby by an admin' }); removePlayer(l, p, 'was removed by an admin'); }
    for (const ws of presence.get(uid) || []) ws.close();
  },
  badChanged() { CLEAN_STARTS = START_WORDS.filter(K.clean); },
  lobbyOf(uid) {
    for (const l of lobbies.values()) if (l.players.some(p => p.uid === uid)) return l.settings.public ? { code: l.code, full: l.players.length >= l.settings.playerLimit } : { private: true };
    return null;
  },
});
// Saves a finished game to each signed-in player's account. Solo games don't count.
function recordGame(l, noWin) {
  const ps = active(l);
  if (ps.length < 2 && !noWin) return;
  for (const p of ps) if (p.uid) ACC.addStats(p.uid, { games: 1, wins: !noWin && l.winners.includes(p.id) ? 1 : 0, rounds: p.stats.played, solved: p.stats.solved, perfect: p.stats.perfect, firsts: p.stats.firsts, words: p.stats.words, pover: p.stats.pover, ms: p.stats.time, paths: p.stats.paths }).catch(e => console.error('stats', e.message));
}
let nextId = 1;

function makeCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (lobbies.has(c));
  return c;
}
// Display names are numbered apart within each kind: guests against guests, signed-in players against signed-in players.
// A guest and a signed-in player may share one (the account badge tells them apart).
function cleanName(name, lobby, acct) {
  let n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
  if (lobby) {
    const taken = new Set(lobby.players.filter(p => !p.uid === !acct).map(p => p.name.toLowerCase()));
    let base = n, i = 2;
    while (taken.has(n.toLowerCase())) n = `${base.slice(0, 13)} ${i++}`;
  }
  return n;
}
const newStats = () => ({ played: 0, solved: 0, perfect: 0, firsts: 0, words: 0, over: 0, pover: 0, time: 0, best: null, paths: [] });
const cleanBid = b => (typeof b === 'string' && /^[a-z0-9]{8,32}$/.test(b) ? b : null);
// Public lobbies shown in the browser on the Play page.
function publicLobbies() {
  const out = [];
  for (const l of lobbies.values()) {
    if (!l.settings.public) continue;
    const host = l.players.find(p => p.id === l.hostId) || l.players[0];
    const s = l.settings;
    out.push({ code: l.code, name: s.name || `${host.name}'s lobby`, host: host.name, players: l.players.length, limit: s.playerLimit, mode: s.mode, scoring: isRanked(s) ? 'ranked' : undefined, inGame: l.state !== 'lobby', round: l.round, rounds: s.rounds, target: s.target });
  }
  return out.sort((a, b) => (a.players >= a.limit) - (b.players >= b.limit) || b.players - a.players).slice(0, 100);
}
function newPlayer(ws, name, lobby) {
  return { bid: cleanBid(ws.bid), uid: ws.uid || null, uname: ws.uid ? ws.uname : null, id: 'p' + nextId++, ws, token: crypto.randomBytes(12).toString('hex'), offline: false, dropTimer: null, seq: 0, name: cleanName(name, lobby, !!ws.uid), filter: !!ws.filter, ready: false, score: 0, waiting: false, status: 'idle', path: [], finishedAt: 0, roundPoints: null, stats: newStats() };
}
const send = (ws, msg) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); };
const active = l => l.players.filter(p => !p.waiting);
const isGolf = l => l.settings.mode === 'golf';

function view(l, me) {
  const reveal = l.state === 'roundEnd';
  const spectating = l.state === 'playing' && (me.waiting || me.status !== 'playing');
  const hideCounts = l.settings.mode === 'shortest' && !reveal && !spectating;
  return {
    t: 'state', now: Date.now(), you: me.id, code: l.code, state: l.state, hostId: l.hostId, settings: l.settings, filter: l.players.some(p => p.filter),
    seq: me.seq, round: l.round, startWord: l.state === 'playing' || reveal ? l.startWord : null,
    endsAt: l.endsAt, first: l.first, gameOver: l.gameOver, walkover: !!l.walkover, winners: l.winners,
    shortest: reveal ? l.shortest : null,
    players: l.players.map(p => ({
      id: p.id, name: p.name, acct: !!p.uid, user: p.uid && p.uname !== p.name ? p.uname : undefined, gold: (p.uid && ACC.isGold(p.uid)) || undefined, ready: p.ready, offline: p.offline, score: p.score, waiting: p.waiting, status: p.status,
      count: hideCounts && p.id !== me.id ? null : Math.max(0, p.path.length - 1),
      path: reveal || spectating || p.id === me.id ? p.path : null,
      typing: spectating && p.status === 'playing' && p.typing ? p.typing : undefined,
      roundPoints: reveal ? p.roundPoints : null,
      stats: l.state === 'gameEnd' ? p.stats : null,
    })),
  };
}
function chat(l, entry) {
  l.chat.push(entry);
  if (l.chat.length > 50) l.chat.shift();
  for (const p of l.players) send(p.ws, { t: 'chat', entries: [entry] });
}
// Until the host types a "first to" number, ranked scoring uses 5 points per player in the lobby (1st place scores one per player).
function autoTarget(l) { if (l.autoTarget && l.state === 'lobby') l.settings.target = isRanked(l.settings) ? Math.min(200, 5 * l.players.length) : DEFAULT_SETTINGS.target; }
function broadcast(l) { autoTarget(l); for (const p of l.players) send(p.ws, view(l, p)); }
function setTimer(l, ms, fn) {
  clearTimeout(l.timer);
  l.endsAt = ms == null ? null : Date.now() + ms;
  l.timer = ms == null ? null : setTimeout(fn, ms);
}

function startRound(l) {
  l.round++;
  l.state = 'countdown';
  l.first = null; l.shortest = null; l.finishSeq = 0;
  // One player with the language filter on is enough to keep filtered words out of the round.
  l.filtered = l.players.some(p => p.filter);
  // Start words come from the lobby's step range; a range with no words in it falls back to every word.
  const all = l.filtered ? CLEAN_STARTS : START_WORDS, inRange = all.filter(w => DIST.get(w) >= l.settings.minSteps && DIST.get(w) <= l.settings.maxSteps);
  l.startWord = K.pick(inRange.length ? inRange : all, l.recent, l.settings.trueRandom);
  for (const p of l.players) {
    if (p.waiting) { p.waiting = false; if (isGolf(l)) p.score = Math.max(0, ...l.players.filter(q => q !== p && !q.waiting).map(q => q.score)); }
    p.status = 'playing'; p.path = [l.startWord]; p.typing = ''; p.finishedAt = 0; p.roundPoints = null;
  }
  setTimer(l, COUNTDOWN_MS, () => {
    l.state = 'playing'; l.roundStart = Date.now();
    const m = l.settings.mode;
    if (m === 'shortest' || m === 'golf') setTimer(l, l.settings.timeLimit * 1000, () => endRound(l, true));
    else setTimer(l, null);
    broadcast(l);
  });
  broadcast(l);
}

function checkRoundEnd(l) {
  if (l.state !== 'playing') return;
  const ps = active(l);
  if (!ps.length || ps.every(p => p.status !== 'playing')) return endRound(l);
  if (l.settings.mode === 'fastest' && !isRanked(l.settings) && ps.some(p => p.status === 'finished')) return endRound(l);
  broadcast(l);
}

// timedOut: the round timer ran out, as opposed to the round ending because someone finished.
function endRound(l, timedOut) {
  if (l.state !== 'playing') return;
  setTimer(l, null);
  const ps = active(l);
  for (const p of ps) if (p.status === 'playing') p.status = timedOut ? 'timeout' : 'unfinished';
  const finished = ps.filter(p => p.status === 'finished');
  const len = p => p.path.length - 1;
  const optimal = DIST.get(l.startWord);
  for (const p of ps) p.roundPoints = 0;
  const m = l.settings.mode;
  if (isRanked(l.settings)) {
    // Players level with each other share a place and count as one player: with n places, 1st scores n, 2nd n-1, and so on.
    const key = m === 'fastest' ? p => p.finishedAt : len, places = [...new Set(finished.map(key))].sort((a, b) => a - b);
    const n = places.length + ps.length - finished.length;
    for (const p of finished) p.roundPoints = n - places.indexOf(key(p));
  } else if (m === 'fastest') {
    finished.sort((a, b) => a.finishedAt - b.finishedAt);
    if (finished[0]) finished[0].roundPoints = 1;
  } else if (m === 'shortest') {
    const best = Math.min(...finished.map(len));
    for (const p of finished) if (len(p) === best) p.roundPoints = 1;
  } else if (m === 'golf') {
    for (const p of ps) p.roundPoints = p.status === 'finished' ? len(p) : GIVE_UP_PENALTY + optimal;
  } else if (finished.length) {
    const first = finished.reduce((a, b) => (a.finishedAt <= b.finishedAt ? a : b));
    const others = finished.filter(p => p !== first);
    const beat = others.filter(p => len(p) < len(first));
    if (!others.length) first.roundPoints = 2;
    else if (beat.length) for (const p of beat) p.roundPoints = 1;
    else first.roundPoints = 1;
  }
  for (const p of ps) p.score += p.roundPoints;
  for (const p of ps) {
    const st = p.stats; st.played++;
    if (p.status !== 'finished') { st.over += 6; continue; }
    st.solved++; st.words += len(p); st.over += len(p) - optimal; st.pover += len(p) - optimal; st.time += p.finishMs;
    if (len(p) === optimal) st.perfect++;
    if (p.finishedAt === 1) st.firsts++;
    if (st.best == null || p.finishMs < st.best) st.best = p.finishMs;
  }
  l.shortest = l.filtered ? K.cleanPath(l.startWord) : shortestPath(l.startWord);
  l.state = 'roundEnd';
  l.gameOver = false; l.winners = [];
  if (ps.length) {
    if (m === 'golf') {
      if (l.round >= l.settings.rounds) { const b = Math.min(...ps.map(p => p.score)); l.gameOver = true; l.winners = ps.filter(p => p.score === b).map(p => p.id); }
    } else {
      const b = Math.max(...ps.map(p => p.score));
      if (b >= l.settings.target) { l.gameOver = true; l.winners = ps.filter(p => p.score === b).map(p => p.id); }
    }
  }
  if (l.gameOver) recordGame(l);
  setTimer(l, ROUND_END_MS, () => (l.gameOver ? endGame(l) : startRound(l)));
  broadcast(l);
}

function endGame(l) {
  setTimer(l, null);
  l.state = 'gameEnd';
  broadcast(l);
}

function toLobby(l) {
  setTimer(l, null);
  l.state = 'lobby'; l.round = 0; l.gameOver = false; l.walkover = false; l.winners = []; l.first = null; l.shortest = null; l.startWord = null;
  for (const p of l.players) { p.score = 0; p.ready = false; p.waiting = false; p.status = 'idle'; p.path = []; p.roundPoints = null; p.stats = newStats(); }
  broadcast(l);
}

// Everyone else has left mid-game: the last player wins and the game ends.
function walkover(l) {
  setTimer(l, null);
  const p = l.players[0];
  if (p.waiting) { p.waiting = false; p.status = 'idle'; p.path = l.startWord ? [l.startWord] : []; }
  if (p.roundPoints == null) p.roundPoints = 0;
  if (!l.startWord) l.startWord = START_WORDS[0];
  l.shortest = l.shortest || shortestPath(l.startWord);
  if (!p.path.length) p.path = [l.startWord];
  l.state = 'gameEnd'; l.gameOver = true; l.walkover = true; l.winners = [p.id];
  recordGame(l, true);
  broadcast(l);
}
function attach(ws, l, p) {
  ws.lobby = l; ws.player = p;
  send(ws, { t: 'session', code: l.code, token: p.token });
}
function removePlayer(l, p, why) {
  if (!l.players.includes(p)) return;
  clearTimeout(p.dropTimer);
  if (p.ws) { p.ws.lobby = p.ws.player = null; p.ws = null; }
  l.players = l.players.filter(q => q !== p);
  if (!l.players.length) { clearTimeout(l.timer); lobbies.delete(l.code); return; }
  if (l.hostId === p.id) l.hostId = (l.players.find(q => !q.offline) || l.players[0]).id;
  chat(l, { sys: true, text: `${p.name} ${why || 'left'}` });
  if (l.state !== 'lobby' && !l.gameOver && l.players.length === 1) return walkover(l);
  if (l.first && l.first.id === p.id && l.state === 'playing') return endRound(l);
  if (l.state === 'playing') checkRoundEnd(l); else broadcast(l);
}
// Socket dropped without an explicit leave: hold the seat so the player can resume.
function dropPlayer(ws) {
  const l = ws.lobby, p = ws.player;
  if (!l || !p) return;
  ws.lobby = ws.player = null;
  p.ws = null; p.offline = true;
  p.dropTimer = setTimeout(() => removePlayer(l, p), GRACE_MS);
  broadcast(l);
}

const handlers = {
  create(ws, m) {
    if (ws.lobby) return;
    const bad = m.name !== ws.uname && nameProblem(m.name);
    if (bad) return send(ws, { t: 'error', msg: bad });
    ws.bid = m.bid; ws.filter = m.filter === true;
    const l = { autoTarget: true, banned: new Set(), code: makeCode(), players: [], settings: { ...DEFAULT_SETTINGS }, recent: [], state: 'lobby', round: 0, chat: [], timer: null, endsAt: null, first: null, gameOver: false, winners: [], shortest: null, startWord: null };
    const p = newPlayer(ws, m.name, l);
    l.players.push(p); l.hostId = p.id;
    lobbies.set(l.code, l);
    attach(ws, l, p);
    broadcast(l);
  },
  join(ws, m) {
    if (ws.lobby) return;
    const l = lobbies.get(String(m.code || '').toUpperCase().trim());
    if (!l) return send(ws, { t: 'error', msg: 'Lobby not found' });
    ws.bid = m.bid; ws.filter = m.filter === true;
    if (l.banned.has(cleanBid(m.bid)) || (ws.uid && l.banned.has('u:' + ws.uid))) return send(ws, { t: 'error', msg: 'The host removed you from this lobby' });
    if (l.players.length >= l.settings.playerLimit) return send(ws, { t: 'error', msg: 'Lobby is full' });
    if (ws.uid && l.players.some(q => q.uid === ws.uid)) return send(ws, { t: 'error', msg: 'Your account is already in this lobby' });
    const bad = m.name !== ws.uname && nameProblem(m.name);
    if (bad) return send(ws, { t: 'error', msg: bad });
    const p = newPlayer(ws, m.name, l);
    if (l.state !== 'lobby') { p.waiting = true; p.status = 'waiting'; }
    l.players.push(p);
    attach(ws, l, p);
    send(ws, { t: 'chat', entries: l.chat });
    chat(l, { sys: true, text: `${p.name} joined` });
    broadcast(l);
  },
  resume(ws, m) {
    if (ws.lobby) return;
    const l = lobbies.get(String(m.code || '').toUpperCase().trim());
    const p = l && typeof m.token === 'string' && l.players.find(q => q.token === m.token);
    if (!p) return send(ws, { t: 'error', msg: 'Your lobby session has ended' });
    clearTimeout(p.dropTimer);
    if (p.ws) { const old = p.ws; old.lobby = old.player = null; old.close(); }
    p.ws = ws; p.offline = false;
    attach(ws, l, p);
    send(ws, { t: 'chat', entries: l.chat });
    broadcast(l);
  },
  sync(ws) { send(ws, view(ws.lobby, ws.player)); },
  chat(ws, m) {
    const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const now = Date.now();
    if (!text || now - (ws.lastChat || 0) < 300) return;
    ws.lastChat = now;
    chat(ws.lobby, { id: ws.player.id, name: ws.player.name, text });
  },
  leave(ws) { removePlayer(ws.lobby, ws.player); send(ws, { t: 'left' }); },
  // A player's own preferences that change the game for the lobby (language filter).
  prefs(ws, m) { const p = ws.player, f = m.filter === true; if (p.filter !== f) { p.filter = f; broadcast(ws.lobby); } },
  ready(ws) { const l = ws.lobby; if (l.state !== 'lobby') return; ws.player.ready = !ws.player.ready; broadcast(l); },
  settings(ws, m) {
    const l = ws.lobby;
    if (l.hostId !== ws.player.id || l.state !== 'lobby') return;
    const s = m.settings || {}, cur = l.settings;
    // Older saved settings still name the two modes that were renamed.
    if (s.mode === 'ranked') { s.mode = 'fastest'; s.scoring = 'ranked'; } else if (s.mode === 'fts') s.mode = 'competitive';
    const mode = MODES.includes(s.mode) ? s.mode : cur.mode, scoring = s.scoring === 'ranked' || s.scoring === 'wta' ? s.scoring : cur.scoring;
    const ranked = isRanked({ mode, scoring }), minSteps = clamp(s.minSteps, MIN_STEPS, MAX_STEPS, cur.minSteps);
    if (Number.isFinite(Number(s.target)) && s.target !== '' && s.target != null && Number(s.target) !== cur.target) l.autoTarget = false;
    l.settings = {
      playerLimit: Math.max(l.players.length, clamp(s.playerLimit, 1, 8, cur.playerLimit)),
      mode, scoring,
      minSteps, maxSteps: Math.max(minSteps, clamp(s.maxSteps, MIN_STEPS, MAX_STEPS, cur.maxSteps)),
      timeLimit: clamp(s.timeLimit, 5, 60, cur.timeLimit),
      bonusTime: clamp(s.bonusTime, 5, 60, cur.bonusTime),
      target: ranked ? clamp(s.target, 0, 200, cur.target) : clamp(s.target, 1, 100, Math.min(100, Math.max(1, cur.target))),
      rounds: clamp(s.rounds, 1, 100, cur.rounds),
      undo: !!s.undo,
      public: s.public === undefined ? cur.public : !!s.public,
      name: s.name === undefined ? cur.name : String(s.name).replace(/\s+/g, ' ').trim().slice(0, 24),
      trueRandom: s.trueRandom === undefined ? cur.trueRandom : !!s.trueRandom,
    };
    broadcast(l);
  },
  // Invite a friend who is on the site to this lobby. Nothing is stored; it only reaches them if they are online now.
  invite(ws, m) {
    const l = ws.lobby, p = ws.player, to = m.uid, now = Date.now();
    if (!p.uid || typeof to !== 'string' || to === p.uid) return;
    p.invited = p.invited || new Map();
    if (now - (p.invited.get(to) || 0) < 15000) return send(ws, { t: 'invited', uid: to, msg: 'Already invited. Try again in a few seconds.' });
    if (l.players.some(q => q.uid === to)) return send(ws, { t: 'invited', uid: to, msg: 'They are already in this lobby' });
    ACC.canInvite(p.uid, to).then(ok => {
      if (ok === 'off') return send(ws, { t: 'invited', uid: to, msg: 'They have turned off lobby invites' });
      const socks = ok && presence.get(to);
      if (!socks || ws.lobby !== l) return send(ws, { t: 'invited', uid: to, msg: 'They are not online right now' });
      p.invited.set(to, now);
      for (const s of socks) send(s, { t: 'invite', from: p.name, code: l.code, lobby: l.settings.name || '' });
      send(ws, { t: 'invited', uid: to, ok: true });
    }).catch(e => console.error(e));
  },
  kick(ws, m) {
    const l = ws.lobby;
    if (l.hostId !== ws.player.id) return;
    const p = l.players.find(q => q.id === m.id);
    if (!p || p === ws.player) return;
    if (p.bid) l.banned.add(p.bid);
    if (p.uid) l.banned.add('u:' + p.uid);
    send(p.ws, { t: 'error', msg: 'The host removed you from the lobby' });
    removePlayer(l, p, 'was removed by the host');
  },
  start(ws) { const l = ws.lobby; if (l.hostId === ws.player.id && l.state === 'lobby') startRound(l); },
  next(ws) {
    const l = ws.lobby;
    if (l.hostId !== ws.player.id) return;
    if (l.state === 'gameEnd') toLobby(l);
    else if (l.state === 'roundEnd') { if (l.gameOver) endGame(l); else startRound(l); }
  },
  // Play again: straight into a new game with the same settings, skipping the lobby.
  again(ws) { const l = ws.lobby; if (l.hostId === ws.player.id && l.state === 'gameEnd') { toLobby(l); startRound(l); } },
  word(ws, m) {
    const l = ws.lobby, p = ws.player;
    if (Number.isInteger(m.n)) p.seq = m.n;
    if (l.state !== 'playing' || p.status !== 'playing') return;
    const w = String(m.word || '').toUpperCase();
    const last = p.path[p.path.length - 1];
    if (!/^[A-Z]{4}$/.test(w)) return send(ws, { t: 'reject', msg: 'Enter a 4-letter word' });
    if (!oneLetterApart(w, last)) return send(ws, { t: 'reject', msg: 'Change exactly one letter' });
    if (!WORDS.has(w)) return send(ws, { t: 'reject', msg: 'Not in word list' });
    p.path.push(w); p.typing = '';
    if (w === TARGET) {
      p.stats.paths.push([...p.path]);
      p.status = 'finished'; p.finishedAt = ++l.finishSeq; p.finishMs = Date.now() - l.roundStart;
      if (l.settings.mode === 'competitive' && !l.first) {
        l.first = { id: p.id, name: p.name, len: p.path.length - 1 };
        setTimer(l, l.settings.bonusTime * 1000, () => endRound(l, true));
      }
    }
    checkRoundEnd(l);
  },
  undo(ws, m) {
    const l = ws.lobby, p = ws.player;
    if (Number.isInteger(m.n)) p.seq = m.n;
    if (l.state !== 'playing' || p.status !== 'playing' || !l.settings.undo || p.path.length < 2) return;
    p.path.pop(); p.typing = '';
    broadcast(l);
  },
  // Owner-only hint: answered only for the site owner's signed-in account.
  hint(ws) {
    const l = ws.lobby, p = ws.player;
    if (!p.uid || !ACC.isOwner(p.uid)) return;
    if (l.state !== 'playing' || p.status !== 'playing') return send(ws, { t: 'hint', ok: true });
    const last = p.path[p.path.length - 1];
    if (DIST.has(last)) send(ws, { t: 'hint', ok: true, from: last, path: l.filtered && K.clean(last) ? K.cleanPath(last) : shortestPath(last) });
  },
  // Letters a player has typed but not entered yet, shown only to spectators (players who are out of the round or waiting).
  typing(ws, m) {
    const l = ws.lobby, p = ws.player, s = String(m.s || '').toUpperCase();
    if (l.state !== 'playing' || p.status !== 'playing' || !/^[A-Z]{0,4}$/.test(s) || s === p.typing) return;
    p.typing = s;
    for (const q of l.players) if (q !== p && q.status !== 'playing') send(q.ws, { t: 'typing', id: p.id, s });
  },
  giveup(ws) {
    const l = ws.lobby, p = ws.player;
    if (l.state !== 'playing' || p.status !== 'playing') return;
    p.status = 'gaveup';
    checkRoundEnd(l);
  },
};

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const PUBLIC = path.join(__dirname, 'public');
// Each page gets its own title, description and crawlable text; the client replaces the text as soon as it starts.
const SITE = 'https://poople.party';
const NAV = '<p><a href="/">Home</a> · <a href="/play">Play with friends</a> · <a href="/daily">Daily Poople</a> · <a href="/dojo">Poople Dojo</a> · <a href="/unlimited">Unlimited</a> · <a href="/leaderboards">Leaderboards</a> · <a href="/solve">Poople solver</a> · <a href="/how-to-play">How to play</a> · <a href="/terms">Terms of use</a> · <a href="/privacy">Privacy policy</a></p>';
const PAGES = {
  '/': { title: 'Poople Party – Free multiplayer word ladder game', desc: 'Poople is a word ladder game: change one letter at a time to turn a four-letter word into POOP. Create a lobby, invite friends with a link and race them, or train solo in the Poople Dojo. Free, no sign-up.',
    body: '<h1>Poople Party</h1><p>Poople is a word ladder game. You are given a four-letter word and change one letter at a time, making a real word at every step, until you reach POOP. Poople Party lets you play Poople online against friends for free, with no account or download.</p><h2>Play Poople with friends</h2><p>Create a lobby, share the invite link or four-letter lobby code, and race up to 8 players. Choose fastest-finish or shortest-path scoring, set time limits and rounds, chat, and watch other boards once you finish.</p><h2>Poople Dojo</h2><p>Practice alone with lessons from novice to master, drills, openings and endgames, a puzzle solver that shows every shortest line to POOP, and a graph of all 2,749 valid words.</p>' },
  '/play': { title: 'Play Poople online with friends – Poople Party', desc: 'Create or join a Poople lobby and race up to 8 friends to turn a four-letter word into POOP, one letter at a time. Free multiplayer word ladder game with invite links, timers, rounds and chat.',
    body: '<h1>Play Poople online with friends</h1><p>Enter a display name, then create a lobby or join one with a four-letter lobby code. Everyone gets the same start word and races to reach POOP by changing one letter at a time. Hosts can pick the game mode, time limit, number of rounds and player limit.</p>' },
  '/daily': { title: 'Daily Poople – one word ladder to POOP every day', desc: 'A new Poople every day: everyone gets the same four-letter word and changes one letter at a time to reach POOP. Compare your word count with the shortest path, keep a streak and share your result.',
    body: '<h1>Daily Poople</h1><p>Every day there is one new start word, the same for everyone. Change one letter at a time, making a valid word at each step, until you reach POOP. When you finish you see how your word count compares with the shortest path, and you can share your result without spoiling the word. Your streak is saved in your browser. A new word arrives at midnight US Central time.</p>' },
  '/leaderboards': { title: 'Poople leaderboards – Dojo XP, Unlimited and Party score', desc: 'The top Poople Party players: Dojo XP from practice sets, words solved in Unlimited, and Party score from multiplayer games.',
    body: '<h1>Poople leaderboards</h1><p>Four boards rank signed-in players. Dojo ranks by XP earned from practice sets, out of 1000. Unlimited ranks by words solved with no hint or skip; solving every word earns a golden username. Party ranks by a score from 1 to 1000 built from win rate, rounds solved, shortest paths and speed in multiplayer games. Ranked is coming soon.</p>' },
  '/unlimited': { title: 'Poople Unlimited – every Poople word, no repeats', desc: 'Play Poople without limits: one word after another, each start word once with no repeats, until you have solved them all. Solve every word with no hint or skip to earn a golden username.',
    body: '<h1>Poople Unlimited</h1><p>Unlimited gives you one Poople after another. Change one letter at a time to turn each four-letter word into POOP. No word repeats until you have solved every one with no hint and no skip; solving them all turns your username golden and counts toward the Unlimited leaderboard.</p>' },
  '/dojo': { title: 'Poople Dojo – Poople practice, Poople solver and word graph', desc: 'Get better at Poople: lessons from novice to master, drills, openings and endgames, a solver that lists every shortest path from any word to POOP, and an interactive graph of every valid word.',
    body: '<h1>Poople Dojo</h1><p>Solo Poople training. Practice word sets graded by difficulty, study openings and endgame families, or build custom practice sets.</p><h2><a href="/solve">Poople solver</a></h2><p>Type any four-letter word to see how many steps it is from POOP and every shortest line to get there.</p><h2>Poople graph</h2><p>An interactive map of all valid Poople words and how they connect, coloured by endgame family.</p>' },
};
const STATIC = require('./pages')({ WORDS, DIST, shortestPath });
const INDEX = fs.readFileSync(path.join(__dirname, 'public/index.html'), 'utf8');
const page = p => { const m = { ...PAGES[p], url: SITE + (p === '/' ? '/' : p), body: PAGES[p].body + NAV }; return INDEX.replace(/\{\{(\w+)\}\}/g, (_, k) => m[k]); };
const HTML = Object.fromEntries(Object.keys(PAGES).map(p => [p, page(p)]));
// IndexNow ownership key (public by design): lets Bing and others accept URL submissions for this site.
const INDEXNOW_KEY = '48073a924e0460f2b8332c48920ff994';
const TEXT = {
  ['/' + INDEXNOW_KEY + '.txt']: INDEXNOW_KEY,
  '/robots.txt': 'User-agent: *\nAllow: /\nSitemap: ' + SITE + '/sitemap.xml\n',
  '/sitemap.xml': '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + [...Object.keys(PAGES), ...STATIC.urls].map(p => '<url><loc>' + SITE + p + '</loc></url>').join('') + '</urlset>\n',
};
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/healthz') { res.writeHead(200); return res.end('ok'); }
  // The onrender address stays usable but is kept out of search results.
  if (/\.onrender\.com$/.test(req.headers.host || '')) res.setHeader('X-Robots-Tag', 'noindex');
  const p = url.length > 1 ? url.replace(/\/+$/, '') : url;
  if (p === '/index.html' || ((HTML[p] || STATIC.route(p)) && p !== url)) { res.writeHead(301, { Location: (p === '/index.html' ? '/' : p) + req.url.slice(url.length) }); return res.end(); }
  if (HTML[p]) { res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }); return res.end(HTML[p]); }
  const sp = STATIC.route(p);
  if (sp && sp.redirect) { res.writeHead(301, { Location: sp.redirect }); return res.end(); }
  if (sp) { res.writeHead(sp.status, { 'Content-Type': MIME['.html'], 'Cache-Control': 'max-age=3600' }); return res.end(sp.html); }
  if (TEXT[p]) { res.writeHead(200, { 'Content-Type': p.endsWith('.xml') ? 'application/xml' : 'text/plain', 'Cache-Control': 'max-age=3600' }); return res.end(TEXT[p]); }
  if (ACC.http(req, res, url)) return;
  if (url === '/api/lobbies') { res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(publicLobbies())); }
  if (url === '/words.txt') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'max-age=3600' }); return res.end(WORD_LIST); }
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': path.extname(file) === '.woff2' ? 'max-age=31536000, immutable' : 'no-cache' });
    res.end(data);
  });
});

// Render's free plan puts an idle service to sleep, and the first request after that waits about a minute.
// Search engines read that as an unreachable robots.txt and stop crawling, so the server requests itself to stay awake.
if (process.env.RENDER_EXTERNAL_URL && typeof fetch === 'function') {
  const target = process.env.RENDER_EXTERNAL_URL + '/healthz';
  let pings = 0;
  const ping = () => fetch(target).then(r => { if (!pings++ || r.status !== 200) console.log('Keep-awake ping', target, r.status); }, e => console.log('Keep-awake ping failed', target, e.message));
  setTimeout(ping, 30000).unref();
  setInterval(ping, 10 * 60 * 1000).unref();
} else console.log('Keep-awake ping is off');

const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m && m.t === 'hello') {
      if (ws.lobby || ws.puid || ws.pending) return;
      ws.pending = true;
      (async () => {
        const uid = await ACC.uidOf(m.auth);
        if (!uid || !(await ACC.nameOf(uid)) || ws.readyState !== 1) return;
        ws.puid = uid;
        (presence.get(uid) || presence.set(uid, new Set()).get(uid)).add(ws);
      })().catch(e => console.error(e)).then(() => { ws.pending = false; });
      return;
    }
    const h = m && Object.prototype.hasOwnProperty.call(handlers, m.t) && handlers[m.t];
    if (!h) return;
    if (!ws.lobby && m.t !== 'create' && m.t !== 'join' && m.t !== 'resume') return;
    const run = () => { try { h(ws, m); } catch (e) { console.error(e); } };
    if ((m.t !== 'create' && m.t !== 'join') || !m.auth) return run();
    // Signed-in players: check the sign-in. The display name is theirs to choose and defaults to the account's username.
    if (ws.pending) return;
    ws.pending = true;
    (async () => {
      const uid = await ACC.uidOf(m.auth), name = uid && await ACC.nameOf(uid);
      if (name) { ws.uid = uid; ws.uname = name; if (typeof m.name !== 'string' || !m.name.trim()) m.name = name; }
    })().catch(e => console.error(e)).then(() => { ws.pending = false; if (ws.readyState === 1 && !ws.lobby) run(); });
  });
  ws.on('close', () => {
    const set = ws.puid && presence.get(ws.puid);
    if (set) { set.delete(ws); if (!set.size) presence.delete(ws.puid); }
    dropPlayer(ws);
  });
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 25000);

server.listen(PORT, () => console.log(`Poople Party listening on ${PORT} (${WORDS.size} words)`));
