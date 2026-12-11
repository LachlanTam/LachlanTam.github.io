// Scroll-driven walkthrough of the gait pipeline.
// The signal is simulated, but the filter (2nd-order Butterworth, 4.5 Hz, zero-phase),
// the sample-rate estimate and the spectrum are computed here for real.
(() => {
  const { reduce, css, $, $$, fitCanvas } = window.LT;

  // ---------- deterministic randomness ----------
  let seed = 20261111;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const randn = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());

  // ---------- simulate 10 s of walking with one turn ----------
  const T = 10, FS = 100, TURN = [4.35, 5.95];
  const t = [];
  for (let x = 0; x < T; ) { t.push(x); x += 0.01 + randn() * 0.0012 + (rnd() < .01 ? 0.01 : 0); }
  const N = t.length;
  const inTurn = (x) => x > TURN[0] && x < TURN[1];
  const turnW = (x) => { const c = (TURN[0] + TURN[1]) / 2, w = (TURN[1] - TURN[0]) / 2; const u = (x - c) / w; return Math.abs(u) < 1 ? Math.pow(Math.cos(u * Math.PI / 2), 2) : 0; };

  // per-stride frequency with natural variability
  const strideF = []; for (let k = 0; k < 14; k++) strideF.push(0.95 * (1 + randn() * 0.025));
  const phase = new Float64Array(N);
  for (let i = 1; i < N; i++) { const k = Math.floor(phase[i - 1]); phase[i] = phase[i - 1] + (t[i] - t[i - 1]) * strideF[k] * (1 - .25 * turnW(t[i])); }
  phase.forEach((p, i) => { phase[i] = p + 0.3; });

  // periodic Catmull-Rom through control points: max at OTO (.12), falling zero at OIC (.5), trough at TO (.62)
  const CP = [[0, .55], [.12, 1], [.3, .55], [.5, 0], [.62, -1.5], [.78, -.55], [.92, .15]];
  const thigh = (p) => {
    p -= Math.floor(p);
    const n = CP.length; let k = n - 1;
    for (let j = 0; j < n; j++) if (CP[j][0] <= p) k = j;
    const get = (j) => { const m = ((j % n) + n) % n, wrap = Math.floor(j / n); return [CP[m][0] + wrap, CP[m][1]]; };
    const p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
    const u = (p - p1[0]) / (p2[0] - p1[0]);
    const y = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (-a + 3 * b - 3 * c + d) * u * u * u);
    return y(p0[1], p1[1], p2[1], p3[1]);
  };
  const g = (x, mu, s) => Math.exp(-((x - mu) ** 2) / (2 * s * s));

  // event times from phase crossings
  const ev = { IC: [], OTO: [], OIC: [], TO: [] };
  const PH = { IC: 0, OTO: .12, OIC: .5, TO: .62 };
  for (let i = 1; i < N; i++) for (const [k, ph] of Object.entries(PH)) {
    const a = phase[i - 1] - ph, b = phase[i] - ph;
    if (Math.floor(a) !== Math.floor(b)) { const x = t[i - 1] + (t[i] - t[i - 1]) * ((Math.ceil(a) - a) / (b - a)); ev[k].push(x); }
  }

  const accClean = new Float64Array(N), gyrClean = new Float64Array(N), yaw = new Float64Array(N), accRaw = new Float64Array(N), gyrRaw = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const x = t[i], p = phase[i], tw = turnW(x);
    let a = .18 * Math.sin(2 * Math.PI * 2 * p + .4);
    for (const e of ev.IC) { a += 1.15 * g(x, e, .011) - .45 * g(x, e - .045, .022) + .25 * g(x, e + .03, .015); }
    for (const e of ev.OIC) { a += .45 * g(x, e, .014); }
    gyrClean[i] = (2.1 * thigh(p) * (1 - .45 * tw) + tw * .6 * Math.sin(x * 9)) ;
    accClean[i] = a * (1 - .5 * tw) + tw * .3 * Math.sin(x * 13);
    yaw[i] = 3.1 * tw + .12 * Math.sin(2 * Math.PI * p) + randn() * .05;
    const rustle = (Math.sin(x * 2 * Math.PI * 13) * .5 + .5) * (Math.sin(x * 1.3) * .5 + .5);
    accRaw[i] = accClean[i] + randn() * .09 + rustle * .14 * Math.sin(x * 2 * Math.PI * 17);
    gyrRaw[i] = gyrClean[i] + randn() * .22 + rustle * .3 * Math.sin(x * 2 * Math.PI * 11);
  }
  // keep only events on the straight sections
  for (const k in ev) ev[k] = ev[k].filter((x) => !inTurn(x) && x > .15 && x < T - .15);

  // ---------- real processing ----------
  const gaps = []; for (let i = 1; i < N; i++) gaps.push((t[i] - t[i - 1]) * 1000);
  const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  const fsEst = 1000 / median;

  const butter = (fc, fs) => { const K = Math.tan(Math.PI * fc / fs), q = Math.SQRT2, n = 1 / (1 + q * K + K * K); const b0 = K * K * n; return { b: [b0, 2 * b0, b0], a: [2 * (K * K - 1) * n, (1 - q * K + K * K) * n] }; };
  const F = butter(4.5, fsEst);
  const lfilter = (x) => { const y = new Float64Array(x.length); let x1 = x[0], x2 = x[0], y1 = x[0], y2 = x[0];
    for (let i = 0; i < x.length; i++) { const v = F.b[0] * x[i] + F.b[1] * x1 + F.b[2] * x2 - F.a[0] * y1 - F.a[1] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const filtfilt = (x) => { const pad = 60, n = x.length, ext = new Float64Array(n + 2 * pad);
    for (let i = 0; i < pad; i++) { ext[i] = 2 * x[0] - x[pad - i]; ext[n + pad + i] = 2 * x[n - 1] - x[n - 2 - i]; }
    ext.set(x, pad); let y = lfilter(ext); y.reverse(); y = lfilter(y); y.reverse(); return y.slice(pad, pad + n); };
  const accF = filtfilt(accRaw), gyrF = filtfilt(gyrRaw), gyrLag = lfilter(gyrRaw);

  // power spectrum of the straight-walking thigh signal
  const PSD = []; let pmax = 0;
  for (let f = 0.1; f <= 4; f += 0.02) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) { if (inTurn(t[i])) continue; const w = 2 * Math.PI * f * t[i]; re += gyrF[i] * Math.cos(w); im -= gyrF[i] * Math.sin(w); }
    const p = re * re + im * im; PSD.push([f, p]); pmax = Math.max(pmax, p);
  }
  const peak = PSD.reduce((a, b) => (b[1] > a[1] ? b : a));

  // where an event sits on a series
  const at = (arr, x) => { let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; (t[m] < x ? (lo = m) : (hi = m)); } const u = (x - t[lo]) / (t[hi] - t[lo] || 1); return arr[lo] + (arr[hi] - arr[lo]) * u; };

  // illustrative video timing errors: toe-off tight, heel strike scattered
  const vidTO = ev.TO.map(() => randn() * 9), vidIC = ev.IC.map(() => 28 + randn() * 26);

  // ---------- drawing ----------
  const cv = $('#sig');
  let W = 0, H = 0;
  const ctx = fitCanvas(cv, (w, h) => { W = w; H = h; });
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (x) => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;

  const titles = ['raw sensor stream', 'sample-rate check', 'zero-phase low-pass filter', 'turns removed', 'power spectrum', 'toe-off detection', 'the other leg', 'heel-strike impact', 'one full gait cycle', 'against frame-by-frame video'];
  const dots = $('#dots'); titles.forEach(() => dots.appendChild(document.createElement('i')));
  const steps = $$('.step');

  let s = 0, target = 0;
  const readScroll = () => {
    const mid = innerHeight * (innerWidth < 900 ? .72 : .55);
    let k = 0;
    steps.forEach((el, j) => { if (el.getBoundingClientRect().top < mid) k = j; });
    const r = steps[k].getBoundingClientRect();
    target = clamp(k + clamp((mid - r.top) / r.height), 0, steps.length - .001);
    if (steps[0].getBoundingClientRect().top > mid) target = 0;
  };
  addEventListener('scroll', readScroll, { passive: true }); addEventListener('resize', readScroll); readScroll();

  const draw = () => {
    const C = { ink: css('--ink'), soft: css('--ink-soft'), line: css('--line'), cobalt: css('--cobalt'), amber: css('--amber'), green: css('--green'), paper: css('--card'), paper2: css('--paper-2') };
    const A = (k) => ease(clamp((s - k) * 1.7));                       // appears during step k, stays
    const B = (k) => Math.min(A(k), 1 - clamp((s - k - 1) * 2.2));     // only during step k
    ctx.clearRect(0, 0, W, H);
    const L = W < 560 ? 46 : 92, R = 14;
    const X = (x) => L + (x / T) * (W - L - R);
    const lanes = {
      acc: { y0: H * .10, y1: H * .36, sc: H * .085, lbl: 'accel', unit: 'g' },
      gyr: { y0: H * .42, y1: H * .78, sc: H * .072, lbl: W < 560 ? 'thigh' : 'thigh swing', unit: 'rad/s' },
      yaw: { y0: H * .83, y1: H * .96, sc: H * .03, lbl: 'yaw', unit: 'rad/s' },
    };
    for (const l of Object.values(lanes)) l.mid = (l.y0 + l.y1) / 2;
    lanes.yaw.mid = lanes.yaw.y1 - 6;

    // lane frames and labels
    ctx.font = `500 ${W < 560 ? 9 : 11}px "JetBrains Mono", monospace`;
    for (const l of Object.values(lanes)) {
      ctx.fillStyle = C.soft; ctx.globalAlpha = .9;
      ctx.fillText(l.lbl, 10, l.y0 + 12);
      if (W >= 560) { ctx.globalAlpha = .55; ctx.fillText(l.unit, 10, l.y0 + 26); }
      ctx.globalAlpha = 1; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(L, l.mid + .5); ctx.lineTo(W - R, l.mid + .5); ctx.stroke();
    }
    // seconds
    ctx.fillStyle = C.soft; ctx.globalAlpha = .6;
    for (let x = 0; x <= T; x += 2) ctx.fillText(x + ' s', X(x) - 6, H - 2);
    ctx.globalAlpha = 1;

    const m = A(2); // raw -> filtered
    const series = (arr, lane, col, wdt, alpha) => {
      ctx.beginPath();
      for (let i = 0; i < N; i++) { const x = X(t[i]), y = lane.mid - arr[i] * lane.sc; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = col; ctx.lineWidth = wdt; ctx.globalAlpha = alpha; ctx.stroke(); ctx.globalAlpha = 1;
    };
    const mix = (a, b) => { const o = new Float64Array(N); for (let i = 0; i < N; i++) o[i] = a[i] + (b[i] - a[i]) * m; return o; };

    // double-support bands (behind everything)
    const ds = A(8);
    if (ds > 0) {
      ctx.fillStyle = C.amber; ctx.globalAlpha = .13 * ds;
      for (const ic of ev.IC) { const oto = ev.OTO.find((x) => x > ic && x - ic < .5); if (oto) ctx.fillRect(X(ic), lanes.acc.y0, X(oto) - X(ic), lanes.gyr.y1 - lanes.acc.y0); }
      for (const oic of ev.OIC) { const to = ev.TO.find((x) => x > oic && x - oic < .5); if (to) ctx.fillRect(X(oic), lanes.acc.y0, X(to) - X(oic), lanes.gyr.y1 - lanes.acc.y0); }
      ctx.globalAlpha = 1;
    }

    // lagged one-way filter ghost
    const gh = B(2);
    if (gh > 0) { ctx.setLineDash([5, 4]); series(gyrLag, lanes.gyr, C.amber, 1.6, .9 * gh); ctx.setLineDash([]); }

    series(mix(accRaw, accF), lanes.acc, C.ink, 1.1 + m * .5, .55 + m * .35);
    series(mix(gyrRaw, gyrF), lanes.gyr, C.ink, 1.1 + m * .7, .55 + m * .4);
    series(yaw, lanes.yaw, C.ink, 1.1, .6);

    // turn band
    const tb = A(3);
    if (tb > 0) {
      const x0 = X(TURN[0]), x1 = X(TURN[1]);
      ctx.fillStyle = C.paper; ctx.globalAlpha = .78 * tb; ctx.fillRect(x0, lanes.acc.y0 - 4, x1 - x0, lanes.yaw.y1 - lanes.acc.y0 + 8); ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath(); ctx.rect(x0, lanes.acc.y0 - 4, x1 - x0, lanes.yaw.y1 - lanes.acc.y0 + 8); ctx.clip();
      ctx.strokeStyle = C.soft; ctx.globalAlpha = .18 * tb; ctx.lineWidth = 1;
      for (let x = x0 - H; x < x1; x += 9) { ctx.beginPath(); ctx.moveTo(x, lanes.yaw.y1 + 4); ctx.lineTo(x + H, lanes.acc.y0 - 4 - H * .0); ctx.stroke(); }
      ctx.restore(); ctx.globalAlpha = 1;
      series.call(null, yaw.map((v, i) => (inTurn(t[i]) ? v : NaN)), lanes.yaw, C.cobalt, 2, tb);
      ctx.fillStyle = C.soft; ctx.globalAlpha = tb; ctx.font = '600 16px Caveat, cursive';
      ctx.textAlign = 'center'; ctx.fillText('turn: discarded', (x0 + x1) / 2, lanes.gyr.mid); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }

    // markers
    const mark = (list, lane, arr, col, k, label, r = 4.5, dy = -14) => {
      const p = A(k); if (p <= 0) return;
      const n = Math.ceil(list.length * p);
      list.slice(0, n).forEach((x, j) => {
        const fade = clamp(list.length * p - j);
        const y = lane.mid - at(arr, x) * lane.sc;
        ctx.globalAlpha = .28 * fade; ctx.strokeStyle = col; ctx.setLineDash([2, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X(x) + .5, lane.y0); ctx.lineTo(X(x) + .5, lane.y1); ctx.stroke(); ctx.setLineDash([]);
        ctx.globalAlpha = fade; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), y, r * (0.6 + .4 * fade), 0, 7); ctx.fill();
        ctx.strokeStyle = C.paper; ctx.lineWidth = 1.5; ctx.stroke();
        if (j === 1) { ctx.font = `700 ${W < 560 ? 14 : 17}px Caveat, cursive`; ctx.textAlign = 'center'; ctx.fillText(label, X(x), y + dy); ctx.textAlign = 'left'; }
      });
      ctx.globalAlpha = 1;
    };

    // heel strike: windows on the raw signal
    const ic = A(7);
    if (ic > 0) {
      const n = Math.ceil(ev.IC.length * ic);
      ev.IC.slice(0, n).forEach((e, j) => {
        const f = clamp(ev.IC.length * ic - j), x0 = X(e - .055), x1 = X(e + .03);
        ctx.fillStyle = C.cobalt; ctx.globalAlpha = .14 * f; ctx.fillRect(x0, lanes.acc.y0, x1 - x0, lanes.acc.y1 - lanes.acc.y0);
        ctx.beginPath();
        for (let i = 0; i < N; i++) { if (t[i] < e - .055 || t[i] > e + .03) continue; const x = X(t[i]), y = lanes.acc.mid - accRaw[i] * lanes.acc.sc; ctx.lineTo(x, y); }
        ctx.strokeStyle = C.cobalt; ctx.globalAlpha = f; ctx.lineWidth = 1.4; ctx.stroke();
        // braking dip
        ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(X(e - .045), lanes.acc.mid - at(accF, e - .045) * lanes.acc.sc, 3, 0, 7); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    mark(ev.TO, lanes.gyr, gyrF, C.amber, 5, 'TO', 4.5, 24);
    mark(ev.OTO, lanes.gyr, gyrF, C.green, 6, 'OTO', 4, -12);
    mark(ev.OIC, lanes.gyr, gyrF, C.green, 6.3, 'OIC', 4, -12);
    mark(ev.IC, lanes.acc, accRaw, C.cobalt, 7, 'IC', 4.5, -10);

    // minimum-spacing bracket for toe-offs
    const sp = B(5);
    if (sp > 0 && ev.TO.length > 1) {
      const a = X(ev.TO[0]), b = a + (X(.65 / peak[0]) - X(0)), y = lanes.gyr.y1 + 4;
      ctx.strokeStyle = C.amber; ctx.globalAlpha = sp; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(a, y - 5); ctx.lineTo(a, y); ctx.lineTo(b, y); ctx.lineTo(b, y - 5); ctx.stroke();
      ctx.fillStyle = C.amber; ctx.font = '600 15px Caveat, cursive'; ctx.fillText('≥ 0.65 stride', a + 4, y + 15); ctx.globalAlpha = 1;
    }

    // one-cycle label
    if (ds > 0 && ev.IC.length > 2) {
      const a = X(ev.IC[2]), b = X(ev.IC[3]), y = lanes.gyr.y1 + 8;
      ctx.globalAlpha = ds; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(a, y - 5); ctx.lineTo(a, y); ctx.lineTo(b, y); ctx.lineTo(b, y - 5); ctx.stroke();
      ctx.fillStyle = C.ink; ctx.font = '600 16px Caveat, cursive'; ctx.textAlign = 'center'; ctx.fillText('one stride', (a + b) / 2, y + 16); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    }

    // insets
    const inset = (alpha, title, w, h, body) => {
      if (alpha <= 0) return;
      const iw = Math.min(w, W - L - 20), ih = h, x = W - R - iw - 6, y = lanes.acc.y0 + 6 + (1 - alpha) * 10;
      ctx.globalAlpha = alpha; ctx.fillStyle = C.paper; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x, y, iw, ih, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.soft; ctx.font = '500 10.5px "JetBrains Mono", monospace'; ctx.fillText(title, x + 12, y + 18);
      body(x + 12, y + 28, iw - 24, ih - 40); ctx.globalAlpha = 1;
    };

    inset(B(1), 'gaps between timestamps', 260, 150, (x, y, w, h) => {
      const bins = new Array(24).fill(0); gaps.forEach((gp) => { const b = Math.floor((gp - 7) / .5); if (b >= 0 && b < 24) bins[b]++; });
      const mx = Math.max(...bins);
      bins.forEach((v, j) => { const bh = (v / mx) * (h - 26); ctx.fillStyle = C.ink; ctx.globalAlpha *= 1; ctx.fillRect(x + j * (w / 24) + 1, y + h - 22 - bh, w / 24 - 2, bh); });
      const mxp = x + ((median - 7) / 12) * w;
      ctx.strokeStyle = C.cobalt; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mxp, y); ctx.lineTo(mxp, y + h - 20); ctx.stroke();
      ctx.fillStyle = C.cobalt; ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillText(`median ${median.toFixed(1)} ms → ${fsEst.toFixed(1)} Hz`, x, y + h - 4);
    });

    inset(B(4), 'power spectral density · thigh swing', 280, 160, (x, y, w, h) => {
      ctx.beginPath();
      PSD.forEach(([f, p], j) => { const px = x + (f / 4) * w, py = y + h - 22 - Math.sqrt(p / pmax) * (h - 30); j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
      const px = x + (peak[0] / 4) * w;
      ctx.fillStyle = C.cobalt; ctx.beginPath(); ctx.arc(px, y + 8, 4, 0, 7); ctx.fill();
      ctx.font = '600 15px Caveat, cursive'; ctx.fillText(`stride ${peak[0].toFixed(2)} Hz`, px + 8, y + 12);
      ctx.fillStyle = C.soft; ctx.font = '500 10px "JetBrains Mono", monospace';
      [0, 1, 2, 3, 4].forEach((f) => ctx.fillText(f + ' Hz', x + (f / 4) * w - 8, y + h - 6));
    });

    inset(B(9) || (s > 9 ? A(9) : 0), 'phone minus video, ms (illustrative)', 300, 150, (x, y, w, h) => {
      const sx = (ms) => x + 40 + ((ms + 100) / 200) * (w - 48);
      ctx.fillStyle = C.green; ctx.globalAlpha *= .18; ctx.fillRect(sx(-25), y, sx(25) - sx(-25), h - 18); ctx.globalAlpha = Math.min(1, A(9));
      ctx.strokeStyle = C.line; ctx.beginPath(); ctx.moveTo(sx(0), y); ctx.lineTo(sx(0), y + h - 18); ctx.stroke();
      const row = (vals, yy, col, lbl) => { ctx.fillStyle = C.soft; ctx.font = '500 11px "JetBrains Mono", monospace'; ctx.fillText(lbl, x, yy + 4); ctx.fillStyle = col; vals.forEach((v, j) => { ctx.beginPath(); ctx.arc(sx(v), yy + ((j % 3) - 1) * 4, 3.4, 0, 7); ctx.fill(); }); };
      row(vidTO, y + (h - 18) * .3, C.amber, 'TO');
      row(vidIC, y + (h - 18) * .72, C.cobalt, 'IC');
      ctx.fillStyle = C.soft; ctx.font = '500 10px "JetBrains Mono", monospace';
      [-100, 0, 100].forEach((v) => ctx.fillText(String(v), sx(v) - 8, y + h - 4));
      ctx.fillStyle = C.green; ctx.font = '600 14px Caveat, cursive'; ctx.fillText('criterion', sx(-25), y + 10);
    });
  };

  // ---------- loop ----------
  let last = -1;
  const loop = () => {
    requestAnimationFrame(loop);
    s = reduce ? target : s + (target - s) * .12;
    if (Math.abs(s - last) < .0005) return;
    last = s;
    const k = Math.floor(s + .25);
    $('#fig-title').textContent = titles[Math.min(k, titles.length - 1)];
    [...dots.children].forEach((d, j) => { d.className = j === Math.min(k, 9) ? 'on' : j < k ? 'done' : ''; });
    steps.forEach((el, j) => el.classList.toggle('active', j === Math.min(Math.floor(target + .3), 9)));
    draw();
  };
  requestAnimationFrame(loop);
  addEventListener('resize', () => { last = -1; });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { last = -1; });
})();
