// Server-rendered pages for search engines: one solver page per word, a word index and How to play.
const SITE = 'https://poople.party', TARGET = 'POOP', MAX_LINES = 300;
const HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#7a4524">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preload" href="/open-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script src="/theme.js"></script>`;
const PRIVACY_DATE = 'December 14, 2026', TERMS_DATE = 'December 14, 2026', OPERATOR = 'Avery Hermann';
const NAV = '<nav class="pnav"><a href="/">Home</a><a href="/play">Play with friends</a><a href="/daily">Daily Poople</a><a href="/dojo">Poople Dojo</a><a href="/solve">Solver</a><a href="/how-to-play">How to play</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></nav>';
const LOOKUP = `<form class="row plook" onsubmit="var w=this.w.value.trim().toLowerCase();if(/^[a-z]{4}$/.test(w))location.href='/solve/'+w;return false"><input class="input sword" name="w" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="WORD" aria-label="Four-letter word"><button class="btn primary">Solve</button></form>`;
const html = ({ title, desc, path, body, ld, noindex }) => `<!doctype html>
<html lang="en">
<head>
<title>${title}</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${SITE}${path}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Poople Party">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/og.png">
<meta name="twitter:card" content="summary_large_image">
${HEAD}${ld ? `\n<script type="application/ld+json">${JSON.stringify(ld)}</script>` : ''}
</head>
<body>
<div class="center page">${NAV}${body}${NAV}</div>
</body>
</html>`;
const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;

