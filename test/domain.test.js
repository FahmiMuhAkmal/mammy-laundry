// Unit test domain logic — jalankan: npm test
const test = require('node:test');
const assert = require('node:assert/strict');

const { createDefaultCatalog, PriceCalculator, ADDONS } = require('../services/order-service/domain/pricing');
const { createOrderValidationChain, createQuoteValidationChain } = require('../services/order-service/domain/validators');
const OrderBuilder = require('../services/order-service/domain/OrderBuilder');
const { Order } = require('../services/order-service/domain/Order');
const { PaymentMethodFactory } = require('../services/payment-service/adapters/paymentMethods');
const Logger = require('../shared/Logger');

const catalog = createDefaultCatalog();
const calculator = new PriceCalculator(catalog);
const customer = { id: 'c1', name: 'Budi Santoso', phone: '081234567890', address: 'Jl. Mawar 1' };

function makeOrder(items = [{ serviceCode: 'CUCI_LIPAT', quantity: 3 }]) {
  const builder = new OrderBuilder().withCustomer(customer);
  for (const i of items) builder.addItem(catalog.get(i.serviceCode), i.quantity);
  return builder
    .withAddons([])
    .withPricing(calculator.calculate({ items }))
    .build();
}

test('Strategy: Cuci Lipat Rp8.000/kg', () => {
  const q = calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 3 });
  assert.equal(q.subtotal, 24000);
  assert.equal(q.total, 24000);
  assert.equal(q.estimateDays, 2);
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 2.5 }).total, 20000);
});

test('Strategy: Bed Cover Besar & Seprei dihitung per pcs (sesuai nota)', () => {
  assert.equal(calculator.calculate({ serviceCode: 'BEDCOVER', quantity: 1 }).total, 35000);
  assert.equal(calculator.calculate({ serviceCode: 'SEPREI', quantity: 1 }).total, 18000);
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 6.5 }).total, 52000);
});

test('Composite: satu nota banyak layanan (sesuai nota asli: Cuci Lipat 4,3 kg + Seprei + Bed Cover Besar)', () => {
  const q = calculator.calculate({ items: [
    { serviceCode: 'CUCI_LIPAT', quantity: 4.3 },
    { serviceCode: 'SEPREI', quantity: 1 },
    { serviceCode: 'BEDCOVER', quantity: 1 },
  ] });
  assert.deepEqual(q.items.map((i) => i.amount), [34400, 18000, 35000]);
  assert.equal(q.totalQuantity, 6.3);
  assert.equal(q.total, 87400);
  assert.equal(q.lines.length, 3);
  assert.equal(q.estimateDays, Math.max(...q.items.map((i) => catalog.get(i.serviceCode).estimateDays)));

  const express = calculator.calculate({ items: [{ serviceCode: 'CUCI_LIPAT', quantity: 2 }, { serviceCode: 'SEPREI', quantity: 1 }], addons: ['EXPRESS'] });
  assert.equal(express.subtotal, (16000 + 18000) * 1.5);
  assert.equal(express.estimateDays, 1);
});

test('Validasi item: layanan ganda & jumlah salah per item ditolak', () => {
  const ctx = (items) => ({ input: { items, addons: [] }, previousOrders: 0, catalog, addonsCatalog: ADDONS, errors: [] });
  assert.equal(createQuoteValidationChain().validate(ctx([])).length, 1);
  const errors = createQuoteValidationChain().validate(ctx([
    { serviceCode: 'CUCI_LIPAT', quantity: 2 },
    { serviceCode: 'CUCI_LIPAT', quantity: 1 },
    { serviceCode: 'SEPREI', quantity: 1.5 },
  ]));
  assert.equal(errors.length, 2, errors.join(' | '));
  assert.ok(errors.some((e) => e.startsWith('Seprei:')));
});

test('Decorator: express +50%, antar-jemput gratis (Kompleks Anging Mammiri)', () => {
  const q = calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 4, addons: ['EXPRESS', 'ANTAR_JEMPUT'] });
  assert.equal(q.subtotal, 32000 + 16000);
  assert.equal(q.estimateDays, 1);
  assert.equal(q.lines.length, 3);
  assert.equal(q.lines[2].amount, 0);
  assert.equal(ADDONS.PARFUM, undefined);
});

test('Diskon: promo dan pelanggan setia memilih diskon terbaik', () => {
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 10, promoCode: 'MAMMYHEMAT' }).total, 76000);
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 10, previousOrders: 3 }).total, 72000);
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 10, promoCode: 'MAMMYHEMAT', previousOrders: 3 }).total, 72000);
  assert.equal(calculator.calculate({ serviceCode: 'CUCI_LIPAT', quantity: 10, promoCode: 'PELANGGANBARU' }).total, 68000);
});

test('Chain of Responsibility: mengumpulkan semua kesalahan input', () => {
  const errors = createOrderValidationChain().validate({
    input: { customerName: 'A', phone: '123', items: [{ serviceCode: 'CUCI_LIPAT', quantity: 0 }], addons: ['ANTAR_JEMPUT'], address: '' },
    previousOrders: 0, catalog, addonsCatalog: ADDONS, errors: [],
  });
  assert.ok(errors.length >= 4, errors.join(' | '));
});

