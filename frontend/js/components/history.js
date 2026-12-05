import { $, esc, rupiah, formatDate, statusBadge, paymentBadge, isValidPhone } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { navigate } from '../router.js';
import { toast } from './ui.js';

async function load(phone) {
  const box = $('#historyResult');
  box.innerHTML = '<div class="card skeleton"></div><div class="card skeleton"></div>';
  try {
    const [orders, notifications] = await Promise.all([api.ordersByPhone(phone), api.notifications(phone)]);
    localStorage.setItem('mammyPhone', phone);
    store.setState({ lastPhone: phone });
    const totalSpent = orders.filter((o) => o.paymentStatus === 'LUNAS').reduce((s, o) => s + o.pricing.total, 0);
    box.innerHTML = `
      <div class="card">
        <h3>🧾 Pesanan Anda (${orders.length})</h3>
        ${orders.length ? `<p class="muted">Total transaksi lunas: <b>${rupiah(totalSpent)}</b></p>` : ''}
        ${orders.length ? orders.map((o) => `
          <div class="order-item" data-code="${esc(o.code)}" tabindex="0" role="button">
            <div>
              <span class="order-code">${esc(o.code)}</span><br />
              <small class="muted">${esc(o.summary)} · ${formatDate(o.createdAt)}</small>
            </div>
            <div style="text-align:right">
              <b>${rupiah(o.pricing.total)}</b><br />${statusBadge(o)} ${paymentBadge(o)}
            </div>
          </div>`).join('') : '<div class="empty"><span class="big">🧺</span>Belum ada pesanan dengan nomor ini.<br /><a href="#/pesan" class="btn btn-primary btn-sm" style="margin-top:1rem">Pesan sekarang</a></div>'}
      </div>
      <div class="card">
        <h3>🔔 Notifikasi</h3>
        ${notifications.length ? notifications.map((n) => `
          <div class="notif"><b>${esc(n.title)}</b>${esc(n.body)}<br /><time>${formatDate(n.createdAt)}</time></div>`).join('') : '<div class="empty">Belum ada notifikasi.</div>'}
      </div>`;
  } catch (err) {
    box.innerHTML = `<div class="card empty" style="grid-column:1/-1"><span class="big">⚠️</span>${esc(err.message)}</div>`;
  }
}

export function initHistory() {
  $('#historyPhone').value = store.state.lastPhone;
  $('#historyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const phone = $('#historyPhone').value.trim();
    if (!isValidPhone(phone)) return toast('Nomor HP tidak valid (contoh: 081234567890)', 'error');
    load(phone);
  });
  const open = (e) => {
    const item = e.target.closest('[data-code]');
    if (item && (e.type === 'click' || e.key === 'Enter')) navigate(`/lacak/${item.dataset.code}`);
  };
  $('#historyResult').addEventListener('click', open);
  $('#historyResult').addEventListener('keydown', open);

  store.subscribe((state, patch) => {
    if (patch.route === 'riwayat' && state.lastPhone) {
      $('#historyPhone').value = state.lastPhone;
      load(state.lastPhone);
    }
  });
}
