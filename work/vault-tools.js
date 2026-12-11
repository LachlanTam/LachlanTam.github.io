// A replay of the vault check on an invented note: problems, then a fix, then a clean run.
(() => {
  const { reduce, $ } = window.LT;
  const bad = `<span class="fm">---
type: <span class="bad">persn</span>
met: <span class="bad">12/03/2026</span>
---</span>
# New friend

Met at the [[<span class="bad">Robtics Club</span>]] open day.
Phone: <span class="bad">0400 000 000</span>

Follow-up: send the CAD files.`;
  const good = `<span class="fm">---
type: person
met: 2026-03-12
---</span>
# New friend

Met at the [[Robotics Club]] open day.
Contact: in Contacts, not copied here.

Follow-up: send the CAD files.`;
  let fixed = false;
  const note = $('#note'), term = $('#term');
  note.innerHTML = bad;

  const runLines = () => fixed ? [
    ['p', '$ python3 vault_check.py --profile life-vault --base origin/main'],
    ['d', 'checking 1 changed note…'],
    ['ok', '✓ frontmatter      ok'],
    ['ok', '✓ property-value   ok'],
    ['ok', '✓ property-date    ok'],
    ['ok', '✓ broken-link      ok'],
    ['ok', '✓ privacy-contact  ok'],
    ['', ''],
    ['ok', '0 errors · 0 warnings · ready for review'],
  ] : [
    ['p', '$ python3 vault_check.py --profile life-vault --base origin/main'],
    ['d', 'checking 1 changed note…'],
    ['e', '✗ property-value   type "persn" is not in HOUSE-STYLE.md (did you mean "person"?)'],
    ['e', '✗ property-date    met "12/03/2026" should be YYYY-MM-DD'],
    ['e', '✗ broken-link      [[Robtics Club]]: did you mean [[Robotics Club]]?'],
    ['e', '✗ privacy-contact  looks like a phone number in 30 People'],
    ['', ''],
    ['e', '4 errors · 0 warnings'],
  ];

  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    term.innerHTML = '';
    const lines = runLines();
    let i = 0;
    const next = () => {
      if (i >= lines.length) { term.insertAdjacentHTML('beforeend', '<span class="p">$</span> <span class="cursor"></span>'); busy = false; return; }
      const [cls, text] = lines[i++];
      const span = document.createElement('span');
      if (cls) span.className = cls;
      term.appendChild(span); term.appendChild(document.createTextNode('\n'));
      if (cls === 'p' && !reduce) {
        let c = 0;
        const typeOn = () => { span.textContent = text.slice(0, ++c); if (c < text.length) setTimeout(typeOn, 14); else setTimeout(next, 300); };
        typeOn();
      } else { span.textContent = text; setTimeout(next, reduce ? 0 : 180); }
    };
    next();
  };
  $('#run').addEventListener('click', run);
  $('#fix').addEventListener('click', () => {
    fixed = !fixed;
    note.innerHTML = fixed ? good : bad;
    $('#fix').textContent = fixed ? 'break it again' : 'fix the note';
  });
})();
