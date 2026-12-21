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
clear(root).append(h('div', { class: 'vis' }, h('div', {}, h('div', { class: 'card stack gap-6' }, avatar, h('div', { class: 'stack gap-2' }, h('h1', {}, cfg.title), cfg.description ? h('p', { class: 'muted' }, cfg.description) : h('p', { class: 'muted' }, 'A couple of quick answers, then WhatsApp opens.')), form),
  h('p', { class: 'powered' }, 'Made with ', h('a', { href: '/' }, 'WA')))));
