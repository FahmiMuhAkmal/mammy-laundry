import { $, $$, esc, rupiah, debounce, formatDate, isValidPhone } from '../utils.js';
import { api } from '../api.js';
import { store } from '../store.js';
import { toastError } from './ui.js';
import { openOrderCreated } from './payment.js';

const STEPS = 4;
const DEFAULT_QTY = { kg: 3, pcs: 1 };
let step = 0;
let lastQuote = null;
// Jumlah per layanan disimpan agar tidak hilang saat layanan dicentang/dilepas.
const quantities = new Map();

const form = () => $('#orderForm');
const services = () => store.state.catalog?.services || [];
const serviceOf = (code) => services().find((s) => s.code === code);
const selectedCodes = () => $$('input[name=service]:checked', form()).map((i) => i.value);
const formatQty = (n) => Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 });
const pad = (n) => String(n).padStart(2, '0');

function qtyOf(code) {
  if (!quantities.has(code)) quantities.set(code, DEFAULT_QTY[serviceOf(code)?.unit] ?? 1);
  return quantities.get(code);
}

function readForm() {
  return {
    items: selectedCodes().map((serviceCode) => ({ serviceCode, quantity: Number(qtyOf(serviceCode)) })),
    addons: $$('input[name=addon]:checked', form()).map((i) => i.value),
    promoCode: $('#promoCode').value.trim(),
    customerName: $('#customerName').value.trim(),
    phone: $('#phone').value.trim(),
    address: $('#address').value.trim(),
    notes: $('#notes').value.trim(),
  };
}

function renderOptions({ services: list, addons }) {
  $('#serviceOptions').innerHTML = list.map((s, i) => `
    <label class="option">
      <input type="checkbox" name="service" value="${esc(s.code)}" ${i === 0 ? 'checked' : ''} />
      <span class="check">✓</span>
      <span class="o-icon">${esc(s.icon)}</span>
      <span class="o-title">${esc(s.name)}</span>
      <span class="o-price">${rupiah(s.unitPrice)}/${esc(s.unit)}</span>
      <span class="o-desc">${esc(s.description)} · ${s.estimateDays} hari</span>
    </label>`).join('');
  $('#addonOptions').innerHTML = addons.map((a) => `
    <label class="option">
      <input type="checkbox" name="addon" value="${esc(a.code)}" />
      <span class="check">✓</span>
      <span><span class="o-title">${esc(a.name)}</span><span class="o-desc">${esc(a.description)}</span></span>
      <span class="a-price">${esc(a.priceLabel)}</span>
    </label>`).join('');
  renderItemQuantities();
  applyPreselect();
}

// ---- Langkah 2: satu baris jumlah untuk setiap layanan yang dipilih ----
function renderItemQuantities() {
  const codes = selectedCodes();
  $('#selectedCount').textContent = codes.length ? `${codes.length} layanan dipilih` : 'Belum ada layanan dipilih';
  $('#itemQuantities').innerHTML = codes.length ? codes.map((code, i) => {
    const s = serviceOf(code);
    const perPiece = s.unit === 'pcs';
    const qty = qtyOf(code);
    return `
      <div class="item-qty" data-code="${esc(code)}">
        <span class="iq-no">${pad(i + 1)}.</span>
        <div class="iq-info">
          <b>${esc(s.icon)} ${esc(s.name)}</b>
          <small class="muted">${rupiah(s.unitPrice)}/${esc(s.unit)}</small>
        </div>
        <div class="qty-control">
          <button type="button" class="qty-btn" data-delta="-1" aria-label="Kurangi ${esc(s.name)}">−</button>
          <input type="number" class="item-qty-input" data-code="${esc(code)}" aria-label="${perPiece ? 'Jumlah' : 'Berat'} ${esc(s.name)} (${esc(s.unit)})"
            min="${perPiece ? 1 : 0.1}" step="${perPiece ? 1 : 0.1}" value="${qty}" inputmode="${perPiece ? 'numeric' : 'decimal'}" />
          <button type="button" class="qty-btn" data-delta="1" aria-label="Tambah ${esc(s.name)}">+</button>
          <span class="iq-unit">${esc(s.unit)}</span>
        </div>
        <span class="iq-amount" data-amount="${esc(code)}">${rupiah(Math.round(s.unitPrice * (Number(qty) || 0)))}</span>
      </div>`;
  }).join('') : '<p class="muted">Kembali ke langkah 1 untuk memilih layanan.</p>';
}

function setQuantity(code, value) {
  quantities.set(code, value);
  const s = serviceOf(code);
  const amount = $(`[data-amount="${code}"]`);
  if (amount && s) amount.textContent = rupiah(Math.round(s.unitPrice * (Number(value) || 0)));
}

