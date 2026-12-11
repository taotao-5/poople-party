// Light/dark mode and the on/off settings. Loaded in <head> so the theme is applied before the page paints.
window.PS = (() => {
  const KEYS = ['random', 'filter', 'kb', 'calm', 'cb', 'gt', 'hideStats', 'noInvites', 'keepLobby'];
  const root = document.documentElement;
  // The game page ships plain text for search engines inside #app; keep it unseen until the game draws over it.
  root.classList.add('boot'); setTimeout(() => root.classList.remove('boot'), 4000);
  const read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  let set = {};
  try { set = JSON.parse(read('poople-settings')) || {}; } catch {}
  const theme = () => read('poople-theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function apply() {
    root.dataset.theme = theme();
    root.classList.toggle('cb', !!set.cb); root.classList.toggle('gt', !!set.gt); root.classList.toggle('calm', !!set.calm);
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = theme() === 'dark' ? '#17171a' : '#7a4524';
  }
  const changed = () => { apply(); dispatchEvent(new Event('poople-settings')); };
  apply();
  const api = {
    KEYS,
    get: k => !!set[k],
    all: () => Object.fromEntries(KEYS.filter(k => set[k]).map(k => [k, true])),
    put(k, v) { if (v) set[k] = true; else delete set[k]; write('poople-settings', JSON.stringify(set)); changed(); },
    // Replaces every setting at once (the account's copy after signing in).
    load(o) { set = Object.fromEntries(KEYS.filter(k => o && o[k] === true).map(k => [k, true])); write('poople-settings', JSON.stringify(set)); changed(); },
    dark: () => theme() === 'dark',
    toggle() { write('poople-theme', theme() === 'dark' ? 'light' : 'dark'); changed(); },
    button: () => `<button class="btn ibtn" data-theme-toggle title="${theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}" aria-label="${theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}">${theme() === 'dark' ? SUN : MOON}</button>`,
  };
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-theme-toggle]')) api.toggle(); });
  // Pages without the account box (solver, How to play, privacy) get the toggle on its own in the same corner.
  document.addEventListener('DOMContentLoaded', () => {
    if (window.PA) return;
    const d = document.createElement('div'); d.id = 'theme-solo'; document.body.append(d);
    const draw = () => { d.innerHTML = api.button(); };
    draw(); addEventListener('poople-settings', draw);
  });
  // Site-wide choices from the admin panel: an announcement banner and the language filter list.
  function banner(text) {
    let el = document.getElementById('banner');
    let gone = null; try { gone = sessionStorage.getItem('poople-banner-x'); } catch {}
    if (!text || gone === text) { if (el) el.remove(); root.style.removeProperty('--bh'); return; }
    if (!el) { el = document.createElement('div'); el.id = 'banner'; el.innerHTML = '<span></span><button type="button" title="Hide" aria-label="Hide">×</button>'; document.body.prepend(el);
      el.lastChild.onclick = () => { try { sessionStorage.setItem('poople-banner-x', el.firstChild.textContent); } catch {} banner(''); }; }
    el.firstChild.textContent = text;
    root.style.setProperty('--bh', el.offsetHeight + 'px');
  }
  api.banner = banner;
  const dom = new Promise(r => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', r) : r()));
  api.config = fetch('/api/config').then(r => r.json()).catch(() => null);
  api.config.then(async c => {
    await dom;
    if (!c) return;
    if (c.bad && window.PICK) { PICK.setBad(c.bad); dispatchEvent(new Event('poople-settings')); }
    banner(c.banner);
  });
  return api;
})();
