// Shared client code: DOM helper, icons, number/message logic, templates, visitor form + handoff.
// No dependencies, no build step. Everything is escaped by using textContent (never innerHTML with user data).

/* ---------- DOM helpers ---------- */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // trusted, static strings only
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.6-.8L3 21l1.9-5.4A8.4 8.4 0 1 1 21 11.5z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01M17 17v3h3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>', back: '<path d="m15 18-6-6 6-6"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
};
export const icon = (name) => h('span', { html: `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>` }).firstChild;
export const LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--primary)"/><path d="M10 8.5h12a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-6l-4.2 3.2V20.5H10A2.5 2.5 0 0 1 7.5 18v-7A2.5 2.5 0 0 1 10 8.5z" fill="#fff"/><path d="m12.6 14.6 2.3 2.3 4.4-4.6" fill="none" stroke="var(--primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function toast(msg) {
  let box = $('.toasts');
  if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: 'toast' }, msg);
  box.append(t);
  setTimeout(() => t.remove(), 2600);
}
export async function copyText(text, okMsg = 'Copied') {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' });
    document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove();
  }
  toast(okMsg);
}

/* ---------- Numbers ---------- */
export function formatNumber(d) {
  if (d.startsWith('234') && d.length === 13) return `+234 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return '+' + d;
}
export function maskNumber(d) {
  if (!d) return '';
  const keep = d.startsWith('234') ? 5 : 3;
  return '+' + d.slice(0, keep) + '•'.repeat(Math.max(d.length - keep - 2, 3)) + d.slice(-2);
}
/** Accepts 0803…, +234803…, 234803…, 803…, or an international number. Returns digits only. */
export function normalizeNumber(raw) {
  const s = String(raw || '').trim();
  const plus = s.startsWith('+');
  let d = s.replace(/\D/g, '');
  if (!d) return { digits: '', valid: false, error: 'Enter your WhatsApp number' };
  if (d.startsWith('00')) d = d.slice(2);
  else if (!plus) {
    if (d.startsWith('0') && d.length === 11) d = '234' + d.slice(1);
    else if (d.length === 10 && /^[789]/.test(d)) d = '234' + d;
  }
  if (d.startsWith('234')) {
    if (d.length !== 13) return { digits: d, valid: false, error: 'Nigerian numbers have 10 digits after +234' };
    if (!/^234[789]/.test(d)) return { digits: d, valid: false, error: 'That does not look like a mobile number' };
  } else if (d.length < 8 || d.length > 15) {
    return { digits: d, valid: false, error: 'Check the number and its country code' };
  }
  return { digits: d, valid: true, display: formatNumber(d) };
}

/* ---------- Slugs, safety ---------- */
export const RESERVED = ['app', 'api', 'i', 'assets', 'admin', 'www', 'login', 'logout', 'signup', 'signin', 'help', 'privacy', 'terms', 'about', 'static', 'favicon', 'robots', 'report', 'new', 'dashboard', 'settings', 'oya', 'support', 'blog', 'pricing', 'templates', 'denylist', 'sitemap', 'status', 'security', 'contact', 'billing', 'docs'];
export function checkSlug(s) {
  s = String(s || '').trim().toLowerCase();
  if (s.length < 3) return 'Use at least 3 characters';
  if (s.length > 30) return 'Use 30 characters or fewer';
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(s)) return 'Letters, numbers and hyphens only';
  if (s.includes('--')) return 'No double hyphens';
  if (RESERVED.includes(s)) return 'That name is reserved';
  return '';
}
const FORBIDDEN = /password|passcode|\bpin\b|\botp\b|one[\s-]?time|\bbvn\b|\bnin\b|card\s*(number|no)|\bcvv\b|\bcvc\b|security code|secret|\bseed\b/i;
export const forbiddenLabel = (label) => FORBIDDEN.test(label || '');

/* ---------- Config, templates ---------- */
export const ACCENTS = [['#0b7a5e', 'Green'], ['#1d4ed8', 'Blue'], ['#6d28d9', 'Violet'], ['#be185d', 'Pink'], ['#c2410c', 'Orange'], ['#111827', 'Black']];
export const LAGOS_AREAS = ['Lekki', 'Victoria Island', 'Ikeja', 'Yaba', 'Surulere', 'Ajah', 'Gbagada', 'Ikorodu', 'Festac', 'Mainland (other)', 'Outside Lagos'];
export const TYPE_LABEL = { text: 'Short answer', long: 'Long answer', select: 'Dropdown', choice: 'Pick one', number: 'Number' };
export const MAX_FIELDS = 8;
export const MAX_MESSAGE = 1000;
const uid = () => Math.random().toString(36).slice(2, 8);
const F = (label, type = 'text', o = {}) => ({ id: uid(), label, type, required: !!o.required, options: o.options || [], digits: !!o.digits, max: o.max || 0 });

export const TEMPLATES = [
  { id: 'order', name: 'Order', blurb: 'Item, size, delivery area', title: 'Place an order', intro: "Hello! I'd like to place an order.",
    fields: () => [F('Full name', 'text', { required: true }), F('What would you like to order?', 'long', { required: true }), F('Size or quantity'), F('Delivery area', 'select', { required: true, options: LAGOS_AREAS })] },
  { id: 'booking', name: 'Booking', blurb: 'Service, day and time', title: 'Book an appointment', intro: "Hello! I'd like to book an appointment.",
    fields: () => [F('Full name', 'text', { required: true }), F('What do you need done?', 'long', { required: true }), F('Preferred day and time', 'text', { required: true })] },
  { id: 'enquiry', name: 'Enquiry', blurb: 'Who you are and what you need', title: 'Send an enquiry', intro: 'Hello! I have an enquiry.',
    fields: () => [F('Full name', 'text', { required: true }), F('Where are you based?', 'text', { required: true }), F('What do you need?', 'long', { required: true }), F('Budget', 'text')] },
  { id: 'event', name: 'Event sign-up', blurb: 'Name, department, level', title: 'Register for the event', intro: "Hello! I'm registering for the event.",
    fields: () => [F('Full name', 'text', { required: true }), F('Department', 'text', { required: true }), F('Level', 'select', { required: true, options: ['100', '200', '300', '400', '500'] }), F('Anything we should know?', 'long')] },
  { id: 'class', name: 'Class list', blurb: 'Name and matric number', title: 'Class registration', intro: 'Hello! Adding my details to the class list.',
    fields: () => [F('Full name', 'text', { required: true }), F('Matric number', 'text', { required: true, digits: true, max: 12 }), F('Level', 'select', { required: true, options: ['100', '200', '300', '400', '500'] }), F('Department', 'text', { required: true })] },
  { id: 'support', name: 'Support', blurb: 'Issue and urgency', title: 'Get help', intro: 'Hello! I need some help.',
    fields: () => [F('Full name', 'text', { required: true }), F('What is the problem?', 'long', { required: true }), F('How urgent is it?', 'choice', { required: true, options: ['Today', 'This week', 'No rush'] })] },
  { id: 'blank', name: 'Blank', blurb: 'Start from scratch', title: 'Chat with me', intro: 'Hello!',
    fields: () => [F('Full name', 'text', { required: true })] },
];
export function fromTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
  return { title: t.title, description: '', number: '', intro: t.intro, fields: t.fields(), settings: { accent: ACCENTS[0][0], tagSource: false, saveResponses: false, closeDate: '' } };
}

/* ---------- Message + links ---------- */
export function buildMessage(cfg, answers, src = '') {
  const lines = [];
  for (const f of cfg.fields) {
    const v = String(answers[f.id] ?? '').trim();
    if (v) { const l = f.label.replace(/[:*\s]+$/g, ''); lines.push(`*${l}${/[?!]$/.test(l) ? '' : ':'}* ${v}`); }
  }
  const tag = cfg.settings?.tagSource && src ? `[${src}] ` : '';
  const head = (tag + (cfg.intro || '')).trim();
  return [head, head && lines.length ? '' : null, ...lines].filter((x) => x !== null).join('\n').trim();
}
const enc = encodeURIComponent;
export const waLink = (number, text) => `https://wa.me/${number}${text ? `?text=${enc(text)}` : ''}`;
export const waWebLink = (number, text) => `https://web.whatsapp.com/send?phone=${number}${text ? `&text=${enc(text)}` : ''}`;

/* ---------- Instant links: settings live in the URL fragment, so the server stores nothing ---------- */
const KIND = ['text', 'long', 'select', 'choice', 'number'];
export function b64e(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let s = ''; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64d(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))));
}
export const encodeInstant = (cfg) => b64e({ v: 1, t: cfg.title, d: cfg.description || undefined, n: cfg.number, g: cfg.intro || undefined, a: cfg.settings?.accent,
  f: cfg.fields.map((f) => [f.label, KIND.indexOf(f.type), f.required ? 1 : 0, f.options?.length ? f.options : 0, f.digits ? 1 : 0]) });
