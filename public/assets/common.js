// Shared client code. No dependencies. User text is only ever inserted with textContent.
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v;
    else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = !!v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) { if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
const P = {
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', check: '<path d="M20 6 9 17l-5-5"/>',
  share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>', trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v3h3"/>',
  out: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>', back: '<path d="m15 18-6-6 6-6"/>', dl: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
};
export const icon = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[n] || ''; return s; };
export const PHONE = 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';
export const logo = () => h('span', { html: `<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="116" fill="#0f7d41"/><path fill="#fff" d="M256 96c-88.4 0-160 71.6-160 160 0 28.2 7.3 54.7 20.1 77.7L96 416l84.9-19.5C203 408.7 228.7 416 256 416c88.4 0 160-71.6 160-160S344.4 96 256 96z"/><path fill="#0f7d41" transform="translate(160 160) scale(8)" d="${PHONE}"/></svg>` }).firstChild;
export function toast(msg) {
  let box = $('.toasts'); if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: 'toast' }, msg); box.append(t); setTimeout(() => t.remove(), 2400);
}
export async function copyText(text, ok = 'Copied') {
  try { await navigator.clipboard.writeText(text); } catch { const ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' }); document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
  toast(ok);
}

export { normalizeNumber, MAX_FIELDS, forbiddenLabel, checkSlug } from '/assets/shared.js';
import { normalizeNumber, forbiddenLabel, MAX_FIELDS } from '/assets/shared.js';
const FORBIDDEN = { test: forbiddenLabel };

export const CLEAN = { title: '', description: '', number: '', intro: '', fields: [], settings: { accent: '#0b7a5e', tagSource: false, saveResponses: false, closeDate: '' } };
const uid = () => Math.random().toString(36).slice(2, 8);
export const waLink = (n, t) => `https://wa.me/${n}${t ? `?text=${encodeURIComponent(t)}` : ''}`;
export const waWeb = (n, t) => `https://web.whatsapp.com/send?phone=${n}${t ? `&text=${encodeURIComponent(t)}` : ''}`;
export const shortUrl = (slug) => `${location.origin}/${slug}`;
export const display = (u) => u.replace(/^https?:\/\//, '');
export function buildMessage(cfg, answers) {
  const lines = [];
  for (const f of cfg.fields) { const v = String(answers[f.id] ?? '').trim(); if (v) { const l = f.label.replace(/[:*\s]+$/g, ''); lines.push(`*${l}${/[?!]$/.test(l) ? '' : ':'}* ${v}`); } }
  const head = (cfg.intro || '').trim();
  return [head, head && lines.length ? '' : null, ...lines].filter((x) => x !== null).join('\n').trim();
}

/* QR */
let qrp;
async function qrSvg(text) {
  if (!window.qrcode) await (qrp ||= new Promise((res, rej) => document.head.append(h('script', { src: '/assets/qrcode.js', onload: res, onerror: rej }))));
  const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
export async function qrBox(text, name = 'wa-qr') {
  const svg = await qrSvg(text);
  const dl = h('button', { class: 'btn btn--line btn--sm', type: 'button', onClick: async () => {
    const img = new Image(); const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); await new Promise((r) => { img.onload = r; img.src = u; });
    const c = h('canvas', { width: 1024, height: 1024 }); const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 1024, 1024);
    c.toBlob((b) => { const a = h('a', { href: URL.createObjectURL(b), download: name + '.png' }); document.body.append(a); a.click(); a.remove(); });
  } }, icon('dl'), 'Download');
  return h('div', { class: 'stack gap-3' }, h('div', { class: 'qr', html: svg }), h('div', { class: 'row', style: 'justify-content:center' }, dl));
}

/* Link result card: short link, copy, share, test, QR */
export function resultCard(url, { onAgain, extra } = {}) {
  const qrHolder = h('div'); let qrOn = false;
  return h('div', { class: 'done' },
    h('div', { class: 'tick' }, icon('check')),
    h('div', { class: 'stack gap-2' }, h('h2', { style: 'font-size:26px' }, 'Your link is ready'), h('p', { class: 'muted' }, 'Put it in your bio, status or group. Tapping it opens WhatsApp.')),
    h('div', { class: 'linkbox' }, h('code', {}, display(url)), h('button', { class: 'btn btn--sm', type: 'button', onClick: () => copyText(url, 'Link copied') }, icon('copy'), 'Copy')),
    h('div', { class: 'row gap-2 wrap' },
      navigator.share ? h('button', { class: 'btn btn--line btn--sm', type: 'button', onClick: () => navigator.share({ url }).catch(() => {}) }, icon('share'), 'Share') : null,
      h('a', { class: 'btn btn--line btn--sm', href: url, target: '_blank', rel: 'noopener' }, icon('out'), 'Test it'),
      h('button', { class: 'btn btn--line btn--sm', type: 'button', onClick: async () => { qrOn = !qrOn; if (qrOn) qrHolder.replaceChildren(await qrBox(url)); else clear(qrHolder); } }, icon('qr'), 'QR code')),
    qrHolder, extra,
    onAgain ? h('button', { class: 'btn btn--ghost btn--block', type: 'button', onClick: onAgain }, 'Make another link') : null);
}

/* The link editor. One component for the landing page and the dashboard. */
const TYPES = [['text', 'Short'], ['long', 'Long'], ['select', 'Pick one']];
const SUGGEST = [['Name', 'text', true], ['Location', 'text', false], ['What do you need?', 'long', false]];
export function mountEditor(root, { initial = CLEAN, full = false, submitLabel = 'Create link', onSubmit }) {
  let fields = initial.fields.map((f) => ({ ...f, type: f.type === 'choice' || f.type === 'select' ? 'select' : f.type === 'number' ? 'text' : f.type }));
  let style = initial.settings?.style === 'form' ? 'form' : 'chat';
  const status = { slug: initial.slug || '', saveResponses: !!initial.settings?.saveResponses };
  const number = h('input', { class: 'input', id: 'num', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '0803 000 0000', value: initial.number ? `+${initial.number}` : '', 'aria-describedby': 'numhint' });
  const intro = h('textarea', { class: 'input', id: 'msg', maxlength: 200, placeholder: 'Hi! I saw your post and I\u2019d like to know more.', rows: 3 }); intro.value = initial.intro || '';
  const ask = h('input', { type: 'checkbox', checked: fields.length > 0, onChange: () => { if (ask.checked && !fields.length) addQ('Name', 'text', true); sync(); } });
  const qsEl = h('div', { class: 'qs' }); const addRow = h('div', { class: 'stack gap-3' });
  const slugIn = full ? h('input', { class: 'input', id: 'slug', placeholder: 'yourbrand', value: initial.slug || '', autocapitalize: 'none', spellcheck: 'false' }) : null;
  const titleIn = h('input', { class: 'input', id: 'title', maxlength: 60, placeholder: 'Chat with us', value: initial.title && initial.title !== 'Chat on WhatsApp' ? initial.title : '' });
  const save = h('input', { type: 'checkbox', checked: status.saveResponses });
  const qWrap = h('div', { class: 'stack gap-4', hidden: !fields.length });
  const seg = h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'How people answer'), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'How people answer' },
    [['chat', 'Chat', 'One question at a time'], ['form', 'Form', 'All questions on one page']].map(([v, t, d]) => h('label', { class: 'segopt' }, h('input', { type: 'radio', name: 'style', value: v, checked: style === v, onChange: () => { style = v; } }), h('span', {}, h('b', {}, t), h('small', {}, d))))));
  const errBox = h('div', { class: 'alert', role: 'alert', hidden: true });
  const btn = h('button', { class: 'btn btn--block', type: 'submit', style: 'min-height:54px;font-size:17px' }, submitLabel);

  function addQ(label = '', type = 'text', required = false) { if (fields.length >= MAX_FIELDS) return; fields.push({ id: uid(), label, type, required, options: [], digits: false, max: 0 }); draw(); }
  function draw() {
    clear(qsEl);
    fields.forEach((f, i) => {
      const label = h('input', { class: 'input', 'aria-label': `Question ${i + 1}`, placeholder: 'Your question', maxlength: 60, value: f.label, onInput: (e) => { f.label = e.target.value; } });
      const type = h('select', { class: 'input', 'aria-label': 'Answer type', style: 'width:132px;flex:none', onChange: (e) => { f.type = e.target.value; draw(); } }, TYPES.map(([v, l]) => h('option', { value: v, selected: f.type === v }, l)));
      const opts = f.type === 'select' ? h('input', { class: 'input', 'aria-label': 'Options', placeholder: 'Options, separated by commas', value: (f.options || []).join(', '), onInput: (e) => { f.options = e.target.value.split(',').map((s) => s.trim()).filter(Boolean); } }) : null;
      qsEl.append(h('div', { class: 'q' }, h('div', { class: 'top2' }, label, type),
        opts, h('div', { class: 'meta' }, h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: f.required, onChange: (e) => { f.required = e.target.checked; } }), 'Required'),
          h('button', { class: 'iconbtn', type: 'button', 'aria-label': `Remove question ${i + 1}`, onClick: () => { fields.splice(i, 1); if (!fields.length) { ask.checked = false; sync(); } draw(); } }, icon('trash')))));
    });
    clear(addRow);
    if (fields.length < MAX_FIELDS) {
      const used = new Set(fields.map((f) => f.label.toLowerCase()));
      addRow.append(h('div', { class: 'chips' }, SUGGEST.filter(([l]) => !used.has(l.toLowerCase())).map(([l, t, r]) => h('button', { class: 'chip', type: 'button', onClick: () => addQ(l, t, r) }, '+ ' + l)), h('button', { class: 'chip', type: 'button', onClick: () => addQ() }, '+ Your own')));
    }
  }
  function sync() { qWrap.hidden = !ask.checked; if (ask.checked && !fields.length) addQ('Name', 'text', true); }
  const fail = (m, el) => { errBox.textContent = m; errBox.hidden = false; el?.focus(); errBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); number.removeAttribute('aria-invalid'); if (el) el.setAttribute('aria-invalid', 'true'); };

  const form = h('form', { class: 'stack gap-4', novalidate: true, onSubmit: async (e) => {
    e.preventDefault(); errBox.hidden = true; [number, slugIn].forEach((x) => x && x.removeAttribute('aria-invalid'));
    const n = normalizeNumber(number.value); if (!n.valid) return fail(n.error, number);
    const list = ask.checked ? fields.map((f) => ({ ...f, label: f.label.trim() })) : [];
    for (const f of list) { if (!f.label) return fail('Every question needs some text, or remove it.'); if (FORBIDDEN.test(f.label)) return fail('Links cannot ask for passwords, PINs, OTPs, BVN, NIN or card details.'); if (f.type === 'select' && (f.options || []).length < 2) return fail(`Add at least two options to \u201C${f.label}\u201D.`); }
    const cfg = { title: titleIn.value.trim() || 'Chat on WhatsApp', description: '', number: n.digits, intro: intro.value.trim(), fields: list,
      settings: { ...CLEAN.settings, saveResponses: !!list.length && save.checked, style }, slug: slugIn ? slugIn.value.trim().toLowerCase() : undefined };
    btn.disabled = true; const old = btn.textContent; btn.textContent = 'Working\u2026';
    try { await onSubmit(cfg); } catch (er) { fail(er.message || 'Something went wrong. Try again.'); btn.disabled = false; btn.textContent = old; return; }
    btn.disabled = false; btn.textContent = old;
  } },
    h('div', { class: 'field' }, h('label', { for: 'num' }, 'Your WhatsApp number'), number, h('p', { class: 'hint', id: 'numhint' }, 'Starts with 0 or +234 for Nigeria. Other countries: +country code.')),
    h('div', { class: 'field' }, h('label', { for: 'msg' }, 'Message ', h('span', { class: 'muted', style: 'font-weight:400' }, '(optional)')), intro, h('p', { class: 'hint' }, 'Typed in for people when WhatsApp opens. Leave it empty for a plain chat link.')),
    h('label', { class: 'switch' }, ask, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Ask a few questions first'), h('span', { class: 'd' }, 'Optional. Good for orders, bookings and sign-ups.'))),
    qWrap, errBox, btn);
  qWrap.append(h('div', { class: 'stack gap-4' },
    seg, full ? h('div', { class: 'field' }, h('label', { for: 'title' }, 'Page title'), titleIn) : null, qsEl, addRow,
    full ? h('label', { class: 'chk' }, save, 'Save answers so I can see them here (deleted after 90 days)') : null));
  if (full) {
    form.insertBefore(h('div', { class: 'field' }, h('label', { for: 'slug' }, 'Link name'), h('div', { class: 'row gap-2' }, h('span', { class: 'muted' }, display(location.origin) + '/'), slugIn), h('p', { class: 'hint' }, '3 to 30 letters, numbers or hyphens. Leave it empty to keep the current one.')), form.firstChild);
  }
  draw(); clear(root).append(form);
  return form;
}
