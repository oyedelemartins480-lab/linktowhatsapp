import { h, $, icon, LOGO, toast, copyText, Chat, Bubble, normalizeNumber, buildMessage, TEMPLATES, fromTemplate, instantUrl, waLink, formatNumber } from './common.js';
import { questionEditor, accentPicker, chatPreview, openQRSheet } from './editor.js';
import { renderForm, applyAccent } from './common.js';

$('#logo').innerHTML = LOGO;

// Before / after
$('#compare').append(
  h('div', { class: 'stack gap-2' }, Chat(h('span', { class: 'chat-label' }, 'Before'), Bubble('hi', 'in'), Bubble('Hello. How much?', 'in', 'bubble--dim'))),
  h('div', { class: 'stack gap-2' }, Chat(h('span', { class: 'chat-label' }, 'With WA'), Bubble('Hello! I would like to place an order.\n\n*Full name:* Tola Ade\n*Delivery area:* Lekki\n*What would you like to order?* 2 red wigs, 14 inch', 'in'))));

// Personas + FAQ
const P = [['Social sellers', 'Put one link in your Instagram bio. Orders arrive with the name, item and area already filled.'], ['Class reps and clubs', 'Collect name, matric number and level without a paid form tool. Share the link in the group.'], ['Service businesses', 'Bookings, quotes and enquiries land with the date, the job and the location.']];
$('#personas').append(...P.map(([t, d]) => h('div', { class: 'card stack gap-2' }, h('b', {}, t), h('span', { class: 'muted' }, d))));
const Q = [
  ['Does WA send the message for me?', 'No. WhatsApp never lets a link send for someone. It opens the chat with the message typed, and the visitor taps Send. We tell them this on the last screen.'],
  ['Do you see my customers’ answers?', 'Instant links store nothing. Your settings live in the link itself. With an account you can choose to keep answers for 90 days, and visitors are told when you do.'],
  ['Is it really free?', 'Yes. It runs on free infrastructure, with no ads and no watermark.'],
  ['What can I not ask for?', 'Passwords, PINs, OTPs, BVN, NIN or card details. The maker blocks these to protect your visitors.'],
  ['Can I get a short name like wa.wmars.live/ada?', 'Yes, with a free account. Instant links are longer because they carry your settings.'],
];
$('#faq').append(...Q.map(([q, a]) => h('details', {}, h('summary', {}, q), h('p', {}, a))));

// Generator
const cfg = fromTemplate('order');
const state = { number: '', numberTouched: false, url: '' };
const gen = $('#gen');

const tplRow = h('div', { class: 'row gap-2 wrap', role: 'group', 'aria-label': 'Templates' });
const setTpl = (id) => {
  const nu = fromTemplate(id); Object.assign(cfg, nu, { number: state.number });
  title.value = cfg.title; intro.value = cfg.intro; applyAccent(gen, cfg.settings.accent);
  tplRow.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c.dataset.id === id));
  qeWrap.replaceChildren(questionEditor(cfg, update)); update();
};
TEMPLATES.forEach((t) => tplRow.append(h('button', { class: 'chip', type: 'button', 'data-id': t.id, 'aria-pressed': t.id === 'order', onClick: () => setTpl(t.id) }, t.name)));

const numInput = h('input', { class: 'input', id: 'g-num', type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '0803 000 0000', 'aria-describedby': 'g-num-h' });
const numErr = h('div', { class: 'error', role: 'alert', hidden: true });
const numField = h('div', { class: 'field' }, h('label', { for: 'g-num' }, 'Your WhatsApp number'), numInput, numErr, h('p', { class: 'hint', id: 'g-num-h' }, 'Starts with 0 or +234 for Nigeria. Other countries: use +country code.'));
const title = h('input', { class: 'input', id: 'g-title', value: cfg.title, maxlength: 60 });
const intro = h('textarea', { class: 'textarea', id: 'g-intro', rows: 2, maxlength: 200, value: cfg.intro });
const qeWrap = h('div', {}, questionEditor(cfg, () => update()));
const preview = h('div', {});
const out = h('div', { id: 'g-out' });

function checkNumber(show) {
  const r = normalizeNumber(numInput.value);
  state.number = r.valid ? r.digits : ''; cfg.number = state.number;
  const bad = show && numInput.value.trim() && !r.valid || (show && !numInput.value.trim());
  numField.classList.toggle('has-error', !!bad); numErr.hidden = !bad; numErr.replaceChildren(...(bad ? [icon('alert'), h('span', {}, r.error)] : []));
  return r.valid;
}
numInput.addEventListener('blur', () => { state.numberTouched = true; checkNumber(true); update(); });
numInput.addEventListener('input', () => { checkNumber(numField.classList.contains('has-error')); update(); });
title.addEventListener('input', () => { cfg.title = title.value; update(); });
intro.addEventListener('input', () => { cfg.intro = intro.value; update(); });

function update() {
  preview.replaceChildren(chatPreview(cfg));
  const ok = state.number && cfg.fields.length >= 0 && cfg.title.trim();
  out.replaceChildren();
  const btn = h('button', { class: 'btn btn--lg btn--block', type: 'button', onClick: make }, icon('link'), 'Get my link');
  if (!ok) btn.setAttribute('aria-disabled', 'true');
  out.append(btn, !state.number ? h('p', { class: 'hint' }, 'Add your WhatsApp number to get your link.') : null);
}
function make() {
  if (!checkNumber(true)) { numInput.focus(); numField.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  const url = instantUrl(cfg); state.url = url;
  const share = navigator.share ? h('button', { class: 'btn btn--secondary', type: 'button', onClick: () => navigator.share({ title: cfg.title, url }).catch(() => {}) }, icon('share'), 'Share') : null;
  const card = h('div', { class: 'link-out' },
    h('div', { class: 'row gap-2' }, h('span', { class: 'badge badge--ok' }, 'Your link is ready'), h('span', { class: 'hint' }, `${url.length} characters`)),
    h('div', { class: 'link-box', title: url }, url),
    h('div', { class: 'row gap-2 wrap' },
      h('button', { class: 'btn grow', type: 'button', onClick: () => copyText(url, 'Link copied') }, icon('copy'), 'Copy link'),
      h('a', { class: 'btn btn--secondary', href: url, target: '_blank', rel: 'noopener' }, icon('external'), 'Try it'),
      h('button', { class: 'btn btn--secondary', type: 'button', onClick: () => openQRSheet(url, 'oya-qr', 'Print this or put it on your flyer.') }, icon('qr'), 'QR'), share),
    h('div', { class: 'notice notice--info' }, icon('shield'), h('span', {}, 'This link holds your settings, so we store nothing. Want a short name, a click count and saved answers? ', h('a', { href: '/app/' }, 'Make a free account.'))));
  out.replaceChildren(card); card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

gen.append(
  h('div', { class: 'stack gap-6' },
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Start from'), tplRow), numField,
    h('div', { class: 'field' }, h('label', { for: 'g-title' }, 'Page title'), title),
    h('div', { class: 'field' }, h('label', { for: 'g-intro' }, 'Message opener'), intro, h('p', { class: 'hint' }, 'The first line of the WhatsApp message.')),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Questions'), qeWrap),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Page colour'), accentPicker(cfg, () => { applyAccent(gen, cfg.settings.accent); update(); })),
    out),
  h('div', { class: 'sticky-col stack gap-4' }, preview, h('p', { class: 'hint' }, 'This is the message a visitor sends you. They can edit it before they tap Send.')));
update();
