import { h, $, clear, icon, LOGO, toast, copyText, normalizeNumber, checkSlug, fromTemplate, TEMPLATES, instantUrl, mountVisitor, buildMessage, formatNumber, forbiddenLabel } from '/assets/common.js';
import { questionEditor, accentPicker, chatPreview, openSheet, openQRSheet } from '/assets/editor.js';

const root = $('#app');
const state = { user: null, demo: false, devLogin: false, google: false };

/* ---------- Data layer: real API, or localStorage demo when there is no backend (static preview) ---------- */
const DEMO_KEY = 'oya-demo-v1';
const demoLoad = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || { forms: [] }; } catch { return { forms: [] }; } };
const demoSave = (d) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); } catch {} };
const rid = () => Math.random().toString(36).slice(2, 12);

async function real(method, path, body) {
  const r = await fetch(path, { method, headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('json')) throw Object.assign(new Error('no backend'), { noBackend: true });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong'), { status: r.status });
  return data;
}
async function demo(method, path, body) {
  const d = demoLoad(); const m = path.match(/^\/api\/forms(?:\/([^/?]+))?/);
  const find = (id) => d.forms.find((f) => f.id === id);
  if (path.startsWith('/api/slug-check')) { const u = new URL(path, location.origin); const s = u.searchParams.get('slug'); const e = checkSlug(s) || (d.forms.some((f) => f.slug === s && f.id !== u.searchParams.get('id')) ? 'That name is taken' : ''); return { ok: !e, error: e }; }
  if (method === 'GET' && !m[1]) return { forms: d.forms.map((f) => ({ id: f.id, slug: f.slug, title: f.title, status: f.status, wa30: 0, views30: 0 })) };
  if (method === 'GET') { const f = find(m[1]); if (!f) throw new Error('Link not found'); return { ...f, byDay: [], bySrc: [], responses: 0 }; }
  if (method === 'POST') { const f = { ...body, id: rid(), status: 'active' }; d.forms.unshift(f); demoSave(d); return { id: f.id, slug: f.slug }; }
  if (method === 'PUT') { const i = d.forms.findIndex((f) => f.id === m[1]); d.forms[i] = { ...d.forms[i], ...body }; demoSave(d); return { ok: true, slug: body.slug }; }
  if (method === 'DELETE') { d.forms = d.forms.filter((f) => f.id !== m[1]); demoSave(d); return { ok: true }; }
  return {};
}
const api = (method, path, body) => (state.demo ? demo : real)(method, path, body);

const shareUrl = (f) => (state.demo ? instantUrl(f) : `${location.origin}/${f.slug}`);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
const go = (hash) => { location.hash = hash; };

/* ---------- Shell ---------- */
function shell(active, ...content) {
  const link = (href, label, ic, cur, extra = '') => h('a', { href, 'aria-current': cur ? 'page' : null, class: extra }, extra === 'create' ? h('span', { class: 'pill' }, icon(ic)) : icon(ic), h('span', {}, label));
  const sidebar = h('aside', { class: 'sidebar' },
    h('a', { class: 'logo', href: '#/' }, h('span', { html: LOGO }).firstChild, 'WA'),
    h('nav', { 'aria-label': 'Main' }, link('#/', 'My links', 'list', active === 'links'), link('#/new', 'New link', 'plus', active === 'new'), link('#/account', 'Account', 'user', active === 'account')),
    h('div', { class: 'grow' }),
    h('div', { class: 'hint' }, state.demo ? 'Preview mode' : state.user?.email));
  const tabbar = h('nav', { class: 'tabbar', 'aria-label': 'Main' }, link('#/', 'Links', 'list', active === 'links'), link('#/new', 'New', 'plus', active === 'new', 'create'), link('#/account', 'Account', 'user', active === 'account'));
  const bannerEl = state.demo ? h('div', { class: 'banner', style: '--accent-tint:var(--primary-tint);--accent-ink:var(--primary-ink)' }, icon('alert'), 'Preview mode. Links are saved on this device only.') : null;
  clear(root).append(h('div', { class: 'app' }, sidebar, h('div', { class: 'grow', style: 'min-width:0' }, bannerEl, h('main', { class: 'app-main', id: 'main' }, ...content)), tabbar));
}
const head = (title, action) => h('div', { class: 'app-head' }, h('h1', {}, title), action);
const back = (href, label) => h('a', { class: 'btn btn--ghost btn--sm', href, style: 'align-self:flex-start;margin-left:-8px' }, icon('back'), label);
function loading() { shell('', h('div', { class: 'stack gap-4' }, h('div', { class: 'skeleton', style: 'height:40px;width:50%' }), h('div', { class: 'skeleton', style: 'height:120px' }), h('div', { class: 'skeleton', style: 'height:120px' }))); }
function errorView(e, retry) {
  shell('', h('div', { class: 'empty' }, icon('alert'), h('h2', {}, 'We could not load this'), h('p', { class: 'muted' }, e.message || 'Check your connection and try again.'), h('button', { class: 'btn', type: 'button', onClick: retry }, 'Try again')));
}

/* ---------- Welcome / sign in ---------- */
function welcome() {
  clear(root).append(h('main', { class: 'container' }, h('div', { class: 'welcome stack gap-6' },
    h('span', { html: LOGO.replace('<svg', '<svg width="56" height="56"') }),
    h('div', { class: 'stack gap-2' }, h('h1', { style: 'font-size:30px' }, 'Your links, in one place'), h('p', { class: 'muted' }, 'Short names, click counts and saved answers. Free.')),
    h('div', { class: 'stack gap-3', style: 'width:100%' },
      state.google ? h('a', { class: 'btn btn--lg btn--block', href: '/auth/google' }, 'Continue with Google') : h('button', { class: 'btn btn--lg btn--block', type: 'button', disabled: true }, 'Google sign-in is not set up yet'),
      state.devLogin ? h('button', { class: 'btn btn--secondary btn--lg btn--block', type: 'button', onClick: async () => { await real('POST', '/api/dev-login'); boot(); } }, 'Continue as dev user') : null,
      h('a', { class: 'btn btn--ghost btn--block', href: '/#make' }, 'Just make a quick link instead')),
    h('p', { class: 'hint' }, 'We only use your Google name and email to keep your links under your account.'))));
}

/* ---------- Links list ---------- */
async function viewLinks() {
  loading();
  let forms; try { forms = (await api('GET', '/api/forms')).forms; } catch (e) { return errorView(e, viewLinks); }
  const newBtn = h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'New link');
  if (!forms.length) {
    return shell('links', head('My links'), h('div', { class: 'empty card' },
      h('span', { html: '<svg viewBox="0 0 120 120" fill="none" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="var(--primary-tint)"/><rect x="30" y="38" width="60" height="38" rx="12" fill="var(--surface)" stroke="var(--primary)" stroke-width="3"/><path d="M48 76v12l14-12" fill="var(--surface)" stroke="var(--primary)" stroke-width="3" stroke-linejoin="round"/><path d="M44 52h32M44 62h20" stroke="var(--primary)" stroke-width="4" stroke-linecap="round"/></svg>' }).firstChild,
      h('h2', {}, 'Make your first link'), h('p', { class: 'muted', style: 'max-width:34ch' }, 'Pick a template, add your number and share one short link. It takes about a minute.'),
      h('a', { class: 'btn btn--lg', href: '#/new' }, icon('plus'), 'Make a link')));
  }
  shell('links', head('My links', h('span', { class: 'desktop-only' }, newBtn)),
    h('div', { class: 'link-grid' }, forms.map((f) => h('a', { class: 'card link-card', href: `#/link/${f.id}`, style: 'text-decoration:none;color:inherit' },
      h('div', { class: 'row between gap-3' }, h('b', { style: 'font-size:18px' }, f.title), f.status === 'disabled' ? h('span', { class: 'badge' }, 'Off') : h('span', { class: 'badge badge--ok' }, 'Live')),
      h('div', { class: 'hint', style: 'overflow:hidden;text-overflow:ellipsis' }, state.demo ? 'wa.wmars.live/' + f.slug : `${location.host}/${f.slug}`),
      h('div', { class: 'meta num' }, h('span', {}, `${f.wa30 || 0} opened WhatsApp`), h('span', {}, 'last 30 days'))))));
}

