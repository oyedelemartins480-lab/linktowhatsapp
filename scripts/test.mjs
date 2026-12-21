// End-to-end API test against `wrangler dev` (default http://localhost:8787). Run: npm test
const B = process.env.BASE || 'http://localhost:8787';
let jar = ''; let fails = 0;
const H = { 'content-type': 'application/json', 'x-requested-with': 'oya' };
async function call(method, path, body, extra = {}) {
  const r = await fetch(B + path, { method, headers: { ...H, cookie: jar, ...extra }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const sc = r.headers.get('set-cookie'); if (sc) jar = sc.split(';')[0];
  const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: r.status, data, headers: r.headers };
}
const ok = (name, cond, info = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + info}`); if (!cond) fails++; };
const slug = 't' + Math.random().toString(36).slice(2, 8);
const form = (o = {}) => ({ title: 'Test shop', description: 'd', number: '08147849119', intro: 'Hello!', slug, fields: [{ id: 'a1', label: 'Full name', type: 'text', required: true }, { id: 'a2', label: 'Area', type: 'select', required: true, options: ['Lekki', 'Ikeja'] }], settings: { accent: '#0b7a5e', tagSource: true, saveResponses: true, closeDate: '' }, ...o });

ok('unauthenticated /api/me is 401', (await call('GET', '/api/me')).status === 401);
ok('mutating call without header is 403', (await call('POST', '/api/forms', form(), { 'x-requested-with': '' })).status === 403);
ok('unauthenticated create is 401', (await call('POST', '/api/forms', form())).status === 401);
ok('dev login', (await call('POST', '/api/dev-login')).status === 200);
ok('/api/me after login', (await call('GET', '/api/me')).data.user?.email === 'dev@localhost');
const c = await call('POST', '/api/forms', form()); ok('create form', c.status === 201, JSON.stringify(c.data));
const id = c.data.id;
ok('duplicate slug rejected', (await call('POST', '/api/forms', form())).status === 400);
ok('reserved slug rejected', (await call('POST', '/api/forms', form({ slug: 'admin' }))).status === 400);
ok('forbidden label rejected', (await call('POST', '/api/forms', form({ slug: slug + 'x', fields: [{ id: 'z', label: 'Enter your BVN', type: 'text' }] }))).status === 400);
ok('bad number rejected', (await call('POST', '/api/forms', form({ slug: slug + 'y', number: '12345' }))).status === 400);
ok('>8 fields rejected', (await call('POST', '/api/forms', form({ slug: slug + 'z', fields: Array.from({ length: 9 }, (_, i) => ({ id: 'f' + i, label: 'Q' + i, type: 'text' })) }))).status === 400);
const g = await call('GET', '/api/forms/' + id); ok('number normalised to 2348147849119', g.data.number === '2348147849119', g.data.number);
const pub = await call('GET', '/' + slug); ok('public page renders', pub.status === 200 && pub.data.includes('Test shop') && pub.data.includes('id="cfg"'));
ok('public page has CSP', !!pub.headers.get('content-security-policy'));
ok('xss escaped in title', (await (async () => { await call('PUT', '/api/forms/' + id, { ...form({ title: '<script>alert(1)</script>' }), slug }); const r = await call('GET', '/' + slug); return !r.data.includes('<script>alert(1)') ; })()));
await call('PUT', '/api/forms/' + id, { ...form(), slug });
ok('unknown slug 404', (await call('GET', '/nope-' + slug)).status === 404);
ok('static / works', (await call('GET', '/')).status === 200);
ok('/app redirects or serves', [200, 301, 302, 307, 308].includes((await call('GET', '/app')).status));
ok('click counted', (await call('POST', '/api/click', { slug, src: 'IG', answers: { a1: 'Tola', a2: 'Lekki' } })).status === 200);
await new Promise((r) => setTimeout(r, 600));
const s = await call('GET', '/api/forms/' + id); ok('wa count = 1', s.data.byDay.some((d) => d.kind === 'wa' && d.n === 1), JSON.stringify(s.data.byDay));
ok('source tracked as ig', s.data.bySrc[0]?.src === 'ig', JSON.stringify(s.data.bySrc));
const r = await call('GET', `/api/forms/${id}/responses`); ok('response saved', r.data.responses?.length === 1 && r.data.responses[0].answers['Full name'] === 'Tola');
const csv = await call('POST', '/api/click', { slug, src: '', answers: { a1: '=HYPERLINK("x")', a2: 'Ikeja' } }); await new Promise((r) => setTimeout(r, 400));
const ex = await call('GET', `/api/forms/${id}/export.csv`); ok('csv neutralises formulas', ex.data.includes(`"'=HYPERLINK`), ex.data);
ok('delete response', (await call('DELETE', `/api/forms/${id}/responses/${r.data.responses[0].id}`)).status === 200);
await call('PUT', '/api/forms/' + id, { ...form({ settings: { accent: '#0b7a5e', saveResponses: false } }), slug });
ok('turning off saving deletes responses', (await call('GET', `/api/forms/${id}/responses`)).data.responses.length === 0);
ok('report accepted', (await call('POST', '/api/report', { slug, reason: 'Scam' })).status === 200);
await call('PUT', '/api/forms/' + id, { ...form(), slug, status: 'disabled' });
ok('disabled page has no form', !(await call('GET', '/' + slug)).data.includes('id="cfg"'));
ok('disabled link click rejected', (await call('POST', '/api/click', { slug })).status === 404);
const other = await fetch(B + '/api/forms/' + id, { headers: H }); ok('other user cannot read form', other.status === 401);
ok('slug check taken', (await call('GET', '/api/slug-check?slug=' + slug)).data.ok === false);
ok('slug check free', (await call('GET', '/api/slug-check?slug=free-' + slug)).data.ok === true);
let limited = 0; for (let i = 0; i < 40; i++) { if ((await call('POST', '/api/click', { slug: 'x' + i })).status === 429) limited++; } ok('click rate limit kicks in', limited > 0);
ok('list forms', (await call('GET', '/api/forms')).data.forms.some((f) => f.id === id));
ok('delete form', (await call('DELETE', '/api/forms/' + id)).status === 200);
ok('deleted page 404', (await call('GET', '/' + slug)).status === 404);
console.log(fails ? `\n${fails} FAILED` : '\nAll passed'); process.exit(fails ? 1 : 0);
