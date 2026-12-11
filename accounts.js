// Accounts: Google sign-in is verified with Firebase, and everything is stored in Firestore
// through the server. Disabled unless FIREBASE_SERVICE_ACCOUNT and FIREBASE_WEB_CONFIG are set.
const crypto = require('crypto');
const { nameProblem } = require('./names');

const SCORE = require('./public/score');
// words, pover (words over the shortest path) and ms cover solved rounds only; they feed the Party score.
const STAT_KEYS = ['games', 'wins', 'rounds', 'solved', 'perfect', 'firsts', 'words', 'pover', 'ms'];
// Leaderboards: board name -> the account field it ranks by.
const BOARDS = { dojo: 'xp', unlimited: 'unl', party: 'ps' }, BOARD_SIZE = 100;
const MAX_FRIENDS = 50, MAX_DATA = 400000;
// Account settings: on/off switches chosen in the Settings tab. They follow the account to every device.
const SETTING_KEYS = ['random', 'filter', 'kb', 'calm', 'cb', 'gt', 'hideStats', 'noInvites', 'keepLobby'];
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const DAY = 864e5;

// Keeps account records in server memory so friends lists, lobby joins and invites don't re-read the database.
// The server is the only writer, so a record read or written once stays correct.
function cached(s, seen) {
  const mem = new Map(), copy = d => (d ? JSON.parse(JSON.stringify(d)) : null);
  let gen = 0;
  const put = (id, d) => { seen(id, d); mem.delete(id); mem.set(id, d); if (mem.size > 5000) mem.delete(mem.keys().next().value); };
  return {
    get: async (c, id) => {
      if (c !== 'users') return s.get(c, id);
      if (mem.has(id)) return copy(mem.get(id));
      const g = gen, d = await s.get(c, id);
      if (g === gen) put(id, d);
      return copy(d);
    },
    txn: async fn => {
      const w = [];
      const r = await s.txn(t => { w.length = 0; return fn({ get: t.get, set: (c, id, d) => { if (c === 'users') w.push([id, copy(d)]); t.set(c, id, d); }, del: (c, id) => { if (c === 'users') w.push([id, null]); t.del(c, id); } }); });
      gen++;
      for (const [id, d] of w) put(id, d);
      return r;
    },
  };
}

function memoryStore() {
  const cols = new Map();
  const col = c => cols.get(c) || cols.set(c, new Map()).get(c);
  const t = {
    get: async (c, id) => { const d = col(c).get(id); return d ? JSON.parse(JSON.stringify(d)) : null; },
    set: (c, id, d) => { col(c).set(id, JSON.parse(JSON.stringify(d))); },
    del: (c, id) => { col(c).delete(id); },
  };
  let chain = Promise.resolve();
  const top = async (c, field, n) => [...col(c)].filter(([, d]) => d[field] > 0).sort((a, b) => b[1][field] - a[1][field]).slice(0, n).map(([id, d]) => [id, JSON.parse(JSON.stringify(d))]);
  // Like Firestore, a transaction refuses a read after its first write.
  const strict = () => { let wrote = false; return { get: (c, id) => { if (wrote) throw new Error('Transaction read after a write'); return t.get(c, id); }, set: (c, id, d) => { wrote = true; t.set(c, id, d); }, del: (c, id) => { wrote = true; t.del(c, id); } }; };
  const count = async c => col(c).size;
  const prefix = async (c, field, q, n) => [...col(c)].filter(([, d]) => typeof d[field] === 'string' && d[field].startsWith(q)).slice(0, n).map(([id, d]) => [id, JSON.parse(JSON.stringify(d))]);
  return { get: t.get, top, count, prefix, txn: fn => (chain = chain.catch(() => {}).then(() => fn(strict()))) };
}
function firestoreStore(db) {
  const ref = (c, id) => db.collection(c).doc(id);
  const data = s => (s.exists ? s.data() : null);
  return {
    get: async (c, id) => data(await ref(c, id).get()),
    top: async (c, field, n) => (await db.collection(c).orderBy(field, 'desc').limit(n).get()).docs.map(d => [d.id, d.data()]),
    count: async c => (await db.collection(c).count().get()).data().count,
    prefix: async (c, field, q, n) => (await db.collection(c).where(field, '>=', q).where(field, '<', q + '\uf8ff').limit(n).get()).docs.map(d => [d.id, d.data()]),
    txn: fn => db.runTransaction(tx => fn({
      get: async (c, id) => data(await tx.get(ref(c, id))),
      set: (c, id, d) => { tx.set(ref(c, id), d); },
      del: (c, id) => { tx.delete(ref(c, id)); },
    })),
  };
}