/* ---------- Editor ---------- */
function blank() { const c = fromTemplate('order'); return { ...c, slug: '', status: 'active' }; }

async function viewEditor(id) {
  let cfg;
  if (id) { loading(); try { cfg = await api('GET', `/api/forms/${id}`); } catch (e) { return errorView(e, () => viewEditor(id)); } cfg.settings = { accent: '#0b7a5e', tagSource: false, saveResponses: false, closeDate: '', ...cfg.settings }; }
  else cfg = blank();
  let tab = 'Basics'; let slugTouched = !!id; let slugTimer; let dirty = false;
  const errs = {};
  const touch = () => { dirty = true; drawPreview(); };
  const pvEl = h('div', { class: 'pv' });
  const mkPreview = () => {
    const screen = h('div', { class: 'pvscreen' }); const frame = h('div', { class: 'pvframe' }, screen);
    mountVisitor(screen, { ...cfg, number: normalizeNumber(cfg.number).digits || '2348000000000' }, { preview: true });
    return frame;
  };
  function drawPreview() { pvEl.replaceChildren(h('div', { class: 'stack gap-3' }, mkPreview(), chatPreview(cfg))); }

  const field = (key, label, el, hint) => h('div', { class: 'field' + (errs[key] ? ' has-error' : ''), 'data-k': key }, h('label', { for: el.id }, label), el, h('div', { class: 'error', role: 'alert', hidden: !errs[key] }, errs[key] ? [icon('alert'), h('span', {}, errs[key])] : null), hint ? h('p', { class: 'hint' }, hint) : null);
  const setErr = (k, m) => { errs[k] = m; const w = $(`[data-k="${k}"]`); if (!w) return; w.classList.toggle('has-error', !!m); const e = $('.error', w); e.hidden = !m; e.replaceChildren(...(m ? [icon('alert'), h('span', {}, m)] : [])); };

  function paneBasics() {
    const title = h('input', { class: 'input', id: 'e-title', value: cfg.title, maxlength: 60 });
    const desc = h('input', { class: 'input', id: 'e-desc', value: cfg.description, maxlength: 200 });
    const num = h('input', { class: 'input', id: 'e-num', type: 'tel', inputmode: 'tel', autocomplete: 'tel', value: cfg.number ? formatNumber(normalizeNumber(cfg.number).digits || cfg.number) : '', placeholder: '0803 000 0000' });
    const slug = h('input', { class: 'input', id: 'e-slug', value: cfg.slug, maxlength: 30, autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false' });
    const slugNote = h('p', { class: 'hint', id: 'slug-note' }, '');
    title.addEventListener('input', () => { cfg.title = title.value; if (!slugTouched) { cfg.slug = slugify(title.value); slug.value = cfg.slug; checkSlugNow(); } touch(); });
    desc.addEventListener('input', () => { cfg.description = desc.value; touch(); });
    num.addEventListener('input', () => { cfg.number = num.value; touch(); });
    num.addEventListener('blur', () => { const r = normalizeNumber(num.value); setErr('number', r.valid ? '' : r.error); if (r.valid) num.value = r.display; });
    title.addEventListener('blur', () => setErr('title', title.value.trim() ? '' : 'Add a title people will see'));
    function checkSlugNow() {
      clearTimeout(slugTimer); const s = slug.value.trim().toLowerCase(); const local = checkSlug(s);
      if (local) { slugNote.textContent = ''; return setErr('slug', s ? local : ''); }
      slugNote.textContent = 'Checking…';
      slugTimer = setTimeout(async () => { try { const r = await api('GET', `/api/slug-check?slug=${encodeURIComponent(s)}${id ? '&id=' + id : ''}`); if (slug.value.trim().toLowerCase() !== s) return; setErr('slug', r.ok ? '' : r.error); slugNote.textContent = r.ok ? `${s} is available` : ''; } catch { slugNote.textContent = ''; } }, 350);
    }
    slug.addEventListener('input', () => { slugTouched = true; cfg.slug = slug.value.trim().toLowerCase(); dirty = true; checkSlugNow(); });
    return h('div', { class: 'stack gap-6' },
      field('title', 'Page title', title), field('description', 'Short description (optional)', desc, 'Shown under the title.'),
      field('number', 'WhatsApp number', num, 'Where the chats should land.'),
      h('div', { class: 'field' + (errs.slug ? ' has-error' : ''), 'data-k': 'slug' }, h('label', { for: 'e-slug' }, 'Link name'),
        h('div', { class: 'input-group' }, h('span', { class: 'prefix' }, state.demo ? 'wa.wmars.live/' : location.host + '/'), slug), h('div', { class: 'error', role: 'alert', hidden: !errs.slug }, errs.slug ? [icon('alert'), h('span', {}, errs.slug)] : null), slugNote,
        h('p', { class: 'hint' }, 'Letters, numbers and hyphens. You can change it later, but old links will stop working.')));
  }
  function paneQuestions() { return h('div', { class: 'stack gap-4' }, h('div', { class: 'stack gap-2' }, h('h2', { style: 'font-size:20px' }, 'What should people tell you?'), h('p', { class: 'muted' }, 'Tap a question to edit it. Passwords, PINs, OTPs, BVN, NIN and card numbers are not allowed.')), questionEditor(cfg, touch),
    h('div', { class: 'field' }, h('span', { class: 'label' }, 'Start over from a template'), h('div', { class: 'row gap-2 wrap' }, TEMPLATES.map((t) => h('button', { class: 'chip', type: 'button', onClick: () => openSheet('Replace questions?', (close) => h('div', { class: 'stack gap-4' }, h('p', { class: 'muted' }, `This swaps your ${cfg.fields.length} questions for the “${t.name}” template. Your number and link name stay.`), h('button', { class: 'btn btn--block', type: 'button', onClick: () => { const n = fromTemplate(t.id); cfg.fields = n.fields; cfg.intro = n.intro; close(); touch(); draw(); } }, `Use ${t.name} template`), h('button', { class: 'btn btn--ghost btn--block', type: 'button', onClick: close }, 'Keep my questions'))) }, t.name))))); }
  function paneMessage() {
    const intro = h('textarea', { class: 'textarea', id: 'e-intro', rows: 3, maxlength: 200, value: cfg.intro });
    intro.addEventListener('input', () => { cfg.intro = intro.value; touch(); });
    const tag = h('input', { type: 'checkbox', checked: cfg.settings.tagSource }); tag.addEventListener('change', () => { cfg.settings.tagSource = tag.checked; touch(); });
    return h('div', { class: 'stack gap-6' }, field('intro', 'Message opener', intro, 'The first line of every message you receive.'),
      h('label', { class: 'switch' }, tag, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Show where they came from'), h('span', { class: 'hint', style: 'display:block' }, 'Add ?src=ig to your link and the message starts with [ig].'))),
      chatPreview(cfg));
  }
  function paneSettings() {
    const save = h('input', { type: 'checkbox', checked: cfg.settings.saveResponses }); save.addEventListener('change', () => { cfg.settings.saveResponses = save.checked; touch(); });
    const close = h('input', { class: 'input', id: 'e-close', type: 'date', value: cfg.settings.closeDate }); close.addEventListener('input', () => { cfg.settings.closeDate = close.value; touch(); });
    const live = h('input', { type: 'checkbox', checked: cfg.status !== 'disabled' }); live.addEventListener('change', () => { cfg.status = live.checked ? 'active' : 'disabled'; dirty = true; });
    return h('div', { class: 'stack gap-6' },
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Page colour'), accentPicker(cfg, touch)),
      h('label', { class: 'switch' }, save, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Keep a copy of answers'), h('span', { class: 'hint', style: 'display:block' }, 'Off by default. If on, answers are stored for 90 days and visitors are told. You can export or delete them.'))),
      field('close', 'Close this link on (optional)', close, 'After this date the page says the link is closed.'),
      id ? h('label', { class: 'switch' }, live, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Link is live'), h('span', { class: 'hint', style: 'display:block' }, 'Turn off to pause it without deleting.'))) : null);
  }
  const panes = { Basics: paneBasics, Questions: paneQuestions, Message: paneMessage, Settings: paneSettings };
  const body = h('div', { class: 'stack gap-6' });
  const tabs = h('div', { class: 'tabs', role: 'tablist' });
  function draw() {
    tabs.replaceChildren(...Object.keys(panes).map((t) => h('button', { type: 'button', role: 'tab', 'aria-selected': t === tab, onClick: () => { tab = t; draw(); } }, t)));
    body.replaceChildren(panes[tab]()); drawPreview();
  }
  function validate() {
    const r = normalizeNumber(cfg.number); let first = '';
    const fail = (k, m, t) => { setErr(k, m); if (!first) { first = t; } };
    if (!cfg.title.trim()) fail('title', 'Add a title people will see', 'Basics'); else setErr('title', '');
    if (!r.valid) fail('number', r.error, 'Basics'); else setErr('number', '');
    const sp = checkSlug(cfg.slug); if (sp) fail('slug', sp, 'Basics'); else if (errs.slug) fail('slug', errs.slug, 'Basics');
    for (const f of cfg.fields) if (forbiddenLabel(f.label)) { fail('x', '', 'Questions'); toast('Remove the question asking for sensitive details'); }
    if (first) { tab = first; draw(); const w = $('.has-error'); w?.scrollIntoView({ block: 'center', behavior: 'smooth' }); w?.querySelector('input')?.focus(); }
    return !first;
  }
  const saveBtn = h('button', { class: 'btn btn--lg btn--primary-slot', type: 'button' }, id ? 'Save changes' : 'Publish link');
  saveBtn.addEventListener('click', async () => {
    if (!validate() || saveBtn.disabled) return;
    const payload = { title: cfg.title, description: cfg.description, number: normalizeNumber(cfg.number).digits, intro: cfg.intro, fields: cfg.fields, settings: cfg.settings, slug: cfg.slug, status: cfg.status };
    saveBtn.disabled = true; clear(saveBtn).append(h('span', { class: 'spin' }), 'Saving…');
    try { const res = id ? await api('PUT', `/api/forms/${id}`, payload) : await api('POST', '/api/forms', payload); dirty = false; toast(id ? 'Saved' : 'Your link is live'); go(`#/link/${id || res.id}`); }
    catch (e) { saveBtn.disabled = false; clear(saveBtn).append(id ? 'Save changes' : 'Publish link'); if (/taken|name|reserved|Letters|characters/i.test(e.message)) { tab = 'Basics'; draw(); setErr('slug', e.message); } else toast(e.message); }
  });
  const previewBtn = h('button', { class: 'btn btn--secondary btn--lg mobile-only', type: 'button', onClick: () => openSheet('Preview', () => h('div', { class: 'stack gap-4' }, mkPreview(), chatPreview(cfg))) }, icon('eye'), 'Preview');
  shell(id ? '' : 'new', back(id ? `#/link/${id}` : '#/', id ? 'Back to link' : 'My links'), head(id ? 'Edit link' : 'New link'),
    h('div', { class: 'editor' }, h('div', { class: 'stack gap-6', style: 'min-width:0' }, tabs, body, h('div', { class: 'savebar' }, previewBtn, saveBtn)), pvEl));
  draw();
  window.onbeforeunload = () => (dirty ? 'You have unsaved changes' : undefined);
}

/* ---------- Link detail ---------- */
const SOURCES = [['ig', 'Instagram'], ['wa', 'WhatsApp status'], ['tt', 'TikTok'], ['x', 'X']];
async function viewLink(id) {
  loading(); let f; try { f = await api('GET', `/api/forms/${id}`); } catch (e) { return errorView(e, () => viewLink(id)); }
  const url = shareUrl(f);
  const wa = f.byDay.filter((d) => d.kind === 'wa').reduce((a, d) => a + d.n, 0); const views = f.byDay.filter((d) => d.kind === 'view').reduce((a, d) => a + d.n, 0);
  const rate = views ? Math.min(100, Math.round((wa / views) * 100)) + '%' : '–';
  const days = []; for (let i = 29; i >= 0; i--) days.push(new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const per = Object.fromEntries(days.map((d) => [d, 0])); f.byDay.filter((d) => d.kind === 'wa').forEach((d) => { if (d.day in per) per[d.day] = d.n; });
  const max = Math.max(1, ...Object.values(per));
  const share = navigator.share ? h('button', { class: 'btn btn--secondary', type: 'button', onClick: () => navigator.share({ title: f.title, url }).catch(() => {}) }, icon('share'), 'Share') : null;
  const resBox = h('div', { class: 'stack gap-3' });
  if (f.settings.saveResponses) loadResponses();
  async function loadResponses() {
    resBox.replaceChildren(h('div', { class: 'skeleton', style: 'height:80px' }));
    if (state.demo) return resBox.replaceChildren(h('p', { class: 'muted' }, 'Answers are saved on the real site, not in preview mode.'));
    try {
      const { responses } = await api('GET', `/api/forms/${id}/responses`);
      if (!responses.length) return resBox.replaceChildren(h('p', { class: 'muted' }, 'No answers yet. They appear here when someone taps Continue to WhatsApp.'));
      const cols = f.fields.map((x) => x.label);
      resBox.replaceChildren(h('div', { class: 'scroll-x' }, h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'When'), cols.map((c) => h('th', {}, c)), h('th', {}, h('span', { class: 'sr' }, 'Delete')))),
        h('tbody', {}, responses.map((r) => h('tr', {}, h('td', { class: 'num' }, new Date(r.created_at * 1000).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })), cols.map((c) => h('td', {}, r.answers[c] || '')),
          h('td', {}, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Delete this answer', onClick: async () => { await api('DELETE', `/api/forms/${id}/responses/${r.id}`); toast('Deleted'); loadResponses(); } }, icon('trash')))))))),
        h('a', { class: 'btn btn--secondary', href: `/api/forms/${id}/export.csv`, style: 'align-self:flex-start' }, icon('download'), 'Download CSV'));
    } catch (e) { resBox.replaceChildren(h('p', { class: 'muted' }, e.message)); }
  }
  const confirmDelete = () => openSheet('Delete this link?', (close) => h('div', { class: 'stack gap-4' }, h('p', { class: 'muted' }, `“${f.title}” and its counts and saved answers will be gone for good. People who open ${state.demo ? 'it' : '/' + f.slug} will see “Link not found”.`),
    h('button', { class: 'btn btn--danger btn--block', type: 'button', onClick: async () => { await api('DELETE', `/api/forms/${id}`); close(); toast('Link deleted'); go('#/'); } }, icon('trash'), `Delete ${f.title}`), h('button', { class: 'btn btn--ghost btn--block', type: 'button', onClick: close }, 'Keep it')));
  shell('', back('#/', 'My links'),
    head(f.title, f.status === 'disabled' ? h('span', { class: 'badge' }, 'Off') : h('span', { class: 'badge badge--ok' }, 'Live')),
    h('div', { class: 'stack gap-6' },
      h('div', { class: 'card stack gap-4' }, h('div', { class: 'link-box', title: url }, url),
        h('div', { class: 'row gap-2 wrap' }, h('button', { class: 'btn grow', type: 'button', onClick: () => copyText(url, 'Link copied') }, icon('copy'), 'Copy link'),
          h('a', { class: 'btn btn--secondary', href: url, target: '_blank', rel: 'noopener' }, icon('external'), 'Open'), h('button', { class: 'btn btn--secondary', type: 'button', onClick: () => openQRSheet(url, f.slug) }, icon('qr'), 'QR'), share)),
      h('div', { class: 'card stack gap-4' }, h('div', { class: 'row between' }, h('h2', { style: 'font-size:18px' }, 'Last 30 days'), h('span', { class: 'hint' }, 'Counts, not sent messages')),
        h('div', { class: 'stats' }, h('div', { class: 'stat' }, h('b', { class: 'num' }, views), h('span', {}, 'Page opens (est.)')), h('div', { class: 'stat' }, h('b', { class: 'num' }, wa), h('span', {}, 'Opened WhatsApp')), h('div', { class: 'stat' }, h('b', { class: 'num' }, rate), h('span', {}, 'Went on to chat'))),
        wa ? h('div', { class: 'bars', role: 'img', 'aria-label': `Opened WhatsApp per day, ${wa} in total` }, days.map((d) => h('i', { class: per[d] ? '' : 'z', style: `height:${per[d] ? Math.max(8, (per[d] / max) * 100) : 3}%`, title: `${d}: ${per[d]}` }))) : h('p', { class: 'muted' }, 'Nothing yet. Share your link and the counts show up here.'),
        f.bySrc.some((s) => s.src) ? h('div', { class: 'row-list' }, f.bySrc.filter((s) => s.src).map((s) => h('div', { class: 'row between' }, h('span', {}, s.src), h('b', { class: 'num' }, s.n)))) : null,
        h('p', { class: 'hint' }, 'Opened WhatsApp means they reached the last step. WhatsApp does not tell us if they pressed Send.')),
      h('div', { class: 'card stack gap-3' }, h('h2', { style: 'font-size:18px' }, 'Track where people come from'), h('p', { class: 'muted' }, 'Use a different link in each place. Counts show next to the source name.'),
        h('div', { class: 'row gap-2 wrap' }, SOURCES.map(([k, n]) => h('button', { class: 'chip', type: 'button', onClick: () => copyText(url + (url.includes('?') ? '&' : '?') + 'src=' + k, `${n} link copied`) }, icon('copy'), n)))),
      f.settings.saveResponses ? h('div', { class: 'card stack gap-3' }, h('h2', { style: 'font-size:18px' }, 'Answers'), h('p', { class: 'hint' }, 'Kept for 90 days, then deleted automatically.'), resBox) : null,
      h('div', { class: 'row gap-3 wrap' }, h('a', { class: 'btn btn--secondary', href: `#/edit/${id}` }, icon('edit'), 'Edit link'), h('button', { class: 'btn btn--ghost', style: 'color:var(--danger)', type: 'button', onClick: confirmDelete }, icon('trash'), 'Delete'))));
}

/* ---------- Account ---------- */
function viewAccount() {
  shell('account', head('Account'), h('div', { class: 'stack gap-6', style: 'max-width:560px' },
    h('div', { class: 'card stack gap-2' }, h('b', {}, state.demo ? 'Preview mode' : state.user.name), h('span', { class: 'muted' }, state.demo ? 'Links are saved on this device only.' : state.user.email)),
    h('div', { class: 'card stack gap-3' }, h('h2', { style: 'font-size:18px' }, 'Your visitors’ privacy'), h('p', { class: 'muted' }, 'We count clicks, not people. Answers are only kept if you turn that on for a link, for 90 days, and visitors are told.')),
    state.demo ? h('button', { class: 'btn btn--secondary', type: 'button', onClick: () => { localStorage.removeItem(DEMO_KEY); toast('Preview data cleared'); go('#/'); } }, 'Clear preview data')
      : h('button', { class: 'btn btn--secondary', type: 'button', onClick: async () => { await real('POST', '/api/logout'); state.user = null; boot(); } }, icon('logout'), 'Sign out')));
}

/* ---------- Router ---------- */
window.addEventListener('hashchange', route);
function route() {
  window.onbeforeunload = null; scrollTo({ top: 0 });
  const p = location.hash.replace(/^#/, '') || '/'; let m;
  if (p === '/') return viewLinks();
  if (p === '/new') return viewEditor();
  if (p === '/account') return viewAccount();
  if ((m = p.match(/^\/edit\/(\w+)$/))) return viewEditor(m[1]);
  if ((m = p.match(/^\/link\/(\w+)$/))) return viewLink(m[1]);
  go('#/');
}
async function boot() {
  try {
    const r = await fetch('/api/me', { headers: { 'x-requested-with': 'oya' } });
    if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('static');
    const d = await r.json(); state.devLogin = !!d.devLogin; state.google = !!d.google;
    if (r.ok) { state.user = d.user; state.demo = false; return route(); }
    welcome();
  } catch { state.demo = true; route(); }
}
boot();
