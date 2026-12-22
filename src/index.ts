import { normalizeNumber, checkSlug, forbiddenLabel, MAX_FIELDS, ACCENTS } from '../public/assets/shared.js';

interface Env { DB: D1Database; ASSETS?: Fetcher; STATIC_BASE?: string; APP_NAME: string; SESSION_SECRET: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; DEV_LOGIN?: string; ADMIN_EMAILS?: string; }
type Cfg = { title: string; description: string; number: string; intro: string; fields: any[]; settings: { accent: string; tagSource: boolean; saveResponses: boolean; closeDate: string; style?: string } };

const enc = new TextEncoder();
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (status: number, message: string) => json({ error: message }, status);
const DAY = 86400;
const today = () => new Date().toISOString().slice(0, 10);
const nowSec = () => Math.floor(Date.now() / 1000);
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/* ---------- Crypto: HMAC-signed session cookie ---------- */
async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const safeEq = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
const cookies = (req: Request) => Object.fromEntries((req.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), decodeURIComponent(c.slice(i + 1))]; }));
const isLocal = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';
function setCookie(url: URL, name: string, value: string, maxAge: number) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isLocal(url) ? '' : '; Secure'}`;
}
async function sign(env: Env, payload: string) { return `${payload}.${await hmac(env.SESSION_SECRET, payload)}`; }
async function unsign(env: Env, token: string | undefined) {
  if (!token) return null; const i = token.lastIndexOf('.'); if (i < 0) return null;
  const payload = token.slice(0, i); return safeEq(await hmac(env.SESSION_SECRET, payload), token.slice(i + 1)) ? payload : null;
}
async function getUser(req: Request, env: Env) {
  const p = await unsign(env, cookies(req).oya_session); if (!p) return null;
  const [uid, exp] = p.split('.'); if (!uid || +exp < nowSec()) return null;
  return env.DB.prepare('SELECT id, email, name FROM users WHERE id = ?').bind(uid).first<{ id: string; email: string; name: string }>();
}
const startSession = async (env: Env, url: URL, uid: string) => setCookie(url, 'oya_session', await sign(env, `${uid}.${nowSec() + 30 * DAY}`), 30 * DAY);

/* ---------- Rate limit (per isolate, best effort; Turnstile is the planned upgrade) ---------- */
const hits = new Map<string, { n: number; t: number }>();
function limited(key: string, max: number, windowSec = 60) {
  const now = Date.now(); const h = hits.get(key);
  if (!h || now - h.t > windowSec * 1000) { hits.set(key, { n: 1, t: now }); if (hits.size > 5000) hits.clear(); return false; }
  return ++h.n > max;
}
const ip = (req: Request) => req.headers.get('cf-connecting-ip') || 'local';

/* ---------- Config validation ---------- */
const TYPES = ['text', 'long', 'select', 'choice', 'number'];
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
function sanitizeCfg(b: any): { cfg?: Cfg; error?: string } {
  const title = clip(b?.title, 60) || 'Chat on WhatsApp';
  const num = normalizeNumber(b?.number); if (!num.valid) return { error: num.error || 'Check the WhatsApp number' };
  if (b?.fields == null) b = { ...b, fields: [] };
  if (!Array.isArray(b?.fields)) return { error: 'Questions are missing' };
  if (b.fields.length > MAX_FIELDS) return { error: `Use ${MAX_FIELDS} questions or fewer` };
  const fields: any[] = []; const seen = new Set<string>();
  for (const f of b.fields) {
    const label = clip(f?.label, 60); if (!label) return { error: 'Every question needs text' };
    if (forbiddenLabel(label)) return { error: 'Links cannot ask for passwords, PINs, OTPs, BVN, NIN or card details' };
    const type = TYPES.includes(f?.type) ? f.type : 'text';
    const options = (type === 'select' || type === 'choice') ? (Array.isArray(f?.options) ? f.options : []).map((o: unknown) => clip(o, 40)).filter(Boolean).slice(0, 12) : [];
    if ((type === 'select' || type === 'choice') && options.length < 2) return { error: `“${label}” needs at least two options` };
    let id = clip(f?.id, 12).replace(/[^a-z0-9]/gi, '') || rid().slice(0, 6); while (seen.has(id)) id += 'x'; seen.add(id);
    fields.push({ id, label, type, required: !!f?.required, options, digits: !!f?.digits && (type === 'text' || type === 'number'), max: 0 });
  }
  const s = b?.settings || {};
  const closeDate = /^\d{4}-\d{2}-\d{2}$/.test(s.closeDate || '') ? s.closeDate : '';
  return { cfg: { title, description: clip(b?.description, 200), number: num.digits!, intro: clip(b?.intro, 200), fields,
    settings: { accent: ACCENTS.some((a: string[]) => a[0] === s.accent) ? s.accent : ACCENTS[0][0], tagSource: !!s.tagSource, saveResponses: !!s.saveResponses, closeDate, style: s.style === 'form' ? 'form' : 'chat' } } };
}
const rowToCfg = (r: any): Cfg => ({ title: r.title, description: r.description || '', number: r.number, intro: r.message_intro || '', fields: JSON.parse(r.fields_json), settings: JSON.parse(r.settings_json) });

/* ---------- Counts ---------- */
const upsertCount = (env: Env, formId: string, src: string, kind: 'view' | 'wa', n = 1) =>
  env.DB.prepare('INSERT INTO counts (form_id, day, src, kind, n) VALUES (?, ?, ?, ?, ?) ON CONFLICT(form_id, day, src, kind) DO UPDATE SET n = n + excluded.n').bind(formId, today(), src, kind, n).run();
const cleanSrc = (v: unknown) => clip(v, 20).toLowerCase().replace(/[^a-z0-9_-]/g, '');

/* ---------- Static files ----------
   Normal deploys use the ASSETS binding (wrangler.toml). When there is no binding (deployed without
   the asset pipeline), files are served from STATIC_BASE, e.g. the public/ folder of the GitHub repo,
   so a `git push` updates the live site. */
const MIME: Record<string, string> = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', json: 'application/json', png: 'image/png', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
async function staticFile(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url); let p = url.pathname;
  if (!env.STATIC_BASE || p.includes('..') || p.includes('//')) return notFound();
  if (p.endsWith('/')) p += 'index.html';
  else if (!/\.[a-z0-9]+$/i.test(p)) return Response.redirect(`${url.origin}${p}/${url.search}`, 301);
  const type = MIME[p.split('.').pop()!.toLowerCase()]; if (!type) return notFound();
  const r = await fetch(env.STATIC_BASE + p, { cf: { cacheTtl: 60, cacheEverything: true } } as RequestInit);
  if (!r.ok) return notFound();
  return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=60', 'x-content-type-options': 'nosniff' } });
}

/* ---------- Public page ---------- */
function page(cfg: Cfg, slug: string, status: string) {
  const safe = JSON.stringify({ ...cfg, slug, ownerName: cfg.title }).replace(/</g, '\\u003c');
  const title = esc(cfg.title); const desc = esc(cfg.description || 'Answer a few quick questions, then continue on WhatsApp.');
  const body = status === 'disabled'
    ? `<div class="vis"><div class="card stack gap-4"><h1>This link is turned off</h1><p class="muted">The owner has paused it.</p><a class="btn btn--line" href="/">Make my own link</a></div></div>`
    : `<div class="vis"><div class="card"><div class="spin" role="status" aria-label="Loading"></div><noscript><p>This page needs JavaScript to open WhatsApp.</p></noscript></div></div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${title}</title><meta name="description" content="${desc}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><meta property="og:type" content="website"><meta property="og:image" content="https://wa.wmars.live/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:site_name" content="WA"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://wa.wmars.live/og.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="${esc(cfg.settings.accent)}"><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/styles.css"></head><body><div id="root">${body}</div><p style="text-align:center;font:12px sans-serif;opacity:.6;margin:16px">Built by <a href="https://wmars.live" target="_blank" rel="noopener">Martins Oyedele</a></p>${status === 'disabled' ? '' : `<script type="application/json" id="cfg">${safe}</script><script type="module" src="/assets/form.js"></script>`}</body></html>`;
}
function notFound(msg = 'This link does not exist') {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not found</title><link rel="stylesheet" href="/assets/styles.css"></head><body><div class="vis"><div class="card stack gap-4"><h1>Link not found</h1><p class="muted">${esc(msg)}. Check the spelling, or ask the person who sent it.</p><a class="btn" href="/">Make my own link</a></div></div></body></html>`, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/* ---------- Auth ---------- */
async function oauthStart(req: Request, env: Env, url: URL) {
  if (!env.GOOGLE_CLIENT_ID) return new Response('Google sign-in is not configured.', { status: 501 });
  const state = rid();
  const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${url.origin}/auth/callback`, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  return new Response(null, { status: 302, headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, 'set-cookie': setCookie(url, 'oya_state', await sign(env, state), 600) } });
}
async function oauthCallback(req: Request, env: Env, url: URL) {
  const state = url.searchParams.get('state'); const code = url.searchParams.get('code');
  if (!state || !code || (await unsign(env, cookies(req).oya_state)) !== state) return new Response('Sign-in expired. Go back and try again.', { status: 400 });
  const tok = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: `${url.origin}/auth/callback`, grant_type: 'authorization_code' }) });
  if (!tok.ok) return new Response('Google sign-in failed.', { status: 502 });
  const { id_token } = await tok.json<any>();
  // id_token came straight from Google over TLS in the token exchange, so reading its claims is safe here.
  const claims = JSON.parse(atob(id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
  const uid = await upsertUser(env, claims.sub, claims.email, claims.name || claims.email);
  return new Response(null, { status: 302, headers: { location: '/app/', 'set-cookie': await startSession(env, url, uid) } });
}
async function upsertUser(env: Env, sub: string, email: string, name: string) {
  const ex = await env.DB.prepare('SELECT id FROM users WHERE google_sub = ?').bind(sub).first<{ id: string }>();
  if (ex) return ex.id; const id = rid();
  await env.DB.prepare('INSERT INTO users (id, google_sub, email, name, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, sub, email, name, nowSec()).run(); return id;
}

/* ---------- API ---------- */
const RESERVED = new Set(['app', 'admin', 'api', 'i', 'assets', 'auth', 'favicon.svg', 'robots.txt']);
async function slugProblem(env: Env, slug: string, ownId?: string) {
  const p = checkSlug(slug); if (p) return p;
  const r = await env.DB.prepare('SELECT id FROM forms WHERE slug = ?').bind(slug).first<{ id: string }>();
  return r && r.id !== ownId ? 'That name is taken' : '';
}
const csvCell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };

async function api(req: Request, env: Env, url: URL, ctx: ExecutionContext): Promise<Response> {
  const path = url.pathname; const m = req.method;
  if (m !== 'GET' && m !== 'HEAD' && req.headers.get('x-requested-with') !== 'oya') return err(403, 'Missing header');

  if (path === '/api/click' && m === 'POST') {
    if (limited('click:' + ip(req), 30)) return err(429, 'Too many requests. Try again in a minute.');
    const b = await req.json<any>().catch(() => null); const slug = clip(b?.slug, 30).toLowerCase();
    const f = await env.DB.prepare("SELECT id, fields_json, settings_json FROM forms WHERE slug = ? AND status = 'active'").bind(slug).first<any>();
    if (!f) return err(404, 'Link not found');
    const src = cleanSrc(b?.src);
    ctx.waitUntil(upsertCount(env, f.id, src, 'wa'));
    const settings = JSON.parse(f.settings_json);
    if (settings.saveResponses && b?.answers && typeof b.answers === 'object') {
      const fields = JSON.parse(f.fields_json); const out: Record<string, string> = {};
      for (const fl of fields) { const v = clip(b.answers[fl.id], 600); if (v) out[fl.label] = v; }
      if (Object.keys(out).length) ctx.waitUntil(env.DB.prepare('INSERT INTO responses (id, form_id, answers_json, created_at, delete_after) VALUES (?, ?, ?, ?, ?)').bind(rid(), f.id, JSON.stringify(out), nowSec(), nowSec() + 90 * DAY).run());
    }
    return json({ ok: true });
  }
  if (path === '/api/report' && m === 'POST') {
    if (limited('report:' + ip(req), 5, 3600)) return err(429, 'Too many reports');
    const b = await req.json<any>().catch(() => null); const slug = clip(b?.slug, 30).toLowerCase();
    const f = await env.DB.prepare('SELECT id FROM forms WHERE slug = ?').bind(slug).first<{ id: string }>();
    if (f) await env.DB.prepare("INSERT INTO reports (id, form_id, slug, reason, created_at, status) VALUES (?, ?, ?, ?, ?, 'open')").bind(rid(), f.id, slug, clip(b?.reason, 100), nowSec()).run();
    return json({ ok: true });
  }
  if (path === '/api/quick' && m === 'POST') {
    if (limited('quick:' + ip(req), 10, 3600)) return err(429, 'Too many links from this connection. Try again later.');
    const b = await req.json<any>().catch(() => null); const { cfg, error } = sanitizeCfg(b); if (!cfg) return err(400, error!);
    await env.DB.prepare("INSERT OR IGNORE INTO users (id, google_sub, email, name, created_at) VALUES ('anon', 'anon', '', 'Anonymous', ?)").bind(nowSec()).run();
    const AL = 'abcdefghjkmnpqrstuvwxyz23456789';
    for (let i = 0; i < 5; i++) {
      const bytes = crypto.getRandomValues(new Uint8Array(6)); const slug = Array.from(bytes, (x) => AL[x % AL.length]).join('');
      if (await env.DB.prepare('SELECT 1 FROM forms WHERE slug = ?').bind(slug).first()) continue;
      const id = rid(), t = nowSec();
      await env.DB.prepare("INSERT INTO forms (id, owner_id, slug, title, description, number, fields_json, message_intro, settings_json, status, created_at, updated_at) VALUES (?, 'anon', ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)").bind(id, slug, cfg.title, cfg.description, cfg.number, JSON.stringify(cfg.fields), cfg.intro, JSON.stringify(cfg.settings), t, t).run();
      return json({ slug }, 201);
    }
    return err(500, 'Could not make a link. Try again.');
  }
  if (path === '/api/slug-check') { const s = (url.searchParams.get('slug') || '').toLowerCase(); const p = await slugProblem(env, s, url.searchParams.get('id') || undefined); return json({ ok: !p, error: p }); }
  if (path === '/api/me') { const u = await getUser(req, env); return u ? json({ user: u, devLogin: env.DEV_LOGIN === '1' }) : json({ user: null, devLogin: env.DEV_LOGIN === '1', google: !!env.GOOGLE_CLIENT_ID }, 401); }
  if (path === '/api/logout' && m === 'POST') return json({ ok: true }, 200, { 'set-cookie': setCookie(url, 'oya_session', '', 0) });
  if (path === '/api/dev-login' && m === 'POST') {
    if (env.DEV_LOGIN !== '1' || !isLocal(url)) return err(404, 'Not found');
    const uid = await upsertUser(env, 'dev', 'dev@localhost', 'Dev User'); return json({ ok: true }, 200, { 'set-cookie': await startSession(env, url, uid) });
  }

  const user = await getUser(req, env); if (!user) return err(401, 'Sign in to continue');
  const own = (id: string) => env.DB.prepare('SELECT * FROM forms WHERE id = ? AND owner_id = ?').bind(id, user.id).first<any>();

  if (path === '/api/admin/stats' && m === 'GET') {
    const admins = (env.ADMIN_EMAILS || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
    if (!user.email || !admins.includes(user.email.toLowerCase())) return err(403, 'This page is private');
    const since = new Date(Date.now() - 29 * DAY * 1000).toISOString().slice(0, 10); const sinceSec = nowSec() - 29 * DAY;
    const q = (sql: string, ...b: unknown[]) => env.DB.prepare(sql).bind(...b);
    const [totals, users, answers, daily, links, signups, top, recent] = await env.DB.batch([
      q("SELECT COUNT(*) total, COALESCE(SUM(owner_id='anon'),0) anon, COALESCE(SUM(status='active'),0) active, COALESCE(SUM(json_array_length(fields_json)>0),0) withq FROM forms"),
      q("SELECT COUNT(*) n FROM users WHERE id != 'anon'"),
      q('SELECT COUNT(*) n FROM responses'),
      q('SELECT day, kind, SUM(n) n FROM counts WHERE day >= ? GROUP BY day, kind', since),
      q("SELECT date(created_at, 'unixepoch') d, COUNT(*) n FROM forms WHERE created_at >= ? GROUP BY d", sinceSec),
      q("SELECT date(created_at, 'unixepoch') d, COUNT(*) n FROM users WHERE id != 'anon' AND created_at >= ? GROUP BY d", sinceSec),
      q("SELECT f.slug, f.title, f.owner_id = 'anon' anon, f.created_at, COALESCE(SUM(CASE WHEN c.kind = 'wa' THEN c.n END), 0) opens, COALESCE(SUM(CASE WHEN c.kind = 'view' THEN c.n END), 0) views FROM forms f LEFT JOIN counts c ON c.form_id = f.id AND c.day >= ? GROUP BY f.id ORDER BY opens DESC, views DESC, f.created_at DESC LIMIT 10", since),
      q("SELECT name, email, created_at FROM users WHERE id != 'anon' ORDER BY created_at DESC LIMIT 10"),
    ]);
    return json({ since, totals: totals.results[0], users: (users.results[0] as any).n, answers: (answers.results[0] as any).n, daily: daily.results, links: links.results, signups: signups.results, top: top.results, recent: recent.results });
  }

  if (path === '/api/forms' && m === 'GET') {
    const rows = (await env.DB.prepare(`SELECT f.id, f.slug, f.title, f.status, f.updated_at,
      COALESCE((SELECT SUM(n) FROM counts c WHERE c.form_id = f.id AND c.kind = 'wa' AND c.day >= date('now','-30 day')), 0) AS wa30,
      COALESCE((SELECT SUM(n) FROM counts c WHERE c.form_id = f.id AND c.kind = 'view' AND c.day >= date('now','-30 day')), 0) AS views30
      FROM forms f WHERE f.owner_id = ? ORDER BY f.updated_at DESC`).bind(user.id).all()).results;
    return json({ forms: rows });
  }
  if (path === '/api/forms' && m === 'POST') {
    const n = await env.DB.prepare('SELECT COUNT(*) AS c FROM forms WHERE owner_id = ?').bind(user.id).first<{ c: number }>();
    if ((n?.c || 0) >= 20) return err(400, 'You can have up to 20 links. Delete one to add another.');
    const b = await req.json<any>().catch(() => null); const { cfg, error } = sanitizeCfg(b); if (!cfg) return err(400, error!);
    const slug = clip(b?.slug, 30).toLowerCase(); const sp = await slugProblem(env, slug); if (sp) return err(400, sp);
    const id = rid(), t = nowSec();
    await env.DB.prepare("INSERT INTO forms (id, owner_id, slug, title, description, number, fields_json, message_intro, settings_json, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)")
      .bind(id, user.id, slug, cfg.title, cfg.description, cfg.number, JSON.stringify(cfg.fields), cfg.intro, JSON.stringify(cfg.settings), t, t).run();
    return json({ id, slug }, 201);
  }
  const fm = path.match(/^\/api\/forms\/([a-z0-9]+)(?:\/(responses|export\.csv)(?:\/([a-z0-9]+))?)?$/);
  if (fm) {
    const [, id, sub, rid2] = fm; const row = await own(id); if (!row) return err(404, 'Link not found');
    if (!sub && m === 'GET') {
      const byDay = (await env.DB.prepare("SELECT day, kind, SUM(n) AS n FROM counts WHERE form_id = ? AND day >= date('now','-29 day') GROUP BY day, kind ORDER BY day").bind(id).all()).results;
      const bySrc = (await env.DB.prepare("SELECT src, SUM(n) AS n FROM counts WHERE form_id = ? AND kind = 'wa' AND day >= date('now','-29 day') GROUP BY src ORDER BY n DESC LIMIT 8").bind(id).all()).results;
      const rc = await env.DB.prepare('SELECT COUNT(*) AS c FROM responses WHERE form_id = ?').bind(id).first<{ c: number }>();
      return json({ id, slug: row.slug, status: row.status, ...rowToCfg(row), byDay, bySrc, responses: rc?.c || 0 });
    }
    if (!sub && m === 'PUT') {
      const b = await req.json<any>().catch(() => null); const { cfg, error } = sanitizeCfg(b); if (!cfg) return err(400, error!);
      let slug = row.slug; const want = clip(b?.slug, 30).toLowerCase();
      if (want && want !== row.slug) { const sp = await slugProblem(env, want, id); if (sp) return err(400, sp); slug = want; }
      const status = b?.status === 'disabled' ? 'disabled' : 'active';
      await env.DB.prepare('UPDATE forms SET slug = ?, title = ?, description = ?, number = ?, fields_json = ?, message_intro = ?, settings_json = ?, status = ?, updated_at = ? WHERE id = ?')
        .bind(slug, cfg.title, cfg.description, cfg.number, JSON.stringify(cfg.fields), cfg.intro, JSON.stringify(cfg.settings), status, nowSec(), id).run();
      if (!cfg.settings.saveResponses) await env.DB.prepare('DELETE FROM responses WHERE form_id = ?').bind(id).run();
      return json({ ok: true, slug });
    }
    if (!sub && m === 'DELETE') {
      await env.DB.batch([env.DB.prepare('DELETE FROM responses WHERE form_id = ?').bind(id), env.DB.prepare('DELETE FROM counts WHERE form_id = ?').bind(id), env.DB.prepare('DELETE FROM forms WHERE id = ?').bind(id)]);
      return json({ ok: true });
    }
    if (sub === 'responses' && !rid2 && m === 'GET') {
      const rs = (await env.DB.prepare('SELECT id, answers_json, created_at FROM responses WHERE form_id = ? ORDER BY created_at DESC LIMIT 200').bind(id).all()).results as any[];
      return json({ responses: rs.map((r) => ({ id: r.id, created_at: r.created_at, answers: JSON.parse(r.answers_json) })) });
    }
    if (sub === 'responses' && rid2 && m === 'DELETE') { await env.DB.prepare('DELETE FROM responses WHERE id = ? AND form_id = ?').bind(rid2, id).run(); return json({ ok: true }); }
    if (sub === 'export.csv' && m === 'GET') {
      const cfg = rowToCfg(row); const rs = (await env.DB.prepare('SELECT answers_json, created_at FROM responses WHERE form_id = ? ORDER BY created_at DESC').bind(id).all()).results as any[];
      const cols = cfg.fields.map((f) => f.label);
      const lines = [['Date', ...cols].map(csvCell).join(','), ...rs.map((r) => { const a = JSON.parse(r.answers_json); return [new Date(r.created_at * 1000).toISOString(), ...cols.map((c) => a[c] ?? '')].map(csvCell).join(','); })];
      return new Response('\ufeff' + lines.join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${row.slug}-responses.csv"` } });
    }
  }
  return err(404, 'Not found');
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url); const path = url.pathname;
    try {
      if (path === '/auth/google') return oauthStart(req, env, url);
      if (path === '/auth/callback') return oauthCallback(req, env, url);
      if (path.startsWith('/api/')) return await api(req, env, url, ctx);
      const slug = decodeURIComponent(path.slice(1)).toLowerCase();
      if (!slug || slug.includes('/') || slug.includes('.') || RESERVED.has(slug)) return env.ASSETS ? env.ASSETS.fetch(req) : staticFile(req, env);
      if (checkSlug(slug)) return notFound();
      const row = await env.DB.prepare('SELECT * FROM forms WHERE slug = ?').bind(slug).first<any>();
      if (!row) return notFound();
      if (row.status === 'active') {
        const cfg0 = rowToCfg(row);
        if (!cfg0.fields.length) {
          ctx.waitUntil(upsertCount(env, row.id, clip(url.searchParams.get('src'), 20).toLowerCase().replace(/[^a-z0-9_-]/g, ''), 'wa'));
          return new Response(null, { status: 302, headers: { location: `https://wa.me/${cfg0.number}${cfg0.intro ? '?text=' + encodeURIComponent(cfg0.intro) : ''}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
        }
      }
      if (row.status === 'active' && Math.random() < 0.1) ctx.waitUntil(upsertCount(env, row.id, '', 'view', 10));
      return new Response(page(rowToCfg(row), slug, row.status), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" } });
    } catch (e) {
      console.error(e); return err(500, 'Something went wrong on our side. Please try again.');
    }
  },
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(env.DB.prepare('DELETE FROM responses WHERE delete_after < ?').bind(nowSec()).run());
    ctx.waitUntil(env.DB.prepare("DELETE FROM counts WHERE day < date('now','-120 day')").run());
  },
};
