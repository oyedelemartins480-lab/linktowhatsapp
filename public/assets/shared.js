// Logic shared by the browser and the Worker (imported by both).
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

export const ACCENTS = [['#0b7a5e', 'Green'], ['#1d4ed8', 'Blue'], ['#6d28d9', 'Violet'], ['#be185d', 'Pink'], ['#c2410c', 'Orange'], ['#111827', 'Black']];
export const MAX_FIELDS = 8;
