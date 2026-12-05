// ============================================================
// Domain harga laundry
// [Behavioral - Strategy]   : cara hitung tarif per layanan (per kg / per pcs) & diskon
// [Structural - Composite]  : banyak item layanan dalam satu pesanan dihitung sebagai satu kesatuan
// [Structural - Decorator]  : layanan tambahan membungkus harga dasar
// [SOLID - OCP]             : layanan/add-on/promo baru cukup didaftarkan, tanpa ubah kode lama
// ============================================================

const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

// ---------- Strategy: tarif layanan ----------
class PricingStrategy {
  constructor({ code, name, description, unit, unitPrice, estimateDays, icon }) {
    Object.assign(this, { code, name, description, unit, unitPrice, estimateDays, icon });
  }

  calculate() {
    throw new Error('calculate() harus diimplementasikan');
  }

  validateQuantity() {
    throw new Error('validateQuantity() harus diimplementasikan');
  }

  toJSON() {
    const { code, name, description, unit, unitPrice, estimateDays, icon } = this;
    return { code, name, description, unit, unitPrice, estimateDays, icon };
  }
}

class PerKilogramPricing extends PricingStrategy {
  calculate(quantity) {
    return Math.round(quantity * this.unitPrice);
  }

  validateQuantity(q) {
    if (!Number.isFinite(q) || q <= 0) return 'Berat cucian harus lebih dari 0 kg';
    if (q > 50) return 'Berat maksimal 50 kg per pesanan';
    if (Math.abs(q * 10 - Math.round(q * 10)) > 1e-9) return 'Berat maksimal 1 angka di belakang koma (contoh: 3.5)';
    return null;
  }
}

class PerPiecePricing extends PricingStrategy {
  calculate(quantity) {
    return quantity * this.unitPrice;
  }

  validateQuantity(q) {
    if (!Number.isInteger(q) || q <= 0) return 'Jumlah harus bilangan bulat lebih dari 0';
    if (q > 20) return 'Maksimal 20 pcs per pesanan';
    return null;
  }
}

class ServiceCatalog {
  constructor() {
    this.strategies = new Map();
  }

  register(strategy) {
    this.strategies.set(strategy.code, strategy);
    return this;
  }

  get(code) {
    return this.strategies.get(code) || null;
  }

  list() {
    return [...this.strategies.values()].map((s) => s.toJSON());
  }
}

function createDefaultCatalog() {
  return new ServiceCatalog()
    .register(new PerKilogramPricing({
      code: 'CUCI_LIPAT', name: 'Cuci Lipat', unit: 'kg', unitPrice: 8000, estimateDays: 2, icon: '🧺',
      description: 'Dicuci bersih, dikeringkan, lalu dilipat rapi. Sudah termasuk parfum premium.',
    }))
    .register(new PerKilogramPricing({
      code: 'CUCI_SETRIKA', name: 'Cuci Setrika', unit: 'kg', unitPrice: 10000, estimateDays: 3, icon: '👕',
      description: 'Cuci bersih plus disetrika licin, siap pakai. Sudah termasuk parfum premium.',
    }))
    .register(new PerKilogramPricing({
      code: 'SETRIKA', name: 'Setrika Saja', unit: 'kg', unitPrice: 6000, estimateDays: 1, icon: '♨️',
      description: 'Pakaian bersih Anda kami setrika rapi.',
    }))
    .register(new PerPiecePricing({
      code: 'BEDCOVER', name: 'Bed Cover Besar', unit: 'pcs', unitPrice: 35000, estimateDays: 3, icon: '🛏️',
      description: 'Cuci khusus bed cover besar dan selimut tebal. Sudah termasuk parfum premium.',
    }))
    .register(new PerPiecePricing({
      code: 'SEPREI', name: 'Seprei', unit: 'pcs', unitPrice: 18000, estimateDays: 2, icon: '🧺',
      description: 'Seprei dicuci bersih dan dilipat rapi. Sudah termasuk parfum premium.',
    }));
}

// ---------- Decorator: layanan tambahan ----------
class PriceComponent {
  getCost() { throw new Error('abstract'); }
  getBaseCost() { throw new Error('abstract'); }
  getLines() { throw new Error('abstract'); }
  getEstimateDays() { throw new Error('abstract'); }
}

class BaseServicePrice extends PriceComponent {
  constructor(strategy, quantity) {
    super();
    this.strategy = strategy;
    this.quantity = quantity;
  }

  getBaseCost() { return this.strategy.calculate(this.quantity); }
  getCost() { return this.getBaseCost(); }
  getEstimateDays() { return this.strategy.estimateDays; }
  getLines() {
    const s = this.strategy;
    return [{ label: `${s.name} (${this.quantity} ${s.unit} × ${rupiah(s.unitPrice)})`, amount: this.getCost() }];
  }
}

// [Structural - Composite] Satu nota berisi banyak item layanan (mis. Cuci Lipat + Seprei + Bed Cover)
// diperlakukan sama seperti satu harga, sehingga decorator add-on cukup membungkus gabungannya.
class CompositeServicePrice extends PriceComponent {
  constructor(children = []) {
    super();
    this.children = [...children];
  }

  add(child) {
    this.children.push(child);
    return this;
  }

  getBaseCost() { return this.children.reduce((sum, c) => sum + c.getBaseCost(), 0); }
  getCost() { return this.children.reduce((sum, c) => sum + c.getCost(), 0); }
  getEstimateDays() { return Math.max(...this.children.map((c) => c.getEstimateDays())); }
  getLines() { return this.children.flatMap((c) => c.getLines()); }
}