module.exports = function ({ WORDS, DIST, shortestPath }) {
  const nb = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && WORDS.has(y)) r.push(y); } return r; };
  const closer = w => nb(w).filter(y => DIST.get(y) === DIST.get(w) - 1);
  const counts = new Map([[TARGET, 1]]), count = w => { if (!counts.has(w)) counts.set(w, closer(w).reduce((a, y) => a + count(y), 0)); return counts.get(w); };
  const lines = w => { const out = [], walk = (x, pre) => { if (out.length >= MAX_LINES) return; if (x === TARGET) return void out.push(pre); for (const y of closer(x)) walk(y, [...pre, y]); }; walk(w, [w]); return out; };
  const link = w => (w === TARGET ? '<span>POOP</span>' : `<a href="/solve/${w.toLowerCase()}">${w}</a>`);
  const reach = [...DIST.keys()].filter(w => w !== TARGET).sort();

  function solve(w) {
    const d = DIST.get(w), ns = nb(w).sort((a, b) => (DIST.get(a) ?? 99) - (DIST.get(b) ?? 99) || (a < b ? -1 : 1));
    const near = ns.length ? `<h2>Words one letter away from ${w}</h2><div class="pwords">${ns.map(y => `<a href="/solve/${y.toLowerCase()}">${y}<i>${y === TARGET ? 'target' : DIST.has(y) ? DIST.get(y) : '–'}</i></a>`).join('')}</div><p class="hint">The number is how many steps that word is from POOP.</p>` : '';
    if (d == null) return html({ title: `${w} to POOP – no path | Poople solver`, desc: `${w} is a valid Poople word, but no word ladder connects it to POOP.`, path: `/solve/${w.toLowerCase()}`, noindex: true,
      body: `<h1>${w} to POOP</h1><p>${w} is a valid Poople word, but it cannot reach POOP: no chain of one-letter changes through valid words connects them, so it is never used as a start word.</p>${near}<h2>Solve another word</h2>${LOOKUP}` });
    const total = count(w), ls = lines(w), first = ls[0];
    const title = `${w} to POOP in ${plural(d, 'step')} – Poople solver`;
    const desc = `Poople answer for ${w}: the shortest path from ${w} to POOP is ${plural(d, 'step')} (${first.join(' → ')}). See ${total === 1 ? 'the only shortest line' : `all ${total.toLocaleString('en-US')} shortest lines`}.`;
    return html({ title, desc, path: `/solve/${w.toLowerCase()}`,
      body: `<h1>${w} to POOP</h1>
<p>In Poople, <b>${w}</b> is <b>${plural(d, 'step')}</b> from POOP. There ${total === 1 ? 'is <b>1 shortest line</b>' : `are <b>${total.toLocaleString('en-US')} shortest lines</b>`}${total > ls.length ? `; the first ${ls.length} are shown` : ''}. Each step changes one letter and makes a valid word.</p>
<h2>Shortest ${total === 1 ? 'line' : 'lines'} from ${w} to POOP</h2>
<div class="slines">${ls.map(l => `<div class="sline">${l.map((x, i) => (i ? link(x) : `<span>${x}</span>`)).join('<i>→</i>')}</div>`).join('')}</div>
${near}<h2>Solve another word</h2>${LOOKUP}
<p><a class="btn primary" href="/play">Play Poople with friends</a> <a class="btn" href="/dojo">Practice in the Poople Dojo</a></p>` });
  }
  function index() {
    const by = {}; for (const w of reach) (by[DIST.get(w)] = by[DIST.get(w)] || []).push(w);
    return html({ title: 'Poople solver – shortest path from any word to POOP', desc: `Look up any four-letter word to see how many steps it is from POOP and every shortest line. Covers all ${reach.length.toLocaleString('en-US')} Poople words that can reach POOP.`, path: '/solve',
      body: `<h1>Poople solver</h1><p>Type a four-letter word to see how many steps it is from POOP and every shortest line to get there, or pick a word from the list of all ${reach.length.toLocaleString('en-US')} words that can reach POOP.</p>${LOOKUP}
${Object.keys(by).map(d => `<h2>${plural(+d, 'step')} from POOP (${plural(by[d].length, 'word')})</h2><div class="pwords plain">${by[d].map(w => `<a href="/solve/${w.toLowerCase()}">${w}</a>`).join('')}</div>`).join('')}` });
  }
  function howTo() {
    const demo = ['PEED', 'PEEP', 'PREP', 'PROP', TARGET];
    const ex = demo.every((w, i) => (i ? DIST.get(w) === DIST.get(demo[i - 1]) - 1 : DIST.has(w))) ? demo : shortestPath(reach[reach.length - 1]);
    const faq = [
      ['What is Poople?', 'Poople is a word ladder game. You start from a four-letter word and change one letter at a time, making a valid word at every step, until you reach the word POOP.'],
      ['Is Poople Party free?', 'Yes. Poople Party is free to play in a web browser, with no account, download or sign-up.'],
      ['How many players can play Poople Party?', 'A lobby holds up to 8 players. You can also play alone in the daily Poople or the Poople Dojo.'],
      ['How do I play Poople with friends?', 'Open the Play page, enter a display name and create a lobby. Share the invite link or the four-letter lobby code, and start the game once everyone has joined.'],
      ['Can every word reach POOP?', `No. Of the ${WORDS.size.toLocaleString('en-US')} valid four-letter words, ${reach.length.toLocaleString('en-US')} can reach POOP. Start words are only picked from those. The furthest word is ${Math.max(...DIST.values())} steps away.`],
      ['Is there a Poople solver?', 'Yes. The Poople solver shows how many steps any word is from POOP and lists every shortest line.'],
      ['Is there a daily Poople?', 'Yes. The daily Poople gives everyone the same start word each day and tracks your streak.'],
    ];
    return html({ title: 'How to play Poople – rules, game modes and tips', desc: 'Learn how to play Poople, the word ladder game where every word ends at POOP: the rules, a worked example, the multiplayer game modes in Poople Party, and how to practice.', path: '/how-to-play',
      ld: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      body: `<h1>How to play Poople</h1>
<p>Poople is a word ladder game. You are given a four-letter start word and must turn it into <b>POOP</b>.</p>
<h2>The rules</h2>
<ol><li>Change exactly one letter of the current word.</li><li>The result must be a valid four-letter word.</li><li>Repeat until the word is POOP.</li></ol>
<p>Fewer words is better. Every start word has a shortest path, and finding it is the skill of the game.</p>
<h2>Example: ${ex[0]} to POOP</h2>
<div class="board howto" role="img" aria-label="${ex.join(' to ')}">${ex.map(w => `<div class="wrow">${[...w].map((c, i) => `<div class="tile ${c === TARGET[i] ? 'hit' : 'filled'}">${c}</div>`).join('')}</div>`).join('')}</div>
<p>That is ${plural(ex.length - 1, 'step')}, the shortest possible for ${ex[0]}. See <a href="/solve/${ex[0].toLowerCase()}">every shortest line from ${ex[0]}</a>.</p>
<h2>Playing with friends</h2>
<p>On the <a href="/play">Play page</a>, enter a display name and create a lobby, then share the invite link or the four-letter lobby code. Up to 8 players get the same start word after a countdown. The host picks the game mode, time limits, rounds and whether undo is allowed. Once you finish or give up you can watch the other boards live.</p>
<h2>Game modes</h2>
<ul><li><b>Fastest:</b> everyone races to POOP. Reaching it sooner is better.</li>
<li><b>Shortest:</b> reach POOP in the fewest words within the time limit.</li>
<li><b>Golf:</b> your word count is added to your score each round. The lowest total wins.</li>
<li><b>Competitive:</b> the first to POOP wins, unless someone finishes with a shorter path in the bonus time.</li></ul>
<p>Fastest and Shortest have two ways to score. <b>Ranked:</b> with n players, 1st scores n, 2nd scores n-1, and so on. <b>Winner-take-all:</b> the winner of the round scores 1 point.</p>
<h2>Playing alone</h2>
<p>The <a href="/daily">daily Poople</a> gives everyone the same word each day. The <a href="/dojo">Poople Dojo</a> has lessons from novice to master, drills, openings and endgames, and a graph of every valid word. <a href="/unlimited">Unlimited</a> gives you every word once with no repeats, and the <a href="/leaderboards">leaderboards</a> rank the top players. The <a href="/solve">Poople solver</a> shows the shortest lines for any word.</p>
<h2>Tips</h2>
<ul><li>Only 11 words are one step from POOP: ${nb(TARGET).sort().map(link).join(', ')}. Every solution ends through one of them.</li>
<li>Aim for a word with a double O in the middle, or one starting with P, as early as you can.</li>
<li>Plurals ending in S and words ending in E have many neighbours, which makes them good stepping stones.</li></ul>
<h2>Questions</h2>
${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}` });
  }

  const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  // Privacy policy. CONTACT_EMAIL is set on the server.
  const CONTACT = /^[^\s<>"@]+@[^\s<>"@]+$/.test(process.env.CONTACT_EMAIL || '') ? process.env.CONTACT_EMAIL : '';
  function privacy() {
    const mail = CONTACT ? `<a href="mailto:${CONTACT}">${CONTACT}</a>` : 'the site owner';
    return html({ title: 'Privacy policy – Poople Party', desc: 'What Poople Party stores when you play as a guest or sign in with Google, who processes it, and how to delete your account.', path: '/privacy',
      body: `<h1>Privacy policy</h1><p>Last updated ${PRIVACY_DATE}. Poople Party is a free word game run by ${OPERATOR}, an individual in Missouri, United States. It has no ads, no analytics and no tracking cookies.</p>
<h2>Playing without an account</h2><p>You can use every part of the site without signing in. As a guest:</p><ul>
<li>The username you type, your browser's random player ID, your moves and your chat messages are held in the server's memory while your lobby is open. They are not written to a database and are gone when the lobby closes or the server restarts.</li>
<li>Your username, Dojo progress, daily result and streak, light or dark mode and settings are saved in your own browser's storage. They are not sent to us. Clearing your browser's site data removes them.</li>
<li>Lobby names, usernames and chat are visible to other players. Public lobby names and host usernames are visible to anyone on the Play page. Do not put personal details in them.</li></ul>
<h2>If you sign in with Google</h2><p>Signing in is optional. If you do, we store:</p><ul>
<li><b>From Google:</b> your Google account's name, email address, profile picture address and a user ID. These are held by the sign-in service (Firebase Authentication). They are never shown to other players.</li>
<li><b>Your Poople username</b>, which other players see, and for up to 60 days after you change it, your previous username, so nobody else can take it.</li>
<li><b>Your saved progress:</b> Dojo progress, Unlimited progress, daily results and streak.</li>
<li><b>Your settings and favourite endgames:</b> the on/off choices in your account's Settings, and how often you chose each endgame in parties and Unlimited.</li>
<li><b>Multiplayer statistics:</b> games, wins, rounds played and solved, shortest paths, first finishes, words played and solving time.</li>
<li><b>Leaderboard scores:</b> your Dojo XP, Unlimited word count and Party score. The <a href="/leaderboards">leaderboards</a> are public: anyone can see your username next to these scores, and a golden username shows you have solved every Unlimited word.</li>
<li><b>Friends:</b> your friends list, pending friend requests and your friend invite code.</li></ul>
<p>Anyone can look up your username and statistics. Your friends can also see whether you are on the site right now, whether you are in a lobby, and the code of a public lobby you are in. Lobby invites between friends are passed along live and are not stored.</p>
<h2>Who processes the data</h2><ul>
<li><b>Google Firebase</b> (Authentication and Cloud Firestore) handles sign-in and stores the account data above. See <a href="https://firebase.google.com/support/privacy" rel="noopener">Firebase's privacy information</a>.</li>
<li><b>Render</b> hosts the site. Like any web host it processes your IP address and request details to serve pages and may keep them in short-term logs. See <a href="https://render.com/privacy" rel="noopener">Render's privacy policy</a>.</li></ul>
<p>The site's font, scripts and images are served from the site itself. If you choose to sign in, your browser loads Google's sign-in code from Google.</p>
<p>We do not sell or share your data with anyone else, and we do not use it for advertising.</p>
<h2>Browser storage</h2><p>The site uses your browser's local storage for your settings and progress and, if you sign in, to keep you signed in. It does not set advertising or tracking cookies.</p>
<h2>Deleting your account</h2><p>Open the account button, then choose "Delete my account". This permanently deletes your sign-in record, username, saved progress, statistics, friends list and friend requests, and removes you from other players' friends lists. Progress saved in your browser stays there until you clear your site data.</p>
<h2>Children</h2><p>Accounts are not intended for children under 13. If you are under 13, please play as a guest and do not sign in. If you believe a child under 13 has created an account, contact us and we will delete it.</p>
<h2>Changes</h2><p>If this policy changes, the new version will be posted on this page with a new date.</p>
<h2>Contact</h2><p>Questions or requests about your data: ${mail}. See also the <a href="/terms">terms of use</a>.</p>` });
  }
  function terms() {
    const mail = CONTACT ? `<a href="mailto:${CONTACT}">${CONTACT}</a>` : 'the site owner';
    return html({ title: 'Terms of use – Poople Party', desc: 'The rules for using Poople Party: accounts, conduct in lobbies and chat, moderation, and the limits of what the site promises.', path: '/terms',
      body: `<h1>Terms of use</h1><p>Last updated ${TERMS_DATE}. Poople Party (poople.party) is a free word game run by ${OPERATOR}, an individual in Missouri, United States ("we"). By using the site you agree to these terms. If you do not agree, please do not use the site.</p>
<h2>The game is free</h2><p>Nothing on the site is sold. There are no purchases, subscriptions or ads, so there is nothing to refund.</p>
<h2>Accounts</h2><ul>
<li>You can play without an account. Signing in with Google is optional.</li>
<li>Accounts are not for children under 13. If you are under 13, play as a guest.</li>
<li>One person per account. You are responsible for what is done with your account.</li>
<li>You can delete your account at any time from the account menu. What we store is described in the <a href="/privacy">privacy policy</a>.</li></ul>
<h2>Conduct</h2><p>Usernames, lobby names and chat are seen by other players. When you use the site, do not:</p><ul>
<li>harass, threaten or bully anyone, or post hateful, sexual or illegal content;</li>
<li>share anyone's personal details, including your own;</li>
<li>pretend to be another player, a moderator or the site owner;</li>
<li>cheat on the leaderboards, for example with scripts, bots or altered requests;</li>
<li>attack, overload or try to break into the site or other players' accounts.</li></ul>
<p>Chat is not reviewed before it is shown. You are responsible for what you write, and you may see messages from other players that we have not checked. To report a player or a message, contact ${mail}.</p>
<h2>Moderation</h2><p>We may remove a player from a lobby, close a lobby, change a username, remove scores from the leaderboards, or suspend or delete an account that breaks these terms or harms other players, without notice.</p>
<h2>Ownership</h2><p>The site's code, design and text belong to us or are used with permission. You may play the game and share links to it. You may not copy the site and run it as your own. You keep ownership of what you write, and you allow us to show it to other players as part of the game.</p>
<h2>No warranty</h2><p>The site is provided "as is" and "as available", without warranties of any kind. It may be changed, interrupted or shut down at any time. Lobbies close when the server restarts, and progress, statistics and leaderboard scores may be lost or reset.</p>
<h2>Limit of liability</h2><p>To the fullest extent the law allows, we are not liable for any indirect, incidental or consequential loss arising from your use of the site, and our total liability to you is limited to the amount you paid to use it, which is nothing. Some places do not allow these limits, so they may not apply to you.</p>
<h2>Governing law</h2><p>These terms are governed by the laws of the State of Missouri, United States. Any dispute will be brought in the state or federal courts located in Missouri.</p>
<h2>Changes</h2><p>If these terms change, the new version will be posted on this page with a new date. Using the site after a change means you accept the new terms.</p>
<h2>Contact</h2><p>${mail}</p>` });
  }
  const urls = ['/how-to-play', '/privacy', '/terms', '/solve', ...reach.map(w => '/solve/' + w.toLowerCase())];
  // Returns { status, html } or { redirect } for a page path, or null if the path is not one of these pages.
  function route(p) {
    if (p === '/how-to-play') return { status: 200, html: once(p, howTo) };
    if (p === '/privacy') return { status: 200, html: once(p, privacy) };
    if (p === '/terms') return { status: 200, html: once(p, terms) };
    if (p === '/solve') return { status: 200, html: once(p, index) };
    const m = /^\/solve\/([A-Za-z]{4})$/.exec(p);
    if (!m) return p.startsWith('/solve/') ? { status: 404, html: html({ title: 'Word not found – Poople solver', desc: 'That is not a four-letter Poople word.', path: '/solve', noindex: true, body: `<h1>Word not found</h1><p>Poople words have exactly four letters.</p>${LOOKUP}` }) } : null;
    const w = m[1].toUpperCase();
    if (m[1] !== m[1].toLowerCase()) return { redirect: '/solve/' + m[1].toLowerCase() };
    if (w === TARGET) return { redirect: '/solve' };
    if (!WORDS.has(w)) return { status: 404, html: html({ title: `${w} is not a Poople word – Poople solver`, desc: `${w} is not in the Poople word list.`, path: '/solve', noindex: true, body: `<h1>${w} is not a Poople word</h1><p>${w} is not in the Poople word list, so it cannot be played.</p><h2>Solve another word</h2>${LOOKUP}` }) };
    return { status: 200, html: solve(w) };
  }
  return { route, urls };
};
