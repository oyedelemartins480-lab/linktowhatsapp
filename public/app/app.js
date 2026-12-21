import { h, $, clear, icon, logo, toast, copyText, mountEditor, resultCard, shortUrl, display } from '/assets/common.js';
const root = $('#app'); $('#logo').replaceChildren(logo());
const st = { user: null, devLogin: false, google: false };
async function api(method, path, body) {
  const r = await fetch(path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status }); return d;
}
const AL = 'abcdefghjkmnpqrstuvwxyz23456789'; const randSlug = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => AL[x % AL.length]).join('');
const page = (...k) => clear(root).append(h('div', { class: 'wrapp' }, ...k));
const back = (href, t) => h('a', { class: 'btn btn--ghost btn--sm', href, style: 'margin-left:-12px' }, icon('back'), t);

function signin() {
  page(h('div', { class: 'card stack gap-4', style: 'margin-top:8vh;text-align:center;align-items:center' },
    h('h1', { style: 'font-size:28px' }, 'Your links, in one place'), h('p', { class: 'muted' }, 'Custom names, click counts and saved answers. Free.'),
    st.google ? h('a', { class: 'btn btn--block', href: '/auth/google' }, 'Continue with Google') : h('button', { class: 'btn btn--block', disabled: true }, 'Google sign-in is not set up yet'),
    st.devLogin ? h('button', { class: 'btn btn--line btn--block', onClick: async () => { await api('POST', '/api/dev-login'); boot(); } }, 'Continue as dev user') : null,
    h('a', { class: 'btn btn--ghost btn--block', href: '/' }, 'Just make a quick link instead')));
}
async function list() {
  page(h('div', { class: 'spin', style: 'margin:60px auto' }));
  let forms; try { forms = (await api('GET', '/api/forms')).forms; } catch (e) { return fatal(e, list); }
  page(h('div', { class: 'pagehead' }, h('h1', {}, 'My links'), h('a', { class: 'btn btn--sm', href: '#/new' }, icon('plus'), 'New link')),
    forms.length ? h('div', { class: 'list' }, forms.map((f) => h('a', { class: 'item', href: `#/f/${f.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, f.title), h('div', { class: 'u' }, display(shortUrl(f.slug)), f.status === 'disabled' ? ' · off' : '')),
      h('div', { class: 'num' }, f.wa30, h('small', {}, 'opens, 30d'))))) :
    h('div', { class: 'card empty' }, h('h2', {}, 'No links yet'), h('p', { class: 'muted' }, 'Make one in under a minute.'), h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'Make a link')),
    h('p', { class: 'sm muted', style: 'margin-top:28px' }, st.user.email, ' · ', h('a', { href: '#', onClick: async (e) => { e.preventDefault(); await api('POST', '/api/logout'); location.reload(); } }, 'Sign out')));
}
function fatal(e, retry) { if (e.status === 401) return boot(); page(h('div', { class: 'card empty' }, h('h2', {}, 'Could not load'), h('p', { class: 'muted' }, e.message), h('button', { class: 'btn', onClick: retry }, 'Try again'))); }

function create() {
  const card = h('div', { class: 'card' });
  page(back('#/', 'My links'), h('h1', { style: 'font-size:28px;margin:8px 0 20px' }, 'New link'), card);
  mountEditor(card, { full: true, submitLabel: 'Create link', onSubmit: async (cfg) => {
    let slug = cfg.slug; const { slug: _s, ...body } = cfg;
    for (let i = 0; i < 4; i++) {
      try { const d = await api('POST', '/api/forms', { ...body, slug: slug || randSlug() }); return done(d.id, d.slug); }
      catch (e) { if (slug || !/taken/i.test(e.message)) throw e; }
    }
    throw new Error('Could not make a link. Try again.');
  } });
}
function done(id, slug) { clear(root).append(h('div', { class: 'wrapp' }, h('div', { class: 'card' }, resultCard(shortUrl(slug), { onAgain: create, extra: h('a', { class: 'btn btn--line btn--block', href: `#/f/${id}` }, 'Open dashboard') })))); }

async function detail(id) {
  page(h('div', { class: 'spin', style: 'margin:60px auto' }));
  let f, rs = []; try { f = await api('GET', `/api/forms/${id}`); if (f.responses) rs = (await api('GET', `/api/forms/${id}/responses`)).responses; } catch (e) { return fatal(e, () => detail(id)); }
  const url = shortUrl(f.slug); const wa = f.byDay.filter((d) => d.kind === 'wa').reduce((a, d) => a + d.n, 0); const views = f.byDay.filter((d) => d.kind === 'view').reduce((a, d) => a + d.n, 0);
  const days = [...new Set(f.byDay.map((d) => d.day))]; const max = Math.max(1, ...days.map((dd) => f.byDay.filter((d) => d.day === dd && d.kind === 'wa').reduce((a, d) => a + d.n, 0)));
  const bars = h('div', { class: 'bars', role: 'img', 'aria-label': 'Opens per day, last 30 days' }, days.map((dd) => { const n = f.byDay.filter((d) => d.day === dd && d.kind === 'wa').reduce((a, d) => a + d.n, 0); return h('i', { title: `${dd}: ${n}`, style: `height:${Math.max(3, (n / max) * 100)}%` }); }));
  const qr = h('div');
  page(back('#/', 'My links'), h('div', { class: 'pagehead' }, h('div', { class: 'grow' }, h('h1', { style: 'overflow:hidden;text-overflow:ellipsis' }, f.title), h('span', { class: `pill ${f.status === 'disabled' ? 'off' : ''}` }, f.status === 'disabled' ? 'Off' : 'Live')), h('a', { class: 'btn btn--line btn--sm', href: `#/f/${id}/edit` }, 'Edit')),
    h('div', { class: 'card stack gap-4' },
      h('div', { class: 'linkbox' }, h('code', {}, display(url)), h('button', { class: 'btn btn--sm', onClick: () => copyText(url, 'Link copied') }, icon('copy'), 'Copy')),
      h('div', { class: 'row gap-2 wrap' }, h('a', { class: 'btn btn--line btn--sm', href: url, target: '_blank', rel: 'noopener' }, icon('out'), 'Open'),
        h('button', { class: 'btn btn--line btn--sm', onClick: async () => { if (qr.firstChild) clear(qr); else { const { qrBox } = await import('/assets/common.js'); qr.append(await qrBox(url, f.slug)); } } }, icon('qr'), 'QR code')), qr),
    h('div', { class: 'stats', style: 'margin-top:16px' }, stat(wa, 'WhatsApp opens'), stat(views, 'Page views'), stat(f.responses, 'Answers saved')),
    h('div', { class: 'card stack gap-3', style: 'margin-top:16px' }, h('b', {}, 'Last 30 days'), days.length ? bars : h('p', { class: 'muted sm' }, 'No activity yet. Share your link to see it here.'),
      f.bySrc.length ? h('p', { class: 'sm muted' }, 'Sources: ', f.bySrc.map((s) => `${s.src || 'direct'} ${s.n}`).join(' · ')) : null,
      f.fields.length ? h('p', { class: 'xs muted' }, 'Tag a link to see where people come from, like ', h('code', {}, `${display(url)}?src=ig`)) : h('p', { class: 'xs muted' }, 'Tip: add ', h('code', {}, '?src=ig'), ' to the end of a link to count where taps come from.')),
    f.responses ? h('div', { class: 'card stack gap-3', style: 'margin-top:16px' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, 'Answers'), h('a', { class: 'btn btn--line btn--sm', href: `/api/forms/${id}/export.csv` }, icon('dl'), 'CSV')),
      h('div', { class: 'tablewrap' }, table(f, rs, id))) : null,
    h('div', { class: 'row gap-2 wrap', style: 'margin-top:24px' },
      h('button', { class: 'btn btn--line btn--sm', onClick: async () => { await api('PUT', `/api/forms/${id}`, payload(f, { status: f.status === 'disabled' ? 'active' : 'disabled' })); detail(id); } }, f.status === 'disabled' ? 'Turn on' : 'Turn off'),
      h('button', { class: 'btn btn--ghost btn--sm', style: 'color:var(--danger)', onClick: async () => { if (confirm(`Delete \u201C${f.title}\u201D? The link will stop working.`)) { await api('DELETE', `/api/forms/${id}`); toast('Deleted'); location.hash = '#/'; } } }, icon('trash'), 'Delete')));
}
const stat = (n, l) => h('div', { class: 'stat' }, h('b', {}, n), h('span', { class: 'xs muted' }, l));
function table(f, rs, id) {
  const cols = f.fields.map((x) => x.label);
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'When'), cols.map((c) => h('th', {}, c)), h('th', {}, ''))), h('tbody', {}, rs.map((r) => h('tr', {}, h('td', {}, new Date(r.created_at * 1000).toLocaleDateString()), cols.map((c) => h('td', {}, r.answers[c] || '')),
    h('td', {}, h('button', { class: 'iconbtn', 'aria-label': 'Delete answer', onClick: async () => { await api('DELETE', `/api/forms/${id}/responses/${r.id}`); detail(id); } }, icon('trash')))))));
}
const payload = (f, over = {}) => ({ title: f.title, description: f.description, number: f.number, intro: f.intro, fields: f.fields, settings: f.settings, slug: f.slug, status: f.status, ...over });
async function edit(id) {
  let f; try { f = await api('GET', `/api/forms/${id}`); } catch (e) { return fatal(e, () => edit(id)); }
  const card = h('div', { class: 'card' }); page(back(`#/f/${id}`, 'Back'), h('h1', { style: 'font-size:28px;margin:8px 0 20px' }, 'Edit link'), card);
  mountEditor(card, { full: true, initial: f, submitLabel: 'Save changes', onSubmit: async (cfg) => {
    const { slug, ...body } = cfg; const d = await api('PUT', `/api/forms/${id}`, { ...body, slug: slug || f.slug, status: f.status }); toast('Saved'); location.hash = `#/f/${id}`;
  } });
}
function route() {
  if (!st.user) return signin(); const p = location.hash.slice(1) || '/';
  if (p === '/new') return create(); let m;
  if ((m = p.match(/^\/f\/([a-z0-9]+)\/edit$/))) return edit(m[1]); if ((m = p.match(/^\/f\/([a-z0-9]+)$/))) return detail(m[1]); list();
}
async function boot() {
  try { const r = await fetch('/api/me', { headers: { 'x-requested-with': 'oya' } }); const d = await r.json(); st.user = d.user; st.devLogin = !!d.devLogin; st.google = !!d.google; } catch { st.user = null; }
  route();
}
addEventListener('hashchange', route); boot();
