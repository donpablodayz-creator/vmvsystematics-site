/* VMV Systematics — shared plumbing for the scroll pages in /lab.
   No dependency, no network. A page hands boot() a frame callback. Everything the page draws must be
   a pure function of the scroll position (state.s / state.c), plus at most a slow clock (state.t). */

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const sm = t => { t = clamp(t); return t * t * (3 - 2 * t); };      // smoothstep on 0..1
export const ss = (x, a, b) => sm((x - a) / (b - a));                      // smoothstep between a and b
export const seg = (x, a, b) => clamp((x - a) / (b - a));                  // linear 0..1 between a and b
export const rng = seed => {                                               // small seeded generator
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export function boot(o = {}) {
  const root = document.documentElement;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const KEY = 'vmv-lang';
  let dirty = true;

  /* ---- language: English lives in the HTML, French in o.fr (keys = data-i18n values) ---- */
  const EN = {}, FR = o.fr || {};
  $$('[data-i18n]').forEach(e => { EN[e.dataset.i18n] = e.innerHTML; });
  const enTitle = document.title, md = $('meta[name="description"]'), enMeta = md ? md.content : '';
  let lang = 'en';
  const setLang = l => {
    lang = l === 'fr' ? 'fr' : 'en';
    root.lang = lang;
    const d = lang === 'fr' ? FR : EN;
    $$('[data-i18n]').forEach(e => { const k = e.dataset.i18n, v = d[k] ?? EN[k]; if (e.innerHTML !== v) e.innerHTML = v; });
    document.title = lang === 'fr' && FR.title ? FR.title : enTitle;
    if (md) md.content = lang === 'fr' && FR.meta ? FR.meta : enMeta;
    $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    const nav = $('.language-switch');
    if (nav) nav.setAttribute('aria-label', lang === 'fr' ? 'Langue' : 'Language');
    if (o.onLang) o.onLang(lang);
    dirty = true;
  };
  $$('[data-lang]').forEach(b => b.addEventListener('click', () => {
    try { localStorage.setItem(KEY, b.dataset.lang); } catch { /* the choice is optional */ }
    setLang(b.dataset.lang);
  }));

  /* ---- contact (the address is never written in full in the page), year ---- */
  $$('[data-mail-user]').forEach(a => { a.href = 'mailto:' + a.dataset.mailUser + '@' + a.dataset.mailDomain; });
  const yr = $('#year');
  if (yr) yr.textContent = new Date().getFullYear();

  /* ---- sections: heights are written in viewport heights (data-h="250" = 2.5 screens) ---- */
  const secs = [], byId = {};
  let off = 0;
  $$('main section[data-id]').forEach((el, i) => {
    const h = +el.dataset.h || 100;
    el.style.height = `calc(${h}*var(--vh))`;
    const z = { id: el.dataset.id, i, el, a: off / 100, h: h / 100, theme: el.dataset.theme || '' };
    secs.push(z); byId[z.id] = z; off += h;
  });
  const total = off / 100;
  const at = (id, f = 0) => { const z = byId[id]; if (!z) throw Error('unknown section ' + id); return z.a + z.h * f; };

  /* ---- viewport: W and H are stable on phones (the address bar folding away is ignored) ---- */
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;top:0;left:0;width:0;height:calc(100*var(--vh));visibility:hidden;pointer-events:none';
  document.body.append(probe);
  const cv = o.canvas || null, budget = o.maxPixels || 4.6e6;
  let W = 0, H = 0, dpr = 1, q = 1, small = false;
  const view = () => ({ w: W, h: H, dpr, small, q });
  const size = () => {
    W = root.clientWidth;
    H = probe.offsetHeight || innerHeight;
    small = W <= 800;
    dpr = Math.min(window.devicePixelRatio || 1, o.maxDpr || 2, Math.sqrt(budget / (W * H))) * q;
    if (cv && o.autosize !== false) { cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr)); }
    if (o.resize) o.resize(view());
    dirty = true;
  };
  addEventListener('resize', () => {
    if (small && root.clientWidth === W && Math.abs((probe.offsetHeight || innerHeight) - H) < 2) return;
    size();
  });

  /* ---- scrolling: wheel and keys are smoothed here, also when the system asks for reduced motion
          (without it every wheel notch is a jump). Touch stays native. ---- */
  let goal = scrollY, cur = scrollY, own = false, glide = false;
  const maxY = () => Math.max(0, root.scrollHeight - innerHeight);
  const push = d => { if (!glide) cur = goal = scrollY; glide = true; goal = clamp(goal + d, 0, maxY()); };
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.defaultPrevented) return;
    e.preventDefault();
    push(e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? innerHeight : 1));
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target, typing = el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName), press = el && /^(BUTTON|A)$/.test(el.tagName);
    if (typing) return;
    const page = innerHeight * 0.9;
    const d = { ArrowDown: 90, ArrowUp: -90, PageDown: page, PageUp: -page }[e.key];
    if (d !== undefined) { e.preventDefault(); push(d); }
    else if (e.key === ' ' && !press) { e.preventDefault(); push(e.shiftKey ? -page : page); }
    else if (e.key === 'Home') { e.preventDefault(); push(-1e9); }
    else if (e.key === 'End') { e.preventDefault(); push(1e9); }
  });
  addEventListener('scroll', () => { if (own || (glide && Math.abs(scrollY - cur) < 3)) return; glide = false; cur = goal = scrollY; }, { passive: true });
  for (const t of ['pointerdown', 'touchstart']) addEventListener(t, () => { glide = false; cur = goal = scrollY; }, { passive: true });

  /* ---- theme of the fixed header (light or dark ink), driven by data-theme on the sections ---- */
  const tc = $('meta[name="theme-color"]');
  let theme = '';
  const setTheme = t => { if (t && t !== theme) { theme = t; root.dataset.theme = t; } };
  const setThemeColor = c => { if (tc && tc.content !== c) tc.content = c; };

  /* ---- frame loop ---- */
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const bar = $('.progress i'), hint = $('.scroll-hint');
  let T = 0, frozen = null, last = 0, slow = 0, frames = 0, vel = 0, prevS = 0;
  const st = { secs, total, at };
  const frame = now => {
    requestAnimationFrame(frame);
    const raw = now - last, dt = Math.min(0.05, raw / 1000);
    last = now;
    if (document.hidden) return;
    T += calm.matches ? dt * 0.5 : dt;
    if (glide) {
      cur += (goal - cur) * (1 - Math.exp(-dt * 11));
      if (Math.abs(goal - cur) < 0.4) cur = goal;
      own = true; scrollTo(0, cur); own = false;
      if (cur === goal) glide = false;
    }
    const s = scrollY / H, c = s + 0.5;
    let k = 0;
    while (k < secs.length - 1 && c >= secs[k + 1].a) k++;
    vel += ((s - prevS) / Math.max(dt, 0.001) - vel) * 0.2;
    prevS = s;
    st.s = s;                 // top of the viewport, in screens
    st.c = c;                 // centre of the viewport, in screens
    st.p = clamp(scrollY / Math.max(1, maxY()));   // whole page, 0..1
    st.k = k;                 // index of the section under the centre of the viewport
    st.id = secs[k] ? secs[k].id : '';
    st.u = secs[k] ? clamp((c - secs[k].a) / secs[k].h) : 0;   // progress of the centre through that section
    st.t = frozen ?? T;       // slow clock in seconds (half speed under reduced motion)
    st.dt = dt; st.v = vel; st.w = W; st.h = H; st.dpr = dpr; st.small = small;
    st.calm = calm.matches; st.lang = lang; st.dirty = dirty;
    dirty = false;
    // header ink follows the section that sits under the header
    let hk = 0;
    const hs = s + 0.04;
    while (hk < secs.length - 1 && hs >= secs[hk + 1].a) hk++;
    if (secs[hk] && secs[hk].theme) setTheme(secs[hk].theme);
    // each section near the viewport gets --u (progress of the viewport centre through it) and classes
    for (const z of secs) {
      const near = c > z.a - 1 && c < z.a + z.h + 1;
      if (!near) { if (z.near) { z.near = false; z.el.classList.remove('near', 'on'); } continue; }
      const u = (c - z.a) / z.h;
      if (!z.near) { z.near = true; z.el.classList.add('near'); }
      const on = u >= 0 && u < 1;
      if (on !== z.on) { z.on = on; z.el.classList.toggle('on', on); }
      if (Math.abs(u - (z.u ?? 9)) > 0.002) { z.u = u; z.el.style.setProperty('--u', u.toFixed(4)); }
    }
    if (o.frame) o.frame(st);
    if (bar) bar.style.transform = `scaleY(${st.p})`;
    if (hint) hint.style.opacity = scrollY < 60 ? 1 : 0;
    frames++;
    if (frames === 3) { root.classList.add('ready'); window.__ready = true; }
    // if the machine struggles, lower the resolution, never the responsiveness
    if (frames > 3 && raw > 24 && raw < 120) { if (++slow > 24 && q > 0.5) { q = Math.max(0.5, q - 0.17); slow = 0; size(); } }
    else slow = Math.max(0, slow - 0.5);
  };

  /* ---- hooks for the capture tool (outils/cap.py) ---- */
  const jump = y => { scrollTo(0, y); glide = false; cur = goal = scrollY; dirty = true; return scrollY; };
  window.__at = (id, f = 0) => jump(at(id, f) * H);
  window.__p = p => jump(p * maxY());
  window.__time = t => { frozen = t == null ? null : +t; dirty = true; };
  window.__info = () => ({ secs: secs.map(z => ({ id: z.id, a: z.a, h: z.h })), total, lang, w: W, h: H, dpr, q, calm: calm.matches });
  window.__q = () => [q, dpr, W, H];
  addEventListener('error', e => { window.__err = String(e.message || e); });
  addEventListener('unhandledrejection', e => { window.__err = String((e.reason && e.reason.message) || e.reason); });

  const api = {
    secs, total, at, view, setTheme, setThemeColor, setLang,
    get lang() { return lang; },
    tr: (en, fr) => (lang === 'fr' ? fr : en),
    invalidate: () => { dirty = true; },
  };

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
  setLang(saved === 'fr' ? 'fr' : 'en');
  size();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { dirty = true; if (o.fonts) o.fonts(); });
  const go = () => requestAnimationFrame(t => { last = t; frame(t); });
  if (o.ready && o.ready.then) o.ready.then(go, e => { window.__err = String(e); go(); });
  else go();
  return api;
}