export function decodeInstant(str) {
  const o = b64d(str);
  return { title: o.t || 'Chat with me', description: o.d || '', number: String(o.n || ''), intro: o.g || '',
    fields: (o.f || []).slice(0, MAX_FIELDS).map((a, i) => ({ id: 'f' + i, label: String(a[0]), type: KIND[a[1]] || 'text', required: !!a[2], options: Array.isArray(a[3]) ? a[3] : [], digits: !!a[4], max: 0 })),
    settings: { accent: ACCENTS.some((x) => x[0] === o.a) ? o.a : ACCENTS[0][0], tagSource: false, saveResponses: false, closeDate: '' } };
}
export const instantUrl = (cfg) => `${location.origin}/i/#${encodeInstant(cfg)}`;

/* ---------- QR (loaded only where needed) ---------- */
let qrLoading;
export function loadQR() {
  if (window.qrcode) return Promise.resolve();
  return (qrLoading ||= new Promise((res, rej) => { const s = h('script', { src: '/assets/qrcode.js', onload: res, onerror: rej }); document.head.append(s); }));
}
export async function qrSvg(text) {
  await loadQR();
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
export async function downloadQR(text, name, kind = 'png') {
  const svg = await qrSvg(text);
  if (kind === 'svg') return save(new Blob([svg], { type: 'image/svg+xml' }), name + '.svg');
  const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((r) => { img.onload = r; img.src = url; });
  const c = h('canvas', { width: 1024, height: 1024 }); const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(img, 0, 0, 1024, 1024);
  URL.revokeObjectURL(url);
  c.toBlob((b) => save(b, name + '.png'));
}
function save(blob, filename) { const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

/* ---------- Visitor form ---------- */
function autocompleteFor(label) {
  const l = label.toLowerCase();
  if (/full name|^name|your name/.test(l)) return 'name';
  if (/email/.test(l)) return 'email';
  return 'off';
}
export function validateField(f, val) {
  const v = String(val ?? '').trim();
  if (!v) return f.required ? (f.type === 'select' || f.type === 'choice' ? 'Pick an option to continue' : 'Add a short answer to continue') : '';
  if (f.digits && !/^\d+$/.test(v)) return 'Use digits only, no spaces or letters';
  if (f.type === 'number' && !/^[\d.,\s]+$/.test(v)) return 'Enter a number';
  return '';
}

export function renderForm(cfg, { onSubmit, preview = false } = {}) {
  const controls = new Map(); const errs = new Map(); const wraps = new Map();
  const getVal = (f) => {
    if (f.type === 'choice') return controls.get(f.id).find((r) => r.checked)?.value || '';
    return controls.get(f.id).value;
  };
  const showErr = (f, msg) => {
    const w = wraps.get(f.id); const e = errs.get(f.id);
    w.classList.toggle('has-error', !!msg); e.hidden = !msg; clear(e);
    if (msg) e.append(icon('alert'), h('span', {}, msg));
    const c = controls.get(f.id); (Array.isArray(c) ? c : [c]).forEach((x) => x.setAttribute('aria-invalid', msg ? 'true' : 'false'));
  };
  const fieldEls = cfg.fields.map((f) => {
    const id = `q-${f.id}`; let ctrl;
    const errEl = h('div', { class: 'error', id: id + '-err', role: 'alert', hidden: true });
    errs.set(f.id, errEl);
    const common = { id, 'aria-describedby': id + '-err', 'aria-required': f.required ? 'true' : null };
    if (f.type === 'long') ctrl = h('textarea', { ...common, class: 'textarea', maxlength: f.max || 600, rows: 3 });
    else if (f.type === 'select') ctrl = h('select', { ...common, class: 'select' }, h('option', { value: '' }, 'Choose…'), f.options.map((o) => h('option', { value: o }, o)));
    else if (f.type === 'choice') ctrl = f.options.map((o, i) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: id, value: o, 'aria-describedby': id + '-err', id: i === 0 ? id : null }), h('span', {}, o)));
    else ctrl = h('input', { ...common, class: 'input', type: 'text', maxlength: f.max || 200, autocomplete: autocompleteFor(f.label), inputmode: f.digits ? 'numeric' : f.type === 'number' ? 'decimal' : null, enterkeyhint: 'next' });
    controls.set(f.id, f.type === 'choice' ? ctrl.map((l) => l.firstChild) : ctrl);
    const label = h('label', { for: f.type === 'choice' ? null : id, class: f.type === 'choice' ? 'label' : null }, f.label, f.required ? null : h('span', { class: 'opt' }, ' (optional)'));
    const wrap = h('div', { class: 'field' }, f.type === 'choice' ? h('div', { class: 'label', id: id + '-l' }, f.label, f.required ? null : h('span', { class: 'opt' }, ' (optional)')) : label, f.type === 'choice' ? h('div', { class: 'choices', role: 'radiogroup', 'aria-labelledby': id + '-l' }, ctrl) : ctrl, errEl);
    wraps.set(f.id, wrap);
    const check = () => showErr(f, validateField(f, getVal(f)));
    (f.type === 'choice' ? controls.get(f.id) : [controls.get(f.id)]).forEach((c) => {
      c.addEventListener('blur', () => { if (f.type !== 'choice') check(); });
      c.addEventListener('input', () => { if (wrap.classList.contains('has-error')) check(); });
      c.addEventListener('change', () => { if (wrap.classList.contains('has-error')) check(); });
    });
    return wrap;
  });

  const btn = h('button', { class: 'btn btn--lg btn--block', type: 'submit' });
  const setLabel = () => { clear(btn); btn.append('Continue to WhatsApp', icon('arrow')); };
  setLabel();
  const form = h('form', { class: 'stack gap-6', novalidate: true });
  const answers = () => Object.fromEntries(cfg.fields.map((f) => [f.id, getVal(f)]));
  const validate = () => {
    let first = null;
    for (const f of cfg.fields) { const m = validateField(f, getVal(f)); showErr(f, m); if (m && !first) first = f; }
    if (first) { const c = controls.get(first.id); (Array.isArray(c) ? c[0] : c).focus({ preventScroll: false }); wraps.get(first.id).scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return !first;
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validate() || btn.disabled) return;
    if (preview) { toast('This is a preview. Publish to try it for real.'); return; }
    btn.disabled = true; clear(btn); btn.append(h('span', { class: 'spin' }), 'Opening…');
    try { await onSubmit?.(answers()); } finally { btn.disabled = false; setLabel(); }
  });
  const owner = cfg.ownerName || cfg.title;
  const notes = h('div', { class: 'stack gap-2' },
    h('p', { class: 'hint', style: 'display:flex;gap:8px;align-items:flex-start' }, icon('shield'), h('span', {}, `Your answers go into a WhatsApp message to ${owner}. You press Send yourself.`)),
    cfg.settings?.saveResponses ? h('p', { class: 'hint' }, `${owner} also keeps a copy of your answers for up to 90 days so they can contact you.`) : null);
  form.append(...fieldEls, notes, h('div', { class: 'sticky-cta' }, btn));
  return { el: form, answers, validate };
}

