import { $, esc, rupiah } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { modal, toast, toastError, copyText } from './ui.js';
import { celebrate } from './effects.js';

const METHOD_ICONS = { TUNAI: '💵', TRANSFER: '🏦', QRIS: '🔳', EWALLET: '📱' };

async function getMethods() {
  if (!store.state.paymentMethods.length) store.setState({ paymentMethods: await api.getPaymentMethods() });
  return store.state.paymentMethods;
}

// QR simulasi (deterministik dari string) — hanya visual untuk demo.
function renderQr(text) {
  const n = 25;
  let seed = [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) % 100) / 100;
  const finder = (r, c) => {
    for (const [fr, fc] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const y = r - fr;
      const x = c - fc;
      if (y >= 0 && y < 7 && x >= 0 && x < 7) return y === 0 || y === 6 || x === 0 || x === 6 || (y >= 2 && y <= 4 && x >= 2 && x <= 4) ? 1 : 0;
    }
    return null;
  };
  let cells = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const f = finder(r, c);
      cells += `<i class="${(f ?? (rand() > 0.5 ? 1 : 0)) ? 'on' : ''}"></i>`;
    }
  }
  return `<div class="qr" aria-label="Kode QR pembayaran">${cells}</div>`;
}

function renderResult(root, payment, onDone) {
  const lunas = payment.status === 'LUNAS';
  if (lunas) celebrate();
  root.innerHTML = `
    <div class="center">
      <div class="success-icon">${lunas ? '🎉' : '⏳'}</div>
      <h3>${lunas ? 'Pembayaran Berhasil!' : 'Menunggu Pembayaran'}</h3>
      <p class="muted">${esc(payment.methodName)} · ${rupiah(payment.amount)}</p>
    </div>
    ${payment.qrString ? renderQr(payment.qrString) : ''}
    <div class="instructions">${esc(payment.instructions)}</div>
    <p class="muted center" style="margin-top:.8rem">Referensi: <b>${esc(payment.reference)}</b></p>
    <button class="btn btn-primary btn-block" data-close>Lihat status pesanan</button>`;
  onDone?.(payment);
}

export async function openPayment(order, { onDone } = {}) {
  let methods;
  try {
    methods = await getMethods();
  } catch (err) {
    toastError(err);
    return;
  }
  const root = modal.open(`
    <h3>💳 Pilih Metode Pembayaran</h3>
    <p class="muted">Pesanan <b>${esc(order.code)}</b> · Total <b>${rupiah(order.pricing.total)}</b></p>
    <form id="payForm">
      <div class="pay-methods">
        ${methods.map((m, i) => `
          <label class="option">
            <input type="radio" name="method" value="${esc(m.code)}" ${i === 0 ? 'checked' : ''} />
            <span class="p-icon">${METHOD_ICONS[m.code] || '💳'}</span>
            <span><b>${esc(m.name)}</b><small>${esc(m.description)}</small></span>
          </label>`).join('')}
      </div>
      <button class="btn btn-primary btn-block" type="submit" id="payBtn">Bayar ${rupiah(order.pricing.total)}</button>
    </form>`, { onClose: () => onDone?.() });

  $('#payForm', root).addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#payBtn', root);
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Memproses...';
    try {
      const payment = await api.pay(order.code, new FormData(e.target).get('method'));
      toast(payment.status === 'LUNAS' ? 'Pembayaran lunas ✔' : 'Instruksi pembayaran dibuat', 'success');
      renderResult(root, payment);
    } catch (err) {
      toastError(err);
      btn.disabled = false;
      btn.textContent = `Bayar ${rupiah(order.pricing.total)}`;
    }
  });
}

export function openOrderCreated(order) {
  const root = modal.open(`
    <div class="center">
      <div class="success-icon">✅</div>
      <h3>Pesanan Berhasil Dibuat!</h3>
      <p class="muted">Simpan kode berikut untuk melacak cucian Anda.</p>
      <button class="copy-code" id="copyCode" title="Klik untuk menyalin"><span class="order-code">${esc(order.code)}</span> 📋</button>
      <p>Total tagihan: <b>${rupiah(order.pricing.total)}</b></p>
    </div>
    <div class="wizard-nav">
      <button class="btn btn-ghost" id="payLater">Bayar Nanti</button>
      <button class="btn btn-primary" id="payNow">Bayar Sekarang</button>
    </div>`, { onClose: () => navigate(`/lacak/${order.code}`) });
  celebrate();

  $('#copyCode', root).addEventListener('click', () => copyText(order.code));
  $('#payLater', root).addEventListener('click', () => modal.close());
  $('#payNow', root).addEventListener('click', () => openPayment(order, { onDone: () => navigate(`/lacak/${order.code}`) }));
}
