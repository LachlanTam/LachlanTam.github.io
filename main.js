// Lachlan Tam: personal site effects. Plain JavaScript, no libraries.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(pointer: fine)').matches;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  document.getElementById('yr').textContent = new Date().getFullYear();

  // ---- Name: split into letters that rise in one by one ----
  let i = 0;
  $$('[data-split]').forEach((el) => {
    const text = el.textContent;
    el.textContent = '';
    for (const c of text) {
      const s = document.createElement('span');
      s.className = 'ch';
      s.style.setProperty('--i', i++);
      s.textContent = c;
      s.setAttribute('aria-hidden', 'true');
      el.appendChild(s);
    }
  });

  // ---- Hero: a live three-axis accelerometer trace, like the phone in the gait study ----
  const trace = $('#trace');
  if (trace) {
    const ctx = trace.getContext('2d');
    let w, h, dpr;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = trace.clientWidth; h = trace.clientHeight;
      trace.width = w * dpr; trace.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize(); addEventListener('resize', resize);

    // cadence follows how fast the mouse moves: you "walk" faster
    let cadence = 1, target = 1, lastX = null, lastT = 0;
    addEventListener('pointermove', (e) => {
      const now = performance.now();
      if (lastX !== null) {
        const v = Math.abs(e.clientX - lastX) / Math.max(now - lastT, 1);
        target = Math.min(1 + v * 1.4, 2.4);
      }
      lastX = e.clientX; lastT = now;
    }, { passive: true });

    // one gait cycle: heel strike spike, loading dip, mid-stance, toe-off bump
    const gait = (p) => {
      p = p - Math.floor(p);
      const g = (x, mu, s) => Math.exp(-((x - mu) ** 2) / (2 * s * s));
      return 1.25 * g(p, .02, .018) - .55 * g(p, .09, .04) + .25 * Math.sin(p * Math.PI * 2) * .6
        + .7 * g(p, .6, .03) - .35 * g(p, .66, .05) + .9 * g(p, .52, .016);
    };
    const N = 360;
    const buf = { x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N) };
    const marks = []; // { idx, type }
    let phase = 0, head = 0, t0 = performance.now(), visible = true;

    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(trace);

    const sample = (dt) => {
      const prev = phase;
      phase += cadence * dt;
      const noise = () => (Math.random() - .5) * .12;
      buf.z[head] = gait(phase) + noise();
      buf.x[head] = .5 * gait(phase + .5) * .6 + Math.sin(phase * Math.PI * 2) * .25 + noise();
      buf.y[head] = .35 * Math.sin(phase * Math.PI * 4 + 1) + noise();
      const fp = prev - Math.floor(prev), fn = phase - Math.floor(phase);
      if (fn < fp) marks.push({ idx: head, type: 'IC' });
      if (fp < .52 && fn >= .52) marks.push({ idx: head, type: 'TO' });
      head = (head + 1) % N;
      for (let j = marks.length - 1; j >= 0; j--) if (marks[j].idx === head) marks.splice(j, 1);
    };
    for (let k = 0; k < N; k++) sample(1 / 120); // fill the window before the first frame

    const step = (now) => {
      requestAnimationFrame(step);
      if (!visible) return;
      const dt = Math.min((now - t0) / 1000, .05); t0 = now;
      cadence += (target - cadence) * .03;
      target += (1 - target) * .01;
      if (!reduce) { sample(dt / 2); sample(dt / 2); }
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      const ink = css('--ink'), cobalt = css('--cobalt'), amber = css('--amber'), line = css('--line');
      const mid = h * (w < 720 ? .8 : .5), amp = Math.min(h * (w < 720 ? .07 : .11), 84), dx = w / (N - 1);
      // grid
      ctx.strokeStyle = line; ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 80) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, h); ctx.stroke(); }
      const series = [[buf.x, cobalt, .35, -amp * 1.1], [buf.y, amber, .35, amp * .9], [buf.z, ink, .55, 0]];
      for (const [arr, col, alpha, off] of series) {
        ctx.beginPath();
        for (let k = 0; k < N; k++) {
          const v = arr[(head + k) % N];
          const x = k * dx, y = mid + off - v * amp;
          k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineWidth = col === ink ? 2 : 1.4; ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.font = '600 15px Caveat, cursive';
      for (const m of marks) {
        const k = (m.idx - head + N) % N, x = k * dx;
        ctx.globalAlpha = Math.min(k / 40, 1) * .8;
        ctx.strokeStyle = m.type === 'IC' ? cobalt : amber;
        ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(x, mid - amp * 2.2); ctx.lineTo(x, mid + amp * 1.6); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fillText(m.type === 'IC' ? 'heel strike' : 'toe-off', x + 5, mid - amp * 2.05);
      }
      ctx.globalAlpha = 1;
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = css('--ink-soft');
      ctx.fillText(`cadence ${(cadence * 60 * 2).toFixed(0)} steps/min`, w - 200, h - 24);
    };
    requestAnimationFrame(step);
  }

  // ---- Ink cursor: a fading pen stroke, a nod to AnotherMonitor ----
  const ink = $('#ink');
  if (ink && finePointer && !reduce) {
    const c = ink.getContext('2d');
    let pts = [], dpr = 1;
    const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); ink.width = innerWidth * dpr; ink.height = innerHeight * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener('resize', size);
    addEventListener('pointermove', (e) => pts.push({ x: e.clientX, y: e.clientY, t: performance.now() }), { passive: true });
    const life = 650;
    const loop = (now) => {
      requestAnimationFrame(loop);
      pts = pts.filter((p) => now - p.t < life);
      c.clearRect(0, 0, innerWidth, innerHeight);
      if (pts.length < 3) return;
      const col = css('--cobalt');
      c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
      for (let k = 1; k < pts.length - 1; k++) {
        const a = pts[k - 1], b = pts[k], n = pts[k + 1];
        const age = (now - b.t) / life;
        const speed = Math.hypot(b.x - a.x, b.y - a.y);
        c.globalAlpha = (1 - age) * .55;
        c.lineWidth = Math.max(.6, 3.2 - speed * .08) * (1 - age * .6); // slower = heavier, like a fountain pen
        c.beginPath();
        c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
        c.quadraticCurveTo(b.x, b.y, (b.x + n.x) / 2, (b.y + n.y) / 2);
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    requestAnimationFrame(loop);
  }

  // ---- Reveal on scroll ----
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { threshold: .15, rootMargin: '0px 0px -8% 0px' });
  $$('.reveal').forEach((el) => io.observe(el));

  // ---- Top bar and active section ----
  const bar = $('.topbar');
  const links = $$('.topbar nav a');
  const sections = links.map((a) => $(a.getAttribute('href')));
  const onScroll = () => {
    bar.classList.toggle('scrolled', scrollY > 40);
    let cur = -1;
    sections.forEach((s, k) => { if (s && s.getBoundingClientRect().top < innerHeight * .4) cur = k; });
    links.forEach((a, k) => a.classList.toggle('active', k === cur));
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ---- Misty: press her to make her jump ----
  const misty = $('#misty-hero');
  if (misty) {
    const img = $('img', misty);
    let busy = false;
    misty.addEventListener('click', () => {
      if (busy || reduce) return;
      busy = true;
      img.src = img.dataset.jump + '?t=' + Date.now();
      setTimeout(() => { img.src = img.dataset.idle; busy = false; }, 2000);
    });
  }

  // ---- Misty walks along the bottom as you scroll: she is the progress bar ----
  const walker = $('#walker');
  if (walker && !reduce) {
    let lastY = scrollY;
    const move = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? scrollY / max : 0;
      const x = -20 + p * (innerWidth - 70);
      walker.style.transform = `translateX(${x}px)`;
      walker.classList.toggle('flip', scrollY < lastY);
      walker.classList.toggle('hide', p < .04 || p > .97);
      lastY = scrollY;
    };
    addEventListener('scroll', () => requestAnimationFrame(move), { passive: true }); move();
  }

  // ---- Gait card: a simulated pocket signal with heel strikes and toe-offs marked ----
  const gaitSvg = $('.art-gait svg');
  if (gaitSvg) {
    const W = 600, H = 180, mid = 100;
    const g = (x, mu, s) => Math.exp(-((x - mu) ** 2) / (2 * s * s));
    const f = (p) => { p -= Math.floor(p); return 1.3 * g(p, .02, .02) - .6 * g(p, .1, .04) + .15 * Math.sin(p * 6.28) + .8 * g(p, .55, .02) - .3 * g(p, .62, .05); };
    let d = '';
    const cycles = 3.4;
    for (let x = 0; x <= W; x += 2) {
      const v = f((x / W) * cycles + .9) + Math.sin(x * .9) * .03;
      d += (x ? 'L' : 'M') + x + ' ' + (mid - v * 55).toFixed(1);
    }
    const path = $('.g-line', gaitSvg);
    path.setAttribute('d', d);
    const marks = $('.g-marks', gaitSvg);
    const ns = 'http://www.w3.org/2000/svg';
    for (let c = 0; c < 4; c++) {
      for (const [ph, cls, lbl] of [[.02, 'ic', 'IC'], [.55, 'to', 'TO']]) {
        const x = ((c + ph - .9) / cycles) * W;
        if (x < 4 || x > W - 4) continue;
        const l = document.createElementNS(ns, 'line');
        l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', 14); l.setAttribute('y2', 166); l.setAttribute('class', cls);
        const t = document.createElementNS(ns, 'text');
        t.setAttribute('x', x + 4); t.setAttribute('y', 26); t.setAttribute('class', cls); t.textContent = lbl;
        t.style.fill = cls === 'ic' ? 'var(--cobalt)' : 'var(--amber)';
        marks.append(l, t);
      }
    }
    if (!reduce) {
      const len = path.getTotalLength();
      path.style.strokeDasharray = len; path.style.strokeDashoffset = len;
      marks.style.opacity = 0; marks.style.transition = 'opacity .8s 2s';
      const card = gaitSvg.closest('.card');
      new IntersectionObserver(([e], o) => {
        if (!e.isIntersecting) return;
        path.style.transition = 'stroke-dashoffset 2.4s cubic-bezier(.5,.1,.3,1)';
        path.style.strokeDashoffset = 0; marks.style.opacity = 1; o.disconnect();
      }, { threshold: .3 }).observe(card);
    }
  }

  // ---- Modules card: the modules light up in turn ----
  const mods = $$('.mod');
  if (mods.length && !reduce) {
    let k = 0;
    setInterval(() => { mods.forEach((m) => m.classList.remove('lit')); mods[k++ % mods.length].classList.add('lit'); }, 1100);
  }

  // ---- Terminal cursor ----
  const term = $('.term');
  if (term) { const s = document.createElement('span'); s.className = 'cursor'; term.append('\n', Object.assign(document.createElement('span'), { className: 'p', textContent: '$ ' }), s); }

  // ---- Cards tilt towards the pointer ----
  if (finePointer && !reduce) {
    $$('.tilt').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
        const k = card.classList.contains('card-wide') ? 3 : 6;
        card.style.transform = `rotateY(${px * k}deg) rotateX(${-py * k}deg) translateZ(0)`;
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }

  // ---- Counters ----
  const cio = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      cio.unobserve(e.target);
      const el = e.target, end = +el.dataset.count;
      if (reduce) { el.textContent = end; continue; }
      const t0 = performance.now(), dur = 1400;
      const tick = (now) => {
        const p = Math.min((now - t0) / dur, 1), eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(end * eased);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }, { threshold: .5 });
  $$('[data-count]').forEach((el) => cio.observe(el));

  // ---- Gears turn with the scroll ----
  const gearPath = (teeth, R, r, hole) => {
    let d = '';
    for (let k = 0; k < teeth; k++) {
      const a = (k / teeth) * Math.PI * 2, s = Math.PI / teeth;
      const pts = [[a - s * .55, r], [a - s * .35, R], [a + s * .35, R], [a + s * .55, r], [a + s * 1.45, r]];
      pts.forEach(([ang, rad], j) => { d += (k === 0 && j === 0 ? 'M' : 'L') + (50 + Math.cos(ang) * rad).toFixed(2) + ' ' + (50 + Math.sin(ang) * rad).toFixed(2); });
    }
    d += 'Z M' + (50 + hole) + ' 50 A' + hole + ' ' + hole + ' 0 1 0 ' + (50 - hole) + ' 50 A' + hole + ' ' + hole + ' 0 1 0 ' + (50 + hole) + ' 50';
    return d;
  };
  const ga = $('.gear-a path'), gb = $('.gear-b path');
  if (ga) { ga.setAttribute('d', gearPath(18, 48, 42, 12)); gb.setAttribute('d', gearPath(11, 48, 40, 10)); }
  const robo = $('#robotics');
  if (robo && !reduce) {
    const ea = $('.gear-a'), eb = $('.gear-b');
    addEventListener('scroll', () => {
      const y = robo.getBoundingClientRect().top;
      ea.style.transform = `rotate(${y * .12}deg)`;
      eb.style.transform = `rotate(${-y * .12 * 18 / 11}deg)`; // meshed: opposite way, faster
    }, { passive: true });
  }

  // ---- Music: a playable saxophone phrase on a stave ----
  const notesG = $('#notes');
  if (notesG) {
    const ns = 'http://www.w3.org/2000/svg';
    // written pitches for alto sax; diatonic steps above E4 (bottom line)
    const names = ['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'];
    const semis = { E4: 4, F4: 5, G4: 7, A4: 9, B4: 11, C5: 12, D5: 14, E5: 16, F5: 17, G5: 19 };
    const phrase = ['G4', 'A4', 'B4', 'D5', 'E5', 'G5', 'E5', 'D5', 'B4', 'A4', 'G4', 'E4', 'G4'];
    const els = phrase.map((n, k) => {
      const step = names.indexOf(n), x = 130 + k * 66, y = 140 - step * 10;
      const g = document.createElementNS(ns, 'g');
      g.setAttribute('class', 'note' + (reduce ? '' : ' note-in'));
      g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', 'Play ' + n);
      const up = step < 4;
      g.innerHTML = `<rect class="hit" x="${x - 22}" y="20" width="44" height="160"/>
        <ellipse class="head" cx="${x}" cy="${y}" rx="11" ry="8" transform="rotate(-20 ${x} ${y})"/>
        <line class="stem" x1="${up ? x + 10 : x - 10}" x2="${up ? x + 10 : x - 10}" y1="${y}" y2="${up ? y - 58 : y + 58}"/>`;
      g.dataset.n = n; g.dataset.x = x; g.dataset.y = y;
      notesG.appendChild(g);
      return g;
    });
    if (!reduce) {
      new IntersectionObserver(([e], o) => {
        if (!e.isIntersecting) return;
        els.forEach((g, k) => setTimeout(() => g.classList.remove('note-in'), k * 70));
        o.disconnect();
      }, { threshold: .4 }).observe($('#stave'));
    }

    let ac;
    // alto sax sounds a major sixth below written pitch
    const freq = (n) => 440 * Math.pow(2, (semis[n] + 12 * 4 - 9 - 57) / 12);
    const blow = (n, when = 0, dur = .42) => {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + when, f = freq(n);
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
      const filt = ac.createBiquadFilter(), g = ac.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = f; o2.frequency.value = f * 1.003;
      lfo.frequency.value = 5.2; lg.gain.value = f * .006; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      filt.type = 'lowpass'; filt.Q.value = 3;
      filt.frequency.setValueAtTime(f * 1.5, t); filt.frequency.linearRampToValueAtTime(f * 5, t + .06); filt.frequency.linearRampToValueAtTime(f * 3, t + dur);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .04); g.gain.setValueAtTime(.13, t + dur * .7); g.gain.exponentialRampToValueAtTime(.0008, t + dur + .12);
      const m = ac.createGain(); m.gain.value = .5; o2.connect(m);
      o1.connect(filt); m.connect(filt); filt.connect(g); g.connect(ac.destination);
      [o1, o2, lfo].forEach((o) => { o.start(t); o.stop(t + dur + .15); });
    };
    const flash = (g) => {
      g.classList.remove('on'); void g.getBBox(); g.classList.add('on'); clearTimeout(g._t); g._t = setTimeout(() => g.classList.remove('on'), 600);
      const r = document.createElementNS(ns, 'circle');
      r.setAttribute('class', 'ripple'); r.setAttribute('cx', g.dataset.x); r.setAttribute('cy', g.dataset.y); r.setAttribute('r', 12);
      notesG.appendChild(r); setTimeout(() => r.remove(), 900);
    };
    els.forEach((g) => {
      const go = () => { blow(g.dataset.n); flash(g); };
      g.addEventListener('pointerdown', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    // a swung phrase: long-short
    $('#play').addEventListener('click', () => {
      let t = 0;
      els.forEach((g, k) => {
        const d = k === els.length - 1 ? .9 : (k % 2 ? .2 : .32);
        blow(g.dataset.n, t, d);
        setTimeout(() => flash(g), t * 1000);
        t += d;
      });
    });
  }
})();