function applyPreselect() {
  const pre = store.state.preselect;
  if (!pre || !store.state.catalog) return;
  const items = pre.items || (pre.serviceCode ? [{ serviceCode: pre.serviceCode, quantity: pre.quantity }] : []);
  $$('input[name=service]', form()).forEach((box) => {
    box.checked = items.some((i) => i.serviceCode === box.value);
  });
  items.forEach((i) => { if (i.quantity) quantities.set(i.serviceCode, i.quantity); });
  renderItemQuantities();
  store.setState({ preselect: null });
  goTo(items.some((i) => i.quantity) ? 1 : 0);
  refreshQuote();
}

// ---- Ringkasan biaya bergaya nota (live quote dari order-service) ----
function renderSummary(q) {
  const addonLines = q.lines.slice(q.items.length);
  $('#summaryBody').innerHTML = `
    ${q.items.map((it, i) => `
      <div class="line receipt-line">
        <span>${pad(i + 1)}. ${esc(it.name)}<small>${formatQty(it.quantity)} ${esc(it.unit)} × ${rupiah(it.unitPrice)}</small></span>
        <span>${rupiah(it.amount)}</span>
      </div>`).join('')}
    ${addonLines.map((l) => `<div class="line"><span>${esc(l.label)}</span><span>${l.amount ? rupiah(l.amount) : 'Gratis'}</span></div>`).join('')}
    ${q.discount ? `<div class="line discount"><span>🎁 ${esc(q.discount.label)}</span><span>−${rupiah(q.discount.amount)}</span></div>` : ''}
    <div class="line item-count"><span>Item</span><span>${formatQty(q.totalQuantity)}</span></div>
    <div class="total-row"><span>Total</span><strong>${rupiah(q.total)}</strong></div>
    <div class="eta-box">⏱️ Estimasi selesai ${q.estimateDays} hari kerja${q.previousOrders >= 3 ? ' · 💖 Anda pelanggan setia!' : ''}</div>`;
}

const refreshQuote = debounce(async () => {
  const data = readForm();
  const body = $('#summaryBody');
  if (!data.items.length) {
    lastQuote = null;
    body.innerHTML = '<p class="muted">Pilih minimal satu layanan untuk melihat harga.</p>';
    return;
  }
  body.classList.add('loading');
  try {
    lastQuote = await api.quote({ ...data, promoCode: data.promoCode || undefined });
    renderSummary(lastQuote);
    $('#promoCode').classList.remove('invalid');
  } catch (err) {
    lastQuote = null;
    const promoError = err.details?.find((d) => d.toLowerCase().includes('promo'));
    $('#promoCode').classList.toggle('invalid', Boolean(promoError));
    body.innerHTML = `<p class="muted">⚠️ ${esc(err.details?.[0] || err.message)}</p>`;
  } finally {
    body.classList.remove('loading');
  }
}, 250);

// ---- Validasi sisi klien per langkah (server tetap memvalidasi ulang) ----
function itemError({ serviceCode, quantity }) {
  const s = serviceOf(serviceCode);
  if (!s) return 'Layanan tidak dikenal';
  if (s.unit === 'pcs') {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return `${s.name}: jumlah harus bilangan bulat 1–20 pcs`;
  } else if (!(quantity > 0) || quantity > 50) {
    return `${s.name}: berat harus antara 0,1 – 50 kg`;
  }
  return null;
}

function validateStep(index) {
  const d = readForm();
  const errors = [];
  const mark = (el, bad) => el?.classList.toggle('invalid', bad);
  if (index === 0 && !d.items.length) errors.push('Pilih minimal satu layanan');
  if (index === 1) {
    if (!d.items.length) errors.push('Pilih minimal satu layanan di langkah 1');
    d.items.forEach((item) => {
      const message = itemError(item);
      mark($(`.item-qty-input[data-code="${item.serviceCode}"]`), Boolean(message));
      if (message) errors.push(message);
    });
    if (d.items.length && !errors.length && !lastQuote) errors.push('Periksa kembali kode promo / detail pesanan');
  }
  if (index === 2) {
    mark($('#customerName'), d.customerName.length < 3);
    mark($('#phone'), !isValidPhone(d.phone));
    const needAddress = d.addons.includes('ANTAR_JEMPUT') && d.address.length < 10;
    mark($('#address'), needAddress);
    if (d.customerName.length < 3) errors.push('Nama minimal 3 karakter');
    if (!isValidPhone(d.phone)) errors.push('Nomor HP tidak valid (contoh: 081234567890)');
    if (needAddress) errors.push('Alamat lengkap wajib diisi untuk antar-jemput');
  }
  showErrors(errors);
  return errors.length === 0;
}

