import { h, $, clear, icon, logo, PHONE, buildMessage, waLink, waWeb } from '/assets/common.js';
const cfg = JSON.parse(document.getElementById('cfg').textContent);
const src = new URLSearchParams(location.search).get('src') || '';
const root = document.getElementById('root'); document.title = cfg.title;
const answers = {}; const errs = {};
const avatar = h('div', { class: 'avatar', html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${PHONE}"/></svg>` });
function field(f) {
  const id = 'f_' + f.id; const set = (v) => { answers[f.id] = v; };
  let control;
  if (f.type === 'long') control = h('textarea', { class: 'input', id, rows: 3, maxlength: 600, onInput: (e) => set(e.target.value) });
  else if (f.type === 'select' || f.type === 'choice') control = h('select', { class: 'input', id, onChange: (e) => set(e.target.value) }, h('option', { value: '' }, 'Choose\u2026'), (f.options || []).map((o) => h('option', { value: o }, o)));
  else control = h('input', { class: 'input', id, type: 'text', maxlength: 200, autocomplete: /name/i.test(f.label) ? 'name' : 'off', onInput: (e) => set(e.target.value) });
  const err = h('p', { class: 'err', hidden: true, role: 'alert' });
  errs[f.id] = (m) => { err.textContent = m || ''; err.hidden = !m; control.toggleAttribute('aria-invalid', !!m); if (m) control.setAttribute('aria-invalid', 'true'); };
  return h('div', { class: 'field' }, h('label', { for: id }, f.label, f.required ? '' : h('span', { class: 'muted', style: 'font-weight:400' }, ' (optional)')), control, err);
}
function openWA() {
  const msg = buildMessage(cfg, answers);
  fetch('/api/click', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: JSON.stringify({ slug: cfg.slug, src, answers: cfg.settings.saveResponses ? answers : undefined }) }).catch(() => {});
  const url = waLink(cfg.number, msg);
  clear(root).append(h('div', { class: 'vis' }, h('div', { class: 'card stack gap-4', style: 'align-items:center;text-align:center' },
    h('div', { class: 'spin', role: 'status', 'aria-label': 'Opening WhatsApp' }), h('h1', {}, 'Opening WhatsApp\u2026'),
    h('p', { class: 'muted' }, 'Tap Send in WhatsApp to finish. Nothing is sent until you do.'),
    h('a', { class: 'btn btn--wa btn--block', href: url }, 'Open WhatsApp'),
    h('a', { class: 'sm muted', href: waWeb(cfg.number, msg), rel: 'noopener' }, 'On a computer? Use WhatsApp Web'))));
  location.href = url;
}
const submit = h('button', { class: 'btn btn--wa btn--block', type: 'submit', style: 'min-height:54px;font-size:17px' }, 'Continue to WhatsApp');
const form = h('form', { class: 'stack gap-4', novalidate: true, onSubmit: (e) => {
  e.preventDefault(); let bad = null;
  for (const f of cfg.fields) { const v = String(answers[f.id] || '').trim(); const m = f.required && !v ? 'This one is needed.' : ''; errs[f.id](m); if (m && !bad) bad = f; }
  if (bad) return $('#f_' + bad.id).focus(); openWA();
} }, cfg.fields.map(field), submit);
function renderForm() { clear(root).append(h('div', { class: 'vis' }, h('div', {}, h('div', { class: 'card stack gap-6' }, avatar, h('div', { class: 'stack gap-2' }, h('h1', {}, cfg.title), cfg.description ? h('p', { class: 'muted' }, cfg.description) : h('p', { class: 'muted' }, 'A couple of quick answers, then WhatsApp opens.')), form),
  h('p', { class: 'powered' }, 'Made with ', h('a', { href: '/' }, 'WA'))))) }

/* ---------- Chat style: one question at a time ---------- */
function startChat() {
  const qs = cfg.fields; let i = 0; const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' }); const dock = h('div', { class: 'dock' });
  const bubble = (t, who) => { const b = h('div', { class: `bub bub--${who}` }, t); log.append(b); log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }); return b; };
  const typing = () => { const b = h('div', { class: 'bub bub--in typing', 'aria-label': 'Typing' }, h('i'), h('i'), h('i')); log.append(b); log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }); return b; };
  const undo = h('button', { class: 'undo', type: 'button', 'aria-label': 'Go back one question', hidden: true, onClick: back }, '\u21A9 Back');
  const say = (text, then, delay = 550) => { clear(dock); const t = typing(); setTimeout(() => { t.remove(); bubble(text, 'in'); then && then(); }, delay); };
  let gen = 0; const hist = []; // {qEl, aEl}
  function ask() {
    if (i >= qs.length) return finish(); const f = qs[i]; undo.hidden = i === 0;
    const g = gen; clear(dock); const t = typing();
    setTimeout(() => { t.remove(); if (g !== gen) return; const q = bubble(f.label + (f.required ? '' : ' (optional)'), 'in'); (hist[i] ||= {}).q = q; input(f); }, i === 0 && !cfg.description ? 350 : 550);
  }
  function answer(f, v, shown) { gen++; const a = bubble(shown ?? v, 'out'); hist[i].a = a; answers[f.id] = v; i++; clear(dock); ask(); }
  function input(f) {
    clear(dock); const err = h('p', { class: 'err', hidden: true, role: 'alert' });
    const skip = !f.required ? h('button', { class: 'chipbtn', type: 'button', onClick: () => answer(f, '', '(skipped)') }, 'Skip') : null;
    if (f.type === 'select' || f.type === 'choice') {
      dock.append(h('div', { class: 'opts' }, (f.options || []).map((o) => h('button', { class: 'chipbtn', type: 'button', onClick: () => answer(f, o) }, o)), skip)); return;
    }
    const long = f.type === 'long';
    const box = long ? h('textarea', { class: 'cin', rows: 1, maxlength: 600, placeholder: 'Type your answer', 'aria-label': f.label }) : h('input', { class: 'cin', type: 'text', maxlength: 200, placeholder: 'Type your answer', 'aria-label': f.label, autocomplete: /name/i.test(f.label) ? 'name' : 'off', enterkeyhint: 'send' });
    const go = () => { const v = box.value.trim(); if (!v && f.required) { err.textContent = 'This one is needed.'; err.hidden = false; box.focus(); return; } answer(f, v, v || '(skipped)'); };
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } });
    if (long) box.addEventListener('input', () => { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 120) + 'px'; });
    dock.append(err, h('div', { class: 'composer' }, box, h('button', { class: 'send', type: 'button', 'aria-label': 'Send', onClick: go, html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12 2-12 2z"/></svg>' })));
    if (skip) dock.append(h('div', { class: 'opts' }, skip));
    box.focus({ preventScroll: true });
  }
  function back() {
    if (i === 0) return; gen++; hist[i]?.q?.remove(); hist[i] = {}; i--; delete answers[qs[i].id];
    hist[i]?.a?.remove(); hist[i]?.q?.remove(); hist[i] = {}; ask();
  }
  function finish() {
    undo.hidden = true; clear(dock); const t = typing();
    const msg = buildMessage(cfg, answers); const url = waLink(cfg.number, msg);
    setTimeout(() => {
      t.remove(); bubble('Thanks! Opening WhatsApp now. Tap Send there to finish.', 'in');
      fetch('/api/click', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: JSON.stringify({ slug: cfg.slug, src, answers: cfg.settings.saveResponses ? answers : undefined }) }).catch(() => {});
      dock.append(h('a', { class: 'btn btn--wa btn--block', href: url }, 'Open WhatsApp'), h('a', { class: 'sm muted', style: 'text-align:center', href: waWeb(cfg.number, msg), rel: 'noopener' }, 'On a computer? Use WhatsApp Web'));
      setTimeout(() => { location.href = url; }, 1100);
    }, 650);
  }
  clear(root).append(h('div', { class: 'chatpage' }, h('div', { class: 'chatbox' },
    h('header', { class: 'chead' }, avatar.cloneNode(true), h('div', { class: 'grow' }, h('b', {}, cfg.title), h('small', {}, 'Replies on WhatsApp')), undo), log, dock)));
  say(cfg.description || 'Hi! A few quick questions, then I\u2019ll open WhatsApp for you.', ask, 450);
}
if (cfg.fields.length && cfg.settings.style !== 'form') startChat(); else renderForm();