module.exports = function ({ lobbyOf, online, DIST, starts, live, closeLobby, kick, dropUid, badChanged }) {
  // The site owner's account, recognised by the verified Google email on its sign-in.
  const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'poopleparty1@gmail.com').toLowerCase(), owners = new Set();
  // Extra accounts allowed into the admin panel. They do not get the owner's hint and cannot act on the owner's account.
  const ADMIN_EMAILS = new Set((process.env.ADMIN_EMAILS || 'ajhtwin@gmail.com').toLowerCase().split(',').map(s => s.trim()).filter(Boolean)), admins = new Set();
  let verify = null, store = null, deleteAuthUser = async () => {}, webConfig = null;
  if (process.env.FIREBASE_SERVICE_ACCOUNT && process.env.FIREBASE_WEB_CONFIG) {
    const admin = require('firebase-admin');
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    verify = async token => { const d = await admin.auth().verifyIdToken(token); const e = String(d.email).toLowerCase(); if (d.email_verified && e === OWNER_EMAIL) owners.add(d.uid); else if (d.email_verified && ADMIN_EMAILS.has(e)) admins.add(d.uid); return d.uid; };
    deleteAuthUser = uid => admin.auth().deleteUser(uid);
    store = firestoreStore(admin.firestore());
    webConfig = JSON.parse(process.env.FIREBASE_WEB_CONFIG);
  } else if (process.env.ACCOUNTS_TEST === '1') {
    // Automated tests only: tokens look like "test:<uid>".
    verify = async token => { const m = /^test:([a-z0-9]{1,20})$/.exec(token); if (!m) throw new Error('bad token'); if (m[1] === 'owner') owners.add(m[1]); if (m[1] === 'helper') admins.add(m[1]); return m[1]; };
    store = memoryStore();
    webConfig = { test: true };
  }
  const enabled = !!store;
  // Leaderboards live in server memory: read once at start (at most BOARD_SIZE accounts per board), then kept
  // current from every account record the server reads or writes, so viewing them costs no database reads.
  const PICK = require('./public/pick'), K = PICK(DIST);
  const XP = SCORE.xpTable(require('./public/dojo.json'), DIST), UNL_N = starts.length;
  const boards = Object.fromEntries(Object.keys(BOARDS).map(b => [b, new Map()])), golds = new Set();
  const seen = (uid, u) => {
    if (u && u.gold) golds.add(uid); else golds.delete(uid);
    for (const b of Object.keys(BOARDS)) { const v = u && u.name && !u.ban && !u.noBoard ? u[BOARDS[b]] : 0; if (v > 0) boards[b].set(uid, { name: u.name, v, gold: !!u.gold }); else boards[b].delete(uid); }
  };
  const raw = store;
  if (store) store = cached(store, seen);
  const loaded = !raw ? Promise.resolve() : Promise.all(Object.keys(BOARDS).map(async b => {
    for (const [uid, u] of await raw.top('users', BOARDS[b], BOARD_SIZE)) if (!boards[b].has(uid) && u.name && !u.ban && !u.noBoard && u[BOARDS[b]] > 0) boards[b].set(uid, { name: u.name, v: u[BOARDS[b]], gold: !!u.gold });
  })).catch(e => console.error('leaderboards', e.message));
  // Site-wide choices made in the admin panel: the announcement banner and the language filter list.
  const site = { banner: '', bad: null };
  const applyBad = () => { PICK.setBad(site.bad || PICK.DEFAULT_BAD); if (badChanged) badChanged(); };
  const siteLoaded = !raw ? Promise.resolve() : raw.get('admin', 'site').then(d => { if (d) { site.banner = d.banner || ''; site.bad = Array.isArray(d.bad) ? d.bad : null; if (site.bad) applyBad(); } }).catch(e => console.error('site settings', e.message));
  const leaderboards = () => Object.fromEntries(Object.keys(BOARDS).map(b => [b, [...boards[b].values()].sort((x, y) => y.v - x.v || (x.name < y.name ? -1 : 1)).slice(0, BOARD_SIZE)]));
  // Dojo XP and Unlimited progress are worked out here from the synced Dojo save, not taken from the browser as numbers.
  function dojoScores(json) {
    let d; try { d = JSON.parse(json); } catch { return null; }
    if (!d || typeof d !== 'object') return null;
    const u = SCORE.unlimited(d.unl, UNL_N);
    return { xp: SCORE.dojoXp(XP, d.st), unl: u.total, gold: u.cycles > 0 };
  }
  // A username can be changed once per CHANGE_MS; the old one stays reserved for its owner for HOLD_MS.
  const test = process.env.ACCOUNTS_TEST === '1';
  const CHANGE_MS = (test && Number(process.env.NAME_CHANGE_MS)) || 30 * DAY, HOLD_MS = (test && Number(process.env.NAME_HOLD_MS)) || 60 * DAY;

  const uidOf = async token => {
    if (!enabled || typeof token !== 'string' || !token || token.length > 4096) return null;
    try { return await verify(token); } catch { return null; }
  };
  const blank = () => ({ name: null, lower: null, created: Date.now(), stats: Object.fromEntries(STAT_KEYS.map(k => [k, 0])), friends: [], reqIn: [], invite: crypto.randomBytes(9).toString('hex') });
  const fail = (status, msg) => Object.assign(new Error(msg), { status });

  // Loads the account, creating it on first sign-in.
  async function account(uid) {
    return (await store.get('users', uid)) || store.txn(async t => {
      let u = await t.get('users', uid);
      if (!u) { u = blank(); t.set('users', uid, u); t.set('invites', u.invite, { uid }); }
      return u;
    });
  }
  // A banned account has no name here, so the game server treats it as signed out.
  const nameOf = async uid => { const u = uid && enabled ? await store.get('users', uid) : null; return u && !u.ban && u.name; };
  const pub = (uid, u) => ({ uid, name: u.name, stats: u.stats, created: u.created, xp: u.xp || 0, unl: u.unl || 0, ps: u.ps || 0, gold: !!u.gold });
  // What other players see: multiplayer stats are left out when the owner hides them.
  const seenBy = (uid, u) => (u.set && u.set.hideStats ? { ...pub(uid, u), stats: null } : pub(uid, u));

  async function setName(uid, raw) {
    const name = String(raw || '').trim();
    if (!NAME_RE.test(name)) throw fail(400, 'Use 3 to 16 letters, numbers or underscores');
    const bad = nameProblem(name);
    if (bad) throw fail(400, bad);
    const lower = name.toLowerCase(), now = Date.now();
    await account(uid);
    return store.txn(async t => {
      const u = await t.get('users', uid), owner = await t.get('names', lower);
      if (owner && owner.uid !== uid && !(owner.until && owner.until < now)) throw fail(409, 'That username is taken');
      if (u.lower && u.lower !== lower) {
        if (u.nameAt && now - u.nameAt < CHANGE_MS) throw fail(429, 'You can change your username again on ' + new Date(u.nameAt + CHANGE_MS).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Chicago' }));
        t.set('names', u.lower, { uid, until: now + HOLD_MS });
        u.nameAt = now;
        u.old = [...(u.old || []).filter(x => x !== lower && x !== u.lower), u.lower].slice(-5);
      }
      if (u.old) u.old = u.old.filter(x => x !== lower);
      t.set('names', lower, { uid });
      u.name = name; u.lower = lower; t.set('users', uid, u);
      return u;
    });
  }
  async function addStats(uid, delta) {
    if (!enabled) return;
    await store.txn(async t => {
      const u = await t.get('users', uid);
      if (!u) return;
      for (const k of STAT_KEYS) u.stats[k] = (u.stats[k] || 0) + (delta[k] || 0);
      // Favourite endgames from this game's solved rounds.
      if (delta.paths && delta.paths.length) { u.fav = u.fav || {}; for (const p of delta.paths) K.countFav(u.fav, p); }
      u.ps = SCORE.party(u.stats);
      t.set('users', uid, u);
    });
  }
  const link = async (a, b) => store.txn(async t => {
    const ua = await t.get('users', a), ub = await t.get('users', b);
    if (!ua || !ub) throw fail(404, 'Player not found');
    if (ua.friends.length >= MAX_FRIENDS || ub.friends.length >= MAX_FRIENDS) throw fail(400, 'Friends list is full');
    if (!ua.friends.includes(b)) ua.friends.push(b);
    if (!ub.friends.includes(a)) ub.friends.push(a);
    ua.reqIn = ua.reqIn.filter(x => x !== b); ub.reqIn = ub.reqIn.filter(x => x !== a);
    t.set('users', a, ua); t.set('users', b, ub);
  });
  async function friendAction(uid, body) {
    const me = await account(uid);
    if (body.invite) {
      const o = /^[a-f0-9]{18}$/.test(body.invite) && await store.get('invites', body.invite);
      if (!o) throw fail(404, 'That invite link is not valid');
      if (o.uid === uid) throw fail(400, 'That is your own invite link');
      return link(uid, o.uid);
    }
    let other = typeof body.uid === 'string' ? body.uid : null;
    if (body.username) { const o = await store.get('names', String(body.username).trim().toLowerCase()); other = o && !o.until && o.uid; }
    if (!other) throw fail(404, 'No player has that username');
    if (other === uid) throw fail(400, 'That is you');
    if (body.remove) return store.txn(async t => {
      const ua = await t.get('users', uid), ub = await t.get('users', other);
      ua.friends = ua.friends.filter(x => x !== other); ua.reqIn = ua.reqIn.filter(x => x !== other); t.set('users', uid, ua);
      if (ub) { ub.friends = ub.friends.filter(x => x !== uid); t.set('users', other, ub); }
    });
    if (me.friends.includes(other)) throw fail(400, 'You are already friends');
    if (me.reqIn.includes(other)) return link(uid, other); // accepting their request
    return store.txn(async t => {
      const ub = await t.get('users', other);
      if (!ub) throw fail(404, 'Player not found');
      if (ub.reqIn.length >= MAX_FRIENDS) throw fail(400, 'That player has too many requests');
      if (!ub.reqIn.includes(uid)) { ub.reqIn.push(uid); t.set('users', other, ub); }
    });
  }
  async function friends(uid) {
    const me = await account(uid);
    const load = ids => Promise.all(ids.map(async id => { const u = await store.get('users', id); return u && u.name ? { ...seenBy(id, u), lobby: lobbyOf(id), online: online(id) } : null; }));
    return { friends: (await load(me.friends)).filter(Boolean), requests: (await load(me.reqIn)).filter(Boolean).map(({ uid, name }) => ({ uid, name })), invite: me.invite };
  }
  async function remove(uid) {
    const me = await account(uid);
    for (const f of new Set([...me.friends, ...me.reqIn])) await friendAction(uid, { uid: f, remove: true }).catch(() => {});
    await store.txn(async t => {
      const u = await t.get('users', uid), held = [];
      for (const n of u.old || []) { const o = await t.get('names', n); if (o && o.uid === uid) held.push(n); }
      for (const n of held) t.del('names', n);
      if (u.lower) t.del('names', u.lower);
      t.del('invites', u.invite); t.del('userdata', uid); t.del('users', uid);
    });
    await deleteAuthUser(uid).catch(e => console.error('auth delete failed', e.message));
  }

  const readBody = req => new Promise((res, rej) => {
    let n = 0; const parts = [];
    req.on('data', d => { n += d.length; if (n > MAX_DATA + 2000) { rej(fail(413, 'Too much data')); req.destroy(); } else parts.push(d); });
    req.on('end', () => { try { res(parts.length ? JSON.parse(Buffer.concat(parts).toString()) : {}); } catch { rej(fail(400, 'Bad request')); } });
    req.on('error', rej);
  });
  const str = (v, max) => (typeof v === 'string' && v.length <= max ? v : null);

  // Returns true when the request was an account API call.
  function http(req, res, url) {
    if (!url.startsWith('/api/') || url === '/api/lobbies') return false;
    const out = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
    (async () => {
      if (url === '/api/config') { await siteLoaded; return out(200, { accounts: enabled, firebase: webConfig, banner: site.banner || undefined, bad: site.bad || undefined }); }
      if (!enabled) return out(404, { error: 'Accounts are not enabled' });
      const m = req.method;
      if (m === 'GET' && url === '/api/leaderboards') { await loaded; return out(200, leaderboards()); }
      if (m === 'GET' && url.startsWith('/api/profile/')) {
        const o = await store.get('names', decodeURIComponent(url.slice(13)).toLowerCase());
        const u = o && !o.until && await store.get('users', o.uid);
        return u ? out(200, seenBy(o.uid, u)) : out(404, { error: 'No player has that username' });
      }
      const uid = await uidOf((req.headers.authorization || '').replace(/^Bearer /, ''));
      if (!uid) return out(401, { error: 'Sign in again' });
      const body = m === 'GET' ? {} : await readBody(req);
      if (url === '/api/admin') {
        if (!owners.has(uid) && !admins.has(uid)) return out(403, { error: 'Not allowed' });
        return out(200, m === 'GET' ? await adminView() : await adminAction(uid, body));
      }
      const mine = await store.get('users', uid);
      if (mine && mine.ban) return url === '/api/me' && m === 'GET' ? out(200, { uid, banned: true }) : out(403, { error: 'This account is banned' });
      if (url === '/api/me' && m === 'GET') {
        const u = await account(uid), d = await store.get('userdata', uid);
        return out(200, { ...pub(uid, u), set: u.set || null, fav: u.fav || null, requests: u.reqIn.length, data: d || null, owner: owners.has(uid) || undefined, admin: owners.has(uid) || admins.has(uid) || undefined, nameNext: u.nameAt && u.nameAt + CHANGE_MS > Date.now() ? u.nameAt + CHANGE_MS : 0 });
      }
      if (url === '/api/me' && m === 'DELETE') { await remove(uid); return out(200, { ok: true }); }
      if (url === '/api/username' && m === 'POST') { const u = await setName(uid, body.username); return out(200, { ...pub(uid, u), nameNext: u.nameAt ? u.nameAt + CHANGE_MS : 0 }); }
      if (url === '/api/data' && m === 'PUT') {
        const dojo = str(body.dojo, MAX_DATA), daily = str(body.daily, 20000);
        if (dojo == null && daily == null) throw fail(400, 'Nothing to save');
        await account(uid);
        const ts = Date.now();
        const sc = dojo != null && dojoScores(dojo);
        await store.txn(async t => {
          // Firestore needs every read in a transaction to come before its first write.
          const d = (await t.get('userdata', uid)) || {}, u = sc && await t.get('users', uid);
          if ((d.epoch || 0) !== (Number(body.epoch) || 0)) throw fail(409, 'This progress was replaced; reload the page');
          if (dojo != null) d.dojo = dojo; if (daily != null) d.daily = daily; d.ts = ts; t.set('userdata', uid, d);
          // Gold is kept once earned.
          if (u && (u.xp !== sc.xp || u.unl !== sc.unl || (sc.gold && !u.gold))) { u.xp = sc.xp; u.unl = sc.unl; if (sc.gold) u.gold = true; t.set('users', uid, u); }
        });
        return out(200, { ts });
      }
      if (url === '/api/settings' && m === 'PUT') {
        const set = Object.fromEntries(SETTING_KEYS.filter(k => body[k] === true).map(k => [k, true]));
        await account(uid);
        await store.txn(async t => { const u = await t.get('users', uid); if (!u.gold) delete set.gt; u.set = set; t.set('users', uid, u); });
        return out(200, { set });
      }
      if (url === '/api/friends' && m === 'GET') return out(200, await friends(uid));
      if (url === '/api/friends' && m === 'POST') { await friendAction(uid, body); return out(200, await friends(uid)); }
      out(404, { error: 'Not found' });
    })().catch(e => { if (!e.status) console.error(e); if (!res.headersSent) out(e.status || 500, { error: e.status ? e.message : 'Something went wrong' }); });
    return true;
  }

  // Admin panel, for the site owner's account and the admin accounts.
  const adminUser = (uid, u) => ({ uid, name: u.name, was: u.name ? undefined : (u.old || []).slice(-1)[0], created: u.created, stats: u.stats, xp: u.xp || 0, unl: u.unl || 0, ps: u.ps || 0, gold: !!u.gold, ban: !!u.ban, noBoard: !!u.noBoard, online: online(uid), friends: u.friends.length });
  const adminView = async () => ({ live: live ? live() : null, accounts: await raw.count('users').catch(() => null), banner: site.banner, bad: site.bad || PICK.DEFAULT_BAD, defaultBad: PICK.DEFAULT_BAD });
  const saveSite = () => store.txn(async t => { t.set('admin', 'site', { banner: site.banner, bad: site.bad }); });
  async function adminAction(self, b) {
    const edit = async (uid, fn) => {
      if (typeof uid !== 'string' || !uid) throw fail(400, 'No account given');
      if (owners.has(uid) && !owners.has(self)) throw fail(403, "Not allowed on the owner's account");
      const r = await store.txn(async t => { const u = await t.get('users', uid); if (!u) throw fail(404, 'No such account'); const names = fn(u) || []; for (const n of names) t.del('names', n); t.set('users', uid, u); return u; });
      seen(uid, r);
      return { user: adminUser(uid, r) };
    };
    switch (b.a) {
      case 'find': {
        const q = String(b.q || '').trim().toLowerCase();
        if (!/^[a-z0-9_]{1,16}$/.test(q)) throw fail(400, 'Type the start of a username');
        return { found: (await raw.prefix('users', 'lower', q, 20)).map(([uid, u]) => adminUser(uid, u)) };
      }
      case 'ban': {
        if (b.uid === self) throw fail(400, 'You cannot ban your own account');
        const r = await edit(b.uid, u => { if (b.on) u.ban = true; else delete u.ban; });
        if (b.on && dropUid) dropUid(b.uid);
        return r;
      }
      case 'board': return edit(b.uid, u => { if (b.on) delete u.noBoard; else u.noBoard = true; });
      // The name is freed at once and the account must choose a new one before it can play signed in.
      case 'rename': {
        const r = await edit(b.uid, u => { const n = u.lower; if (n) u.old = [...(u.old || []).filter(x => x !== n), n].slice(-5); u.name = null; u.lower = null; delete u.nameAt; return n ? [n] : []; });
        if (dropUid) dropUid(b.uid);
        return r;
      }
      case 'reset': return edit(b.uid, u => { u.stats = Object.fromEntries(STAT_KEYS.map(k => [k, 0])); u.ps = 0; delete u.fav; });
      case 'banner': site.banner = String(b.text || '').trim().slice(0, 200); await saveSite(); return { banner: site.banner };
      case 'bad': {
        const words = b.words === null ? null : [...new Set((Array.isArray(b.words) ? b.words : []).map(w => String(w).toUpperCase()))];
        if (words) { const no = words.filter(w => !DIST.has(w) || w === 'POOP'); if (no.length) throw fail(400, 'Not in the word list: ' + no.slice(0, 8).join(', ')); if (words.length > 200) throw fail(400, 'Too many words'); }
        site.bad = words && words.sort(); applyBad(); await saveSite();
        return { bad: site.bad || PICK.DEFAULT_BAD, hidden: starts.filter(w => !K.clean(w)).length };
      }
      case 'close': if (!closeLobby || !closeLobby(String(b.code))) throw fail(404, 'That lobby is gone'); return { live: live() };
      case 'kick': if (!kick || !kick(String(b.code), String(b.id))) throw fail(404, 'That player is gone'); return { live: live() };
    }
    throw fail(400, 'Unknown action');
  }

  const areFriends = async (a, b) => { const u = enabled && typeof b === 'string' ? await store.get('users', a) : null; return !!u && u.friends.includes(b); };
  // true when a and b are friends, 'off' when b has turned lobby invites off.
  const canInvite = async (a, b) => { if (!(await areFriends(a, b))) return false; const u = await store.get('users', b); return u && u.set && u.set.noInvites ? 'off' : true; };
  return { enabled, uidOf, nameOf, addStats, areFriends, canInvite, isOwner: uid => owners.has(uid), isGold: uid => golds.has(uid), http };
};