test('Chain of Responsibility: input valid lolos, promo pelanggan baru ditolak untuk pelanggan lama', () => {
  const input = { customerName: 'Budi', phone: '081234567890', items: [{ serviceCode: 'CUCI_LIPAT', quantity: 3 }], addons: [], promoCode: 'PELANGGANBARU' };
  assert.deepEqual(createOrderValidationChain().validate({ input, previousOrders: 0, catalog, addonsCatalog: ADDONS, errors: [] }), []);
  const errors = createQuoteValidationChain().validate({ input, previousOrders: 2, catalog, addonsCatalog: ADDONS, errors: [] });
  assert.equal(errors.length, 1);
});

test('State: alur cuci lipat dan syarat lunas sebelum SELESAI', () => {
  const order = makeOrder();
  ['DICUCI', 'DIKERINGKAN', 'DILIPAT', 'SIAP_DIAMBIL'].forEach((expected) => {
    order.advance();
    assert.equal(order.status, expected);
  });
  assert.throws(() => order.advance(), { status: 409 });
  order.updatePayment({ status: 'LUNAS', method: 'TUNAI', paymentId: 'p1' });
  order.advance();
  assert.equal(order.status, 'SELESAI');
  assert.throws(() => order.advance());
});

test('State: setrika saja langsung ke DISETRIKA; batal hanya saat DITERIMA', () => {
  const setrika = makeOrder([{ serviceCode: 'SETRIKA', quantity: 2 }]);
  setrika.advance();
  assert.equal(setrika.status, 'DISETRIKA');
  assert.throws(() => setrika.cancel(), { status: 409 });

  const order = makeOrder();
  order.cancel('test');
  assert.equal(order.status, 'DIBATALKAN');
  assert.equal(order.toJSON().canCancel, false);
});

test('State: pesanan campuran Cuci Lipat + Setrika dicuci lalu disetrika', () => {
  const order = makeOrder([{ serviceCode: 'CUCI_LIPAT', quantity: 3 }, { serviceCode: 'SETRIKA', quantity: 2 }]);
  assert.deepEqual(order.toJSON().flow.map((f) => f.code), ['DITERIMA', 'DICUCI', 'DIKERINGKAN', 'DISETRIKA', 'SIAP_DIAMBIL', 'SELESAI']);
  assert.equal(order.toJSON().summary, 'Cuci Lipat 3 kg, Setrika Saja 2 kg');
});

test('Kompatibel data lama: pesanan satu layanan (serviceCode) diubah menjadi items[]', () => {
  const legacy = Order.fromRecord({ ...makeOrder().toRecord(), items: undefined, serviceCode: 'SEPREI', serviceName: 'Seprei', unit: 'pcs', quantity: 2 });
  assert.equal(legacy.items.length, 1);
  assert.equal(legacy.items[0].serviceCode, 'SEPREI');
  assert.equal(legacy.serviceCode, undefined);
  assert.equal(calculator.calculate({ serviceCode: 'SEPREI', quantity: 2 }).total, 36000);
});

test('Prototype: clone() membuat pesanan baru yang bersih', () => {
  const order = makeOrder();
  order.advance();
  const copy = order.clone();
  assert.notEqual(copy.code, order.code);
  assert.equal(copy.status, 'DITERIMA');
  assert.equal(copy.paymentStatus, 'BELUM_BAYAR');
  assert.equal(copy.reorderedFrom, order.code);
  assert.deepEqual(copy.items, order.items);
});

test('Builder: menolak pesanan yang datanya belum lengkap', () => {
  assert.throws(() => new OrderBuilder().withCustomer(customer).build(), /belum lengkap/);
});

test('Factory + Adapter: metode pembayaran', async () => {
  assert.deepEqual(PaymentMethodFactory.list().map((m) => m.code).sort(), ['EWALLET', 'QRIS', 'TRANSFER', 'TUNAI']);
  const qris = await PaymentMethodFactory.create('QRIS').pay({ amount: 24000, orderCode: 'ML-1', phone: '081234567890' });
  assert.equal(qris.status, 'LUNAS');
  assert.ok(qris.qrString);
  const cash = await PaymentMethodFactory.create('TUNAI').pay({ amount: 24000, orderCode: 'ML-1', phone: '081234567890' });
  assert.equal(cash.status, 'MENUNGGU');
  assert.throws(() => PaymentMethodFactory.create('BITCOIN'));
});

test('Singleton: Logger hanya punya satu instance', () => {
  assert.equal(Logger.getInstance(), Logger.getInstance());
});

test('Hapus riwayat: hanya admin dan hanya pesanan Selesai/Dibatalkan', () => {
  const OrderService = require('../services/order-service/OrderService');
  const order = makeOrder();
  const repo = { deleted: null, findByCode: () => order, delete(code) { this.deleted = code; return true; } };
  const service = new OrderService({ repository: repo, catalog, calculator });
  assert.throws(() => service.remove(order.code, { isAdmin: false }), { status: 401 });
  assert.throws(() => service.remove(order.code, { isAdmin: true }), { status: 409 });
  order.cancel('uji');
  assert.deepEqual(service.remove(order.code, { isAdmin: true }), { code: order.code, deleted: true });
  assert.equal(repo.deleted, order.code);
});
