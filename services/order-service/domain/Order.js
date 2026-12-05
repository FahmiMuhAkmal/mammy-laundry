// Entitas Order.
// [Creational - Prototype] clone() membuat salinan pesanan untuk fitur "Pesan Ulang".
const crypto = require('node:crypto');
const { HttpError } = require('../../../shared/http');
const { stateOf, flowFor, STATE_CLASSES } = require('./OrderState');

function generateOrderCode(date = new Date()) {
  const ymd = date.toISOString().slice(2, 10).replace(/-/g, '');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
  return `ML-${ymd}-${suffix}`;
}

const addDays = (iso, days) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

// Data lama (sebelum multi-item) hanya punya satu serviceCode; ubah menjadi items[].
function normalizeLegacyItems(record) {
  if (Array.isArray(record.items) || !record.serviceCode) return record;
  const { serviceCode, serviceName, unit, quantity, ...rest } = record;
  const unitPrice = record.pricing?.service?.unitPrice ?? null;
  return { ...rest, items: [{ serviceCode, serviceName, unit, unitPrice, quantity }] };
}

const formatQty = (n) => String(n).replace('.', ',');

class Order {
  constructor(record) {
    Object.assign(this, normalizeLegacyItems(record));
  }

  get totalQuantity() {
    return Math.round(this.items.reduce((sum, i) => sum + i.quantity, 0) * 10) / 10;
  }

  // Ringkasan item seperti di nota, mis. "Cuci Lipat 4,3 kg, Seprei 1 pcs"
  get summary() {
    return this.items.map((i) => `${i.serviceName} ${formatQty(i.quantity)} ${i.unit}`).join(', ');
  }

  static fromRecord(record) {
    return new Order(structuredClone(record));
  }

  get state() {
    return stateOf(this);
  }

  #setStatus(status, note) {
    this.status = status;
    this.updatedAt = new Date().toISOString();
    this.statusHistory.push({ status, label: this.state.label, at: this.updatedAt, note: note || null });
  }

  advance(note) {
    this.#setStatus(this.state.next(), note);
  }

  cancel(note) {
    if (this.paymentStatus === 'LUNAS') throw new HttpError(409, 'Pesanan yang sudah lunas tidak bisa dibatalkan online, silakan hubungi kasir');
    this.#setStatus(this.state.cancel(), note);
  }

  updatePayment({ status, method, paymentId }) {
    if (this.status === 'DIBATALKAN') throw new HttpError(409, 'Pesanan sudah dibatalkan');
    if (this.paymentStatus === 'LUNAS') throw new HttpError(409, 'Pesanan sudah lunas');
    this.paymentStatus = status;
    this.paymentMethod = method;
    this.paymentId = paymentId;
    this.updatedAt = new Date().toISOString();
    if (status === 'LUNAS') this.paidAt = this.updatedAt;
  }

  applyPricing(pricing) {
    this.pricing = pricing;
    this.estimatedDoneAt = addDays(this.createdAt, pricing.estimateDays);
  }

  clone() {
    const now = new Date().toISOString();
    const copy = Order.fromRecord(this.toRecord());
    Object.assign(copy, {
      id: crypto.randomUUID(),
      code: generateOrderCode(),
      promoCode: null,
      status: 'DITERIMA',
      statusHistory: [{ status: 'DITERIMA', label: 'Diterima', at: now, note: `Pesan ulang dari ${this.code}` }],
      paymentStatus: 'BELUM_BAYAR',
      paymentMethod: null,
      paymentId: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
      reorderedFrom: this.code,
    });
    return copy;
  }

  toRecord() {
    return structuredClone({ ...this });
  }

  toJSON() {
    return {
      ...this.toRecord(),
      summary: this.summary,
      totalQuantity: this.totalQuantity,
      statusLabel: this.state.label,
      flow: flowFor(this).map((code) => ({ code, label: new STATE_CLASSES[code](this).label })),
      canCancel: this.status === 'DITERIMA' && this.paymentStatus !== 'LUNAS',
    };
  }
}

module.exports = { Order, generateOrderCode, addDays };
