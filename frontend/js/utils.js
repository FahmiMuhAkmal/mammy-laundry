export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const rupiah = (n) => `Rp${Math.round(Number(n) || 0).toLocaleString('id-ID')}`;

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
// Semua data dari pengguna di-escape sebelum masuk ke HTML (keamanan: mencegah XSS).
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function debounce(fn, wait = 300) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}

export function formatDate(iso, withTime = true) {
  if (!iso) return '-';
  const opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return new Date(iso).toLocaleString('id-ID', opts);
}

export function animateNumber(el, to, format = rupiah, duration = 450) {
  const from = Number(el.dataset.value || 0);
  el.dataset.value = to;
  const start = performance.now();
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - p) ** 3;
    el.textContent = format(from + (to - from) * eased);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export const PHONE_REGEX = /^(?:\+?62|0)8\d{7,11}$/;
export const isValidPhone = (v) => PHONE_REGEX.test(String(v || '').replace(/[\s-]/g, ''));

export const STATUS_ICONS = {
  DITERIMA: '📥', DICUCI: '🫧', DIKERINGKAN: '🌬️', DILIPAT: '👚', DISETRIKA: '♨️', SIAP_DIAMBIL: '📦', SELESAI: '✅', DIBATALKAN: '✖️',
};

export const PAYMENT_LABELS = { BELUM_BAYAR: 'Belum Bayar', MENUNGGU: 'Menunggu Konfirmasi', LUNAS: 'Lunas' };

export const statusBadge = (o) => `<span class="badge badge-status badge-${esc(o.status)}">${STATUS_ICONS[o.status] || ''} ${esc(o.statusLabel)}</span>`;
export const paymentBadge = (o) => `<span class="badge badge-pay-${esc(o.paymentStatus)}">${esc(PAYMENT_LABELS[o.paymentStatus] || o.paymentStatus)}</span>`;
