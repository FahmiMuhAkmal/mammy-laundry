import { $, $$, esc, rupiah, formatDate, statusBadge, paymentBadge } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { modal, toast, toastError } from './ui.js';

const FILTERS = [
  ['', 'Semua'], ['DITERIMA', 'Diterima'], ['DICUCI', 'Dicuci'], ['DIKERINGKAN', 'Dikeringkan'], ['DILIPAT', 'Dilipat'],
  ['DISETRIKA', 'Disetrika'], ['SIAP_DIAMBIL', 'Siap Diambil'], ['SELESAI', 'Selesai'], ['DIBATALKAN', 'Dibatalkan'],
];

let filter = '';
let search = '';
let orders = [];
let timer = null;
let previousSignatures = new Map();

function setKey(key) {
  api.setAdminKey(key);
  if (key) sessionStorage.setItem('mammyAdminKey', key);
  else sessionStorage.removeItem('mammyAdminKey');
  store.setState({ adminKey: key });
}

function showPanel(loggedIn) {
  $('#adminLogin').hidden = loggedIn;
  $('#adminPanel').hidden = !loggedIn;
}

function renderStats(s) {
  const items = [
    ['📦 Total pesanan', s.totalOrders], ['🗓️ Hari ini', s.todayOrders], ['🫧 Sedang diproses', s.activeOrders],
    ['⏳ Belum lunas', s.unpaidOrders], ['⚖️ Total berat', `${s.totalKg.toLocaleString('id-ID')} kg`], ['💰 Pendapatan', rupiah(s.revenue)],
  ];
  $('#adminStats').innerHTML = items.map(([label, value]) => `<div class="stat"><small>${label}</small><strong>${esc(value)}</strong></div>`).join('');
}

function renderHealth(h) {
  $('#healthCard').innerHTML = `<b>Status layanan:</b> <span class="health-item">api-gateway</span>${h.services
    .map((s) => `<span class="health-item ${s.status === 'UP' ? '' : 'down'}" title="${esc(s.status)}${s.latencyMs !== null ? ` · ${s.latencyMs} ms` : ''}">${esc(s.service)}</span>`).join('')}
    <span class="muted" style="margin-left:auto">${esc(h.status)}</span>`;
}

function nextActionLabel(o) {
  if (['SELESAI', 'DIBATALKAN'].includes(o.status)) return null;
  const i = o.flow.findIndex((f) => f.code === o.status);
  return o.flow[i + 1]?.label || null;
}

function renderTable() {
  const q = search.toLowerCase();
  const rows = orders.filter((o) => !q || o.code.toLowerCase().includes(q) || o.customer.name.toLowerCase().includes(q) || o.customer.phone.includes(q));
  if (!rows.length) {
    $('#ordersTable').innerHTML = '<tbody><tr><td class="empty">Tidak ada pesanan.</td></tr></tbody>';
    return;
  }
  $('#ordersTable').innerHTML = `
    <thead><tr><th>Kode</th><th>Pelanggan</th><th>Layanan</th><th>Total</th><th>Status</th><th>Bayar</th><th>Aksi</th></tr></thead>
    <tbody>${rows.map((o) => {
      const next = nextActionLabel(o);
      const sig = `${o.status}|${o.paymentStatus}`;
      const changed = previousSignatures.has(o.code) && previousSignatures.get(o.code) !== sig;
      return `<tr class="${changed || !previousSignatures.has(o.code) && previousSignatures.size ? 'row-flash' : ''}">
        <td><a href="#/lacak/${esc(o.code)}" class="order-code" style="font-size:.9rem">${esc(o.code)}</a><br /><small class="muted">${formatDate(o.createdAt)}</small></td>
        <td>${esc(o.customer.name)}<br /><small class="muted">${esc(o.customer.phone)}</small></td>
        <td>${o.items.map((it) => `${esc(it.serviceName)} <small class="muted">${esc(String(it.quantity).replace('.', ','))} ${esc(it.unit)}</small>`).join('<br />')}<br /><small class="muted">Item: ${esc(String(o.totalQuantity).replace('.', ','))}${o.addons.length ? ` · +${o.addons.length} tambahan` : ''}</small></td>
        <td><b>${rupiah(o.pricing.total)}</b></td>
        <td>${statusBadge(o)}</td>
        <td>${paymentBadge(o)}</td>
        <td><div class="actions">
          ${next ? `<button class="btn btn-primary btn-sm" data-advance="${esc(o.code)}">${esc(next)} ▶</button>` : ''}
          ${o.paymentStatus === 'MENUNGGU' ? `<button class="btn btn-accent btn-sm" data-confirm="${esc(o.code)}">Konfirmasi Bayar</button>` : ''}
          ${o.canCancel ? `<button class="btn btn-ghost btn-sm" data-cancel="${esc(o.code)}">Batalkan</button>` : ''}
          ${['SELESAI', 'DIBATALKAN'].includes(o.status) ? `<button class="btn-icon btn-delete" data-delete="${esc(o.code)}" title="Hapus dari riwayat" aria-label="Hapus pesanan ${esc(o.code)} dari riwayat"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Zm4 2v8h2v-8h-2Zm4 0v8h2v-8h-2Z"/></svg></button>` : ''}
        </div></td>
      </tr>`;
    }).join('')}</tbody>`;
  previousSignatures = new Map(orders.map((o) => [o.code, `${o.status}|${o.paymentStatus}`]));
}

