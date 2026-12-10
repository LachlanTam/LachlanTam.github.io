// Shared behaviour for the in-depth project pages: ink cursor, reveal on scroll, top bar.
window.LT = (() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  const yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  const bar = $('.topbar');
  if (bar) { const f = () => bar.classList.toggle('scrolled', scrollY > 40); addEventListener('scroll', f, { passive: true }); f(); }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  // fading fountain-pen trail; pages with their own drawing surface can pause it
  const ink = document.getElementById('ink');
  const state = { paused: false };
  if (ink && finePointer && !reduce) {
    const c = ink.getContext('2d');
    let pts = [];
    const size = () => { const d = Math.min(devicePixelRatio || 1, 2); ink.width = innerWidth * d; ink.height = innerHeight * d; c.setTransform(d, 0, 0, d, 0, 0); };
    size(); addEventListener('resize', size);
    addEventListener('pointermove', (e) => { if (!state.paused) pts.push({ x: e.clientX, y: e.clientY, t: performance.now() }); }, { passive: true });
    const life = 650;
    const loop = (now) => {
      requestAnimationFrame(loop);
      pts = pts.filter((p) => now - p.t < life);
      c.clearRect(0, 0, innerWidth, innerHeight);
      if (pts.length < 3) return;
      c.lineCap = 'round'; c.strokeStyle = css('--cobalt');
      for (let k = 1; k < pts.length - 1; k++) {
        const a = pts[k - 1], b = pts[k], n = pts[k + 1], age = (now - b.t) / life;
        c.globalAlpha = (1 - age) * .55;
        c.lineWidth = Math.max(.6, 3.2 - Math.hypot(b.x - a.x, b.y - a.y) * .08) * (1 - age * .6);
        c.beginPath(); c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); c.quadraticCurveTo(b.x, b.y, (b.x + n.x) / 2, (b.y + n.y) / 2); c.stroke();
      }
      c.globalAlpha = 1;
    };
    requestAnimationFrame(loop);
  }

  // a canvas that tracks its CSS size at device resolution
  const fitCanvas = (cv, onResize) => {
    const ctx = cv.getContext('2d');
    const r = () => {
      const d = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
      cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      onResize && onResize(w, h);
    };
    new ResizeObserver(r).observe(cv); // fires once after layout, then on every resize
    return ctx;
  };

  return { reduce, finePointer, css, $, $$, inkState: state, fitCanvas };
})();