class AddonDecorator extends PriceComponent {
  constructor(inner) {
    super();
    this.inner = inner;
  }

  extraCost() { throw new Error('abstract'); }
  label() { throw new Error('abstract'); }
  getBaseCost() { return this.inner.getBaseCost(); }
  getEstimateDays() { return this.inner.getEstimateDays(); }
  getCost() { return this.inner.getCost() + this.extraCost(); }
  getLines() { return [...this.inner.getLines(), { label: this.label(), amount: this.extraCost() }]; }
}

class ExpressDecorator extends AddonDecorator {
  extraCost() { return Math.round(this.getBaseCost() * 0.5); }
  label() { return 'Express selesai 1 hari (+50%)'; }
  getEstimateDays() { return 1; }
}

class AntarJemputDecorator extends AddonDecorator {
  extraCost() { return 0; }
  label() { return 'Antar-jemput (gratis, Kompleks Anging Mammiri)'; }
}

const ADDONS = {
  EXPRESS: { code: 'EXPRESS', name: 'Express 1 Hari', priceLabel: '+50% harga layanan', description: 'Selesai dalam 24 jam.', decorate: (c) => new ExpressDecorator(c) },
  ANTAR_JEMPUT: {
    code: 'ANTAR_JEMPUT', name: 'Antar-Jemput', priceLabel: 'GRATIS',
    description: 'Gratis khusus area Kompleks Perumahan Anging Mammiri.',
    decorate: (c) => new AntarJemputDecorator(c),
  },
};

// ---------- Strategy: diskon ----------
class NoDiscount {
  calculate() { return 0; }
  get label() { return null; }
}

class PercentageDiscount {
  constructor(label, percent) {
    this._label = label;
    this.percent = percent;
  }

  calculate(subtotal) { return Math.round((subtotal * this.percent) / 100); }
  get label() { return this._label; }
}

const PROMOS = {
  MAMMYHEMAT: { percent: 5, description: 'Hemat 5% untuk semua pesanan' },
  PELANGGANBARU: { percent: 15, description: 'Diskon 15% khusus pesanan pertama', firstOrderOnly: true },
};
const LOYAL_MIN_ORDERS = 3;
const LOYAL_PERCENT = 10;

class DiscountPolicy {
  resolve({ promoCode, previousOrders = 0 }, subtotal) {
    const candidates = [new NoDiscount()];
    const promo = promoCode && PROMOS[promoCode];
    if (promo && !(promo.firstOrderOnly && previousOrders > 0)) {
      candidates.push(new PercentageDiscount(`Promo ${promoCode} (${promo.percent}%)`, promo.percent));
    }
    if (previousOrders >= LOYAL_MIN_ORDERS) {
      candidates.push(new PercentageDiscount(`Pelanggan Setia (${LOYAL_PERCENT}%)`, LOYAL_PERCENT));
    }
    // Pilih strategi diskon yang paling menguntungkan pelanggan (tidak ditumpuk).
    return candidates.reduce((best, s) => (s.calculate(subtotal) > best.calculate(subtotal) ? s : best));
  }
}

// ---------- Kalkulator (menggabungkan Strategy + Composite + Decorator) ----------
const MAX_ITEMS = 10;
const roundQty = (n) => Math.round(n * 10) / 10;

// Mendukung format lama (serviceCode + quantity) maupun format baru (items[]).
function toItems({ items, serviceCode, quantity }) {
  if (Array.isArray(items)) return items;
  return serviceCode ? [{ serviceCode, quantity }] : [];
}

class PriceCalculator {
  constructor(catalog, addons = ADDONS, discountPolicy = new DiscountPolicy()) {
    this.catalog = catalog;
    this.addons = addons;
    this.discountPolicy = discountPolicy;
  }

  calculate({ items, serviceCode, quantity, addons = [], promoCode, previousOrders = 0 }) {
    const list = toItems({ items, serviceCode, quantity }).map(({ serviceCode: code, quantity: qty }) => {
      const strategy = this.catalog.get(code);
      return { strategy, quantity: qty, price: new BaseServicePrice(strategy, qty) };
    });
    let component = new CompositeServicePrice(list.map((i) => i.price));
    for (const code of addons) if (this.addons[code]) component = this.addons[code].decorate(component);

    const subtotal = component.getCost();
    const discountStrategy = this.discountPolicy.resolve({ promoCode, previousOrders }, subtotal);
    const discountAmount = discountStrategy.calculate(subtotal);

    return {
      items: list.map(({ strategy, quantity: qty, price }) => ({
        serviceCode: strategy.code, name: strategy.name, icon: strategy.icon, unit: strategy.unit,
        unitPrice: strategy.unitPrice, quantity: qty, amount: price.getCost(),
      })),
      totalQuantity: roundQty(list.reduce((sum, i) => sum + i.quantity, 0)),
      lines: component.getLines(),
      subtotal,
      discount: discountAmount > 0 ? { label: discountStrategy.label, amount: discountAmount } : null,
      total: subtotal - discountAmount,
      estimateDays: component.getEstimateDays(),
    };
  }
}

module.exports = {
  rupiah,
  PricingStrategy,
  PerKilogramPricing,
  PerPiecePricing,
  ServiceCatalog,
  createDefaultCatalog,
  CompositeServicePrice,
  ADDONS,
  PROMOS,
  LOYAL_MIN_ORDERS,
  MAX_ITEMS,
  roundQty,
  toItems,
  DiscountPolicy,
  PriceCalculator,
};
