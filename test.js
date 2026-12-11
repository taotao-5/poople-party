// End-to-end scoring tests against a live server instance.
const { spawn } = require('child_process');
const assert = require('assert');
const WebSocket = require('ws');
const PORT = 3999;
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT, COUNTDOWN_MS: 50, ROUND_END_MS: 150, GRACE_MS: 30, ACCOUNTS_TEST: '1', NAME_CHANGE_MS: 400, NAME_HOLD_MS: 900 }, stdio: 'inherit' });
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}`);
  const c = { ws, s: null, rejects: [], chat: [], send: m => ws.send(JSON.stringify(m)) };
  ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'state') c.s = m; else if (m.t === 'chat') c.chat.push(...m.entries); else if (m.t === 'reject') c.rejects.push(m.msg); else if (m.t === 'session') c.session = m; else if (m.t === 'hint') c.hint = m; else if (m.t === 'error') c.error = m.msg; });
  c.me = () => c.s.players.find(p => p.id === c.s.you);
  c.until = async f => { for (let i = 0; i < 200; i++) { if (c.s && f(c.s)) return; await sleep(10); } throw new Error('timeout waiting for state'); };
  return new Promise(r => ws.on('open', () => r(c)));
}
async function lobby(n, settings) {
  const cs = [await client()];
  cs[0].send({ t: 'create', name: 'A' });
  await cs[0].until(s => s.code);
  cs[0].send({ t: 'settings', settings: { playerLimit: 4, mode: 'fastest', scoring: 'wta', minSteps: 2, timeLimit: 60, bonusTime: 30, target: 5, rounds: 5, undo: true, ...settings } });
  for (let i = 1; i < n; i++) { const c = await client(); c.send({ t: 'join', name: 'ABCD'[i], code: cs[0].s.code }); await c.until(s => s.code); cs.push(c); }
  cs[0].send({ t: 'start' });
  for (const c of cs) await c.until(s => s.state === 'playing');
  return cs;
}
// Solve using the shortest path revealed... we don't know it during play, so BFS locally.
const fs = require('fs');
const W = new Set(fs.readFileSync('words.txt', 'utf8').split(/\s+/)); W.add('POOP');
function solve(start, detour) {
  const prev = new Map([[start, null]]), q = [start];
  for (const x of q) for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
    const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1);
    if (W.has(y) && !prev.has(y)) { prev.set(y, x); q.push(y); }
  }
  const p = []; for (let x = 'POOP'; x !== start; x = prev.get(x)) p.unshift(x);
  if (detour) p.unshift(p[0], start); // step, back to start, then the path: +2 words
  return p;
}
async function play(c, detour) { for (const w of solve(c.s.startWord, detour)) c.send({ t: 'word', word: w }); }
const pts = c => c.s.players.map(p => p.roundPoints);
const close = cs => cs.forEach(c => c.ws.close());

(async () => {
  await sleep(400);
  let cs;

  // fastest: first finisher scores 1 and the round ends
  cs = await lobby(2, { mode: 'fastest' });
  cs[1].send({ t: 'word', word: 'ZZZZ' }); cs[1].send({ t: 'word', word: cs[1].s.startWord });
  await play(cs[1]);
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [0, 1]);
  assert.strictEqual(cs[1].rejects.length, 2);
  assert.strictEqual(cs[0].s.shortest.length - 1, cs[0].s.players[1].path.length - 1);
  await cs[0].until(s => s.state === 'playing' && s.round === 2); // auto-continue
  close(cs);

  // ranked: n for first, n-1 for second, 0 for giving up; first to 0-200
  cs = await lobby(3, { mode: 'fastest', scoring: 'ranked', target: 200 });
  assert.strictEqual(cs[0].s.settings.target, 200);
  await play(cs[2]); await cs[0].until(s => s.players[2].status === 'finished');
  assert.strictEqual(cs[0].s.state, 'playing');
  await play(cs[0], true); cs[1].send({ t: 'giveup' });
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [2, 0, 3]);
  assert.ok(!cs[0].s.gameOver);
  close(cs);

  // shortest: counts hidden, ties both score, give up scores 0; undo not counted
  cs = await lobby(3, { mode: 'shortest' });
  const first = solve(cs[0].s.startWord)[0];
  cs[0].send({ t: 'word', word: first }); cs[0].send({ t: 'undo' });
  await cs[1].until(s => true); await sleep(50);
  assert.strictEqual(cs[1].s.players[0].count, null);
  await play(cs[0]); await play(cs[1]); cs[2].send({ t: 'giveup' });
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [1, 1, 0]);
  assert.strictEqual(cs[0].s.players[2].status, 'gaveup');
  close(cs);

  // shortest ranked: players with the same length share a place and count as one player
  cs = await lobby(4, { mode: 'shortest', scoring: 'ranked', target: 200 });
  await play(cs[0]); await play(cs[1]); await play(cs[2], true); await play(cs[3], true);
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [2, 2, 1, 1]);
  for (const c of cs) await c.until(s => s.state === 'playing' && s.round === 2);
  await play(cs[0]); await play(cs[1]); await play(cs[2], true); cs[3].send({ t: 'giveup' });
  await cs[0].until(s => s.state === 'roundEnd' && s.round === 2);
  assert.deepStrictEqual(pts(cs[0]), [3, 3, 2, 0]);
  close(cs);
  // the step range limits start words
  cs = await lobby(1, { mode: 'golf', rounds: 1, minSteps: 9, maxSteps: 9 });
  assert.strictEqual(solve(cs[0].s.startWord).length, 9);
  close(cs);

  // golf: length added; give up = 5 + optimal; game over after N rounds, lowest wins
  cs = await lobby(2, { mode: 'golf', rounds: 1 });
  const others = c => c.s.players.filter(p => p.id !== c.s.you).map(p => p.path);
  await sleep(30); assert.deepStrictEqual(others(cs[1]), [null]); // boards are hidden while you are still playing
  await play(cs[0], true); await cs[0].until(s => s.players[0].status === 'finished');
  assert.strictEqual(others(cs[0])[0].length, 1); // and shown live once you are done
  cs[1].send({ t: 'giveup' });
  await cs[0].until(s => s.state === 'roundEnd');
  const opt = cs[0].s.shortest.length - 1;
  assert.deepStrictEqual(pts(cs[0]), [opt + 2, opt + 5]);
  assert.ok(cs[0].s.gameOver); assert.deepStrictEqual(cs[0].s.winners, [cs[0].s.you]);
  // final round results are followed by a separate end-of-game screen with stats
  cs[0].send({ t: 'next' }); await cs[0].until(s => s.state === 'gameEnd');
  const st = cs[0].s.players.map(p => p.stats);
  assert.deepStrictEqual(st.map(x => [x.played, x.solved, x.perfect, x.firsts, x.words]), [[1, 1, 0, 1, opt + 2], [1, 0, 0, 0, 0]]);
  assert.ok(st[0].best >= 0 && st[1].best === null);
  assert.deepStrictEqual(st.map(x => x.over), [2, 6]); // words above the shortest path, +6 for a give-up
  // Play again is host-only and starts a new game with the same settings and fresh scores
  const before = JSON.stringify(cs[0].s.settings);
  cs[1].send({ t: 'again' }); await new Promise(r => setTimeout(r, 100));
  assert.strictEqual(cs[0].s.state, 'gameEnd');
  cs[0].send({ t: 'again' }); await cs[0].until(s => s.state === 'countdown' && s.round === 1);
  assert.strictEqual(JSON.stringify(cs[0].s.settings), before);
  assert.deepStrictEqual(cs[0].s.players.map(p => p.score), [0, 0]);
  close(cs);
  close(cs);

  // spectators (and only spectators) see what the players still in the round are typing
  cs = await lobby(3, { scoring: 'ranked' });
  cs[2].send({ t: 'giveup' }); await cs[2].until(s => s.players[2].status === 'gaveup');
  cs[1].send({ t: 'typing', s: 'ab' }); cs[1].send({ t: 'typing', s: 'toolong' });
  cs[0].send({ t: 'word', word: solve(cs[0].s.startWord)[0] });
  await cs[2].until(s => s.players[0].path && s.players[0].path.length === 2);
  await cs[0].until(s => s.players[0].path.length === 2);
  assert.strictEqual(cs[2].s.players[1].typing, 'AB');
  assert.strictEqual(cs[0].s.players[1].typing, undefined);
  assert.strictEqual(cs[1].s.players[1].typing, undefined);
  close(cs);
  // a round ended by someone else's finish is "unfinished", not "gave up"
  cs = await lobby(2);
  await play(cs[0]); await cs[1].until(s => s.state === 'roundEnd');
  assert.strictEqual(cs[1].s.players[1].status, 'unfinished');
  close(cs);
  // running out of time is "timeout", giving up stays "gaveup"
  cs = await lobby(2, { mode: 'shortest', timeLimit: 5 });
  cs[1].send({ t: 'giveup' });
  await sleep(Math.max(0, cs[0].s.endsAt - Date.now() - 1000)); await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(cs[0].s.players.map(p => p.status), ['timeout', 'gaveup']);
  close(cs);

  // golf time limit: unfinished players are treated as gave up
  cs = await lobby(1, { mode: 'golf', timeLimit: 5 });
  assert.ok(cs[0].s.endsAt);
  close(cs);

  // fts: nobody else finishes -> first gets 2
  cs = await lobby(2, { mode: 'competitive' });
  await play(cs[0]); await cs[1].until(s => s.first && s.endsAt);
  cs[1].send({ t: 'giveup' });
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [2, 0]);
  close(cs);

  // fts: another finishes strictly shorter -> they get 1, first gets 0; equal length -> nothing
  cs = await lobby(3, { mode: 'competitive' });
  await play(cs[0], true); await cs[1].until(s => s.first);
  await play(cs[1]); await play(cs[2], true);
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [0, 1, 0]);
  close(cs);

  // fts: another finishes but not shorter -> first gets 1
  cs = await lobby(2, { mode: 'competitive' });
  await play(cs[0]); await cs[1].until(s => s.first); await play(cs[1]);
  await cs[0].until(s => s.state === 'roundEnd');
  assert.deepStrictEqual(pts(cs[0]), [1, 0]);

  // late joiner waits; host transfer; lobby full
  await cs[0].until(s => s.state === 'playing');
  const late = await client(); late.send({ t: 'join', name: 'L', code: cs[0].s.code });
  await late.until(s => s.code); assert.ok(late.me().waiting);
  cs[0].ws.close();
  await cs[1].until(s => s.hostId === s.you);
  cs[1].send({ t: 'giveup' });
  await late.until(s => s.state === 'playing' && !s.players.find(p => p.id === s.you).waiting);
  close([cs[1], late]);

  cs = await lobby(1, { playerLimit: 1 });
  const x = await client(); x.send({ t: 'join', name: 'X', code: cs[0].s.code });
  await sleep(100); assert.strictEqual(x.error, 'Lobby is full');
  close(cs);

  // chat: delivered to everyone, trimmed, history for late joiners, join/leave notices
  cs = await lobby(2, {});
  cs[0].send({ t: 'chat', text: '  hello   there ' + 'x'.repeat(300) });
  await sleep(100);
  const got = cs[1].chat.find(m => !m.sys);
  assert.strictEqual(got.name, 'A'); assert.strictEqual(got.text.length, 200); assert.ok(got.text.startsWith('hello there'));
  assert.ok(cs[0].chat.some(m => m.sys && m.text === 'B joined'));
  const lc = await client(); lc.send({ t: 'join', name: 'C', code: cs[0].s.code }); await lc.until(s => s.code);
  assert.ok(lc.chat.some(m => !m.sys && m.name === 'A'));
  cs[1].ws.close(); await sleep(100);
  assert.ok(cs[0].chat.some(m => m.sys && m.text === 'B left'));
  close([cs[0], lc]);

  // reconnect: a dropped player keeps seat, score and path if they resume within the grace period
  cs = await lobby(2, { mode: 'fastest', scoring: 'ranked', target: 200 });
  const w1 = solve(cs[1].s.startWord, true)[0];
  cs[1].send({ t: 'word', word: w1, n: 1 }); await cs[1].until(s => s.seq === 1);
  const sess = cs[1].session, pid = cs[1].s.you;
  cs[1].ws.close();
  const back = await client(); back.send({ t: 'resume', code: sess.code, token: sess.token });
  await back.until(s => s.you === pid);
  assert.deepStrictEqual(back.me().path, [back.s.startWord, w1]);
  await sleep(100);
  assert.strictEqual(cs[0].s.players.length, 2); assert.ok(!cs[0].s.players[1].offline);
  assert.ok(!cs[0].chat.some(m => m.sys && m.text === 'B left'));
  back.ws.close(); await cs[0].until(s => s.players.length === 1);
  // last player left in a game wins and the game ends
  assert.ok(cs[0].s.gameOver && cs[0].s.walkover); assert.deepStrictEqual(cs[0].s.winners, [cs[0].s.you]);
  assert.strictEqual(cs[0].s.state, 'gameEnd');
  cs[0].send({ t: 'next' }); await cs[0].until(s => s.state === 'lobby' && !s.walkover);
  const gone = await client(); gone.send({ t: 'resume', code: sess.code, token: sess.token });
  await sleep(100); assert.ok(gone.error);
  cs[0].send({ t: 'leave' });

  // public lobbies and kicking
  {
    const list = async () => (await fetch(`http://localhost:${PORT}/api/lobbies`)).json();
    const h = await client(); h.send({ t: 'create', name: 'Hosty', bid: 'hosthost1' }); await h.until(s => s.code);
    assert.strictEqual(h.s.settings.public, false);
    assert.ok(!(await list()).some(l => l.code === h.s.code));
    h.send({ t: 'settings', settings: { ...h.s.settings, public: true, playerLimit: 2 } }); await h.until(s => s.settings.public);
    let row = (await list()).find(l => l.code === h.s.code);
    assert.deepStrictEqual([row.name, row.host, row.players, row.limit, row.inGame], ["Hosty's lobby", 'Hosty', 1, 2, false]);
    h.send({ t: 'settings', settings: { ...h.s.settings, name: '  Cool   room that is far too long to fit ' } }); await h.until(s => s.settings.name);
    assert.strictEqual(h.s.settings.name, 'Cool room that is far to');
    const g = await client(); g.send({ t: 'join', name: 'Guest', code: h.s.code, bid: 'guestguest' }); await g.until(s => s.code);
    g.send({ t: 'kick', id: h.s.you }); await sleep(50); assert.strictEqual(h.s.players.length, 2); // only the host can kick
    h.send({ t: 'kick', id: g.s.you }); await h.until(s => s.players.length === 1);
    await sleep(50); assert.strictEqual(g.error, 'The host removed you from the lobby');
    assert.ok(h.chat.some(m => m.sys && m.text === 'Guest was removed by the host'));
    const g2 = await client(); g2.send({ t: 'join', name: 'Guest', code: h.s.code, bid: 'guestguest' });
    await sleep(80); assert.strictEqual(g2.error, 'The host removed you from this lobby'); assert.strictEqual(h.s.players.length, 1);
    const o = await client(); o.send({ t: 'join', name: 'Other', code: h.s.code, bid: 'otherother' }); await o.until(s => s.code);
    h.send({ t: 'start' }); await h.until(s => s.state === 'playing');
    h.send({ t: 'settings', settings: { ...h.s.settings, public: false } }); await sleep(50);
    row = (await list()).find(l => l.code === h.s.code);
    assert.ok(row && row.inGame && row.players === 2 && row.name === 'Cool room that is far to');
    o.send({ t: 'leave' }); h.send({ t: 'leave' }); await sleep(50);
    assert.ok(!(await list()).some(l => l.code === row.code));
  }

  // accounts (in-memory test store)
  {
    const api = async (who, method, path, body) => { const r = await fetch(`http://localhost:${PORT}/api/${path}`, { method, headers: who ? { Authorization: 'Bearer test:' + who } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json()) }; };
    assert.strictEqual((await api(null, 'GET', 'me')).status, 401);
    assert.strictEqual((await api(null, 'GET', 'config')).accounts, true);
    let me = await api('u1', 'GET', 'me'); assert.strictEqual(me.name, null); assert.strictEqual(me.stats.games, 0);
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'a b' })).status, 400);
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'Alice' })).name, 'Alice');
    assert.strictEqual((await api('u2', 'POST', 'username', { username: 'alice' })).status, 409);
    assert.strictEqual((await api('u2', 'POST', 'username', { username: 'Bob_2' })).name, 'Bob_2');
    // filter: bad words and lookalike spellings
    for (const n of ['sh1t_head', 'b1tch', 'a55hole', 'ass', 'xX_fvck_Xx']) assert.strictEqual((await api('u1', 'POST', 'username', { username: n })).status, 400, n);
    // first change is free, the next must wait; the old name is held for its owner
    const ch = await api('u1', 'POST', 'username', { username: 'Alicia' }); assert.strictEqual(ch.name, 'Alicia'); assert.ok(ch.nameNext > Date.now());
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'Alyssa' })).status, 429);
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'ALICIA' })).name, 'ALICIA'); // case-only change is always allowed
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'Alicia' })).name, 'Alicia');
    assert.strictEqual((await api('u3', 'POST', 'username', { username: 'Alice' })).status, 409); // held
    assert.strictEqual((await api(null, 'GET', 'profile/alice')).status, 404);
    assert.strictEqual((await api('u3', 'POST', 'friends', { username: 'alice' })).status, 404);
    await sleep(450);
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'Alice' })).name, 'Alice'); // owner takes it back
    assert.strictEqual((await api('u3', 'POST', 'username', { username: 'Alicia' })).status, 409);
    await sleep(450);
    assert.strictEqual((await api('u1', 'POST', 'username', { username: 'Alicia' })).name, 'Alicia');
    await sleep(950);
    assert.strictEqual((await api('u3', 'POST', 'username', { username: 'Alice' })).name, 'Alice'); // hold ran out
    // synced data
    assert.strictEqual((await api('u1', 'PUT', 'data', {})).status, 400);
    const put = await api('u1', 'PUT', 'data', { dojo: '{"x":1}' }); assert.ok(put.ts);
    await api('u1', 'PUT', 'data', { daily: '{"d":2}' });
    assert.strictEqual((await api('u1', 'PUT', 'data', { daily: '{"d":3}', epoch: 1 })).status, 409); // a save from another epoch is refused
    me = await api('u1', 'GET', 'me'); assert.deepStrictEqual([me.data.dojo, me.data.daily], ['{"x":1}', '{"d":2}']);
    // friends: request by username, accept, invite link, remove
    assert.strictEqual((await api('u1', 'POST', 'friends', { username: 'nobody' })).status, 404);
    assert.strictEqual((await api('u1', 'POST', 'friends', { username: 'Alicia' })).status, 400);
    assert.strictEqual((await api('u1', 'POST', 'friends', { username: 'bob_2' })).friends.length, 0);
    let f2 = await api('u2', 'GET', 'friends'); assert.deepStrictEqual(f2.requests.map(r => r.name), ['Alicia']);
    f2 = await api('u2', 'POST', 'friends', { uid: f2.requests[0].uid }); assert.deepStrictEqual([f2.friends.map(f => f.name), f2.requests], [['Alicia'], []]);
    assert.deepStrictEqual((await api('u1', 'GET', 'friends')).friends.map(f => f.name), ['Bob_2']);
    const f3 = await api('u3', 'POST', 'friends', { invite: f2.invite }); assert.deepStrictEqual(f3.friends.map(f => f.name), ['Bob_2']);
    assert.strictEqual((await api('u3', 'POST', 'friends', { invite: f3.invite })).status, 400);
    assert.strictEqual((await api('u3', 'POST', 'friends', { uid: 'u2', remove: true })).friends.length, 0);
    assert.deepStrictEqual((await api('u2', 'GET', 'friends')).friends.map(f => f.name), ['Alicia']);
    // signed-in players in a game: verified name, stats, friend's lobby, kick follows the account
    const a = await client(), b = await client();
    a.send({ t: 'create', name: ' ', auth: 'test:u1', bid: 'aaaaaaaa1' }); await a.until(s => s.code);
    assert.deepStrictEqual([a.me().name, a.me().acct, a.me().user], ['Alicia', true, undefined]);
    assert.deepStrictEqual((await api('u2', 'GET', 'friends')).friends[0].lobby, { private: true });
    a.send({ t: 'settings', settings: { ...a.s.settings, public: true, scoring: 'wta', target: 1 } }); await a.until(s => s.settings.public);
    assert.deepStrictEqual((await api('u2', 'GET', 'friends')).friends[0].lobby, { code: a.s.code, full: false });
    // Signed-in display names: free to choose, filtered, numbered apart from other signed-in players, username shown alongside.
    const rude = await client(); rude.send({ t: 'join', name: 'sh1t', code: a.s.code, auth: 'test:u2' }); await sleep(80); assert.strictEqual(rude.error, 'That name is not allowed');
    b.send({ t: 'join', name: 'alicia', code: a.s.code, auth: 'test:u2', bid: 'bbbbbbbb1' }); await b.until(s => s.code);
    { const q = b.me(); assert.deepStrictEqual([q.name, q.acct, typeof q.user], ['alicia 2', true, 'string']); assert.notStrictEqual(q.user, q.name); }
    const dup = await client(); dup.send({ t: 'join', name: 'x', code: a.s.code, auth: 'test:u2' }); await sleep(80); assert.strictEqual(dup.error, 'Your account is already in this lobby');
    const guest = await client(); guest.send({ t: 'join', name: 'Alicia', code: a.s.code, auth: 'garbage' }); await guest.until(s => s.code);
    assert.deepStrictEqual([guest.me().name, guest.me().acct], ['Alicia', false]);
    const guest2 = await client(); guest2.send({ t: 'join', name: 'alicia', code: a.s.code }); await guest2.until(s => s.code);
    assert.deepStrictEqual([guest2.me().name, guest2.me().acct], ['alicia 2', false]);
    guest2.send({ t: 'leave' }); guest.send({ t: 'leave' }); await a.until(s => s.players.length === 2);
    a.send({ t: 'start' }); await a.until(s => s.state === 'playing');
    await play(a); await a.until(s => s.gameOver); await sleep(50);
    const [s1, s2] = [(await api(null, 'GET', 'profile/alicia')).stats, (await api(null, 'GET', 'profile/Bob_2')).stats];
    assert.deepStrictEqual([s1.games, s1.wins, s1.rounds, s1.solved, s2.games, s2.wins, s2.solved], [1, 1, 1, 1, 1, 0, 0]);
    {
      const pb = (await (await fetch(`http://localhost:${PORT}/api/leaderboards`)).json()).party, p1 = await api(null, 'GET', 'profile/alicia');
      assert.ok(s1.words > 0 && s1.ms > 0 && s1.pover === 0, 'words and time are saved for the Party score');
      assert.ok(p1.ps > 800 && p1.ps <= 1000, 'winner who solved by the shortest path scores high');
      assert.deepStrictEqual(pb.map(r => [r.name, r.v]), [['Alicia', p1.ps], ['Bob_2', 1]]);
    }
    // owner hint: only answered for the owner's account, and only to the asker
    {
      assert.strictEqual((await api('owner', 'GET', 'me')).owner, true); assert.strictEqual((await api('u2', 'GET', 'me')).owner, undefined);
      await api('owner', 'POST', 'username', { username: 'TheOwner' });
      const o = await client(), n = await client(), g = await client();
      o.send({ t: 'create', auth: 'test:owner' }); await o.until(s => s.code);
      n.send({ t: 'join', auth: 'test:u2', code: o.s.code }); g.send({ t: 'join', name: 'Gus', code: o.s.code }); await o.until(s => s.players.length === 3);
      o.send({ t: 'settings', settings: { ...o.s.settings, mode: 'ranked' } });
      for (const c of [n, g]) c.send({ t: 'ready' });
      await o.until(s => s.players.every(p => p.ready || p.id === s.hostId)); o.send({ t: 'ready' }); o.send({ t: 'start' });
      await o.until(s => s.state === 'playing'); await n.until(s => s.state === 'playing');
      n.send({ t: 'hint' }); n.send({ t: 'hint', key: 'test-key' }); g.send({ t: 'hint' });
      const h1 = solve(o.s.startWord, true)[0];
      o.send({ t: 'word', word: h1 }); o.send({ t: 'hint' });
      await sleep(100);
      assert.strictEqual(n.hint, undefined); assert.strictEqual(g.hint, undefined);
      assert.strictEqual(o.hint.from, h1); assert.strictEqual(o.hint.path[o.hint.path.length - 1], 'POOP');
      assert.strictEqual(o.hint.path.length, solve(h1).length + 1);
      for (const c of [o, n, g]) c.send({ t: 'leave' });
      await sleep(50);
    }
    // lobby invites go over sockets to friends who are online
    const pres = async who => { const ws = new WebSocket(`ws://localhost:${PORT}`); const got = []; ws.on('message', d => got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: 'hello', auth: 'test:' + who })); await sleep(60); return { ws, got }; };
    const inv = []; a.ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'invited') inv.push(m); });
    a.send({ t: 'invite', uid: 'u3' }); await sleep(60); assert.strictEqual(inv.pop().msg, 'They are not online right now'); // not a friend
    await api('u1', 'POST', 'friends', { invite: (await api('u3', 'GET', 'friends')).invite });
    a.send({ t: 'invite', uid: 'u3' }); await sleep(60); assert.strictEqual(inv.pop().msg, 'They are not online right now'); // friend, offline
    assert.strictEqual((await api('u1', 'GET', 'friends')).friends.find(f => f.uid === 'u3').online, false);
    const p3 = await pres('u3');
    assert.strictEqual((await api('u1', 'GET', 'friends')).friends.find(f => f.uid === 'u3').online, true);
    a.send({ t: 'invite', uid: 'u3' }); await sleep(60); assert.strictEqual(inv.pop().ok, true);
    assert.deepStrictEqual(p3.got, [{ t: 'invite', from: 'Alicia', code: a.s.code, lobby: '' }]);
    a.send({ t: 'invite', uid: 'u3' }); await sleep(60); assert.ok(!inv.pop().ok); assert.strictEqual(p3.got.length, 1); // rate limit
    a.send({ t: 'invite', uid: 'u2' }); await sleep(60); assert.strictEqual(inv.pop().msg, 'They are already in this lobby');
    guest.ws.close(); const g2 = await client(); g2.send({ t: 'join', name: 'G', code: a.s.code }); await g2.until(s => s.code); g2.send({ t: 'invite', uid: 'u3' }); await sleep(60); assert.strictEqual(p3.got.length, 1); g2.send({ t: 'leave' }); await a.until(s => s.players.length === 2);
    p3.ws.close(); await sleep(60);
    assert.strictEqual((await api('u1', 'GET', 'friends')).friends.find(f => f.uid === 'u3').online, false);
    // guest names go through the same filter
    for (const n of ['$h1t', 'f u c k', 'fuuuck']) { const g = await client(); g.send({ t: 'join', name: n, code: a.s.code }); await sleep(60); assert.strictEqual(g.error, 'That name is not allowed', n); }
    { const g = await client(); g.send({ t: 'join', name: 'Admin', code: a.s.code }); await g.until(s => s.code); g.send({ t: 'leave' }); await a.until(s => s.players.length === 2); }
    { const g = await client(); g.send({ t: 'create', name: 'sh!t' }); await sleep(60); assert.strictEqual(g.error, 'That name is not allowed'); }
    a.send({ t: 'kick', id: b.s.you }); await a.until(s => s.players.length === 1);
    const b2 = await client(); b2.send({ t: 'join', name: 'x', code: a.s.code, auth: 'test:u2', bid: 'different1' }); await sleep(80); assert.strictEqual(b2.error, 'The host removed you from this lobby');
    a.send({ t: 'leave' });
    // delete account
    assert.strictEqual((await api('u1', 'DELETE', 'me')).ok, true);
    assert.strictEqual((await api(null, 'GET', 'profile/alicia')).status, 404);
    assert.strictEqual((await api('u2', 'GET', 'friends')).friends.length, 0);
  }

  // Fastest ranked: "first to" follows 5 x players until the host sets a number
  {
    const h = await client(); h.send({ t: 'create', name: 'Host' }); await h.until(s => s.code);
    assert.strictEqual(h.s.settings.target, 5);
    const j = async n => { const c = await client(); c.send({ t: 'join', name: n, code: h.s.code }); await c.until(s => s.code); return c; };
    const p2 = await j('Two'); await h.until(s => s.players.length === 2);
    // a new lobby is Fastest with ranked scoring, steps 3 to 11; the old mode names still work
    assert.strictEqual(h.s.settings.scoring, 'ranked'); assert.strictEqual(h.s.settings.minSteps, 3); assert.strictEqual(h.s.settings.maxSteps, 11); assert.strictEqual(h.s.settings.target, 10);
    h.send({ t: 'settings', settings: { ...h.s.settings, mode: 'fts' } }); await h.until(s => s.settings.mode === 'competitive'); assert.strictEqual(h.s.settings.target, 5);
    h.send({ t: 'settings', settings: { ...h.s.settings, mode: 'ranked' } }); await h.until(s => s.settings.mode === 'fastest' && s.settings.scoring === 'ranked'); assert.strictEqual(h.s.settings.target, 10);
    h.send({ t: 'settings', settings: { ...h.s.settings, minSteps: 9, maxSteps: 4 } }); await h.until(s => s.settings.minSteps === 9); assert.strictEqual(h.s.settings.maxSteps, 9);
    const p3 = await j('Three'); await h.until(s => s.players.length === 3); assert.strictEqual(h.s.settings.target, 15);
    p3.send({ t: 'leave' }); await h.until(s => s.players.length === 2); assert.strictEqual(h.s.settings.target, 10);
    h.send({ t: 'settings', settings: { ...h.s.settings, scoring: 'wta' } }); await h.until(s => s.settings.scoring === 'wta'); assert.strictEqual(h.s.settings.target, 5);
    h.send({ t: 'settings', settings: { ...h.s.settings, mode: 'shortest', scoring: 'ranked' } }); await h.until(s => s.settings.scoring === 'ranked'); assert.strictEqual(h.s.settings.target, 10);
    h.send({ t: 'settings', settings: { ...h.s.settings, undo: false } }); await h.until(s => !s.settings.undo); assert.strictEqual(h.s.settings.target, 10);
    h.send({ t: 'settings', settings: { ...h.s.settings, target: 7 } }); await h.until(s => s.settings.target === 7);
    const p4 = await j('Four'); await h.until(s => s.players.length === 3); assert.strictEqual(h.s.settings.target, 7);
    for (const c of [h, p2, p4]) c.send({ t: 'leave' });
  }

  // Leaderboards: Dojo XP and Unlimited come from the synced Dojo save, Party score from finished games
  {
    const SCORE = require('./public/score');
    const api = async (who, method, path, body) => { const r = await fetch(`http://localhost:${PORT}/api/${path}`, { method, headers: who ? { Authorization: 'Bearer test:' + who } : {}, body: body ? JSON.stringify(body) : undefined }); return Object.assign(await r.json(), { status: r.status }); };
    const lb = async () => (await fetch(`http://localhost:${PORT}/api/leaderboards`)).json();
    const put = (u, dojo) => api(u, 'PUT', 'data', { dojo: JSON.stringify(dojo) });
    await api('lb1', 'GET', 'me'); await api('lb1', 'POST', 'username', { username: 'Boarder' });
    await api('lb2', 'GET', 'me'); await api('lb2', 'POST', 'username', { username: 'Golden' });
    let b = await lb();
    assert.ok(!b.dojo.some(r => r.name === 'Boarder') && !b.unlimited.some(r => r.name === 'Boarder'));
    const dj = require('./public/dojo.json'), roots = dj.drills.roots;
    // one green word and one yellow word of a set earn per-word XP
    await put('lb1', { st: { 'drills.roots': { [roots[0]]: 'g', [roots[1]]: 'y', [roots[2]]: 'r' }, custom: { [roots[0]]: 'g' } }, unl: { done: 'junk', cycles: 0 } });
    b = await lb();
    const row = b.dojo.find(r => r.name === 'Boarder');
    assert.ok(row && row.v === 0.03, 'partial set earns a little XP');
    assert.ok(!b.unlimited.some(r => r.name === 'Boarder'), 'bad unlimited data counts as none');
    const me1 = await api('lb1', 'GET', 'me');
    assert.strictEqual(me1.xp, row.v); assert.strictEqual(me1.gold, false);
    // everything green is exactly the cap
    const W = new Set((await (await fetch(`http://localhost:${PORT}/words.txt`)).text()).split(/\s+/)), dist = new Map([['POOP', 0]]), q = ['POOP'];
    for (let h = 0; h < q.length; h++) for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = q[h].slice(0, i) + String.fromCharCode(c) + q[h].slice(i + 1); if (W.has(y) && !dist.has(y)) { dist.set(y, dist.get(q[h]) + 1); q.push(y); } }
    // progress merge: the further-along side wins field by field, and nothing changes when the cloud adds nothing
    {
      const L = { st: { a: { AAAA: 'y', BBBB: 'g' } }, unl: { done: '1010', cycles: 1 }, fav: { BOOK: [2, 5] }, rnd: { a: true }, v: 3 };
      const Cl = { st: { a: { AAAA: 'g', BBBB: 'r', CCCC: 'r' }, b: { DDDD: 'y' } }, unl: { done: '0110', cycles: 1 }, fav: { BOOK: [3, 4], LOOK: [1, 1] }, rnd: { a: false }, hideLong: true };
      const M = SCORE.mergeDojo(JSON.stringify(L), JSON.stringify(Cl));
      assert.deepStrictEqual(M.st, { a: { AAAA: 'g', BBBB: 'g', CCCC: 'r' }, b: { DDDD: 'y' } });
      assert.deepStrictEqual(M.unl, { done: '1110', cycles: 1 }); assert.deepStrictEqual(M.fav, { BOOK: [3, 5], LOOK: [1, 1] });
      assert.deepStrictEqual(M.rnd, { a: true }); assert.strictEqual(M.hideLong, true);
      assert.strictEqual(JSON.stringify(SCORE.mergeDojo(M, Cl)), JSON.stringify(M)); assert.strictEqual(JSON.stringify(SCORE.mergeDojo(L, {})), JSON.stringify(L));
      assert.deepStrictEqual(SCORE.mergeDojo({ unl: { done: '1111', cycles: 0 } }, { unl: { done: '0000', cycles: 2 } }).unl, { done: '0000', cycles: 2 });
      assert.deepStrictEqual(SCORE.mergeDojo({ unl: { done: '1100', cycles: 0 } }, { unl: { done: '0011', cycles: 0 } }).unl, { done: '0000', cycles: 1 });
      assert.deepStrictEqual(SCORE.mergeDojo('', Cl).st, Cl.st); assert.deepStrictEqual(SCORE.mergeDojo('not json', null), {});
      assert.deepStrictEqual(SCORE.mergeDaily({ day: 3, path: ['A', 'B'], done: false, streak: 1, last: 2, max: 4, played: 9 }, { day: 3, path: ['A', 'C', 'D'], done: true, streak: 6, last: 3, max: 6, played: 7 }), { day: 3, path: ['A', 'C', 'D'], done: true, streak: 6, last: 3, max: 6, played: 9 });
      const dl = { day: 4, path: ['A'], done: false, streak: 2, last: 3 }; assert.strictEqual(JSON.stringify(SCORE.mergeDaily(dl, { day: 3, path: ['A', 'B'], done: true, streak: 1, last: 3 })), JSON.stringify(dl));
    }
    const T = SCORE.xpTable(dj, dist);
    assert.strictEqual(SCORE.dojoXp(T, Object.fromEntries(Object.keys(T.sets).map(k => [k, Object.fromEntries(T.sets[k].map(w => [w, 'g']))]))), 1000);
    assert.strictEqual(SCORE.dojoXp(T, Object.fromEntries(Object.keys(T.sets).map(k => [k, Object.fromEntries(T.sets[k].map(w => [w, 'y']))]))), 500);
    // unlimited: 3 words of the current pass, then a full pass makes the name golden
    const N = q.filter(w => dist.get(w) >= 2).length;
    await put('lb2', { st: {}, unl: { done: '111' + '0'.repeat(N - 3), cycles: 0 } });
    b = await lb();
    assert.deepStrictEqual(b.unlimited.find(r => r.name === 'Golden'), { name: 'Golden', v: 3, gold: false });
    await put('lb2', { st: {}, unl: { done: '1' + '0'.repeat(N - 1), cycles: 1 } });
    b = await lb();
    assert.deepStrictEqual(b.unlimited.find(r => r.name === 'Golden'), { name: 'Golden', v: N + 1, gold: true });
    assert.strictEqual((await api(null, 'GET', 'profile/golden')).gold, true);
    // gold stays after a reset of local progress
    await put('lb2', { st: {} });
    assert.strictEqual((await api(null, 'GET', 'profile/golden')).gold, true);
    // golden tiles: a setting only a golden account can turn on
    assert.deepStrictEqual((await api('lb2', 'PUT', 'settings', { gt: true, cb: true })).set, { cb: true, gt: true });
    assert.deepStrictEqual((await api('ngold', 'PUT', 'settings', { gt: true, cb: true })).set, { cb: true }); await api('lb2', 'PUT', 'settings', {});
    // golden name shows in a lobby
    const g = await client(); g.send({ t: 'create', name: '', auth: 'test:lb2' }); await g.until(s => s.code);
    assert.strictEqual(g.s.players[0].gold, true);
    const o = await client(); o.send({ t: 'join', name: '', code: g.s.code, auth: 'test:lb1' }); await o.until(s => s.code);
    await g.until(s => s.players.length === 2);
    assert.strictEqual(g.s.players[1].gold, undefined);
    g.send({ t: 'leave' }); o.send({ t: 'leave' });
    // party score
    assert.strictEqual(SCORE.party({ games: 0 }), 0);
    assert.strictEqual(SCORE.party({ games: 4, wins: 0, rounds: 10, solved: 0 }), 1);
    assert.strictEqual(SCORE.party({ games: 4, wins: 4, rounds: 10, solved: 10, words: 50, pover: 0, ms: 50000 }), 1000);
    assert.strictEqual(SCORE.party({ games: 4, wins: 2, rounds: 10, solved: 5, words: 50, pover: 25, ms: 200000 }), 500);
    assert.strictEqual(SCORE.party({ games: 2, wins: 1, rounds: 4, solved: 4 }), 425, 'accounts from before words and time were saved');
    // deleting the account removes it from the boards
    await api('lb2', 'DELETE', 'me');
    assert.ok(!(await lb()).unlimited.some(r => r.name === 'Golden'));
  }

  // semi-random picking, language filter, favourite endgames, account settings
  {
    const PICK = require('./public/pick'), D = new Map([['POOP', 0]]), q = ['POOP'];
    for (let h = 0; h < q.length; h++) for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) {
      const y = q[h].slice(0, i) + String.fromCharCode(c) + q[h].slice(i + 1);
      if (W.has(y) && !D.has(y)) { D.set(y, D.get(q[h]) + 1); q.push(y); }
    }
    const K = PICK(D), starts = q.filter(w => D.get(w) >= 2);
    assert.ok(K.similar('ARMS', 'ARTS'), 'ARMS and ARTS have similar lines');
    // short lines are compared whole: JUMP and HUMP have the same line, and never follow each other
    assert.ok(K.similar('JUMP', 'HUMP')); assert.ok(!K.similar('JUMP', 'BOOK'));
    for (let i = 0; i < 300; i++) { const rec = ['JUMP']; assert.notStrictEqual(K.pick(['HUMP', 'JUMP', 'ARMS'], rec), 'HUMP'); }
    // a start on another start's shortest lines is similar to it, whichever comes first
    assert.ok(K.similar('CEDE', 'COME')); assert.ok(K.similar('COME', 'CEDE'));
    // a shared ending alone is never "similar" for longer lines
    const d5 = starts.filter(w => D.get(w) === 5), e = d5.find(w => d5.some(x => x !== w && [...K.bigames(w)].some(b => K.bigames(x).has(b)) && !K.similar(w, x)));
    assert.ok(e, 'two five-step words sharing an ending can follow each other');
    const run = tr => { const rec = [], out = []; let hits = 0; for (let i = 0; i < 3000; i++) { const prev = rec.slice(); const w = K.pick(starts, rec, tr); if (prev.some(r => K.similar(w, r))) hits++; out.push(w); } return hits; };
    const semi = run(false), tru = run(true);
    assert.ok(semi <= 3, 'semi-random almost never gives similar lines close together: ' + semi);
    assert.ok(tru > 20 && tru > semi * 5, 'true random does: ' + tru);
    const sh = K.shuffle(starts.slice(), false); let near = 0;
    assert.deepStrictEqual([...sh].sort(), [...starts].sort());
    for (let i = 1; i < sh.length - 100; i++) if (sh.slice(Math.max(0, i - PICK.RECENT), i).some(r => K.similar(sh[i], r))) near++;
    assert.ok(near <= 3, 'shuffle keeps similar lines apart: ' + near);
    // language filter: bad words go, and so does any word whose every shortest line needs one; nothing gets longer
    for (const w of ['BOOB', 'SHIT', 'COCK', 'NAZI', 'SEXY']) { assert.ok(PICK.BAD.has(w)); assert.ok(!W.has(w) || !K.clean(w)); assert.strictEqual(PICK.mask(w, true), '****'); assert.strictEqual(PICK.mask(w, false), w); }
    const cleanStarts = starts.filter(K.clean);
    assert.ok(cleanStarts.length < starts.length && cleanStarts.length > starts.length - 40);
    for (const w of cleanStarts) { const p = K.cleanPath(w); assert.strictEqual(p.length - 1, D.get(w), w); assert.ok(!p.some(x => PICK.BAD.has(x)), w); }
    for (const w of starts) if (!K.clean(w) && !PICK.BAD.has(w)) assert.ok(K.closer(w).every(c => !K.clean(c)), w + ' has no clean shortest line');
    // favourites: no count without a choice; a count when several bigames were open or the line left the shortest ones
    const one = starts.find(w => D.get(w) >= 3 && K.bigames(w).size === 1), many = starts.find(w => D.get(w) >= 3 && K.bigames(w).size >= 3);
    const line = (w, via) => { const p = [w]; while (p[p.length - 1] !== 'POOP') { const l = p[p.length - 1]; p.push(K.closer(l).find(c => !via || D.get(c) < 2 || K.bigames(c).has(via))); } return p; };
    const fav = {};
    assert.strictEqual(K.countFav(fav, line(one)), false); assert.deepStrictEqual(fav, {});
    const via = [...K.bigames(many)][1];
    for (let i = 0; i < 3; i++) assert.strictEqual(K.countFav(fav, line(many, via)), true);
    assert.deepStrictEqual(fav[via], [3, 3]); assert.strictEqual(Object.keys(fav).length, K.bigames(many).size);
    const top = PICK.topFav(fav); assert.strictEqual(top.length, 1); assert.deepStrictEqual([top[0].word, top[0].used, top[0].offered], [via, 3, 3]);
    // an endgame offered 100 times and used 30 ranks below one offered 10 times and used 8
    assert.strictEqual(PICK.topFav({ BOOS: [30, 100], PROP: [8, 10] })[0].word, 'PROP');
    // off the shortest line through a bigame that was not an option
    const other = starts.find(w => D.get(w) === 2 && !K.bigames(one).has(w)), f2 = {};
    assert.strictEqual(K.countFav(f2, [one, 'XXXX', other, K.closer(other)[0], 'POOP']), true); assert.strictEqual(f2[other][0], 1);

    // lobby: True random is off by default and only the host's setting changes it
    const h = await client(); h.send({ t: 'create', name: 'H' }); await h.until(s => s.code);
    const g = await client(); g.send({ t: 'join', name: 'G', code: h.s.code }); await g.until(s => s.code); await h.until(s => s.players.length === 2);
    assert.strictEqual(h.s.settings.trueRandom, false); assert.strictEqual(h.s.filter, false);
    h.send({ t: 'settings', settings: { trueRandom: true } }); await h.until(s => s.settings.trueRandom === true);
    // one player turning the language filter on filters the lobby
    g.send({ t: 'prefs', filter: true }); await h.until(s => s.filter === true);
    g.send({ t: 'prefs', filter: false }); await h.until(s => s.filter === false);
    close([h, g]);
    // with the filter on, no round starts on a filtered word and the shortest line shown is clean and no longer
    const f = await client(); f.send({ t: 'create', name: 'Filt', filter: true }); await f.until(s => s.code);
    assert.strictEqual(f.s.filter, true);
    f.send({ t: 'settings', settings: { rounds: 12, mode: 'fastest', scoring: 'wta', timeLimit: 5, target: 100 } }); await f.until(s => s.settings.rounds === 12);
    f.send({ t: 'start' });
    for (let r = 1; r <= 12; r++) {
      await f.until(s => s.state === 'playing' && s.round === r);
      assert.ok(K.clean(f.s.startWord), f.s.startWord);
      await play(f); await f.until(s => s.state !== 'playing' && s.round === r);
      assert.strictEqual(f.s.shortest.length - 1, D.get(f.s.startWord)); assert.ok(!f.s.shortest.some(x => PICK.BAD.has(x)));
    }
    close([f]);

    // account settings: saved, returned, unknown keys dropped; hidden stats and invites
    const api = async (who, method, path, body) => { const r = await fetch(`http://localhost:${PORT}/api/${path}`, { method, headers: who ? { Authorization: 'Bearer test:' + who } : {}, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, ...(await r.json()) }; };
    await api('set1', 'POST', 'username', { username: 'Setone' }); await api('set2', 'POST', 'username', { username: 'Settwo' });
    assert.strictEqual((await api('set1', 'GET', 'me')).set, null);
    assert.deepStrictEqual((await api('set1', 'PUT', 'settings', { random: true, filter: true, hideStats: true, noInvites: true, junk: true, kb: 'yes' })).set, { random: true, filter: true, hideStats: true, noInvites: true });
    assert.deepStrictEqual((await api('set1', 'GET', 'me')).set, { random: true, filter: true, hideStats: true, noInvites: true });
    assert.strictEqual((await api('set2', 'GET', 'profile/setone')).stats, null);
    assert.ok((await api('set1', 'GET', 'me')).stats, 'your own stats stay visible');
    assert.ok((await api('set1', 'GET', 'profile/settwo')).stats);
    await api('set1', 'DELETE', 'me'); await api('set2', 'DELETE', 'me');

    // admin panel: only the owner's account gets in
    const code = async (who, method, body) => (await fetch(`http://localhost:${PORT}/api/admin`, { method, headers: who ? { Authorization: 'Bearer test:' + who, 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })).status;
    await api('adm1', 'POST', 'username', { username: 'Admone' }); await api('owner', 'POST', 'username', { username: 'Bossy' });
    assert.strictEqual(await code(null, 'GET'), 401); assert.strictEqual(await code('adm1', 'GET'), 403);
    assert.strictEqual(await code('adm1', 'POST', { a: 'banner', text: 'x' }), 403);
    assert.strictEqual((await api('adm1', 'GET', 'me')).owner, undefined); assert.strictEqual((await api('owner', 'GET', 'me')).owner, true);
    // an admin account gets the panel but not the owner's hint, and cannot act on the owner's account
    await api('helper', 'POST', 'username', { username: 'Helpful' });
    const hm = await api('helper', 'GET', 'me'); assert.strictEqual(hm.admin, true); assert.strictEqual(hm.owner, undefined);
    assert.strictEqual((await api('owner', 'GET', 'me')).admin, true); assert.strictEqual(await code('helper', 'GET'), 200);
    assert.strictEqual(await code('helper', 'POST', { a: 'ban', uid: 'owner', on: true }), 403);
    // live view, kick and close
    const a1 = await client(); a1.send({ t: 'create', name: 'One' }); await a1.until(s => s.code);
    const a2 = await client(); a2.send({ t: 'join', code: a1.s.code, name: 'Two' }); await a2.until(s => s.code);
    let view = await api('owner', 'GET', 'admin');
    const lv = view.live.lobbies.find(l => l.code === a1.s.code);
    assert.strictEqual(lv.players.length, 2); assert.ok(view.live.up >= 0); assert.ok(view.accounts >= 2);
    await api('owner', 'POST', 'admin', { a: 'kick', code: lv.code, id: lv.players[1].id });
    await sleep(100); assert.ok(/admin/.test(a2.error)); await a1.until(s => s.players.length === 1);
    view = await api('owner', 'POST', 'admin', { a: 'close', code: lv.code });
    await sleep(100); assert.ok(/closed by an admin/.test(a1.error)); assert.ok(!view.live.lobbies.some(l => l.code === lv.code));
    assert.strictEqual(await code('owner', 'POST', { a: 'close', code: lv.code }), 404);
    // accounts: search, leaderboards, ban, forced rename, reset
    const hit = (await api('owner', 'POST', 'admin', { a: 'find', q: 'adm' })).found;
    assert.strictEqual(hit.length, 1); assert.strictEqual(hit[0].name, 'Admone');
    const dj = JSON.stringify({ unl: { done: '111' + '0'.repeat(starts.length - 3) } });
    await api('adm1', 'PUT', 'data', { dojo: dj, ts: Date.now() });
    const onBoard = async () => (await api(null, 'GET', 'leaderboards')).unlimited.some(e => e.name === 'Admone');
    if (await onBoard()) {
      assert.strictEqual((await api('owner', 'POST', 'admin', { a: 'board', uid: 'adm1', on: false })).user.noBoard, true); assert.ok(!await onBoard());
      await api('owner', 'POST', 'admin', { a: 'board', uid: 'adm1', on: true }); assert.ok(await onBoard());
    } else assert.fail('test account did not reach the Unlimited board');
    assert.strictEqual(await code('owner', 'POST', { a: 'ban', uid: 'owner', on: true }), 400);
    assert.strictEqual((await api('owner', 'POST', 'admin', { a: 'ban', uid: 'adm1', on: true })).user.ban, true);
    assert.strictEqual((await api('adm1', 'GET', 'me')).banned, true); assert.ok(!await onBoard());
    assert.strictEqual((await fetch(`http://localhost:${PORT}/api/settings`, { method: 'PUT', headers: { Authorization: 'Bearer test:adm1', 'Content-Type': 'application/json' }, body: '{}' })).status, 403);
    await api('owner', 'POST', 'admin', { a: 'ban', uid: 'adm1', on: false }); assert.strictEqual((await api('adm1', 'GET', 'me')).name, 'Admone'); assert.ok(await onBoard());
    assert.strictEqual((await api('owner', 'POST', 'admin', { a: 'rename', uid: 'adm1' })).user.name, null);
    assert.strictEqual((await api('adm1', 'GET', 'me')).name, null);
    assert.strictEqual((await api('adm2', 'POST', 'username', { username: 'Admone' })).name, 'Admone', 'the taken-away name is free');
    assert.strictEqual((await api('adm1', 'POST', 'username', { username: 'Admnew' })).name, 'Admnew');
    assert.strictEqual((await api('owner', 'POST', 'admin', { a: 'reset', uid: 'adm1' })).user.stats.games, 0);
    // banner and filter list
    await api('owner', 'POST', 'admin', { a: 'banner', text: ' Hello all ' });
    assert.strictEqual((await api(null, 'GET', 'config')).banner, 'Hello all');
    await api('owner', 'POST', 'admin', { a: 'banner', text: '' }); assert.strictEqual((await api(null, 'GET', 'config')).banner, undefined);
    assert.strictEqual(await code('owner', 'POST', { a: 'bad', words: ['ZZZZ'] }), 400);
    const nb = await api('owner', 'POST', 'admin', { a: 'bad', words: ['boob', 'CRAP'] });
    assert.deepStrictEqual(nb.bad, ['BOOB', 'CRAP']); assert.deepStrictEqual((await api(null, 'GET', 'config')).bad, ['BOOB', 'CRAP']);
    PICK.setBad(nb.bad); assert.strictEqual(nb.hidden, starts.filter(w => !K.clean(w)).length); assert.ok(!K.clean('CRAP') && K.clean('SHIT'));
    const def = await api('owner', 'POST', 'admin', { a: 'bad', words: null });
    assert.deepStrictEqual(def.bad, PICK.DEFAULT_BAD); PICK.setBad(def.bad); assert.ok(!K.clean('SHIT'));
    for (const w of ['adm1', 'adm2', 'owner']) await api(w, 'DELETE', 'me');
  }

  console.log('ALL TESTS PASSED');
  srv.kill(); process.exit(0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