export function applyAccent(el, accent) {
  if (!accent) return;
  el.style.setProperty('--accent-color', accent); el.style.setProperty('--primary', accent);
  el.style.setProperty('--primary-hover', `color-mix(in srgb, ${accent} 85%, black)`); el.style.setProperty('--primary-press', `color-mix(in srgb, ${accent} 70%, black)`);
  el.style.setProperty('--on-primary', '#fff'); el.style.setProperty('--primary-tint', `color-mix(in srgb, ${accent} 12%, var(--surface))`);
  el.style.setProperty('--primary-ink', `color-mix(in srgb, ${accent} 55%, var(--text))`);
}

export function rich(text) {
  const out = []; let last = 0; const re = /\*([^*\n]+)\*/g; let m;
  while ((m = re.exec(text))) { if (m.index > last) out.push(text.slice(last, m.index)); out.push(h('strong', {}, m[1])); last = m.index + m[0].length; }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export function Chat(...bubbles) { return h('div', { class: 'chat' }, ...bubbles); }
export const Bubble = (text, dir = 'out', extra = '') => h('div', { class: `bubble bubble--${dir} ${extra}` }, rich(text), h('span', { class: 'meta' }, dir === 'out' ? '9:41 ✓✓' : '9:40'));

export function renderHandoff(cfg, { message, tooLong, number, onBack }) {
  const link = waLink(number, tooLong ? '' : message);
  return h('div', { class: 'stack gap-6 handoff' },
    h('div', { class: 'big' }, icon('check')),
    h('div', { class: 'stack gap-2' }, h('h2', { style: 'font-size:26px' }, 'Last step: tap Send in WhatsApp'),
      h('p', { class: 'muted' }, tooLong ? 'Your message is long, so copy it and paste it into the chat.' : 'We typed your message for you. WhatsApp only needs you to press Send.')),
    h('div', { class: 'chat', style: 'width:100%;text-align:left' }, h('span', { class: 'chat-label' }, 'Your message'), h('div', { class: 'bubble bubble--out' }, rich(message), h('span', { class: 'meta' }, '✓✓'))),
    tooLong ? h('div', { class: 'notice' }, icon('alert'), h('span', {}, `Messages over ${MAX_MESSAGE} characters can get cut off in links. Use Copy message, then open the chat.`)) : null,
    h('div', { class: 'stack gap-3', style: 'width:100%' },
      tooLong ? h('button', { class: 'btn btn--lg btn--block', type: 'button', onClick: () => copyText(message, 'Message copied') }, icon('copy'), 'Copy message')
        : h('a', { class: 'btn btn--lg btn--block', href: link, rel: 'noopener' }, icon('chat'), 'Open WhatsApp'),
      h('div', { class: 'row gap-3' },
        tooLong ? h('a', { class: 'btn btn--secondary grow', href: link, rel: 'noopener' }, 'Open chat') : h('button', { class: 'btn btn--secondary grow', type: 'button', onClick: () => copyText(message, 'Message copied') }, icon('copy'), 'Copy'),
        h('a', { class: 'btn btn--secondary grow', href: waWebLink(number, tooLong ? '' : message), target: '_blank', rel: 'noopener' }, 'Web version')),
      h('button', { class: 'btn btn--ghost', type: 'button', onClick: onBack }, icon('back'), 'Change my answers')),
    h('p', { class: 'hint' }, `Chat opens with ${maskNumber(number)}`));
}

/**
 * Mount the whole visitor experience into `root`.
 * opts: { src, onSend(answers, message), reportSlug, preview }
 */
export function mountVisitor(root, cfg, opts = {}) {
  clear(root); root.classList.add('formpage'); applyAccent(root, cfg.settings?.accent);
  const closed = cfg.settings?.closeDate && new Date(cfg.settings.closeDate + 'T23:59:59') < new Date();
  const inner = h('div', { class: opts.preview ? 'inner' : 'formwrap stack gap-6' });
  root.append(inner);
  const head = h('header', { class: 'formhead stack gap-3' },
    h('div', { class: 'avatar', 'aria-hidden': 'true' }, (cfg.title || '?').trim().charAt(0).toUpperCase()),
    h('h1', {}, cfg.title || 'Chat with me'),
    cfg.description ? h('p', { class: 'muted' }, cfg.description) : null);
  const show = (view) => { clear(inner); inner.append(head, view); if (!opts.preview && !opts.hideFooter) inner.append(footer()); if (!opts.preview) window.scrollTo({ top: 0 }); };
  const footer = () => h('div', { class: 'made' }, 'Made with ', h('a', { href: '/' }, 'Oya'), opts.reportSlug ? [' · ', h('a', { href: '#report', onClick: (e) => { e.preventDefault(); openReport(opts.reportSlug); } }, 'Report this link')] : null);
  if (closed) { show(h('div', { class: 'notice' }, icon('alert'), h('span', {}, 'This link is closed. Message the owner another way if you still need to reach them.'))); return; }
  const showForm = () => {
    const form = renderForm(cfg, {
      preview: opts.preview,
      onSubmit: async (answers) => {
        const message = buildMessage(cfg, answers, opts.src);
        const tooLong = message.length > MAX_MESSAGE;
        try { Promise.resolve(opts.onSend?.(answers, message)).catch(() => {}); } catch {}
        show(renderHandoff(cfg, { message, tooLong, number: cfg.number, onBack: showForm }));
        if (!tooLong && !opts.noAutoOpen && !/[?&]noauto\b/.test(location.search + location.hash)) setTimeout(() => { location.href = waLink(cfg.number, message); }, 450);
      },
    });
    show(form.el);
  };
  showForm();
}

export function openReport(slug) {
  const reasons = ['Scam or phishing', 'Pretends to be someone else', 'Harassment or spam', 'Something else'];
  let reason = reasons[0];
  const close = () => { scrim.remove(); sheet.remove(); };
  const scrim = h('div', { class: 'scrim', onClick: close });
  const send = h('button', { class: 'btn btn--block', type: 'button' }, 'Send report');
  send.addEventListener('click', async () => {
    send.disabled = true;
    try { await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: JSON.stringify({ slug, reason }) }); toast('Thanks. We will review this link.'); } catch { toast('Could not send. Try again.'); }
    close();
  });
  const sheet = h('div', { class: 'sheet stack gap-4', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Report this link' },
    h('div', { class: 'grab' }), h('h2', { style: 'font-size:22px' }, 'Report this link'),
    h('p', { class: 'muted' }, 'Tell us what is wrong. We review every report and disable links that break the rules.'),
    h('div', { class: 'stack gap-2' }, reasons.map((r, i) => h('label', { class: 'choice' }, h('input', { type: 'radio', name: 'rr', value: r, checked: i === 0, onChange: () => { reason = r; } }), h('span', { style: 'width:100%;border-radius:12px' }, r)))),
    send, h('button', { class: 'btn btn--ghost btn--block', type: 'button', onClick: close }, 'Cancel'));
  document.body.append(scrim, sheet); sheet.querySelector('input')?.focus();
}
