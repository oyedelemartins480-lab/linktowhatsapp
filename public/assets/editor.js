// Question editor, chat preview and sheets shared by the instant generator and the app builder.
import { h, clear, icon, toast, buildMessage, Chat, Bubble, TYPE_LABEL, MAX_FIELDS, forbiddenLabel, ACCENTS, downloadQR, qrSvg, copyText } from './common.js';

const uid = () => Math.random().toString(36).slice(2, 8);

export function sampleFor(f) {
  if (f.options?.length) return f.options[0];
  if (f.digits) return '251901103';
  if (/name/i.test(f.label)) return 'Tola Ade';
  if (f.type === 'number') return '2';
  return 'Their answer';
}
export function chatPreview(cfg) {
  const answers = Object.fromEntries(cfg.fields.map((f) => [f.id, sampleFor(f)]));
  const msg = buildMessage(cfg, answers, cfg.settings?.tagSource ? 'IG' : '');
  return Chat(h('span', { class: 'chat-label' }, 'What lands in your WhatsApp'), Bubble(msg, 'out'));
}

export function openSheet(title, content, { onClose } = {}) {
  const close = () => { scrim.remove(); sheet.remove(); document.removeEventListener('keydown', esc); onClose?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const scrim = h('div', { class: 'scrim', onClick: close });
  const sheet = h('div', { class: 'sheet stack gap-4', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'grab' }), h('div', { class: 'row between' }, h('h2', { style: 'font-size:22px' }, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onClick: close }, icon('x'))), content(close));
  document.body.append(scrim, sheet); document.addEventListener('keydown', esc);
  (sheet.querySelector('input,select,textarea,button.btn') || sheet).focus?.();
  return close;
}

function fieldSheet(field, isNew, { onSave, onDelete }) {
  const f = { ...field, options: [...(field.options || [])] };
  openSheet(isNew ? 'Add a question' : 'Edit question', (close) => {
    const label = h('input', { class: 'input', value: f.label, maxlength: 60, placeholder: 'e.g. Delivery address', id: 'qs-label' });
    const err = h('div', { class: 'error', role: 'alert', hidden: true });
    const type = h('select', { class: 'select', id: 'qs-type' }, Object.entries(TYPE_LABEL).map(([k, v]) => h('option', { value: k, selected: k === f.type }, v)));
    const opts = h('textarea', { class: 'textarea', id: 'qs-opts', rows: 4, placeholder: 'One option per line', value: f.options.join('\n') });
    const optsField = h('div', { class: 'field' }, h('label', { for: 'qs-opts' }, 'Options'), opts, h('p', { class: 'hint' }, 'Up to 12. One per line.'));
    const req = h('input', { type: 'checkbox', checked: f.required }); const dig = h('input', { type: 'checkbox', checked: f.digits });
    const digSw = h('label', { class: 'switch' }, dig, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Digits only'), h('span', { class: 'hint', style: 'display:block' }, 'Good for matric numbers and amounts.')));
    const sync = () => { const t = type.value; optsField.hidden = !(t === 'select' || t === 'choice'); digSw.hidden = !(t === 'text' || t === 'number'); };
    type.addEventListener('change', sync); sync();
    const save = () => {
      const l = label.value.trim(); const t = type.value;
      if (!l) { err.hidden = false; err.textContent = 'Add the question people will see'; label.focus(); return; }
      if (forbiddenLabel(l)) { err.hidden = false; err.textContent = 'For safety, links cannot ask for passwords, PINs, OTPs, BVN, NIN or card details.'; label.focus(); return; }
      const options = (t === 'select' || t === 'choice') ? opts.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12) : [];
      if ((t === 'select' || t === 'choice') && options.length < 2) { err.hidden = false; err.textContent = 'Add at least two options'; opts.focus(); return; }
      onSave({ ...f, label: l, type: t, required: req.checked, digits: (t === 'text' || t === 'number') && dig.checked, options }); close();
    };
    return h('div', { class: 'stack gap-4' },
      h('div', { class: 'field' }, h('label', { for: 'qs-label' }, 'Question'), label, err),
      h('div', { class: 'field' }, h('label', { for: 'qs-type' }, 'Answer type'), type), optsField,
      h('label', { class: 'switch' }, req, h('span', { class: 'track' }), h('span', {}, h('b', {}, 'Required'), h('span', { class: 'hint', style: 'display:block' }, 'People cannot continue without it.'))), digSw,
      h('button', { class: 'btn btn--block', type: 'button', onClick: save }, isNew ? 'Add question' : 'Save question'),
      isNew ? null : h('button', { class: 'btn btn--danger btn--block', type: 'button', onClick: () => { onDelete(); close(); } }, icon('trash'), 'Remove question'));
  });
}