async function refresh() {
  try {
    const [stats, list, health] = await Promise.all([api.stats(), api.listOrders(filter), api.health().catch(() => null)]);
    renderStats(stats);
    orders = list;
    renderTable();
    if (health) renderHealth(health);
  } catch (err) {
    if (err.status === 401) {
      logout();
      toast('Sesi admin berakhir, silakan masuk kembali', 'error');
    } else toastError(err);
  }
}

function startAutoRefresh() {
  clearInterval(timer);
  timer = setInterval(() => {
    if (!document.hidden && store.state.route === 'admin' && store.state.adminKey) refresh();
  }, 5000);
}

function logout() {
  setKey(null);
  clearInterval(timer);
  showPanel(false);
}

async function handleTableClick(e) {
  const btn = e.target.closest('button');
  if (!btn) return;
  btn.disabled = true;
  try {
    if (btn.dataset.advance) {
      const o = await api.advanceOrder(btn.dataset.advance);
      toast(`${o.code} → ${o.statusLabel}`, 'success');
    } else if (btn.dataset.confirm) {
      const [payment] = await api.listPayments('MENUNGGU').then((ps) => ps.filter((p) => p.orderCode === btn.dataset.confirm));
      if (!payment) throw new Error('Data pembayaran tidak ditemukan');
      await api.confirmPayment(payment.id);
      toast(`Pembayaran ${payment.orderCode} dikonfirmasi lunas`, 'success');
    } else if (btn.dataset.cancel) {
      const ok = await modal.confirm({ title: 'Batalkan pesanan?', message: `Pesanan ${btn.dataset.cancel} akan dibatalkan.`, confirmText: 'Batalkan', danger: true });
      if (!ok) return;
      await api.cancelOrder(btn.dataset.cancel);
      toast('Pesanan dibatalkan', 'success');
    } else if (btn.dataset.delete) {
      const ok = await modal.confirm({ title: 'Hapus dari riwayat?', message: `Pesanan ${btn.dataset.delete} akan dihapus permanen dan tidak bisa dikembalikan.`, confirmText: 'Hapus', danger: true });
      if (!ok) return;
      await api.deleteOrder(btn.dataset.delete);
      toast(`Pesanan ${btn.dataset.delete} dihapus dari riwayat`, 'success');
    }
    await refresh();
  } catch (err) {
    toastError(err);
  } finally {
    btn.disabled = false;
  }
}

export function initAdmin() {
  $('#statusFilter').innerHTML = FILTERS.map(([code, label]) => `<button class="chip ${code === '' ? 'active' : ''}" data-filter="${code}">${label}</button>`).join('');
  $('#statusFilter').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    filter = chip.dataset.filter;
    $$('#statusFilter .chip').forEach((c) => c.classList.toggle('active', c === chip));
    refresh();
  });
  $('#adminSearch').addEventListener('input', (e) => {
    search = e.target.value.trim();
    renderTable();
  });
  $('#ordersTable').addEventListener('click', handleTableClick);
  $('#adminLogout').addEventListener('click', () => {
    logout();
    toast('Anda telah keluar');
  });

  $('#adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const key = $('#adminKey').value;
    try {
      await api.adminLogin(key);
      setKey(key);
      $('#adminKey').value = '';
      showPanel(true);
      toast('Selamat datang, Admin 👋', 'success');
      previousSignatures = new Map();
      await refresh();
      startAutoRefresh();
    } catch (err) {
      $('#adminKey').classList.add('invalid');
      toastError(err);
    }
  });

  if (store.state.adminKey) api.setAdminKey(store.state.adminKey);
  store.subscribe((state, patch) => {
    if (patch.route !== 'admin') return;
    showPanel(Boolean(state.adminKey));
    if (state.adminKey) {
      refresh();
      startAutoRefresh();
    } else setTimeout(() => $('#adminKey').focus(), 50);
  });
}
