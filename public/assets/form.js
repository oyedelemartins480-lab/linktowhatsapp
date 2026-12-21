import { mountVisitor } from './common.js';
const cfg = JSON.parse(document.getElementById('cfg').textContent);
const src = new URLSearchParams(location.search).get('src') || '';
document.title = cfg.title;
mountVisitor(document.getElementById('root'), cfg, {
  src, reportSlug: cfg.slug,
  onSend: (answers) => fetch('/api/click', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-requested-with': 'oya' }, body: JSON.stringify({ slug: cfg.slug, src, answers: cfg.settings.saveResponses ? answers : undefined }) }),
});
