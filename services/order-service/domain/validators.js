// [Behavioral - Chain of Responsibility] Setiap validator memeriksa satu hal lalu meneruskan ke validator berikutnya.
const { PROMOS, MAX_ITEMS } = require('./pricing');
const { PHONE_REGEX } = require('../../../shared/phone');

class Validator {
  setNext(next) {
    this.next = next;
    return next;
  }

  validate(ctx) {
    this.check(ctx);
    if (this.next) this.next.validate(ctx);
    return ctx.errors;
  }

  check() {
    throw new Error('check() harus diimplementasikan');
  }
}

class CustomerValidator extends Validator {
  check({ input, errors }) {
    if (String(input.customerName || '').trim().length < 3) errors.push('Nama pelanggan minimal 3 karakter');
    if (!PHONE_REGEX.test(String(input.phone || '').replace(/[\s-]/g, ''))) errors.push('Nomor HP tidak valid (contoh: 081234567890)');
    if (input.addons?.includes('ANTAR_JEMPUT') && String(input.address || '').trim().length < 10) {
      errors.push('Alamat lengkap wajib diisi untuk layanan antar-jemput');
    }
  }
}

// Memeriksa setiap item layanan dalam satu nota (jenis layanan dikenal, tidak ganda, jumlah valid).
class ItemsValidator extends Validator {
  check({ input, catalog, errors }) {
    const items = input.items;
    if (!Array.isArray(items) || !items.length) {
      errors.push('Pilih minimal satu jenis layanan');
      return;
    }
    if (items.length > MAX_ITEMS) errors.push(`Maksimal ${MAX_ITEMS} jenis layanan dalam satu pesanan`);
    const codes = items.map((i) => i.serviceCode);
    if (new Set(codes).size !== codes.length) errors.push('Jenis layanan tidak boleh ganda dalam satu pesanan');
    for (const item of items) {
      const strategy = catalog.get(item.serviceCode);
      if (!strategy) {
        errors.push(`Jenis layanan tidak dikenal: ${item.serviceCode || '-'}`);
        continue;
      }
      const message = strategy.validateQuantity(Number(item.quantity));
      if (message) errors.push(`${strategy.name}: ${message}`);
    }
  }
}

class AddonValidator extends Validator {
  check({ input, addonsCatalog, errors }) {
    if (!Array.isArray(input.addons)) {
      errors.push('Format layanan tambahan tidak valid');
      return;
    }
    const unknown = input.addons.filter((a) => !addonsCatalog[a]);
    if (unknown.length) errors.push(`Layanan tambahan tidak dikenal: ${unknown.join(', ')}`);
    if (new Set(input.addons).size !== input.addons.length) errors.push('Layanan tambahan tidak boleh ganda');
  }
}

class PromoValidator extends Validator {
  check({ input, previousOrders, errors }) {
    if (!input.promoCode) return;
    const promo = PROMOS[input.promoCode];
    if (!promo) errors.push('Kode promo tidak ditemukan');
    else if (promo.firstOrderOnly && previousOrders > 0) errors.push('Kode promo ini hanya untuk pesanan pertama');
  }
}

function buildChain(...validators) {
  validators.reduce((prev, next) => prev.setNext(next));
  return validators[0];
}

const createQuoteValidationChain = () =>
  buildChain(new ItemsValidator(), new AddonValidator(), new PromoValidator());

const createOrderValidationChain = () =>
  buildChain(new CustomerValidator(), new ItemsValidator(), new AddonValidator(), new PromoValidator());

module.exports = { Validator, createQuoteValidationChain, createOrderValidationChain };
