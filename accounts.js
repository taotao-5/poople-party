// Accounts: Google sign-in is verified with Firebase, and everything is stored in Firestore
// through the server. Disabled unless FIREBASE_SERVICE_ACCOUNT and FIREBASE_WEB_CONFIG are set.
const crypto = require('crypto');

const STAT_KEYS = ['games', 'wins', 'rounds', 'solved', 'perfect', 'firsts'];
const MAX_FRIENDS = 50, MAX_DATA = 400000;
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

function memoryStore() {
  const cols = new Map();
  const col = c => cols.get(c) || cols.set(c, new Map()).get(c);
  const t = {
    get: async (c, id) => { const d = col(c).get(id); return d ? JSON.parse(JSON.stringify(d)) : null; },
    set: (c, id, d) => { col(c).set(id, JSON.parse(JSON.stringify(d))); },
    del: (c, id) => { col(c).delete(id); },
  };
  let chain = Promise.resolve();
  return { get: t.get, txn: fn => (chain = chain.catch(() => {}).then(() => fn(t))) };
}
function firestoreStore(db) {
  const ref = (c, id) => db.collection(c).doc(id);
  const data = s => (s.exists ? s.data() : null);
  return {
    get: async (c, id) => data(await ref(c, id).get()),
    txn: fn => db.runTransaction(tx => fn({
      get: async (c, id) => data(await tx.get(ref(c, id))),
      set: (c, id, d) => { tx.set(ref(c, id), d); },
      del: (c, id) => { tx.delete(ref(c, id)); },
    })),
  };
}

module.exports = function ({ lobbyOf }) {
  let verify = null, store = null, deleteAuthUser = async () => {}, webConfig = null;
  if (process.env.FIREBASE_SERVICE_ACCOUNT && process.env.FIREBASE_WEB_CONFIG) {
    const admin = require('firebase-admin');
    admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
    verify = async token => (await admin.auth().verifyIdToken(token)).uid;
    deleteAuthUser = uid => admin.auth().deleteUser(uid);
    store = firestoreStore(admin.firestore());
    webConfig = JSON.parse(process.env.FIREBASE_WEB_CONFIG);
  } else if (process.env.ACCOUNTS_TEST === '1') {
    // Automated tests only: tokens look like "test:<uid>".
    verify = async token => { const m = /^test:([a-z0-9]{1,20})$/.exec(token); if (!m) throw new Error('bad token'); return m[1]; };
    store = memoryStore();
    webConfig = { test: true };
  }
  const enabled = !!store;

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
  const nameOf = async uid => { const u = uid && enabled ? await store.get('users', uid) : null; return u && u.name; };
  const pub = (uid, u) => ({ uid, name: u.name, stats: u.stats, created: u.created });

  async function setName(uid, raw) {
    const name = String(raw || '').trim();
    if (!NAME_RE.test(name)) throw fail(400, 'Use 3 to 16 letters, numbers or underscores');
    const lower = name.toLowerCase();
    await account(uid);
    return store.txn(async t => {
      const u = await t.get('users', uid), owner = await t.get('names', lower);
      if (owner && owner.uid !== uid) throw fail(409, 'That username is taken');
      if (u.lower && u.lower !== lower) t.del('names', u.lower);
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
    if (body.username) { const o = await store.get('names', String(body.username).trim().toLowerCase()); other = o && o.uid; }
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
    const load = ids => Promise.all(ids.map(async id => { const u = await store.get('users', id); return u && u.name ? { ...pub(id, u), lobby: lobbyOf(id) } : null; }));
    return { friends: (await load(me.friends)).filter(Boolean), requests: (await load(me.reqIn)).filter(Boolean).map(({ uid, name }) => ({ uid, name })), invite: me.invite };
  }
  async function remove(uid) {
    const me = await account(uid);
    for (const f of new Set([...me.friends, ...me.reqIn])) await friendAction(uid, { uid: f, remove: true }).catch(() => {});
    await store.txn(async t => {
      const u = await t.get('users', uid);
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
      if (url === '/api/config') return out(200, { accounts: enabled, firebase: webConfig });
      if (!enabled) return out(404, { error: 'Accounts are not enabled' });
      const m = req.method;
      if (m === 'GET' && url.startsWith('/api/profile/')) {
        const o = await store.get('names', decodeURIComponent(url.slice(13)).toLowerCase());
        const u = o && await store.get('users', o.uid);
        return u ? out(200, pub(o.uid, u)) : out(404, { error: 'No player has that username' });
      }
      const uid = await uidOf((req.headers.authorization || '').replace(/^Bearer /, ''));
      if (!uid) return out(401, { error: 'Sign in again' });
      const body = m === 'GET' ? {} : await readBody(req);
      if (url === '/api/me' && m === 'GET') {
        const u = await account(uid), d = await store.get('userdata', uid);
        return out(200, { ...pub(uid, u), requests: u.reqIn.length, data: d || null });
      }
      if (url === '/api/me' && m === 'DELETE') { await remove(uid); return out(200, { ok: true }); }
      if (url === '/api/username' && m === 'POST') return out(200, pub(uid, await setName(uid, body.username)));
      if (url === '/api/data' && m === 'PUT') {
        const dojo = str(body.dojo, MAX_DATA), daily = str(body.daily, 20000);
        if (dojo == null && daily == null) throw fail(400, 'Nothing to save');
        await account(uid);
        const ts = Date.now();
        await store.txn(async t => { const d = (await t.get('userdata', uid)) || {}; if (dojo != null) d.dojo = dojo; if (daily != null) d.daily = daily; d.ts = ts; t.set('userdata', uid, d); });
        return out(200, { ts });
      }
      if (url === '/api/friends' && m === 'GET') return out(200, await friends(uid));
      if (url === '/api/friends' && m === 'POST') { await friendAction(uid, body); return out(200, await friends(uid)); }
      out(404, { error: 'Not found' });
    })().catch(e => { if (!e.status) console.error(e); if (!res.headersSent) out(e.status || 500, { error: e.status ? e.message : 'Something went wrong' }); });
    return true;
  }

  return { enabled, uidOf, nameOf, addStats, http };
};
