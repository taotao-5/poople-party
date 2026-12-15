// Accounts: Google sign-in, synced progress, profile and friends. Everything works signed out.
window.PA = (() => {
  const FB = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const SYNC = { dojo: 'poople-dojo', daily: 'poople-daily' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let cfg = null, fb = null, signedIn = false, me = null, ready = false, open = false, tab = 'profile', fr = null, note = '', err = '', busy = false, confirmDelete = false, keepVals = true, shown = '', banned = false, adm = null, admFound = null, lobby = null, sock = null, sockTimer = 0, invites = [];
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

  // Progress sync: whenever the account's copy is fetched, this browser keeps the further-along of the two,
  // field by field (SCORE.mergeDojo / mergeDaily), and sends the result back if the account was behind.
  let pushTimer = 0;
  const MERGE = { dojo: (a, b) => SCORE.mergeDojo(a, b), daily: (a, b) => SCORE.mergeDaily(a, b) };
  const local = () => Object.fromEntries(Object.keys(SYNC).map(k => [k, localStorage.getItem(SYNC[k]) || '']));
  const norm = s => { try { return JSON.stringify(JSON.parse(s)); } catch { return ''; } };
  async function push() {
    clearTimeout(pushTimer); pushTimer = 0;
    if (!signedIn) return;
    try { const r = await api('PUT', 'data', { ...local(), epoch: epochs()[me.uid] || 0 }); localStorage.setItem('poople-sync', r.ts); } catch {}
  }
  // An account's progress can be replaced on the server (its epoch goes up). A browser that has not seen that epoch
  // takes the account's copy as it is, once, instead of merging; the server refuses saves from an older epoch.
  const epochs = () => { try { return JSON.parse(localStorage.getItem('poople-epoch')) || {}; } catch { return {}; } };
  function pull(d) {
    const mine = local(), seen = epochs();
    if (d && (d.epoch || 0) > (seen[me.uid] || 0)) {
      for (const k of Object.keys(SYNC)) { if (d[k]) localStorage.setItem(SYNC[k], d[k]); else localStorage.removeItem(SYNC[k]); }
      seen[me.uid] = d.epoch; localStorage.setItem('poople-epoch', JSON.stringify(seen)); localStorage.removeItem('poople-dirty');
      return location.reload();
    }
    if (!d || !d.ts) return push();
    localStorage.setItem('poople-sync', d.ts);
    let took = false, ahead = !!localStorage.getItem('poople-dirty') || (mine.dojo && !me.xp && !me.unl);
    for (const k of Object.keys(SYNC)) {
      const both = JSON.stringify(MERGE[k](mine[k], d[k] || ''));
      if (both !== '{}' && both !== norm(mine[k])) { localStorage.setItem(SYNC[k], both); took = true; }
      if (mine[k] && JSON.stringify(MERGE[k](d[k] || '', mine[k])) !== norm(d[k] || '{}')) ahead = true;
    }
    if (took) { if (ahead) localStorage.setItem('poople-dirty', '1'); return location.reload(); }
    if (ahead) { localStorage.removeItem('poople-dirty'); push(); }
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
      if (me.banned) { banned = true; await fb.signOut().catch(() => {}); signedIn = false; me = null; localStorage.removeItem('poople-acct'); ready = true; emit(); return presence(); }
      banned = false;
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
    cfg = await PS.config;
    if (!cfg || !cfg.accounts) return;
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
    ['gt', 'Golden tiles', 'Letters already in place are gold instead of brown, in games and on the home logo. Unlocked with the golden username.'],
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
  const SHIELD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>';
  // Admin panel: only the site owner's account gets the button, and the server checks the account on every call.
  const dur = s => (s >= 86400 ? Math.floor(s / 86400) + 'd ' : '') + Math.floor(s % 86400 / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm';
  const MODES = { fastest: 'Fastest', shortest: 'Shortest', golf: 'Golf', competitive: 'Competitive' };
  function adminBody(msg) {
    if (!adm) return `<h2>Admin</h2>${msg}<p class="ahint">Loading…</p>`;
    const L = adm.live || { up: 0, sockets: 0, online: 0, lobbies: [] };
    const tag = (t, bad) => `<span class="adtag ${bad ? 'bad' : ''}">${t}</span>`;
    const lob = l => `<div class="adcard"><div><b>${esc(l.code)}</b>${l.name ? ' ' + esc(l.name) : ''}${tag(l.public ? 'public' : 'private')}${tag(l.state === 'lobby' ? 'in lobby' : 'round ' + l.round)}<br><span class="sub">${esc(MODES[l.mode] || l.mode)}${l.scoring ? ' · ' + (l.scoring === 'ranked' ? 'Ranked' : 'Winner-take-all') : ''} · ${l.players.length} player${l.players.length === 1 ? '' : 's'}</span></div>
      ${l.players.map(p => `<div class="afriend"><span>${esc(p.name)}${p.user ? ` <span class="sub">(${esc(p.user)})</span>` : ''}${p.host ? tag('host') : ''}${p.offline ? tag('offline') : ''}</span><button class="btn" data-a="adm-kick" data-code="${esc(l.code)}" data-id="${esc(p.id)}">Kick</button></div>`).join('')}
      <div class="adbtns"><button class="btn danger" data-a="adm-close" data-code="${esc(l.code)}">Close lobby</button></div></div>`;
    const usr = u => `<div class="adcard"><div><b>${u.name ? esc(u.name) : '(no username' + (u.was ? ', was ' + esc(u.was) : '') + ')'}</b>${u.ban ? tag('banned', 1) : ''}${u.noBoard ? tag('off leaderboards') : ''}${u.online ? tag('online') : ''}<br>
      <span class="sub">Dojo ${u.xp} XP · Unlimited ${u.unl} · Party score ${u.ps || '–'} · ${u.stats.games} games, ${u.stats.wins} wins · ${u.friends} friends · joined ${new Date(u.created).toLocaleDateString()}</span></div>
      <div class="adbtns"><button class="btn ${u.ban ? '' : 'danger'}" data-a="adm-ban" data-uid="${esc(u.uid)}" data-on="${u.ban ? '' : 1}">${u.ban ? 'Unban' : 'Ban'}</button><button class="btn" data-a="adm-rename" data-uid="${esc(u.uid)}" ${u.name ? '' : 'disabled'}>Force new username</button><button class="btn" data-a="adm-board" data-uid="${esc(u.uid)}" data-on="${u.noBoard ? 1 : ''}">${u.noBoard ? 'Put back on leaderboards' : 'Remove from leaderboards'}</button><button class="btn" data-a="adm-reset" data-uid="${esc(u.uid)}">Reset party stats</button></div></div>`;
    return `<h2>Admin</h2>${msg}
      <div class="adsec"><h3>Live</h3><p class="ahint">Server up ${dur(L.up)} · ${L.sockets} open connection${L.sockets === 1 ? '' : 's'} · ${L.online} signed-in player${L.online === 1 ? '' : 's'} online · ${adm.accounts == null ? '?' : adm.accounts} accounts</p>
        ${L.lobbies.length ? L.lobbies.map(lob).join('') : '<p class="ahint">No open lobbies.</p>'}<div class="arow"><button class="btn" data-a="adm-refresh">Refresh</button></div></div>
      <div class="adsec"><h3>Accounts</h3><div class="arow"><input class="input" id="ad-q" aria-label="Start of a username" maxlength="16" placeholder="Start of a username"><button class="btn" data-a="adm-find">Search</button></div>
        ${admFound ? (admFound.length ? admFound.map(usr).join('') : '<p class="ahint">No account has a username starting with that.</p>') : ''}
        <p class="ahint">A banned account is signed out and cannot sign in; the person can still play as a guest. Forcing a new username frees the old one at once.</p></div>
      <div class="adsec"><h3>Announcement</h3><div class="arow"><input class="input" id="ad-banner" aria-label="Announcement" maxlength="200" placeholder="Banner shown to everyone" value="${esc(adm.banner || '')}"><button class="btn primary" data-a="adm-banner">Save</button><button class="btn" data-a="adm-banner" data-clear="1">Clear</button></div>
        <p class="ahint">Shown at the top of every page from each visitor's next page load. Hidden during party rounds.</p></div>
      <div class="adsec"><h3>Language filter list</h3><textarea class="input" id="ad-bad" spellcheck="false">${esc(adm.bad.join(' '))}</textarea>
        <div class="arow"><button class="btn primary" data-a="adm-bad">Save</button><button class="btn" data-a="adm-bad" data-default="1">Reset to default</button></div>
        <p class="ahint">Four-letter words from the word list, separated by spaces.${adm.hidden != null ? ` ${adm.hidden} start words are hidden with this list.` : ''} Applies to new rounds at once and to open pages on their next load.</p></div>`;
  }
  const admUser = r => { if (r.user && admFound) admFound = admFound.map(u => (u.uid === r.user.uid ? r.user : u)); };
  addEventListener('poople-settings', () => draw());
  addEventListener('keydown', e => { if (e.key === 'Escape' && open && me && me.name) { open = false; draw(); } });
  function draw() {
    if (!cfg || !cfg.accounts || !ready) { box.innerHTML = PS.button(); return; }
    box.innerHTML = PS.button() + (!signedIn ? (banned ? '<span class="abanned">This account is banned</span>' : '') + '<button class="btn" data-a="signin">Sign in</button>'
      : `${me && me.name ? `<button class="btn ibtn" data-a="settings" title="Settings" aria-label="Settings">${GEAR}</button>` : ''}${me && me.admin ? `<button class="btn ibtn" data-a="admin" title="Admin panel" aria-label="Admin panel">${SHIELD}</button>` : ''}<button class="btn" data-a="open">${me && me.name ? gname() : 'Choose a username'}${me && me.requests ? `<span class="adot">${me.requests}</span>` : ''}</button>`);
    modal.hidden = !open || !signedIn || !me;
    if (modal.hidden) return;
    const msg = `<div class="error">${esc(err)}</div>${note ? `<div class="anote">${esc(note)}</div>` : ''}`;
    let body;
    if (!me.name) body = `<h2>Choose a username</h2><p class="ahint">This is the name other players see. 3 to 16 letters, numbers or underscores.</p>
      <input class="input" id="a-name" aria-label="Username" maxlength="16" value="${esc((localStorage.getItem('poople-name') || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16))}">
      <button class="btn primary" data-a="setname">Save</button><p class="ahint">By saving a username you create an account and agree to the <a href="/terms">terms of use</a> and <a href="/privacy">privacy policy</a>. Accounts are for ages 13 and up.</p>${msg}<button class="btn" data-a="signout">Sign out</button>`;
    else if (tab === 'friends') {
      const f = fr || { friends: [], requests: [] };
      const inv = x => lobby && x.online && !(x.lobby && x.lobby.code === lobby.code) ? `<button class="btn primary" data-a="invite" data-uid="${esc(x.uid)}">${sent[x.uid] || 'Invite'}</button>` : '';
      const lob = l => !l ? '<span class="ahint">Not in a lobby</span>' : l.private ? '<span class="ahint">In a private lobby</span>' : l.full ? `<span class="ahint">In lobby ${l.code} (full)</span>` : `<a class="btn primary" href="/play?code=${l.code}">Join ${l.code}</a>`;
      body = `<h2>Friends</h2>
        <div class="arow"><input class="input" id="a-friend" aria-label="Add friend by username" maxlength="16" placeholder="Add by username"><button class="btn" data-a="addfriend">Add</button></div>
        <button class="btn" data-a="copyinvite">Copy my friend invite link</button>${msg}
        ${f.requests.length ? `<h3>Requests</h3>${f.requests.map(r => `<div class="afriend"><b>${esc(r.name)}</b><span class="arow"><button class="btn primary" data-a="accept" data-uid="${esc(r.uid)}">Accept</button><button class="btn" data-a="unfriend" data-uid="${esc(r.uid)}">Decline</button></span></div>`).join('')}` : ''}
        <h3>Your friends (${f.friends.length})</h3>
        ${!fr ? '<p class="ahint">Loading…</p>' : f.friends.length ? f.friends.map(x => `<div class="afriend"><div><b${x.gold ? ' class="gold"' : ''}>${esc(x.name)}</b> <span class="aon ${x.online ? 'on' : ''}">${x.online ? 'Online' : 'Offline'}</span>${x.stats ? `<div class="ahint">${x.stats.games} games · ${x.stats.wins} wins · ${x.stats.perfect} shortest paths</div>` : ''}</div><span class="arow">${inv(x) || (lobby ? '' : lob(x.lobby))}<button class="btn" data-a="unfriend" data-uid="${esc(x.uid)}" title="Remove friend" aria-label="Remove friend ${esc(x.name)}">×</button></span></div>`).join('') : '<p class="ahint">No friends yet. Add one by username, or send them your invite link.</p>'}`;
    } else if (tab === 'admin') body = adminBody(msg);
    else if (tab === 'settings') body = `<h2>Settings</h2>${SETTINGS.filter(([k]) => k !== 'gt' || isGold()).map(([k, t, d]) => `<label class="aset"><div><b>${t}</b><span>${d}</span></div><input type="checkbox" data-set="${k}" ${PS.get(k) ? 'checked' : ''}></label>`).join('')}
      <p class="ahint">Saved to your account and used on every device you sign in on.</p>`;
    else body = `<h2>${gname()}</h2>${scores()}${stats(me.stats)}${favs()}
      <a class="ahint" href="/leaderboards">See the leaderboards</a>
      <p class="ahint">Stats count multiplayer games with at least two players. Your Dojo progress and daily streak are saved to this account.</p>
      ${me.nameNext > Date.now() ? `<p class="ahint">You can change your username again on ${new Date(me.nameNext).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}.</p>` : `<div class="arow"><input class="input" id="a-name" aria-label="Username" maxlength="16" value="${esc(me.name)}"><button class="btn" data-a="setname">Change username</button></div><p class="ahint">You can change your username once every 30 days.</p>`}${msg}
      <button class="btn" data-a="signout">Sign out</button>
      <button class="btn danger" data-a="delete">${confirmDelete ? 'Click again to delete everything' : 'Delete my account'}</button>
      <span class="ahint"><a href="/terms">Terms of use</a> · <a href="/privacy">Privacy policy</a></span>`;
    const focus = document.activeElement && modal.contains(document.activeElement) && document.activeElement.id;
    const old = keepVals && shown === (me.name ? tab : 'name') ? [...modal.querySelectorAll('input, textarea')].map(i => [i.id, i.value]) : [];
    keepVals = true; shown = me.name ? tab : 'name';
    modal.innerHTML = `<div class="modal ${tab === 'admin' ? 'adminw' : ''}" role="dialog" aria-modal="true" aria-label="${tab === 'admin' ? 'Admin panel' : tab === 'settings' ? 'Settings' : 'Account'}">${me.name && (tab === 'settings' || tab === 'admin') ? '<div class="atabs"><button data-a="close" title="Close" aria-label="Close">×</button></div>' : me.name ? `<div class="atabs"><button class="${tab === 'profile' ? 'on' : ''}" data-a="tab" data-tab="profile">Profile</button><button class="${tab === 'friends' ? 'on' : ''}" data-a="tab" data-tab="friends">Friends${me.requests ? ` <span class="adot">${me.requests}</span>` : ''}</button><button data-a="close" title="Close" aria-label="Close">×</button></div>` : ''}${body}</div>`;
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
      case 'admin': tab = 'admin'; open = true; err = note = ''; draw(); return act(async () => { adm = await api('GET', 'admin'); });
      case 'adm-refresh': return act(async () => { adm = await api('GET', 'admin'); });
      case 'adm-find': { const q = document.getElementById('ad-q').value; return act(async () => { admFound = (await api('POST', 'admin', { a: 'find', q })).found; }); }
      case 'adm-ban': if (b.dataset.on && !confirm('Ban this account?')) return; return act(async () => { admUser(await api('POST', 'admin', { a: 'ban', uid: b.dataset.uid, on: !!b.dataset.on })); });
      case 'adm-rename': if (!confirm('Take this username away and make the account choose a new one?')) return; return act(async () => { admUser(await api('POST', 'admin', { a: 'rename', uid: b.dataset.uid })); });
      case 'adm-board': return act(async () => { admUser(await api('POST', 'admin', { a: 'board', uid: b.dataset.uid, on: !!b.dataset.on })); });
      case 'adm-reset': if (!confirm("Reset this account's party stats, Party score and favourite endgames to zero?")) return; return act(async () => { admUser(await api('POST', 'admin', { a: 'reset', uid: b.dataset.uid })); note = 'Stats reset'; });
      case 'adm-close': if (!confirm('Close this lobby for everyone in it?')) return; return act(async () => { adm.live = (await api('POST', 'admin', { a: 'close', code: b.dataset.code })).live; });
      case 'adm-kick': return act(async () => { adm.live = (await api('POST', 'admin', { a: 'kick', code: b.dataset.code, id: b.dataset.id })).live; });
      case 'adm-banner': { const text = b.dataset.clear ? '' : document.getElementById('ad-banner').value; return act(async () => { adm.banner = (await api('POST', 'admin', { a: 'banner', text })).banner; try { sessionStorage.removeItem('poople-banner-x'); } catch {} PS.banner(adm.banner); keepVals = false; note = adm.banner ? 'Banner saved' : 'Banner cleared'; }); }
      case 'adm-bad': { const words = b.dataset.default ? null : document.getElementById('ad-bad').value.toUpperCase().split(/[^A-Z]+/).filter(Boolean); return act(async () => { const r = await api('POST', 'admin', { a: 'bad', words }); adm.bad = r.bad; adm.hidden = r.hidden; if (window.PICK) { PICK.setBad(r.bad); dispatchEvent(new Event('poople-settings')); } keepVals = false; note = 'Filter list saved'; }); }
      case 'open': if (tab === 'settings' || tab === 'admin') tab = 'profile'; open = true; confirmDelete = false; err = note = ''; draw(); if (tab === 'friends') loadFriends(); return;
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
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'a-name') modal.querySelector('[data-a=setname]').click(); if (e.key === 'Enter' && e.target.id === 'a-friend') modal.querySelector('[data-a=addfriend]').click(); if (e.key === 'Enter' && e.target.id === 'ad-q') modal.querySelector('[data-a=adm-find]').click(); });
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
