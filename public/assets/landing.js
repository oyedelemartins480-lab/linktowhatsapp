import { h, $, clear, mountEditor, resultCard, shortUrl, logo, icon } from '/assets/common.js';
const slot = $('#maker'); $('#logo').replaceChildren(logo());
async function create(cfg) {
  const { slug: _ignore, ...body } = cfg;
  const r = await fetch('/api/quick', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Could not make the link. Try again.');
  const nudge = h('p', { class: 'sm muted', style: 'text-align:center' }, 'Want your own name, like wa.wmars.live/yourbrand, plus click counts? ', h('a', { href: '/app/', style: 'font-weight:600' }, 'Sign in'), '.');
  clear(slot).append(resultCard(shortUrl(d.slug), { onAgain: start, extra: nudge })); slot.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function start() { mountEditor(slot, { onSubmit: create }); }
start();
