// A small taste of AnotherMonitor: pressure-ish ink, pens, paper, undo, and hold-still shape snapping.
(() => {
  const { css, $, $$, inkState, fitCanvas } = window.LT;
  const demo = $('#demo'), cv = $('#pad'), toast = $('#toast');
  let W = 0, H = 0;
  const ctx = fitCanvas(cv, (w, h) => { W = w; H = h; redraw(); });
  const strokes = [];
  let pen = 'fountain', colVar = '--ink', cur = null, holdTimer = null, lastMove = 0;

  $$('.swatch-btn').forEach((b) => { b.style.background = `var(${b.dataset.col})`; });
  const pick = (sel, attr, set) => $$(sel).forEach((b) => b.addEventListener('click', () => {
    $$(sel).forEach((o) => o.setAttribute('aria-pressed', o === b)); set(b.dataset[attr]);
  }));
  pick('[data-pen]', 'pen', (v) => { pen = v; });
  pick('[data-col]', 'col', (v) => { colVar = v; });
  pick('[data-paper]', 'paper', (v) => { demo.classList.remove('lined', 'blank'); if (v !== 'dotted') demo.classList.add(v); });
  $('#undo').addEventListener('click', () => { strokes.pop(); redraw(); });
  $('#clear').addEventListener('click', () => { strokes.length = 0; redraw(); });

  const say = (msg) => { toast.textContent = msg; toast.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove('show'), 1300); };

  const widthAt = (s, i) => {
    const p = s.pts[i], q = s.pts[i - 1] || p;
    if (s.pen === 'highlighter') return 18;
    if (s.pen === 'ballpoint') return 2.2;
    const speed = Math.hypot(p.x - q.x, p.y - q.y) / Math.max(p.t - q.t, 1);
    const pr = p.p > 0 && p.p !== .5 ? p.p : 1 - Math.min(speed / 2.2, .75);
    return 1.2 + pr * 4.2;
  };

  const drawStroke = (s) => {
    ctx.save();
    ctx.lineCap = s.pen === 'highlighter' ? 'butt' : 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = css(s.col);
    ctx.globalAlpha = s.pen === 'highlighter' ? .28 : 1;
    if (s.pen === 'highlighter') ctx.globalCompositeOperation = matchMedia('(prefers-color-scheme: dark)').matches ? 'screen' : 'multiply';
    if (s.shape) {
      ctx.lineWidth = s.pen === 'highlighter' ? 18 : s.pen === 'ballpoint' ? 2.2 : 3;
      ctx.beginPath();
      if (s.shape.type === 'line') { ctx.moveTo(s.shape.a.x, s.shape.a.y); ctx.lineTo(s.shape.b.x, s.shape.b.y); }
      if (s.shape.type === 'circle') ctx.arc(s.shape.c.x, s.shape.c.y, s.shape.r, 0, Math.PI * 2);
      if (s.shape.type === 'rect') ctx.rect(s.shape.x, s.shape.y, s.shape.w, s.shape.h);
      ctx.stroke(); ctx.restore(); return;
    }
    const P = s.pts;
    if (P.length === 1) { ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(P[0].x, P[0].y, widthAt(s, 0) / 2, 0, 7); ctx.fill(); ctx.restore(); return; }
    if (s.pen === 'highlighter') {
      ctx.lineWidth = 18; ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.restore(); return;
    }
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], m0 = i > 1 ? { x: (P[i - 2].x + a.x) / 2, y: (P[i - 2].y + a.y) / 2 } : a, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      ctx.lineWidth = s.w[i] ?? (s.w[i] = widthAt(s, i));
      ctx.beginPath(); ctx.moveTo(m0.x, m0.y); ctx.quadraticCurveTo(a.x, a.y, m1.x, m1.y); ctx.stroke();
    }
    ctx.restore();
  };
  function redraw() {
    if (!W) return; ctx.clearRect(0, 0, W, H);
    if (!strokes.length && !cur) { ctx.fillStyle = css('--ink-soft'); ctx.globalAlpha = .5; ctx.font = '600 34px Caveat, cursive'; ctx.textAlign = 'center'; ctx.fillText('draw here ✎', W / 2, H / 2); ctx.textAlign = 'left'; ctx.globalAlpha = 1; }
    strokes.forEach(drawStroke); if (cur) drawStroke(cur);
  }

  // ---- shape recognition, on hold ----
  const recognise = (P) => {
    if (P.length < 8) return null;
    const a = P[0], b = P[P.length - 1];
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    if (chord / len > .9) return { type: 'line', a, b };
    if (chord / len < .22) {
      const xs = P.map((p) => p.x), ys = P.map((p) => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const c = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      const rs = P.map((p) => Math.hypot(p.x - c.x, p.y - c.y)), r = rs.reduce((u, v) => u + v, 0) / rs.length;
      const sd = Math.sqrt(rs.reduce((u, v) => u + (v - r) ** 2, 0) / rs.length);
      // a box spends its time near the bounding edges; a circle doesn't
      const nearEdge = P.filter((p) => Math.min(p.x - minX, maxX - p.x, p.y - minY, maxY - p.y) < (Math.min(maxX - minX, maxY - minY)) * .12).length / P.length;
      if (sd / r < .1) return { type: 'circle', c, r };
      if (nearEdge > .75) return { type: 'rect', x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      if (sd / r < .2) return { type: 'circle', c, r };
    }
    return null;
  };
  const armHold = () => {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!cur || cur.shape) return;
      const sh = recognise(cur.pts);
      if (sh) { cur.shape = sh; redraw(); say(`snapped to ${sh.type === 'rect' ? 'rectangle' : sh.type}`); }
    }, 480);
  };

  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now(), p: e.pointerType === 'pen' ? e.pressure : 0 }; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cur = { pen, col: colVar, pts: [pt(e)], w: [] }; redraw(); armHold(); });
  cv.addEventListener('pointermove', (e) => {
    if (!cur || cur.shape) return;
    const p = pt(e), q = cur.pts[cur.pts.length - 1];
    if (Math.hypot(p.x - q.x, p.y - q.y) < 1.5) return;
    cur.pts.push(p); lastMove = p.t; armHold(); redraw();
  });
  const end = () => { clearTimeout(holdTimer); if (cur) { strokes.push(cur); cur = null; redraw(); } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerenter', () => { inkState.paused = true; });
  cv.addEventListener('pointerleave', () => { inkState.paused = false; });
  addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'z') { strokes.pop(); redraw(); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw);

})();
