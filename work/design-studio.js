// Design-token playground: one layout restyled for four made-up clients.
(() => {
  const { $, $$ } = window.LT;
  const mock = $('#mock');
  const P = [
    { bg: '#F4E9DA', fg: '#3A2A1E', acc: '#B5562B', t: ['#E2C9A6', '#B5562B', '#7A8B5C'], name: 'Corner Loaf', h: 'Bread worth getting up early for.', p: 'Sourdough, pastries and coffee from 6 am, baked on the corner since before the corner had a name.', cta: "See today's bake" },
    { bg: '#0F3B4C', fg: '#F2F5F1', acc: '#F4B942', t: ['#2D7F8F', '#F4B942', '#E9E4D4'], name: 'Point Break SLSC', h: 'Patrols every weekend, all summer.', p: 'Volunteer lifesavers keeping the beach safe. Nippers sign-ups are open now.', cta: 'Join the club' },
    { bg: '#F7F3EC', fg: '#1E2A3A', acc: '#7B2D3A', t: ['#7B2D3A', '#C9B79C', '#2F4858'], name: 'Second Chapter Books', h: 'Used books, chosen by people who read them.', p: 'Three rooms of second-hand fiction, history and science, plus a reading group on the first Tuesday of the month.', cta: 'Browse the shelves' },
    { bg: '#EEF4F7', fg: '#14303D', acc: '#1F7A8C', t: ['#BFDBE5', '#1F7A8C', '#F2C14E'], name: 'Tideline Physio', h: 'Back to doing what you love.', p: 'Sports and everyday physiotherapy, with early and late appointments for people who work.', cta: 'Book online' },
  ];
  const F = { serif: '"Fraunces", Georgia, serif', sans: '"Inter", system-ui, sans-serif', mono: '"JetBrains Mono", monospace' };
  let pal = 0, type = 'serif', rad = 12;
  const apply = () => {
    const p = P[pal];
    mock.style.background = p.bg; mock.style.color = p.fg; mock.style.setProperty('--mock-radius', rad + 'px');
    $('#m-name').textContent = p.name; $('#m-h').textContent = p.h; $('#m-p').textContent = p.p; $('#m-cta').textContent = p.cta;
    $('#m-h').style.fontFamily = F[type]; $('#m-name').style.fontFamily = F[type];
    $('#m-h').style.fontWeight = type === 'serif' ? 500 : 700;
    const cta = $('#m-cta'); cta.style.background = p.acc; cta.style.color = p.bg;
    $$('.mock .tiles div').forEach((d, i) => { d.style.background = p.t[i]; });
  };
  const group = (attr, set) => $$(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
    $$(`[data-${attr}]`).forEach((o) => o.setAttribute('aria-pressed', o === b)); set(b.dataset[attr]); apply();
  }));
  group('pal', (v) => { pal = +v; });
  group('type', (v) => { type = v; });
  group('rad', (v) => { rad = +v; });
  apply();
})();
