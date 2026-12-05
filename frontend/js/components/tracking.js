import { $, esc, rupiah, formatDate, statusBadge, paymentBadge, STATUS_ICONS } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { modal, toast, toastError, copyText } from './ui.js';
import { openPayment } from './payment.js';

let currentCode = null;
let pollTimer = null;
let lastSignature = '';

function renderOrder(o) {
  const flowIndex = o.flow.findIndex((f) => f.code === o.status);
  const cancelled = o.status === 'DIBATALKAN';
  const progress = cancelled ? 100 : Math.round((flowIndex / (o.flow.length - 1)) * 100);
  const steps = cancelled ? [...o.flow.slice(0, 1), { code: 'DIBATALKAN', label: 'Dibatalkan' }] : o.flow;

  $('#trackResult').innerHTML = `
    <article class="card track-card">
      <div class="track-head">
        <div>
          <small class="muted">Kode pesanan</small><br />
          <button class="copy-code" data-action="copy" title="Klik untuk menyalin"><span class="order-code">${esc(o.code)}</span> 📋</button>
          <div>${statusBadge(o)} ${paymentBadge(o)}</div>
        </div>
        <div style="text-align:right">
          <small class="muted">Total</small>
          <div class="order-code">${rupiah(o.pricing.total)}</div>
          <small class="muted">${esc(o.paymentMethod ? `via ${o.paymentMethod}` : '')}</small>
        </div>
      </div>

      <div class="progress" aria-label="Progres ${progress}%"><span style="width:0" data-width="${progress}%"></span></div>
      <ol class="timeline">
        ${steps.map((s, i) => {
          const cls = cancelled ? (i === steps.length - 1 ? 'current' : 'done') : i < flowIndex || o.status === 'SELESAI' ? 'done' : i === flowIndex ? 'current' : '';
          return `<li class="${cls}"><div class="dot">${STATUS_ICONS[s.code] || '•'}</div>${esc(s.label)}</li>`;
        }).join('')}
      </ol>

      <div class="info-grid">
        <div><small>Pelanggan</small><b>${esc(o.customer.name)}</b></div>
        <div><small>Item</small><b>${o.items.length} layanan · ${esc(String(o.totalQuantity).replace('.', ','))}</b></div>
        <div><small>Dibuat</small><b>${formatDate(o.createdAt)}</b></div>
        <div><small>Estimasi selesai</small><b>${formatDate(o.estimatedDoneAt, false)}</b></div>
      </div>

      <ol class="receipt-items">
        ${o.items.map((it) => `<li><span>${esc(it.serviceName)} <small class="muted">${esc(String(it.quantity).replace('.', ','))} ${esc(it.unit)}${it.unitPrice ? ` × ${rupiah(it.unitPrice)}` : ''}</small></span>${it.unitPrice ? `<b>${rupiah(Math.round(it.unitPrice * it.quantity))}</b>` : ''}</li>`).join('')}
      </ol>

      <details>
        <summary>Rincian biaya &amp; riwayat status</summary>
        ${o.pricing.lines.map((l) => `<div class="line"><span>${esc(l.label)}</span><span>${l.amount ? rupiah(l.amount) : 'Gratis'}</span></div>`).join('')}
        ${o.pricing.discount ? `<div class="line discount"><span>🎁 ${esc(o.pricing.discount.label)}</span><span>−${rupiah(o.pricing.discount.amount)}</span></div>` : ''}
        <div class="history-log">
          ${o.statusHistory.slice().reverse().map((h) => `<div><b>${esc(h.label)}</b> · ${formatDate(h.at)}${h.note ? ` — ${esc(h.note)}` : ''}</div>`).join('')}
        </div>
      </details>

      <div class="track-actions" style="margin-top:1rem">
        ${o.paymentStatus === 'BELUM_BAYAR' && !cancelled ? '<button class="btn btn-accent" data-action="pay">💳 Bayar Sekarang</button>' : ''}
        ${o.canCancel ? '<button class="btn btn-danger" data-action="cancel">Batalkan Pesanan</button>' : ''}
        ${o.status === 'SELESAI' || cancelled ? '<button class="btn btn-primary" data-action="reorder">🔁 Pesan Ulang</button>' : ''}
        <button class="btn btn-ghost" data-action="refresh">↻ Muat ulang</button>
      </div>
    </article>`;

  requestAnimationFrame(() => {
    const bar = $('#trackResult .progress span');
    if (bar) bar.style.width = bar.dataset.width;
  });
}

async function load(code, { silent = false } = {}) {
  if (!silent) $('#trackResult').innerHTML = '<div class="card track-card skeleton"></div>';
  try {
    const order = await api.getOrder(code);
    const signature = `${order.status}|${order.paymentStatus}|${order.updatedAt}`;
    if (silent && signature === lastSignature) return order;
    if (silent && lastSignature) toast(`Status diperbarui: ${order.statusLabel}`, 'success');
    lastSignature = signature;
    renderOrder(order);
    return order;
  } catch (err) {
    stopPolling();
    $('#trackResult').innerHTML = `<div class="card track-card empty"><span class="big">🔍</span>${esc(err.message)}</div>`;
    return null;
  }
}

function stopPolling() {
  clearInterval(pollTimer);
  pollTimer = null;
}

function startPolling() {
  stopPolling();
  // Polling ringan tiap 5 detik agar status terasa "real-time"
  pollTimer = setInterval(() => {
    if (document.hidden || !currentCode) return;
    load(currentCode, { silent: true });
  }, 5000);
}

export async function track(code) {
  currentCode = code.trim().toUpperCase();
  lastSignature = '';
  $('#trackCode').value = currentCode;
  const order = await load(currentCode);
  if (order) startPolling();
}

async function handleAction(action) {
  const code = currentCode;
  try {
    if (action === 'copy') return copyText(code);
    if (action === 'refresh') return load(code);
    const order = await api.getOrder(code);
    if (action === 'pay') {
      return openPayment(order, { onDone: () => load(code) });
    }
    if (action === 'cancel') {
      const phone = await modal.confirm({
        title: 'Batalkan pesanan?',
        message: 'Masukkan nomor HP pemesan untuk verifikasi.',
        input: { label: 'Nomor HP', type: 'tel', value: store.state.lastPhone },
        confirmText: 'Ya, batalkan',
        danger: true,
      });
      if (phone === null) return;
      await api.cancelOrder(code, phone);
      toast('Pesanan dibatalkan', 'success');
      return load(code);
    }
    if (action === 'reorder') {
      const copy = await api.reorder(code);
      toast(`Pesanan baru ${copy.code} dibuat`, 'success');
      return navigate(`/lacak/${copy.code}`);
    }
  } catch (err) {
    toastError(err);
  }
}

export function initTracking() {
  $('#trackForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('#trackCode').value.trim();
    if (!code) return toast('Masukkan kode pesanan terlebih dahulu', 'error');
    navigate(`/lacak/${encodeURIComponent(code.toUpperCase())}`);
  });
  $('#trackResult').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn) handleAction(btn.dataset.action);
  });

  store.subscribe((state, patch) => {
    if (!('route' in patch)) return;
    if (state.route !== 'lacak') return stopPolling();
    if (state.routeParam) track(state.routeParam);
    else {
      stopPolling();
      currentCode = null;
      $('#trackResult').innerHTML = '<div class="empty"><span class="big">🧺</span>Masukkan kode pesanan (cth. ML-251205-AB12) untuk melihat progres cucian Anda.</div>';
    }
  });
}
