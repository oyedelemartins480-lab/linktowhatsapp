import { h, $, clear, logo } from '/assets/common.js';

$('#logo').append(logo());
const root = $('#app');
const nf = new Intl.NumberFormat('en');
const fmt = (n) => nf.format(Math.round(n || 0));
const dayKey = (d) => d.toISOString().slice(0, 10);

function lastDays(since, n = 30) {
  const start = new Date(since + 'T00:00:00Z'); const out = [];
  for (let i = 0; i < n; i++) out.push(dayKey(new Date(start.getTime() + i * 864e5)));
  return out;
}

function chart(title, total, days, values, tone) {
  const max = Math.max(1, ...values);
  const bars = h('div', { class: 'bars', role: 'img', 'aria-label': `${title}, last 30 days, ${total} total` },
    days.map((d, i) => h('i', { title: `${d}: ${values[i]}`, style: `height:${Math.max(3, Math.round((values[i] / max) * 100))}%;${tone ? 'background:' + tone : ''}` })));
  return h('div', { class: 'card stack gap-3', style: 'padding:18px' },
    h('div', { class: 'row', style: 'justify-content:space-between;align-items:baseline' }, h('b', null, title), h('span', { class: 'xs muted' }, 'last 30 days')),
    h('div', { class: 'num', style: 'text-align:left;font-size:30px' }, fmt(total)),
    bars,
    h('div', { class: 'row xs muted', style: 'justify-content:space-between' }, h('span', null, days[0].slice(5)), h('span', null, days[days.length - 1].slice(5))));
}

const tile = (label, value, sub) => h('div', { class: 'stat' }, h('b', null, fmt(value)), h('span', { class: 'sm' }, label), sub ? h('div', { class: 'xs muted' }, sub) : null);
const ago = (sec) => { const s = Math.max(1, Math.floor(Date.now() / 1000 - sec)); if (s < 3600) return Math.ceil(s / 60) + ' min ago'; if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago'; };

function table(head, rows, empty) {
  if (!rows.length) return h('p', { class: 'muted sm', style: 'padding:8px 0' }, empty);
  return h('div', { class: 'tablewrap' }, h('table', null, h('thead', null, h('tr', null, head.map((x) => h('th', null, x)))), h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, c)))))));
}

function view(d) {
  const days = lastDays(d.since);
  const series = (arr, kind) => { const m = new Map(); for (const r of arr) if (!kind || r.kind === kind) m.set(r.day ?? r.d, (m.get(r.day ?? r.d) || 0) + r.n); return days.map((x) => m.get(x) || 0); };
  const opens = series(d.daily, 'wa'), views = series(d.daily, 'view'), links = series(d.links), signups = series(d.signups);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const t = d.totals;
  clear(root).append(
    h('div', { class: 'pagehead' }, h('h1', null, 'Overview'), h('span', { class: 'xs muted' }, 'Live from the database')),
    h('div', { class: 'stats s4' },
      tile('Links', t.total, `${fmt(t.active)} active`),
      tile('Signed-in users', d.users),
      tile('With questions', t.withq, `${fmt(t.total - t.withq)} direct`),
      tile('Answers saved', d.answers)),
    h('div', { class: 'grid2', style: 'margin-top:16px' },
      chart('WhatsApp opens', sum(opens), days, opens),
      chart('Page views (est.)', sum(views), days, views, '#5d636b'),
      chart('Links created', sum(links), days, links, '#0f1115'),
      chart('Signups', sum(signups), days, signups, '#b8860b')),
    h('h2', { style: 'font-size:20px;margin:32px 0 8px' }, 'Top links, last 30 days'),
    table(['Link', 'Owner', 'Opens', 'Views'], d.top.map((r) => [h('a', { href: '/' + r.slug, target: '_blank', rel: 'noopener' }, 'wa.wmars.live/' + r.slug), r.anon ? 'Quick link' : 'Signed in', fmt(r.opens), fmt(r.views)]), 'No links yet.'),
    h('h2', { style: 'font-size:20px;margin:32px 0 8px' }, 'Newest users'),
    table(['Name', 'Email', 'Joined'], d.recent.map((r) => [r.name || '', r.email, ago(r.created_at)]), 'Nobody has signed in yet.'),
    h('p', { class: 'xs muted', style: 'margin-top:24px' }, `Quick links made without signing in: ${fmt(t.anon)}. Views are sampled 1 in 10, so they are estimates. Counts older than 90 days are cleaned up daily. Answers are never shown here.`));
}

function message(title, text, action) {
  clear(root).append(h('div', { class: 'card stack gap-4', style: 'margin-top:8vh;text-align:center;align-items:center' }, h('h1', { style: 'font-size:26px' }, title), h('p', { class: 'muted' }, text), action));
}

async function boot() {
  const me = await fetch('/api/me', { credentials: 'same-origin' }).then((r) => r.json()).catch(() => null);
  if (!me || !me.user) return message('Admin sign-in', 'Sign in with the admin Google account.', me && me.google ? h('a', { class: 'btn btn--block', href: '/auth/google' }, 'Continue with Google') : h('button', { class: 'btn btn--block', disabled: true }, 'Google sign-in is not set up'));
  const r = await fetch('/api/admin/stats', { credentials: 'same-origin' });
  if (r.status === 403) return message('Private page', `${me.user.email} does not have access.`, h('a', { class: 'btn btn--line', href: '/app/' }, 'Go to my links'));
  if (!r.ok) return message('Could not load', 'Something went wrong. Try again.', h('button', { class: 'btn', onClick: boot }, 'Try again'));
  view(await r.json());
}
boot();