function showErrors(errors) {
  $('#formErrors').innerHTML = errors.length ? `<ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '';
}

function renderConfirm() {
  const d = readForm();
  const addonNames = store.state.catalog.addons.filter((a) => d.addons.includes(a.code)).map((a) => a.name);
  const itemRows = lastQuote?.items || d.items.map((i) => {
    const s = serviceOf(i.serviceCode);
    return { name: s.name, unit: s.unit, unitPrice: s.unitPrice, quantity: i.quantity, amount: Math.round(s.unitPrice * i.quantity) };
  });
  $('#confirmBox').innerHTML = `
    <dl>
      <dt>Layanan</dt>
      <dd><ol class="confirm-items">${itemRows.map((it) => `
        <li><span>${esc(it.name)} · ${formatQty(it.quantity)} ${esc(it.unit)} × ${rupiah(it.unitPrice)}</span><b>${rupiah(it.amount)}</b></li>`).join('')}
      </ol></dd>
      <dt>Item</dt><dd>${formatQty(lastQuote?.totalQuantity ?? d.items.reduce((s, i) => s + i.quantity, 0))}</dd>
      <dt>Tambahan</dt><dd>${addonNames.length ? esc(addonNames.join(', ')) : '-'}</dd>
      <dt>Promo</dt><dd>${esc(d.promoCode.toUpperCase() || '-')}</dd>
      <dt>Nama</dt><dd>${esc(d.customerName)}</dd>
      <dt>No. HP</dt><dd>${esc(d.phone)}</dd>
      <dt>Alamat</dt><dd>${esc(d.address || '-')}</dd>
      <dt>Catatan</dt><dd>${esc(d.notes || '-')}</dd>
      <dt>Total</dt><dd>${lastQuote ? rupiah(lastQuote.total) : '-'}</dd>
      <dt>Estimasi</dt><dd>${lastQuote ? formatDate(new Date(Date.now() + lastQuote.estimateDays * 864e5).toISOString(), false) : '-'}</dd>
    </dl>`;
}

function goTo(index) {
  step = Math.max(0, Math.min(STEPS - 1, index));
  $$('.wizard-step', form()).forEach((fs) => fs.classList.toggle('active', Number(fs.dataset.step) === step));
  $$('#stepper li').forEach((li, i) => {
    li.classList.toggle('active', i === step);
    li.classList.toggle('done', i < step);
  });
  $('#prevStep').disabled = step === 0;
  $('#nextStep').textContent = step === STEPS - 1 ? 'Buat Pesanan ✔' : 'Lanjut →';
  if (step === STEPS - 1) renderConfirm();
  showErrors([]);
}

async function submit() {
  const btn = $('#nextStep');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Mengirim...';
  try {
    const data = readForm();
    const order = await api.createOrder({ ...data, promoCode: data.promoCode || undefined });
    localStorage.setItem('mammyPhone', data.phone);
    store.setState({ lastPhone: data.phone });
    resetForm();
    openOrderCreated(order);
  } catch (err) {
    showErrors(err.details?.length ? err.details : [err.message]);
    toastError(err);
  } finally {
    btn.disabled = false;
    btn.textContent = step === STEPS - 1 ? 'Buat Pesanan ✔' : 'Lanjut →';
  }
}

function resetForm() {
  const keep = { name: $('#customerName').value, phone: $('#phone').value, address: $('#address').value };
  form().reset();
  quantities.clear();
  Object.assign($('#customerName'), { value: keep.name });
  Object.assign($('#phone'), { value: keep.phone });
  Object.assign($('#address'), { value: keep.address });
  renderItemQuantities();
  goTo(0);
  refreshQuote();
}

export function initOrderWizard() {
  const f = form();
  $('#phone').value = store.state.lastPhone;

  f.addEventListener('change', (e) => {
    if (e.target.name === 'service') renderItemQuantities();
    refreshQuote();
  });
  f.addEventListener('input', (e) => {
    if (e.target.classList.contains('item-qty-input')) setQuantity(e.target.dataset.code, e.target.value === '' ? '' : Number(e.target.value));
    if (e.target.classList.contains('item-qty-input') || ['promoCode', 'phone'].includes(e.target.id)) refreshQuote();
    e.target.classList?.remove('invalid');
  });
  f.addEventListener('submit', (e) => e.preventDefault());

  $('#itemQuantities').addEventListener('click', (e) => {
    const btn = e.target.closest('.qty-btn');
    if (!btn) return;
    const row = btn.closest('.item-qty');
    const input = row.querySelector('.item-qty-input');
    const perPiece = serviceOf(row.dataset.code)?.unit === 'pcs';
    const stepSize = perPiece ? 1 : 0.5;
    const next = Math.round(((Number(input.value) || 0) + Number(btn.dataset.delta) * stepSize) * 10) / 10;
    input.value = Math.max(Number(input.min), next);
    input.classList.remove('invalid');
    setQuantity(row.dataset.code, Number(input.value));
    refreshQuote();
  });

  $('#prevStep').addEventListener('click', () => goTo(step - 1));
  $('#nextStep').addEventListener('click', () => {
    if (step === STEPS - 1) return submit();
    if (validateStep(step)) goTo(step + 1);
  });
  $$('#stepper li').forEach((li, i) => li.addEventListener('click', () => {
    if (i < step) goTo(i);
  }));

  store.subscribe((state, patch) => {
    if (patch.catalog) {
      renderOptions(state.catalog);
      refreshQuote();
    }
    if (patch.preselect) applyPreselect();
  });
}
