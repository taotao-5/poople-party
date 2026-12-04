(() => {
  const TARGET = 'POOP';
  const app = document.getElementById('app');
  const kb = document.getElementById('kb');
  const ICON = {
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.1 14c.2-1 .7-1.7 1.4-2.5A6 6 0 1 0 7.5 11.5c.7.8 1.2 1.5 1.4 2.5"/></svg>',
    skip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
  };
  const MODES = {
    fastest: ['Fastest wins', 'First player to reach POOP wins the round and scores 1 point.'],
    ranked: ['Fastest ranked', 'Everyone races to POOP. With n players, 1st to finish scores n, 2nd scores n-1, and so on.'],
    shortest: ['Shortest wins', 'Fewest words to reach POOP within the time limit scores 1 point. Ties all score.'],
    golf: ['Golf', 'Your word count is added to your score each round. Lowest total wins.'],
    fts: ['Fastest → Shortest', 'First to POOP wins unless someone finishes with a shorter path in the bonus time.'],
  };

  let ws = null, S = null, offset = 0;
  let name = localStorage.getItem('poople-name') || '';
  let linkCode = (new URLSearchParams(location.search).get('code') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), copied = false, confirmLeave = false, leaveTimer = 0;
  const leaveBtn = () => `<button class="btn leave-btn ${confirmLeave ? 'danger' : ''}" id="leavegame">${confirmLeave ? 'Tap again to leave' : 'Leave game'}</button>`;
  const inviteLink = () => location.origin + '/?code=' + S.code;
  const setUrl = code => { try { history.replaceState(null, '', code ? '/?code=' + code : '/'); } catch {} };
  // Owner-only hint: unlocked per browser by opening /?key=<passcode>; the server checks the passcode.
  // No visible control: the ` key toggles it, and it follows the current word while on.
  let hintKey = localStorage.getItem('poople-key') || '', hint = null, hintOn = false, hintAsked = '';
  { const k = new URLSearchParams(location.search).get('key');
    if (k != null) { hintKey = k === 'off' ? '' : k; if (hintKey) localStorage.setItem('poople-key', hintKey); else localStorage.removeItem('poople-key'); try { history.replaceState(null, '', linkCode ? '/?code=' + linkCode : '/'); } catch {} } }
  let typed = '', error = '', msg = '', msgTimer = 0, shake = false, settingsOpen = false, lastKey = '';

  const chatEl = document.getElementById('chat'), chatLog = document.getElementById('chat-log');
  const chatInput = document.getElementById('chat-input'), chatUnread = document.getElementById('chat-unread');
  const chatPeek = document.getElementById('chat-peek');
  let unread = 0, peekTimer = 0;
  let session = null, reconnecting = false, retryTimer = 0, downSince = 0, syncTimer = 0;
  try { session = JSON.parse(sessionStorage.getItem('poople-session')); } catch {}
  const saveSession = v => { session = v; if (v) sessionStorage.setItem('poople-session', JSON.stringify(v)); else sessionStorage.removeItem('poople-session'); };
  // Words entered locally that the server has not confirmed yet, so typing never waits on the network.
  let opt = null, sentSeq = 0, WORDS = null;
  fetch('/words.txt').then(r => r.text()).then(t => { WORDS = new Set(t.split(/\s+/)); buildGraph(); }).catch(() => {});
  // Practice mode: solo and endless, runs entirely in the browser.
  let P = null, NEXT = null, DIST = null, STARTS = [];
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
  }
  const pathFrom = w => { const r = [w]; while (r[r.length - 1] !== TARGET) r.push(NEXT.get(r[r.length - 1])); return r; };
  function nextPractice() {
    const start = STARTS[Math.floor(Math.random() * STARTS.length)];
    P = { solved: P ? P.solved : 0, start, path: [start], done: false, hints: 0, byHint: [] };
    typed = ''; msg = '';
  }
  function practice() {
    const last = P.path[P.path.length - 1], n = P.path.length - 1, best = DIST.get(P.start);
    return `<div class="game"><div class="main">
      <div class="heading">${P.start} → POOP</div><div class="sub">Practice · ${P.solved} solved</div>
      <div class="actions three">
        <button class="btn" id="p-undo" ${!P.done && n ? '' : 'disabled'}>${ICON.undo} Undo</button>
        <button class="btn" id="p-hint" ${P.done ? 'disabled' : ''}>${ICON.bulb} Hint</button>
        <button class="btn" id="p-skip" ${P.done ? 'disabled' : ''}>${ICON.skip} Skip</button></div>
      <div class="board" id="board">${P.path.map(w => tiles(w)).join('')}${P.done ? '' : tiles(typed, { input: true, shake })}</div>
      <div class="msg">${esc(msg)}</div>
      ${hintOn && !P.done ? `<div class="hintpath">${DIST.get(last)} to go: ${pathFrom(last).slice(1).join(' → ')}</div>` : ''}
      ${P.done ? `<div class="done">Solved in ${n}${P.hints ? ` with ${P.hints} hint${P.hints === 1 ? '' : 's'}` : ''} · ${n === best ? 'that is the shortest path!' : `shortest is ${best}: ${pathFrom(P.start).join(' → ')}`}</div>
        <button class="btn primary" id="p-next" style="margin-top:14px">Next word (Enter)</button>` : ''}
      <button class="btn leave-btn" id="p-exit" style="margin-top:22px">Exit practice</button>
    </div></div>`;
  }
  function pmove(w) {
    P.path.push(w); typed = ''; msg = '';
    if (w === TARGET) { P.done = true; P.solved++; }
    render();
  }
  function pkey(k) {
    if (P.done) { if (k === 'Enter') { nextPractice(); render(); } return; }
    const last = P.path[P.path.length - 1];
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
        if (key !== lastKey) { typed = ''; msg = ''; lastKey = key; }
        if (m.state !== 'lobby') settingsOpen = false;
        mine.sp = mine.path;
        if (opt && m.state === 'playing' && mine.status === 'playing' && m.seq < sentSeq) { mine.path = opt; mine.count = opt.length - 1; }
        else { opt = null; sentSeq = Math.max(sentSeq, m.seq || 0); }
        S = m; render();
      } else if (m.t === 'session') { saveSession({ code: m.code, token: m.token }); linkCode = ''; setUrl(m.code); }
      else if (m.t === 'chat') { addChat(m.entries); }
      else if (m.t === 'hint') { hint = m.path ? m : null; render(); }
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
    for (let i = 0; i < 4; i++) {
      const c = word[i] || '';
      const cls = opts.input ? (i === word.length ? 'cursor' : '') : (c === TARGET[i] ? 'hit' : 'filled');
      h += `<div class="tile ${cls}">${c}</div>`;
    }
    return `<div class="wrow ${opts.shake ? 'shake' : ''}">${h}</div>`;
  }
  const board = (path, small) => `<div class="board ${small ? 'small' : ''}">${path.map(w => tiles(w)).join('')}</div>`;

  function sorted() {
    const act = S.players.filter(p => !p.waiting).sort((a, b) => (golf() ? a.score - b.score : b.score - a.score));
    return [act, S.players.filter(p => p.waiting)];
  }
  function statusText(p) {
    if (p.offline) return 'Disconnected';
    if (p.waiting) return 'Joins next round';
    if (p.status === 'gaveup') return '🏳️ Gave up';
    const mode = S.settings.mode;
    if (mode === 'shortest' && S.state !== 'roundEnd') return p.status === 'finished' ? 'Finished' : p.id === S.you ? `${p.count} word${p.count === 1 ? '' : 's'}` : '?';
    if (p.status === 'finished') return `Finished in ${p.count}`;
    return `${p.count} word${p.count === 1 ? '' : 's'}`;
  }
  function sidebar() {
    const [act, wait] = sorted();
    const row = p => `<div class="srow ${p.id === S.you ? 'me' : ''} ${p.waiting ? 'waiting' : ''}">
      <div class="score">${p.waiting ? '–' : p.score}</div>
      <div class="sinfo"><div class="sname">${esc(p.name)}${p.id === S.hostId ? ' <span class="tag">(host)</span>' : ''}${p.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
      <div class="sstat">${statusText(p)}</div></div></div>`;
    return `<div class="side"><h3>${golf() ? 'Scores (low wins)' : 'Scores'}</h3>${act.map(row).join('')}${wait.map(row).join('')}${leaveBtn()}</div>`;
  }
  function goalText() {
    const s = S.settings;
    return golf() ? `Round ${S.round} of ${s.rounds}` : `Round ${S.round} · first to ${s.target}`;
  }

  function home() {
    if (reconnecting) return '<div class="center"><div class="title">Reconnecting…</div><div class="subtitle">Getting you back into your lobby</div></div>';
    return `<div class="center">
      <div class="logo">${tiles(TARGET)}</div>
      <div class="title">Poople Party</div>
      <div class="subtitle">Change one letter at a time to reach POOP. Race your friends.</div>
      <div class="card">
        <label class="label" for="name">Username</label>
        <input class="input" id="name" maxlength="16" placeholder="Enter a username" value="${esc(name)}">
        ${linkCode ? `<div class="invite">You've been invited to lobby <b>${linkCode}</b></div><button class="btn primary" id="join">Join lobby ${linkCode}</button><input type="hidden" id="code" value="${linkCode}"><button class="btn" id="nolink">Create my own lobby instead</button>` : `<button class="btn primary" id="create">Create lobby</button>
        <div class="divider"></div>
        <label class="label" for="code">Join a lobby</label>
        <div class="row"><input class="input" id="code" maxlength="4" placeholder="Lobby code" autocapitalize="characters" style="text-transform:uppercase">
        <button class="btn" id="join">Join lobby</button></div>`}
        <div class="divider"></div>
        <button class="btn primary" id="practice">Practice solo</button>
        <div class="error">${esc(error)}</div>
      </div></div>`;
  }
  function summary() {
    const s = S.settings, m = s.mode;
    const parts = [MODES[m][0]];
    if (m === 'shortest' || m === 'golf') parts.push(`${s.timeLimit}s time limit`);
    if (m === 'fts') parts.push(`${s.bonusTime}s bonus time`);
    parts.push(m === 'golf' ? `best of ${s.rounds} rounds` : `first to ${s.target}`);
    parts.push(`up to ${s.playerLimit} player${s.playerLimit === 1 ? '' : 's'}`, s.undo ? 'undo on' : 'undo off');
    return parts.join(' · ');
  }
  function lobby() {
    const p = me();
    return `<div class="center">
      <div class="code-box"><div class="hint">Lobby code — share it to invite players</div>
      <div class="code" id="copy" title="Click to copy">${S.code}</div>
      <button class="btn" id="copylink">${copied ? 'Link copied!' : 'Copy invite link'}</button></div>
      <div class="plist">${S.players.map(q => `<div class="pitem"><div class="name">${esc(q.name)}${q.id === S.hostId ? ' <span class="tag">(host)</span>' : ''}${q.id === S.you ? ' <span class="tag">(you)</span>' : ''}</div>
        <span class="pill ${q.ready && !q.offline ? 'on' : ''}">${q.offline ? 'Disconnected' : q.ready ? 'Ready' : 'Not ready'}</span></div>`).join('')}</div>
      <div class="summary">${esc(summary())}</div>
      <div class="row" style="margin-top:22px">
        <button class="btn" id="ready">${p.ready ? 'Unready' : 'Ready'}</button>
        ${isHost() ? '<button class="btn primary" id="start">Start game</button>' : ''}
        <button class="btn" id="leave">Leave</button>
      </div>
      ${isHost() ? `<button class="btn primary settings-btn" id="menu">${ICON.gear} Lobby settings</button>` : '<div class="hint" style="margin-top:14px">Waiting for the host to start the game</div>'}
      ${settingsOpen && isHost() ? settingsModal() : ''}
    </div>`;
  }
  function settingsModal() {
    const s = S.settings, m = s.mode;
    const num = (id, label, v, lo, hi) => `<label class="field">${label}<input class="input" type="number" id="s-${id}" min="${lo}" max="${hi}" value="${v}"></label>`;
    return `<div class="overlay" id="ov"><div class="modal">
      <h2>Lobby settings</h2>
      ${num('playerLimit', 'Player limit', s.playerLimit, 1, 4)}
      <label class="field">Scoring system<select class="input" id="s-mode">${Object.keys(MODES).map(k => `<option value="${k}" ${k === m ? 'selected' : ''}>${MODES[k][0]}</option>`).join('')}</select></label>
      <div class="modedesc">${MODES[m][1]}</div>
      ${m === 'shortest' || m === 'golf' ? num('timeLimit', 'Time limit (seconds)', s.timeLimit, 5, 60) : ''}
      ${m === 'fts' ? num('bonusTime', 'Bonus time limit (seconds)', s.bonusTime, 5, 60) : ''}
      ${m === 'golf' ? num('rounds', 'Best of (rounds)', s.rounds, 1, 100) : num('target', 'First to (points)', s.target, m === 'ranked' ? 0 : 1, m === 'ranked' ? 200 : 100)}
      <label class="field">Undos allowed<input type="checkbox" id="s-undo" ${s.undo ? 'checked' : ''}></label>
      <button class="btn primary" id="closeSettings">Done</button>
    </div></div>`;
  }

  function game() {
    const p = me(), s = S.settings, t = secsLeft();
    let top = `<div class="heading">${S.startWord ? esc(S.startWord) + ' → POOP' : '&nbsp;'}</div><div class="sub">${esc(MODES[s.mode][0])} · ${goalText()}</div>`;
    if (S.first) top += `<div class="banner">${esc(S.first.name)} finished in ${S.first.len}!</div>`;
    if (t != null && S.state === 'playing') top += `<div class="timer ${t <= 5 ? 'low' : ''}" id="timer">${t}</div>`;
    let body;
    if (p.waiting) body = `<div class="done">Round in progress — you'll join the next round.</div>`;
    else {
      const playing = p.status === 'playing';
      body = `<div class="actions">
        ${s.undo ? `<button class="btn" id="undo" ${playing && p.path.length > 1 ? '' : 'disabled'}>${ICON.undo} Undo</button>` : ''}
        <button class="btn" id="giveup" ${playing ? '' : 'disabled'}>${ICON.flag} Give up</button></div>
        <div class="board" id="board">${p.path.map(w => tiles(w)).join('')}${playing && p.path[p.path.length - 1] !== TARGET ? tiles(typed, { input: true, shake }) : ''}</div>
        <div class="msg">${esc(msg)}</div>
        ${hintOn && playing && hint && hint.from === p.path[p.path.length - 1] ? `<div class="hintpath">${hint.path.length - 1} to go: ${hint.path.slice(1).map(esc).join(' → ')}</div>` : ''}
        ${playing ? '' : `<div class="done">${p.status === 'finished' ? `Finished in ${p.count}!` : '🏳️ You gave up.'} Waiting for the round to end…</div>`}`;
    }
    return `<div class="game">${sidebar()}<div class="main">${top}${body}</div></div>
      ${S.state === 'countdown' ? `<div class="count"><div class="sub">${goalText()}</div><div class="n" id="timer">${Math.max(1, t || 1)}</div></div>` : ''}`;
  }

  function roundEnd() {
    const [act] = sorted(), t = secsLeft();
    const winners = S.players.filter(p => S.winners.includes(p.id)).map(p => p.name);
    const title = S.walkover ? `Everyone else left — ${winners.map(esc).join(' & ')} wins the game!` : S.gameOver ? `${winners.map(esc).join(' & ')} win${winners.length === 1 ? 's' : ''} the game!` : `Round ${S.round} results`;
    const cards = act.map(p => {
      const len = p.status === 'finished' ? `${p.count} word${p.count === 1 ? '' : 's'}` : S.walkover && p.status !== 'gaveup' ? 'Round not finished' : '🏳️ Gave up';
      return `<div class="pboard ${S.gameOver && S.winners.includes(p.id) ? 'win' : ''}">
        <div class="pname">${esc(p.name)}</div><div class="pts">+${p.roundPoints}</div>
        ${board(p.path, true)}<div class="plen">${len} · total ${p.score}</div></div>`;
    }).join('');
    const foot = S.gameOver
      ? (isHost() ? '<button class="btn primary" id="next">Back to lobby</button>' : '<span class="hint">Waiting for the host to return to the lobby</span>')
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

  function render() {
    const focused = document.activeElement && document.activeElement.id;
    const keep = focused === 'name' || focused === 'code' ? { id: focused, v: document.activeElement.value } : null;
    const codeVal = (document.getElementById('code') || {}).value;
    chatEl.hidden = !S; if (!S) chatPeek.hidden = true;
    app.innerHTML = P ? practice() : (!S ? home() : S.state === 'lobby' ? lobby() : S.state === 'roundEnd' ? roundEnd() : game())
      + (S && reconnecting ? '<div class="net">Reconnecting…</div>' : '');
    if (P) {}
    else if (!S && !reconnecting) {
      if (codeVal) document.getElementById('code').value = codeVal;
      if (keep) { const el = document.getElementById(keep.id); el.value = keep.v; el.focus(); }
    } else if (focused && focused.startsWith('s-')) {
      const el = document.getElementById(focused); if (el) el.focus();
    }
    if (hintOn && S && S.state === 'playing') {
      const p = me(), last = p && p.status === 'playing' && p.path[p.path.length - 1];
      if (last && last !== TARGET && last !== hintAsked) { hintAsked = last; send({ t: 'hint', key: hintKey }); }
    } else hintAsked = '';
    const b = document.getElementById('board');
    if (b) b.lastElementChild.scrollIntoView({ block: 'nearest' });
  }

  function readSettings() {
    const g = id => document.getElementById('s-' + id);
    const s = { ...S.settings };
    for (const k of ['playerLimit', 'timeLimit', 'bonusTime', 'rounds', 'target']) if (g(k) && g(k).value !== '') s[k] = Number(g(k).value);
    s.mode = g('mode').value; s.undo = g('undo').checked;
    return s;
  }
  function enter(kind) {
    name = document.getElementById('name').value.trim();
    const code = document.getElementById('code').value.trim().toUpperCase();
    if (!name) { error = 'Enter a username first'; return render(); }
    if (kind === 'join' && code.length !== 4) { error = 'Enter a 4-letter lobby code'; return render(); }
    localStorage.setItem('poople-name', name);
    error = '';
    connect(kind === 'join' ? { t: 'join', name, code } : { t: 'create', name });
  }

  app.addEventListener('click', e => {
    const b = e.target.closest('button, #copy, #ov, #board');
    if (!b) return;
    if (b.id === 'ov') { if (e.target === b) { settingsOpen = false; render(); } return; }
    switch (b.id) {
      case 'create': return enter('create');
      case 'join': return enter('join');
      case 'practice': if (!STARTS.length) { error = 'Still loading the word list, try again'; return render(); } error = ''; nextPractice(); return render();
      case 'p-exit': P = null; typed = ''; msg = ''; return render();
      case 'p-next': case 'p-skip': nextPractice(); return render();
      case 'p-undo': if (!P.done && P.path.length > 1) { P.path.pop(); if (P.byHint[P.byHint.length - 1] === P.path.length) { P.byHint.pop(); P.hints--; } typed = ''; render(); } return;
      case 'p-hint': if (!P.done) { P.hints++; P.byHint.push(P.path.length); pmove(NEXT.get(P.path[P.path.length - 1])); } return;
      case 'copy': navigator.clipboard && navigator.clipboard.writeText(S.code); return;
      case 'copylink':
        if (navigator.share && window.innerWidth <= 700) { navigator.share({ title: 'Poople Party', url: inviteLink() }).catch(() => {}); return; }
        navigator.clipboard && navigator.clipboard.writeText(inviteLink());
        copied = true; render(); setTimeout(() => { copied = false; if (S && S.state === 'lobby') render(); }, 1500); return;
      case 'nolink': linkCode = ''; error = ''; setUrl(''); return render();
      case 'ready': return send({ t: 'ready' });
      case 'start': return send({ t: 'start' });
      case 'leavegame':
        if (!confirmLeave) { confirmLeave = true; clearTimeout(leaveTimer); leaveTimer = setTimeout(() => { confirmLeave = false; render(); }, 3000); return render(); }
        confirmLeave = false; clearTimeout(leaveTimer); // fall through
      case 'leave': setUrl(''); send({ t: 'leave' }); saveSession(null); S = null; error = ''; reconnecting = false; opt = null; clearTimeout(retryTimer); if (ws) ws.close(); else render(); return;
      case 'menu': settingsOpen = true; return render();
      case 'closeSettings': send({ t: 'settings', settings: readSettings() }); settingsOpen = false; return render();
      case 'undo': {
        const p = me(); typed = '';
        if (S.state !== 'playing' || p.status !== 'playing' || p.path.length < 2) return;
        opt = p.path.slice(0, -1); p.path = opt; p.count = opt.length - 1;
        send({ t: 'undo', n: ++sentSeq }); return render();
      }
      case 'giveup': return send({ t: 'giveup' });
      case 'next': return send({ t: 'next' });
      case 'board': kb.style.pointerEvents = 'auto'; kb.focus(); return;
    }
  });
  app.addEventListener('change', e => {
    if (e.target.id && e.target.id.startsWith('s-')) send({ t: 'settings', settings: readSettings() });
  });
  app.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (e.target.id === 'code') enter('join');
    else if (e.target.id === 'name') enter(document.getElementById('code').value.trim() ? 'join' : 'create');
  });

  function key(k) {
    if (k === '`') { if (hintKey) { hintOn = !hintOn; render(); } return; }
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
  if (session) { reconnecting = true; resume(); }
  render();
})();