export function questionEditor(cfg, onChange) {
  const root = h('div', { class: 'stack gap-3' });
  const render = () => {
    clear(root);
    const list = h('div', { class: 'q-list' }, cfg.fields.map((f, i) => h('div', { class: 'q-item' },
      h('button', { class: 'q-main', type: 'button', 'aria-label': `Edit ${f.label}`, onClick: () => fieldSheet(f, false, { onSave: (nf) => { cfg.fields[i] = nf; render(); onChange(); }, onDelete: () => { cfg.fields.splice(i, 1); render(); onChange(); } }) },
        h('div', { class: 'q-name' }, f.label), h('div', { class: 'q-type' }, TYPE_LABEL[f.type], f.required ? ' · required' : ' · optional')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Move up', disabled: i === 0, onClick: () => { [cfg.fields[i - 1], cfg.fields[i]] = [cfg.fields[i], cfg.fields[i - 1]]; render(); onChange(); } }, icon('up')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Move down', disabled: i === cfg.fields.length - 1, onClick: () => { [cfg.fields[i + 1], cfg.fields[i]] = [cfg.fields[i], cfg.fields[i + 1]]; render(); onChange(); } }, icon('down')))));
    const full = cfg.fields.length >= MAX_FIELDS;
    root.append(cfg.fields.length ? list : h('p', { class: 'hint' }, 'No questions yet. Visitors will go straight to WhatsApp.'),
      h('button', { class: 'btn btn--secondary', type: 'button', disabled: full, onClick: () => fieldSheet({ id: uid(), label: '', type: 'text', required: false, options: [], digits: false, max: 0 }, true, { onSave: (nf) => { cfg.fields.push(nf); render(); onChange(); }, onDelete() {} }) }, icon('plus'), full ? `Limit of ${MAX_FIELDS} reached` : 'Add a question'),
      h('p', { class: 'hint num' }, `${cfg.fields.length} of ${MAX_FIELDS} questions. Fewer questions means more people finish.`));
  };
  render();
  return root;
}

export function accentPicker(cfg, onChange) {
  return h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Page colour' }, ACCENTS.map(([hex, name]) => h('label', { class: 'swatch', title: name },
    h('input', { type: 'radio', name: 'accent', value: hex, checked: cfg.settings.accent === hex, 'aria-label': name, onChange: () => { cfg.settings.accent = hex; onChange(); } }), h('span', { style: `background:${hex}` }))));
}

export async function openQRSheet(url, name, note) {
  const svg = await qrSvg(url);
  openSheet('QR code', () => h('div', { class: 'stack gap-4', style: 'align-items:center;text-align:center' },
    h('div', { class: 'qr-box', html: svg }), note ? h('p', { class: 'hint' }, note) : null,
    h('div', { class: 'row gap-3', style: 'width:100%' }, h('button', { class: 'btn grow', type: 'button', onClick: () => downloadQR(url, name, 'png') }, icon('download'), 'PNG'), h('button', { class: 'btn btn--secondary grow', type: 'button', onClick: () => downloadQR(url, name, 'svg') }, icon('download'), 'SVG'))));
}
