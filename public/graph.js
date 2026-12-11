// Poople graph page: draws every word as a node on a canvas. Positions come precomputed from graph.json (tools/build-graph.js).
(() => {
  const TARGET = 'POOP';
  const COLORS = { BOOP: '#e6194b', COOP: '#f58231', GOOP: '#3cb44b', HOOP: '#4363d8', LOOP: '#911eb4', PLOP: '#42d4f4', POMP: '#f032e6', POOF: '#a9d62f', POOL: '#469990', POOR: '#e0b800', PROP: '#000075' };
  const TIE3 = '#9a9aa0', OFF = '#d6d6dc', BROWN = '#7a4524';
  const st = { fam: '', hideIso: false, hideOff: false, labels: 'auto', color: 'family', size: 'lines', max: 11, ties: false, q: '', cam: null };
  let data = null, env = null, N = [], E = [], byWord = new Map(), cv = null, ctx = null, hover = null, raf = 0, pathSet = null, pathEdges = null, ro = null;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round((v + y[i]) / 2)).join(',')})`; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function prepare() {
    const { words } = data, set = env.words, fams = new Map();
    const nb = x => { const r = []; for (let i = 0; i < 4; i++) for (let c = 65; c < 91; c++) { const y = x.slice(0, i) + String.fromCharCode(c) + x.slice(i + 1); if (y !== x && set.has(y)) r.push(y); } return r; };
    // Families of a word: the words next to POOP that its shortest lines can end through.
    const fam = w => { if (!fams.has(w)) fams.set(w, env.DIST.get(w) === 1 ? [w] : [...new Set(env.closer(w).flatMap(fam))].sort()); return fams.get(w); };
    data.info = new Map(words.map(w => { const d = env.DIST.get(w), f = d > 0 ? fam(w) : []; return [w, { w, nb: nb(w), d, f }]; }));
    for (const n of data.info.values()) {
      n.deg = n.nb.length; n.rd = n.w === TARGET ? 110 : 3 + 0.8 * n.deg; // keep in sync with tools/build-graph.js
      n.cf = n.w === TARGET ? BROWN : n.d == null ? OFF : n.f.length === 1 ? COLORS[n.f[0]] || TIE3 : n.f.length === 2 ? mix(COLORS[n.f[0]] || TIE3, COLORS[n.f[1]] || TIE3) : TIE3;
      n.cd = n.w === TARGET ? BROWN : n.d == null ? OFF : `hsl(${(n.d - 1) * 29}, 72%, 48%)`;
    }
    // Lines through a word: shortest lines to POOP from any start word that pass through it (its own included).
    const reach = [...data.info.values()].filter(n => n.d != null).sort((a, b) => a.d - b.d), down = new Map([[TARGET, 1]]), up = new Map();
    for (const n of reach) if (n.d) down.set(n.w, n.nb.reduce((a, y) => a + (env.DIST.get(y) === n.d - 1 ? down.get(y) : 0), 0));
    for (const n of reach.reverse()) up.set(n.w, n.nb.reduce((a, y) => a + (env.DIST.get(y) === n.d + 1 ? up.get(y) : 0), 1));
    for (const n of reach) n.lines = n.w === TARGET ? up.get(TARGET) - 1 : up.get(n.w) * down.get(n.w);
    const top = Math.max(...reach.map(n => (n.w === TARGET ? 0 : n.lines)));
    for (const n of data.info.values()) n.rl = n.w === TARGET ? 110 : 3 + 30 * Math.pow((n.lines || 0) / top, 0.3);
    resize();
  }
  function resize() { for (const n of data.info.values()) n.r = st.size === 'lines' ? n.rl : n.rd; }
  // Nodes and links of the chosen view, after the visibility options.
  function build(fit) {
    const src = st.fam && data.fams[st.fam], ids = src ? src.i : data.words.map((_, i) => i), L = st.size === 'lines', pos = src ? (L && src.pl) || src.p : (L && data.allL) || data.all; // each dot size has its own layout
    N = []; byWord = new Map();
    ids.forEach((id, k) => {
      const n = data.info.get(data.words[id]);
      if (st.hideIso && !n.deg) return;
      if (st.hideOff && n.d == null) return;
      if (n.d != null && n.d > st.max) return;
      const v = { n, x: pos[2 * k], y: pos[2 * k + 1] }; N.push(v); byWord.set(n.w, v);
    });
    E = [];
    for (const v of N) for (const y of v.n.nb) if (v.n.w < y && byWord.has(y)) E.push([v, byWord.get(y)]);
    N.sort((a, b) => a.n.r - b.n.r);
    if (fit || !st.cam) fitView();
    setPath(st.q);
  }
  function fitView() {
    if (!cv || !N.length) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const v of N) { x0 = Math.min(x0, v.x - v.n.r); x1 = Math.max(x1, v.x + v.n.r); y0 = Math.min(y0, v.y - v.n.r); y1 = Math.max(y1, v.y + v.n.r); }
    const w = cv.clientWidth, h = cv.clientHeight, k = Math.min(w / (x1 - x0 + 40), h / (y1 - y0 + 40));
    st.cam = { k, x: w / 2 - k * (x0 + x1) / 2, y: h / 2 - k * (y0 + y1) / 2 };
  }
  // Every word and link on a shortest line from w to POOP.
  function setPath(q) {
    st.q = q || ''; pathSet = pathEdges = null;
    const w = st.q.toUpperCase();
    if (w.length === 4 && w !== TARGET && env.DIST.has(w) && byWord.has(w)) {
      pathSet = new Set([w]); pathEdges = [];
      for (const x of pathSet) for (const y of env.closer(x)) { pathSet.add(y); if (byWord.has(x) && byWord.has(y)) pathEdges.push([byWord.get(x), byWord.get(y)]); }
    }
    const note = document.getElementById('g-note');
    if (note) note.textContent = w.length === 4 && env.DIST.has(w) && w !== TARGET && !byWord.has(w) ? `${w} is not shown in this view.` : '';
    draw();
  }

  const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
  function paint() {
    raf = 0;
    if (!cv || !cv.isConnected || !st.cam) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight, { k, x: cx, y: cy } = st.cam;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const X = v => v.x * k + cx, Y = v => v.y * k + cy;
    // Lit words: hover wins over the searched path, which wins over the tie filter.
    let lit = null, hi = [], hi2 = [], ring1 = null, name = true;
    if (hover && byWord.get(hover.n.w) === hover) {
      ring1 = new Set(hover.n.nb.filter(y => byWord.has(y))); lit = new Map([[hover.n.w, 0]]);
      for (const y of ring1) { lit.set(y, 1); hi.push([hover, byWord.get(y)]); }
      for (const y of ring1) for (const z of byWord.get(y).n.nb) if (byWord.has(z) && !lit.has(z)) lit.set(z, 2);
      for (const y of ring1) for (const z of byWord.get(y).n.nb) if (lit.get(z) === 2) hi2.push([byWord.get(y), byWord.get(z)]);
    } else if (pathSet) { lit = new Map([...pathSet].map(x => [x, 1])); hi = pathEdges; }
    else if (st.ties) name = false, lit = new Map(N.filter(v => v.n.f.length > 1).map(v => [v.n.w, 1]));
    const dk = window.PS && PS.dark(), mk = w => (window.PICK ? PICK.mask(w, window.PS && PS.get('filter')) : w);
    const line = (es, style, lw) => { ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.beginPath(); for (const [a, b] of es) { ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); } ctx.stroke(); };
    line(E, dk ? (lit ? 'rgba(170,170,185,.06)' : 'rgba(170,170,185,.18)') : lit ? 'rgba(90,90,100,.05)' : 'rgba(90,90,100,.16)', 1);
    if (hi2.length) line(hi2, dk ? 'rgba(200,200,215,.4)' : 'rgba(60,60,70,.35)', 1);
    if (hi.length) line(hi, pathSet && !ring1 ? (dk ? '#dba274' : BROWN) : dk ? 'rgba(235,235,245,.9)' : 'rgba(20,20,25,.85)', pathSet && !ring1 ? 3 : 1.8);
    const col = v => (st.color === 'steps' ? v.n.cd : v.n.cf), labels = [];
    for (const pass of [0, 1]) for (const v of N) {
      const l = lit ? lit.get(v.n.w) : 1, on = l != null;
      if ((pass === 1) !== (lit != null && on)) continue;
      const x = X(v), y = Y(v), r = Math.max(v.n.r * k, 1.2);
      if (x < -r || y < -r || x > w + r || y > h + r) continue;
      ctx.globalAlpha = on ? (l === 2 ? 0.75 : 1) : 0.13;
      ctx.fillStyle = col(v); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
      if (on && lit && l < 2) { ctx.lineWidth = l === 0 ? 3 : 1.5; ctx.strokeStyle = dk ? '#f2f2f6' : '#111'; ctx.stroke(); }
      else if (v.n.d == null && r > 2) { ctx.lineWidth = 1; ctx.strokeStyle = '#a9a9b2'; ctx.stroke(); }
      ctx.globalAlpha = 1;
      const inside = r >= 12, want = v.n.w === TARGET || (st.labels === 'all' ? r > 2.5 || (lit && on) : st.labels === 'auto' ? inside || (lit && name && on && (l < 2 || lit.size < 120)) : lit && l === 0);
      if (want && (on || !lit || v.n.w === TARGET)) labels.push([v, x, y, r, inside]);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [v, x, y, r, inside] of labels) {
      if (inside) { ctx.font = `800 ${Math.min(r * 0.62, 60)}px "Open Sans", sans-serif`; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2; ctx.strokeText(mk(v.n.w), x, y); ctx.fillText(mk(v.n.w), x, y); }
      else { ctx.font = '700 11px "Open Sans", sans-serif'; ctx.strokeStyle = dk ? '#17171a' : '#fff'; ctx.lineWidth = 3; ctx.strokeText(mk(v.n.w), x, y - r - 7); ctx.fillStyle = dk ? '#ececf0' : '#111'; ctx.fillText(mk(v.n.w), x, y - r - 7); }
    }
  }

  function pick(mx, my) {
    const { k, x, y } = st.cam; let best = null, bd = 1e9;
    for (const v of N) { const d = Math.hypot(v.x * k + x - mx, v.y * k + y - my) - Math.max(v.n.r * k, 4); if (d < bd) { bd = d; best = v; } }
    return bd <= 3 ? best : null;
  }
  function tip() {
    const el = document.getElementById('g-tip'); if (!el) return;
    if (!hover) { el.hidden = true; return; }
    const n = hover.n;
    el.hidden = false;
    el.innerHTML = `<b>${window.PICK ? PICK.mask(n.w, window.PS && PS.get('filter')) : n.w}</b> · ${n.deg} connection${n.deg === 1 ? '' : 's'} · ${n.lines != null ? `${n.lines.toLocaleString()} line${n.lines === 1 ? '' : 's'} · ` : ''}${n.w === TARGET ? 'the target' : n.d == null ? 'cannot reach POOP' : `${n.d} step${n.d === 1 ? '' : 's'} from POOP`}${n.f.length ? ` · ${n.f.length > 1 ? 'tie: ' : ''}${n.f.join(', ')}` : ''}`;
  }
  function legend() {
    const sw = (c, t) => `<span><i style="background:${c}"></i>${t}</span>`;
    if (st.color === 'steps') return Array.from({ length: 11 }, (_, i) => sw(`hsl(${i * 29}, 72%, 48%)`, i + 1)).join('') + sw(OFF, 'no route');
    return Object.entries(COLORS).map(([f, c]) => sw(c, f)).join('') + sw(mix(COLORS.BOOP, COLORS.HOOP), '2 families (mixed)') + sw(TIE3, '3+ families') + sw(OFF, 'no route');
  }
  function side() {
    const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`, ck = (id, t, on) => `<label class="gck"><input type="checkbox" id="${id}"${on ? ' checked' : ''}>${t}</label>`;
    const groups = Object.entries(env.endgames).map(([g, G]) => `<optgroup label="${g} families">${Object.entries(G.families).map(([k, f]) => opt(f.root, g === 'NP' ? `${k} (${f.root})` : k, st.fam)).join('')}</optgroup>`).join('');
    return `<h3>View</h3>
      <label class="gfield">Family<select id="g-fam" class="input">${opt('', 'All words', st.fam)}${groups}</select></label>
      <label class="gfield">Size by<select id="g-size" class="input">${opt('lines', 'Total lines', st.size)}${opt('deg', 'Total connections', st.size)}</select></label>
      <label class="gfield">Colour by<select id="g-color" class="input">${opt('family', 'Family', st.color)}${opt('steps', 'Steps from POOP', st.color)}</select></label>
      <label class="gfield">Word labels<select id="g-labels" class="input">${opt('auto', 'Automatic', st.labels)}${opt('all', 'All', st.labels)}${opt('none', 'None', st.labels)}</select></label>
      <label class="gfield"><span>Within <b id="g-maxv">${st.max}</b> steps of POOP</span><input type="range" id="g-max" min="1" max="11" value="${st.max}"></label>
      ${ck('g-iso', 'Hide unconnected words', st.hideIso)}${ck('g-off', 'Hide words that cannot reach POOP', st.hideOff)}${ck('g-ties', 'Highlight tie words', st.ties)}
      <div class="gcount" id="g-count"></div>
      <button class="btn" id="g-fit" type="button">Reset view</button>
      <h3>Colours</h3><div class="glegend" id="g-legend">${legend()}</div>`;
  }
  const count = () => { const el = document.getElementById('g-count'); if (el) el.textContent = `${N.length} words · ${E.length} links`; };

  function wire(root) {
    cv = root.querySelector('#g-cv'); ctx = cv.getContext('2d');
    const sideEl = root.querySelector('#g-side'); sideEl.innerHTML = side();
    sideEl.onchange = sideEl.oninput = e => {
      const t = e.target; e.stopPropagation();
      if (t.id === 'g-fam') { st.fam = t.value; build(true); }
      else if (t.id === 'g-size') { st.size = t.value; resize(); build(true); }
      else if (t.id === 'g-color') { st.color = t.value; document.getElementById('g-legend').innerHTML = legend(); draw(); }
      else if (t.id === 'g-labels') { st.labels = t.value; draw(); }
      else if (t.id === 'g-max') { st.max = +t.value; document.getElementById('g-maxv').textContent = st.max; build(false); }
      else if (t.id === 'g-iso') { st.hideIso = t.checked; build(true); }
      else if (t.id === 'g-off') { st.hideOff = t.checked; build(true); }
      else if (t.id === 'g-ties') { st.ties = t.checked; draw(); }
      count();
    };
    sideEl.onclick = e => { if (e.target.id === 'g-fit') { e.stopPropagation(); fitView(); draw(); } };
    const pts = new Map(); let moved = 0, pinch = 0;
    const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const zoom = (f, mx, my) => { const c = st.cam, k = Math.min(Math.max(c.k * f, 0.02), 12); c.x = mx - (mx - c.x) * k / c.k; c.y = my - (my - c.y) * k / c.k; c.k = k; draw(); };
    cv.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), ...at(e)); };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); moved = 0; pinch = 0; };
    cv.onpointermove = e => {
      const p = at(e), o = pts.get(e.pointerId);
      if (!o) { const v = pick(...p); if (v !== hover) { hover = v; cv.style.cursor = v ? 'pointer' : 'grab'; tip(); draw(); } return; }
      if (pts.size === 1) { st.cam.x += p[0] - o[0]; st.cam.y += p[1] - o[1]; moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); pts.set(e.pointerId, p); draw(); return; }
      pts.set(e.pointerId, p); moved = 99;
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = d;
    };
    cv.onpointerup = cv.onpointercancel = e => {
      const had = pts.delete(e.pointerId); pinch = 0;
      if (!had || moved > 6 || e.type === 'pointercancel') return;
      const v = pick(...at(e));
      if (e.pointerType !== 'mouse') { hover = v; tip(); draw(); }
      if (v && v.n.w !== TARGET && v.n.d != null && e.pointerType === 'mouse') { const q = document.getElementById('p-q'); q.value = v.n.w; q.dispatchEvent(new Event('input', { bubbles: true })); }
    };
    cv.onpointerleave = () => { if (hover) { hover = null; tip(); draw(); } };
    if (ro) ro.disconnect();
    ro = new ResizeObserver(() => { const z = cv.clientWidth + 'x' + cv.clientHeight; if (z !== st.dim) { st.dim = z; fitView(); } draw(); }); ro.observe(cv);
  }

  addEventListener('poople-settings', () => { if (cv && cv.isConnected) draw(); });
  window.PoopleGraph = {
    // Called after every re-render of the page; the view options and camera live in `st`, so nothing is lost.
    mount(root, e) {
      env = e; hover = null; st.q = e.q || '';
      const go = () => { if (!root.isConnected) return; wire(root); build(false); count(); };
      if (data) return go();
      root.querySelector('#g-side').innerHTML = '<div class="hint">Loading graph…</div>';
      fetch('/graph.json').then(r => r.json()).then(d => { data = d; prepare(); go(); }).catch(() => { const s = root.querySelector('#g-side'); if (s) s.innerHTML = '<div class="hint">Could not load the graph.</div>'; });
    },
    path: setPath,
  };
})();
