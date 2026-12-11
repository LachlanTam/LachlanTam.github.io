// A toy bus-stop planner: homes, draggable stops, k-means "optimise", and a greedy route to school.
(() => {
  const { reduce, css, $, fitCanvas, inkState } = window.LT;
  const cv = $('#map');
  let W = 0, H = 0;
  let homes = [], stops = [], school = { x: .88, y: .18 }, roads = [], drag = null, animT = 0;
  const ctx = fitCanvas(cv, (w, h) => { W = w; H = h; if (!homes.length) newSuburb(); draw(); });
  const SCALE = 2400; // metres across the map

  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function newSuburb() {
    homes = []; roads = [];
    const clusters = 4 + Math.floor(rnd() * 3);
    const centres = Array.from({ length: clusters }, () => ({ x: .1 + rnd() * .7, y: .2 + rnd() * .7, s: .05 + rnd() * .09 }));
    for (let i = 0; i < 170; i++) {
      const c = centres[Math.floor(rnd() * clusters)];
      const r = Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * c.s, a = rnd() * Math.PI * 2;
      homes.push({ x: Math.min(.97, Math.max(.03, c.x + Math.cos(a) * r)), y: Math.min(.95, Math.max(.06, c.y + Math.sin(a) * r)) });
    }
    for (let i = 0; i < 7; i++) roads.push({ v: rnd() < .5, p: .08 + rnd() * .84, w: rnd() * .02 });
    school = { x: .82 + rnd() * .12, y: .1 + rnd() * .15 };
    seedStops(+$('#k').value);
  }
  function seedStops(k) { stops = Array.from({ length: k }, (_, i) => ({ x: .12 + .76 * ((i + .5) / k), y: .5 + .25 * Math.sin(i * 2.1) })); }

  const nearest = (h) => { let b = 0, bd = 1e9; stops.forEach((s, j) => { const d = Math.hypot(h.x - s.x, (h.y - s.y) * H / W); if (d < bd) { bd = d; b = j; } }); return [b, bd]; };
  const route = () => {
    const left = stops.map((s, i) => i), order = [];
    let cur;
    // start from the stop furthest from school, end at school
    let far = 0, fd = -1; stops.forEach((s, i) => { const d = Math.hypot(s.x - school.x, s.y - school.y); if (d > fd) { fd = d; far = i; } });
    order.push(far); left.splice(left.indexOf(far), 1); cur = stops[far];
    while (left.length) { let b = 0, bd = 1e9; left.forEach((i, j) => { const d = Math.hypot(stops[i].x - cur.x, stops[i].y - cur.y); if (d < bd) { bd = d; b = j; } }); const i = left.splice(b, 1)[0]; order.push(i); cur = stops[i]; }
    return order;
  };
  const stats = () => {
    let sum = 0, mx = 0; homes.forEach((h) => { const d = nearest(h)[1] * SCALE; sum += d; mx = Math.max(mx, d); });
    const o = route(); let len = 0, p = stops[o[0]];
    o.slice(1).forEach((i) => { len += Math.hypot(stops[i].x - p.x, (stops[i].y - p.y) * H / W); p = stops[i]; });
    len += Math.hypot(school.x - p.x, (school.y - p.y) * H / W);
    $('#avg').textContent = Math.round(sum / homes.length) + ' m';
    $('#max').textContent = Math.round(mx) + ' m';
    $('#len').textContent = (len * SCALE / 1000).toFixed(1) + ' km';
    return o;
  };

  function draw() {
    if (!W) return;
    const C = { ink: css('--ink'), soft: css('--ink-soft'), line: css('--line'), cobalt: css('--cobalt'), amber: css('--amber'), green: css('--green'), card: css('--card'), paper2: css('--paper-2') };
    ctx.clearRect(0, 0, W, H);
    // roads
    ctx.strokeStyle = C.line; ctx.lineCap = 'round';
    roads.forEach((r) => { ctx.lineWidth = 7; ctx.beginPath(); if (r.v) { ctx.moveTo(r.p * W, 0); ctx.lineTo((r.p + r.w) * W, H); } else { ctx.moveTo(0, r.p * H); ctx.lineTo(W, (r.p + r.w) * H); } ctx.stroke(); });
    // walking links
    homes.forEach((h) => { const [j] = nearest(h); const s = stops[j]; ctx.strokeStyle = C.cobalt; ctx.globalAlpha = .12; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(h.x * W, h.y * H); ctx.lineTo(s.x * W, s.y * H); ctx.stroke(); });
    ctx.globalAlpha = 1;
    // route
    const o = stats();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 3.5; ctx.setLineDash([10, 8]); ctx.lineDashOffset = reduce ? 0 : -animT * 30;
    ctx.beginPath(); o.forEach((i, j) => { const s = stops[i]; j ? ctx.lineTo(s.x * W, s.y * H) : ctx.moveTo(s.x * W, s.y * H); }); ctx.lineTo(school.x * W, school.y * H); ctx.stroke(); ctx.setLineDash([]);
    // homes
    ctx.fillStyle = C.soft; homes.forEach((h) => { ctx.globalAlpha = .7; ctx.beginPath(); ctx.arc(h.x * W, h.y * H, 2.6, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
    // stops
    stops.forEach((s, i) => {
      ctx.fillStyle = C.cobalt; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, drag === i ? 12 : 10, 0, 7); ctx.fill();
      ctx.strokeStyle = C.card; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = C.card; ctx.font = '600 11px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(String(o.indexOf(i) + 1), s.x * W, s.y * H + 4); ctx.textAlign = 'left';
    });
    // school
    const sx = school.x * W, sy = school.y * H;
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.moveTo(sx - 14, sy + 10); ctx.lineTo(sx - 14, sy - 4); ctx.lineTo(sx, sy - 16); ctx.lineTo(sx + 14, sy - 4); ctx.lineTo(sx + 14, sy + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.ink; ctx.font = '700 18px Caveat, cursive'; ctx.fillText('school', sx - 22, sy + 30);
  }

  // dashes march along the route
  if (!reduce) { const loop = (now) => { animT = now / 1000; draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

  // k-means, animated one iteration at a time
  $('#opt').addEventListener('click', () => {
    let it = 0;
    const step = () => {
      const sums = stops.map(() => ({ x: 0, y: 0, n: 0 }));
      homes.forEach((h) => { const [j] = nearest(h); sums[j].x += h.x; sums[j].y += h.y; sums[j].n++; });
      let moved = 0;
      stops.forEach((s, j) => { if (!sums[j].n) return; const nx = sums[j].x / sums[j].n, ny = sums[j].y / sums[j].n; moved += Math.hypot(nx - s.x, ny - s.y); s.x = nx; s.y = ny; });
      draw();
      if (moved > .0005 && ++it < 30) setTimeout(step, reduce ? 0 : 260);
    };
    step();
  });
  $('#shuffle').addEventListener('click', () => { newSuburb(); draw(); });
  $('#k').addEventListener('input', (e) => { $('#kv').textContent = e.target.value; seedStops(+e.target.value); draw(); });

  // dragging stops
  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / W, y: (e.clientY - r.top) / H }; };
  cv.addEventListener('pointerdown', (e) => {
    const p = pos(e); let b = -1, bd = 1e9;
    stops.forEach((s, i) => { const d = Math.hypot((s.x - p.x) * W, (s.y - p.y) * H); if (d < bd) { bd = d; b = i; } });
    if (bd < 26) { drag = b; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag === null) { const p = pos(e); cv.style.cursor = stops.some((s) => Math.hypot((s.x - p.x) * W, (s.y - p.y) * H) < 26) ? 'grab' : 'default'; return; }
    const p = pos(e); stops[drag].x = Math.min(.98, Math.max(.02, p.x)); stops[drag].y = Math.min(.97, Math.max(.03, p.y)); draw();
  });
  const up = () => { drag = null; draw(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerenter', () => { inkState.paused = true; });
  cv.addEventListener('pointerleave', () => { inkState.paused = false; });
})();
