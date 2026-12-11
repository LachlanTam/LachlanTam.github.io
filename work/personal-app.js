// Interactive mock-up of the personal app: tabs, a running study timer, flip cards, capture and a briefing waveform.
(() => {
  const { reduce, $, $$ } = window.LT;
  const views = $$('.app-view'), tabs = $$('.tabbar button'), misty = $('#app-misty');

  // Misty's spot on each screen (left, top in px inside the 276 × 596 screen)
  const spots = { today: [190, 64], timer: [186, 412], cards: [196, 92], capture: [180, 420], brief: [22, 400] };
  const place = (name) => { const [x, y] = spots[name]; misty.style.left = x + 'px'; misty.style.top = y + 'px'; };
  place('today');

  const show = (name) => {
    views.forEach((v) => v.classList.toggle('on', v.dataset.view === name));
    tabs.forEach((t) => t.setAttribute('aria-pressed', t.dataset.tab === name));
    place(name);
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));

  // ---- timer: 25 minutes, run 60× fast so you can watch it ----
  const ring = $('#ring'), clock = $('#clock'), go = $('#go'), C = 540.35, TOTAL = 25 * 60;
  let left = TOTAL, running = false, lastT = 0;
  const render = () => {
    const m = Math.floor(left / 60), s = Math.floor(left % 60);
    clock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    ring.setAttribute('stroke-dashoffset', C * (1 - left / TOTAL));
  };
  const tick = (now) => {
    if (!running) return;
    left = Math.max(0, left - ((now - lastT) / 1000) * 60); lastT = now; render();
    if (left <= 0) { running = false; go.textContent = 'Done! Again?'; misty.querySelector('img').src = '../assets/misty-jump.webp'; setTimeout(() => { misty.querySelector('img').src = '../assets/misty-idle.webp'; }, 2000); left = TOTAL; return; }
    requestAnimationFrame(tick);
  };
  go.addEventListener('click', () => {
    running = !running; go.textContent = running ? 'Pause' : 'Start';
    if (running) { lastT = performance.now(); requestAnimationFrame(tick); }
  });
  render();

  // ---- flashcards ----
  const cards = [
    ['What does a zero-phase filter avoid?', 'Delay. It runs forwards then backwards, so the two phase shifts cancel.'],
    ['Why is a charged particle in a magnetic field moving in a circle?', 'The force is always perpendicular to the velocity, so it changes direction, not speed.'],
    ['What is the work done by the normal force on a car going round a flat bend?', 'Zero. The force is perpendicular to the displacement.'],
    ['De Moivre: (cos θ + i sin θ)ⁿ = ?', 'cos nθ + i sin nθ'],
  ];
  let ci = 0;
  const flash = $('#flash');
  const setCard = () => { $('#fq').textContent = cards[ci][0]; $('#fa').textContent = cards[ci][1]; };
  setCard();
  const flip = () => flash.classList.toggle('flipped');
  flash.addEventListener('click', flip);
  flash.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  $('#nextcard').addEventListener('click', () => {
    flash.classList.remove('flipped');
    setTimeout(() => { ci = (ci + 1) % cards.length; setCard(); }, 250);
  });

  // ---- capture ----
  $('#capform').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#cap').value.trim(); if (!v) return;
    const r = document.createElement('div'); r.className = 'row'; r.textContent = v;
    $('#caplist').prepend(r); $('#cap').value = '';
  });

  // ---- briefing waveform ----
  const wave = $('#wave'), ns = 'http://www.w3.org/2000/svg', bars = [];
  for (let i = 0; i < 40; i++) { const r = document.createElementNS(ns, 'rect'); r.setAttribute('x', i * 6.5 + 2); r.setAttribute('width', 3.5); r.setAttribute('rx', 1.75); r.setAttribute('fill', '#2E5BB0'); wave.appendChild(r); bars.push(r); }
  const setBars = (f) => bars.forEach((r, i) => { const h = 6 + f(i) * 70; r.setAttribute('y', 45 - h / 2); r.setAttribute('height', h); });
  setBars((i) => .15 + .1 * Math.sin(i * .7));
  let playing = false;
  const words = $('#script').textContent.split(' ');
  $('#play').addEventListener('click', () => {
    if (playing) return; playing = true; $('#play').textContent = 'Playing…';
    const t0 = performance.now();
    const anim = (now) => {
      const el = (now - t0) / 1000, k = Math.floor(el * 2.6);
      setBars((i) => reduce ? .3 : Math.abs(Math.sin(i * .9 + el * 7) * Math.sin(i * .23 + el * 3)) * .9 + .08);
      $('#script').innerHTML = words.map((w, j) => (j <= k ? `<b style="color:#1D2026">${w}</b>` : w)).join(' ');
      if (k < words.length) requestAnimationFrame(anim);
      else { playing = false; $('#play').textContent = 'Play'; setBars((i) => .15 + .1 * Math.sin(i * .7)); }
    };
    requestAnimationFrame(anim);
  });
})();
