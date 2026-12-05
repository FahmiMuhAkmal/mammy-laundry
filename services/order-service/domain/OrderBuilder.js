// [Creational - Builder] Merakit objek Order yang kompleks langkah demi langkah.
const crypto = require('node:crypto');
const { Order, generateOrderCode, addDays } = require('./Order');

class OrderBuilder {
  #data = { items: [], addons: [], notes: '', promoCode: null };

  withCustomer({ id, name, phone, address }) {
    this.#data.customer = { id, name, phone, address: address || '' };
    return this;
  }

  // Dipanggil sekali per item layanan (satu nota bisa berisi banyak item).
  addItem(strategy, quantity) {
    this.#data.items.push({
      serviceCode: strategy.code,
      serviceName: strategy.name,
      unit: strategy.unit,
      unitPrice: strategy.unitPrice,
      quantity,
    });
    return this;
  }

  withAddons(addons) {
    this.#data.addons = [...addons];
    return this;
  }

  withPromo(promoCode) {
    this.#data.promoCode = promoCode || null;
    return this;
  }

  withNotes(notes) {
    this.#data.notes = notes || '';
    return this;
  }

  withPricing(pricing) {
    this.#data.pricing = pricing;
    return this;
  }

  build() {
    const missing = ['customer', 'pricing'].filter((k) => !this.#data[k]);
    if (!this.#data.items.length) missing.push('items');
    if (missing.length) throw new Error(`OrderBuilder: data belum lengkap (${missing.join(', ')})`);

    const now = new Date().toISOString();
    return new Order({
      id: crypto.randomUUID(),
      code: generateOrderCode(),
      ...structuredClone(this.#data),
      status: 'DITERIMA',
      statusHistory: [{ status: 'DITERIMA', label: 'Diterima', at: now, note: 'Pesanan dibuat' }],
      paymentStatus: 'BELUM_BAYAR',
      paymentMethod: null,
      paymentId: null,
      paidAt: null,
      createdAt: now,
      updatedAt: now,
      estimatedDoneAt: addDays(now, this.#data.pricing.estimateDays),
      reorderedFrom: null,
    });
  }
}

module.exports = OrderBuilder;
