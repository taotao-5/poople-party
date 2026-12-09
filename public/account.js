// Accounts: Google sign-in, synced progress, profile and friends. Everything works signed out.
window.PA = (() => {
  const FB = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const SYNC = { dojo: 'poople-dojo', daily: 'poople-daily' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let cfg = null, fb = null, signedIn = false, me = null, ready = false, open = false, tab = 'profile', fr = null, note = '', err = '', busy = false, confirmDelete = false, keepVals = true, shown = '', lobby = null, sock = null, sockTimer = 0, invites = [];
  const listeners = [];
  let sent = {};
  const emit = () => { draw(); for (const f of listeners) f(); };

  const box = document.createElement('div'); box.id = 'acct';
  const modal = document.createElement('div'); modal.id = 'acct-modal'; modal.hidden = true;
  const toasts = document.createElement('div'); toasts.id = 'acct-toasts';
  document.addEventListener('DOMContentLoaded', () => { document.body.append(box, modal, toasts); draw(); });

  // A friend invite link (/?friend=CODE) is kept until the visitor is signed in.
  { const q = new URLSearchParams(location.search), c = q.get('friend');
    if (c != null) { if (/^[a-f0-9]{18}$/.test(c)) sessionStorage.setItem('poople-friend', c); q.delete('friend'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); } catch {} } }

  async function loadFirebase() {
    if (fb) return fb;
    if (cfg.firebase.test) {
      // Automated tests only: the server accepts "test:<id>" tokens.
      const key = 'poople-test-uid';
      return fb = { user: () => localStorage.getItem(key), token: async () => 'test:' + localStorage.getItem(key), signIn: async () => localStorage.setItem(key, prompt('test uid')), signOut: async () => localStorage.removeItem(key) };
    }
    const [{ initializeApp }, A] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js')]);
    const auth = A.getAuth(initializeApp(cfg.firebase));
    await auth.authStateReady();
    return fb = { user: () => auth.currentUser, token: () => auth.currentUser.getIdToken(), signIn: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()), signOut: () => A.signOut(auth) };
  }
  async function api(method, path, body) {
    const r = await fetch('/api/' + path, { method, headers: { Authorization: 'Bearer ' + await fb.token() }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong');
    return j;
  }

  // Progress sync: the copy saved last wins. Signing in on a device takes the account's copy if it has one.
  let pushTimer = 0;
  const local = () => Object.fromEntries(Object.keys(SYNC).map(k => [k, localStorage.getItem(SYNC[k]) || '']));
  async function push() {
    clearTimeout(pushTimer); pushTimer = 0;
    if (!signedIn) return;
    try { const r = await api('PUT', 'data', local()); localStorage.setItem('poople-sync', r.ts); } catch {}
  }
  function pull(d) {
    const mine = local(), synced = Number(localStorage.getItem('poople-sync')) || 0;
    if (!d || !d.ts) return push();
    // Also push when this browser holds progress the account lacks, or the account has no scores worked out yet.
    if (d.ts <= synced) { if (localStorage.getItem('poople-dirty') || Object.keys(SYNC).some(k => mine[k] && mine[k] !== (d[k] || '')) || (mine.dojo && !me.xp && !me.unl)) push(); return; }
    localStorage.setItem('poople-sync', d.ts);
    let changed = false;
    for (const k of Object.keys(SYNC)) if (d[k] && d[k] !== mine[k]) { localStorage.setItem(SYNC[k], d[k]); changed = true; }
    if (changed) location.reload();
  }
  function changed() {
    if (!signedIn) return;
    localStorage.setItem('poople-dirty', '1');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { localStorage.removeItem('poople-dirty'); push(); }, 3000);
  }
  addEventListener('pagehide', () => { if (pushTimer) { localStorage.removeItem('poople-dirty'); push(); } });

  // One socket per signed-in page: it tells friends you are online and receives their lobby invites.
  async function presence() {
    clearTimeout(sockTimer);
    if (!signedIn || !me || !me.name) { if (sock) { const o = sock; sock = null; o.close(); } return; }
    if (sock) return;
    const ws = sock = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    ws.onopen = async () => { try { ws.send(JSON.stringify({ t: 'hello', auth: await fb.token() })); } catch {} };
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t !== 'invite' || (lobby && lobby.code === m.code)) return;
      invites = invites.filter(i => i.code !== m.code).concat({ from: String(m.from), code: String(m.code).replace(/[^A-Z]/g, '').slice(0, 4), lobby: String(m.lobby || '') }).slice(-3);
      drawToasts();
    };
    ws.onclose = () => { if (sock === ws) { sock = null; sockTimer = setTimeout(presence, 5000); } };
  }
  function drawToasts() {
    toasts.innerHTML = invites.map(i => `<div class="atoast"><div><b>${esc(i.from)}</b> invited you to ${i.lobby ? `<b>${esc(i.lobby)}</b>` : 'their lobby'} (${i.code})</div><span class="arow"><a class="btn primary" href="/play?code=${i.code}">Join</a><button class="btn" data-a="dismiss" data-code="${i.code}">Dismiss</button></span></div>`).join('');
  }

  async function refresh() {
    signedIn = !!fb.user();
    if (signedIn) localStorage.setItem('poople-acct', '1'); else localStorage.removeItem('poople-acct');
    me = null;
    if (signedIn) {
      me = await api('GET', 'me');
      // The account's settings win over this browser's; an account with none yet takes the browser's.
      if (me.set) PS.load(me.set); else if (Object.keys(PS.all()).length) saveSet();
      pull(me.data);
      const inv = sessionStorage.getItem('poople-friend');
      if (inv && me.name) { sessionStorage.removeItem('poople-friend'); try { fr = await api('POST', 'friends', { invite: inv }); note = 'Friend added'; } catch (e) { err = e.message; } tab = 'friends'; open = true; }
      else if (!me.name || inv) open = true;
    }
    ready = true; emit(); presence();
  }
  async function start() {
    try { cfg = await (await fetch('/api/config')).json(); } catch { return; }
    if (!cfg.accounts) return;
    if (localStorage.getItem('poople-acct') || sessionStorage.getItem('poople-friend')) { try { await loadFirebase(); await refresh(); } catch { ready = true; draw(); } }
    else { ready = true; draw(); }
  }
  const act = async fn => { if (busy) return; busy = true; err = ''; note = ''; draw(); try { await fn(); } catch (e) { if (!/popup-closed|cancelled-popup/.test(e.code || '')) err = e.message || 'Something went wrong'; } busy = false; draw(); };

  const stat = (v, l) => `<div class="astat"><b>${v}</b><span>${l}</span></div>`;
  // The game page supplies live Dojo XP and Unlimited progress (PA.scores); the account copy is used elsewhere.
  const mine = () => (window.PA && PA.scores && PA.scores()) || { xp: me.xp || 0, unl: me.unl || 0, gold: !!me.gold };
  const isGold = () => !!(me && (me.gold || mine().gold));
  const gname = () => (isGold() ? `<span class="gold" title="Solved every word in Unlimited">${esc(me.name)}</span>` : esc(me.name));
  const scores = () => { const m = mine(); return `<div class="astats">${stat(m.xp, 'Dojo XP / 1000')}${stat(m.unl, 'Unlimited words')}${stat(me.ps || '–', 'Party score')}</div>`; };
  const stats = s => `<div class="astats">${stat(s.games, 'games')}${stat(s.wins, 'wins')}${stat(`${s.solved} / ${s.rounds}`, 'rounds solved')}${stat(s.perfect, 'shortest paths')}${stat(s.firsts, 'first to finish')}</div>`;
  const SETTINGS = [
    ['random', 'True random', 'Off: Dojo random order and Unlimited skip words whose lines are like the last few. On: any word can follow any word. New lobbies you create start with the same choice.'],
    ['filter', 'Language filter', 'Strong swear words are never given as start words, in parties you are in, Unlimited and the Dojo, and show as ****.'],
    ['kb', 'On-screen keyboard', 'Show a built-in keyboard under the board instead of your device\'s keyboard.'],
    ['calm', 'Reduced animations', 'Turn off shakes, fades and other motion.'],
    ['cb', 'Colour-blind tiles', 'Letters already in place are blue instead of brown.'],
    ['hideStats', 'Hide my stats', 'Friends and other players cannot see your multiplayer stats.'],
    ['noInvites', 'Turn off lobby invites', 'Friends cannot send you lobby invites.'],
    ['keepLobby', 'Remember my lobby settings', 'Lobbies you create start with the settings you used last.'],
  ];
  let setTimer = 0;
  const saveSet = () => { clearTimeout(setTimer); setTimer = setTimeout(() => { if (signedIn) api('PUT', 'settings', PS.all()).catch(() => {}); }, 600); };
  // Favourite endgames: party games (kept on the account) plus Unlimited (kept with Dojo progress).
  function favs() {
    const all = {};
    for (const src of [me && me.fav, PA.fav && PA.fav()]) for (const [w, f] of Object.entries(src || {})) if (Array.isArray(f)) { const a = all[w] || (all[w] = [0, 0]); a[0] += f[0] || 0; a[1] += f[1] || 0; }
    const top = PICK.topFav(all, 5);
    return `<h3>Favourite endgames</h3>${top.length ? top.map((f, i) => `<div class="afav"><i>${i + 1}</i><b>${PICK.mask(f.word, PS.get('filter'))}</b><span>used ${f.used} time${f.used === 1 ? '' : 's'} · ${Math.round(100 * f.used / f.offered)}% of ${f.offered} chances</span></div>`).join('') : ''}
      <p class="ahint">${top.length ? 'Ranked by how often you pick an endgame when you have a choice, not by how often it comes up.' : 'Nothing yet. '}Counts solves in parties and Unlimited where more than one endgame was on a shortest line, or where you left the shortest line.</p>`;
  }
  const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.8H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.8-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.8h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.1z"/></svg>';
  addEventListener('poople-settings', () => draw());
  function draw() {
    if (!cfg || !cfg.accounts || !ready) { box.innerHTML = PS.button(); return; }
    box.innerHTML = PS.button() + (!signedIn ? '<button class="btn" data-a="signin">Sign in</button>'
      : `${me && me.name ? `<button class="btn ibtn" data-a="settings" title="Settings" aria-label="Settings">${GEAR}</button>` : ''}<button class="btn" data-a="open">${me && me.name ? gname() : 'Choose a username'}${me && me.requests ? `<span class="adot">${me.requests}</span>` : ''}</button>`);
    modal.hidden = !open || !signedIn || !me;
    if (modal.hidden) return;
    const msg = `<div class="error">${esc(err)}</div>${note ? `<div class="anote">${esc(note)}</div>` : ''}`;
    let body;
    if (!me.name) body = `<h2>Choose a username</h2><p class="ahint">This is the name other players see. 3 to 16 letters, numbers or underscores.</p>
      <input class="input" id="a-name" maxlength="16" value="${esc((localStorage.getItem('poople-name') || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16))}">
      <button class="btn primary" data-a="setname">Save</button>${msg}<button class="btn" data-a="signout">Sign out</button>`;
    else if (tab === 'friends') {
      const f = fr || { friends: [], requests: [] };
      const inv = x => lobby && x.online && !(x.lobby && x.lobby.code === lobby.code) ? `<button class="btn primary" data-a="invite" data-uid="${esc(x.uid)}">${sent[x.uid] || 'Invite'}</button>` : '';
      const lob = l => !l ? '<span class="ahint">Not in a lobby</span>' : l.private ? '<span class="ahint">In a private lobby</span>' : l.full ? `<span class="ahint">In lobby ${l.code} (full)</span>` : `<a class="btn primary" href="/play?code=${l.code}">Join ${l.code}</a>`;
      body = `<h2>Friends</h2>
        <div class="arow"><input class="input" id="a-friend" maxlength="16" placeholder="Add by username"><button class="btn" data-a="addfriend">Add</button></div>
        <button class="btn" data-a="copyinvite">Copy my friend invite link</button>${msg}
        ${f.requests.length ? `<h3>Requests</h3>${f.requests.map(r => `<div class="afriend"><b>${esc(r.name)}</b><span class="arow"><button class="btn primary" data-a="accept" data-uid="${esc(r.uid)}">Accept</button><button class="btn" data-a="unfriend" data-uid="${esc(r.uid)}">Decline</button></span></div>`).join('')}` : ''}
        <h3>Your friends (${f.friends.length})</h3>
        ${!fr ? '<p class="ahint">Loading…</p>' : f.friends.length ? f.friends.map(x => `<div class="afriend"><div><b${x.gold ? ' class="gold"' : ''}>${esc(x.name)}</b> <span class="aon ${x.online ? 'on' : ''}">${x.online ? 'Online' : 'Offline'}</span>${x.stats ? `<div class="ahint">${x.stats.games} games · ${x.stats.wins} wins · ${x.stats.perfect} shortest paths</div>` : ''}</div><span class="arow">${inv(x) || (lobby ? '' : lob(x.lobby))}<button class="btn" data-a="unfriend" data-uid="${esc(x.uid)}" title="Remove friend">×</button></span></div>`).join('') : '<p class="ahint">No friends yet. Add one by username, or send them your invite link.</p>'}`;
    } else if (tab === 'settings') body = `<h2>Settings</h2>${SETTINGS.map(([k, t, d]) => `<label class="aset"><div><b>${t}</b><span>${d}</span></div><input type="checkbox" data-set="${k}" ${PS.get(k) ? 'checked' : ''}></label>`).join('')}
      <p class="ahint">Saved to your account and used on every device you sign in on.</p>`;
    else body = `<h2>${gname()}</h2>${scores()}${stats(me.stats)}${favs()}
      <a class="ahint" href="/leaderboards">See the leaderboards</a>
      <p class="ahint">Stats count multiplayer games with at least two players. Your Dojo progress and daily streak are saved to this account.</p>
      ${me.nameNext > Date.now() ? `<p class="ahint">You can change your username again on ${new Date(me.nameNext).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.</p>` : `<div class="arow"><input class="input" id="a-name" maxlength="16" value="${esc(me.name)}"><button class="btn" data-a="setname">Change username</button></div><p class="ahint">You can change your username once every 30 days.</p>`}${msg}
      <button class="btn" data-a="signout">Sign out</button>
      <button class="btn danger" data-a="delete">${confirmDelete ? 'Click again to delete everything' : 'Delete my account'}</button>
      <a class="ahint" href="/privacy">Privacy policy</a>`;
    const focus = document.activeElement && modal.contains(document.activeElement) && document.activeElement.id;
    const old = keepVals && shown === (me.name ? tab : 'name') ? [...modal.querySelectorAll('input')].map(i => [i.id, i.value]) : [];
    keepVals = true; shown = me.name ? tab : 'name';
    modal.innerHTML = `<div class="modal">${me.name && tab === 'settings' ? '<div class="atabs"><button data-a="close" title="Close">×</button></div>' : me.name ? `<div class="atabs"><button class="${tab === 'profile' ? 'on' : ''}" data-a="tab" data-tab="profile">Profile</button><button class="${tab === 'friends' ? 'on' : ''}" data-a="tab" data-tab="friends">Friends${me.requests ? ` <span class="adot">${me.requests}</span>` : ''}</button><button data-a="close" title="Close">×</button></div>` : ''}${body}</div>`;
    for (const [id, v] of old) { const el = document.getElementById(id); if (el) el.value = v; }
    if (focus) { const el = document.getElementById(focus); if (el) el.focus(); }
  }
  const loadFriends = () => act(async () => { fr = await api('GET', 'friends'); me.requests = fr.requests.length; });
  document.addEventListener('click', e => {
    if (e.target === modal && me && me.name) { open = false; return draw(); }
    const b = e.target.closest('[data-a]');
    if (!b || !(box.contains(b) || modal.contains(b) || toasts.contains(b))) return;
    const vals = { 'a-name': (document.getElementById('a-name') || {}).value || '', 'a-friend': (document.getElementById('a-friend') || {}).value || '' }, val = id => vals[id];
    switch (b.dataset.a) {
      case 'signin': return act(async () => { await loadFirebase(); await fb.signIn(); await refresh(); });
      case 'settings': tab = 'settings'; open = true; confirmDelete = false; err = note = ''; return draw();
      case 'open': if (tab === 'settings') tab = 'profile'; open = true; confirmDelete = false; err = note = ''; draw(); if (tab === 'friends') loadFriends(); return;
      case 'close': open = false; return draw();
      case 'dismiss': invites = invites.filter(i => i.code !== b.dataset.code); return drawToasts();
      case 'invite': if (lobby) { lobby.send({ t: 'invite', uid: b.dataset.uid }); sent[b.dataset.uid] = 'Inviting…'; draw(); } return;
      case 'tab': tab = b.dataset.tab; err = note = ''; confirmDelete = false; draw(); if (tab === 'friends') loadFriends(); return;
      case 'setname': return act(async () => { const first = !me.name; Object.assign(me, await api('POST', 'username', { username: val('a-name') })); note = first ? '' : 'Saved'; presence(); if (first) { open = false; if (sessionStorage.getItem('poople-friend')) await refresh(); } emit(); });
      case 'signout': return act(async () => { await push(); await fb.signOut(); open = false; await refresh(); });
      case 'delete':
        if (!confirmDelete) { confirmDelete = true; return draw(); }
        return act(async () => { await api('DELETE', 'me'); await fb.signOut().catch(() => {}); localStorage.removeItem('poople-sync'); open = false; confirmDelete = false; await refresh(); });
      case 'addfriend': return act(async () => { fr = await api('POST', 'friends', { username: val('a-friend') }); note = fr.friends.some(x => x.name.toLowerCase() === val('a-friend').trim().toLowerCase()) ? 'Friend added' : 'Request sent'; keepVals = false; });
      case 'accept': return act(async () => { fr = await api('POST', 'friends', { uid: b.dataset.uid }); me.requests = fr.requests.length; });
      case 'unfriend': return act(async () => { fr = await api('POST', 'friends', { uid: b.dataset.uid, remove: true }); me.requests = fr.requests.length; });
      case 'copyinvite': return act(async () => { if (!fr) fr = await api('GET', 'friends'); await navigator.clipboard.writeText(location.origin + '/?friend=' + fr.invite); note = 'Link copied. Anyone who opens it and signs in becomes your friend.'; });
    }
  });
  modal.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.set; if (k) { PS.put(k, e.target.checked); saveSet(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'a-name') modal.querySelector('[data-a=setname]').click(); if (e.key === 'Enter' && e.target.id === 'a-friend') modal.querySelector('[data-a=addfriend]').click(); });
  const started = start();

  return {
    name: () => (signedIn && me && me.name) || null,
    owner: () => !!(signedIn && me && me.owner),
    token: async () => { await started; try { return signedIn ? await fb.token() : null; } catch { return null; } },
    // The game page reports the lobby it is in so friends can be invited to it.
    setLobby: l => { const was = lobby && lobby.code; lobby = l; if ((l && l.code) !== was) { sent = {}; if (l) { invites = invites.filter(i => i.code !== l.code); drawToasts(); } else if (open) { open = false; draw(); } } },
    canInvite: () => !!(signedIn && me && me.name),
    openFriends: () => { if (!signedIn || !me) return; tab = 'friends'; open = true; err = note = ''; draw(); loadFriends(); },
    invited: m => { sent[m.uid] = m.ok ? 'Invited ✓' : 'Invite'; if (!m.ok) err = m.msg || 'Could not invite'; if (open) draw(); if (m.ok) setTimeout(() => { if (sent[m.uid] === 'Invited ✓') { delete sent[m.uid]; if (open) draw(); } }, 15000); },
    changed,
    onChange: f => listeners.push(f),
  };
})();
