import { $, esc } from '../utils.js';

export function toast(message, type = 'info', duration = 3500) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => {
    el.classList.add('hide');
    setTimeout(() => el.remove(), 300);
  }, duration);
}

export function toastError(err) {
  toast(err.message || 'Terjadi kesalahan', 'error', 5000);
}

let onCloseCallback = null;

export const modal = {
  open(html, { onClose } = {}) {
    $('#modalContent').innerHTML = html;
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
    onCloseCallback = onClose || null;
    return $('#modalContent');
  },
  close() {
    if ($('#modal').hidden) return;
    $('#modal').hidden = true;
    document.body.style.overflow = '';
    const cb = onCloseCallback;
    onCloseCallback = null;
    if (cb) cb();
  },
  confirm({ title, message, input, confirmText = 'Ya', danger = false }) {
    return new Promise((resolve) => {
      const root = this.open(`
        <h3>${esc(title)}</h3>
        <p class="muted">${esc(message)}</p>
        ${input ? `<label class="field"><span>${esc(input.label)}</span><input type="${esc(input.type || 'text')}" id="confirmInput" value="${esc(input.value || '')}" /></label>` : ''}
        <div class="wizard-nav">
          <button class="btn btn-ghost" data-close>Batal</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmOk">${esc(confirmText)}</button>
        </div>`, { onClose: () => resolve(null) });
      $('#confirmOk', root).addEventListener('click', () => {
        const value = input ? $('#confirmInput', root).value : true;
        onCloseCallback = null;
        this.close();
        resolve(value);
      });
    });
  },
};

export function initUi() {
  $('#modal').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) modal.close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') modal.close();
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`"${text}" disalin`, 'success', 2000);
  } catch {
    toast(text);
  }
}
