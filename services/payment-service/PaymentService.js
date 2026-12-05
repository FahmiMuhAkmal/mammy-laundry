// [Layered - Business Logic Layer] Use case pembayaran.
const { HttpError } = require('../../shared/http');
const Logger = require('../../shared/Logger');

class PaymentService {
  constructor({ db, orderClient, methodFactory }) {
    Object.assign(this, { db, orderClient, methodFactory });
  }

  methods() {
    return this.methodFactory.list();
  }

  list({ orderCode, status } = {}) {
    return this.db
      .filter('payments', (p) => (!orderCode || p.orderCode === orderCode.toUpperCase()) && (!status || p.status === status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async create({ orderCode, method }) {
    if (!orderCode) throw new HttpError(422, 'Kode pesanan wajib diisi');
    const processor = this.methodFactory.create(method);
    const order = await this.orderClient.get(orderCode);
    if (order.status === 'DIBATALKAN') throw new HttpError(409, 'Pesanan sudah dibatalkan');
    if (order.paymentStatus === 'LUNAS') throw new HttpError(409, 'Pesanan sudah lunas');

    const result = await processor.pay({ amount: order.pricing.total, orderCode: order.code, phone: order.customer.phone });
    const payment = this.db.insert('payments', {
      orderCode: order.code,
      method: processor.code,
      methodName: processor.displayName,
      amount: order.pricing.total,
      ...result,
      createdAt: new Date().toISOString(),
    });
    await this.#syncOrder(payment);
    return payment;
  }

  async confirm(id) {
    const payment = this.db.find('payments', (p) => p.id === id);
    if (!payment) throw new HttpError(404, 'Pembayaran tidak ditemukan');
    if (payment.status !== 'MENUNGGU') throw new HttpError(409, `Pembayaran berstatus ${payment.status}`);
    const updated = this.db.update('payments', (p) => p.id === id, { status: 'LUNAS', confirmedAt: new Date().toISOString() });
    await this.#syncOrder(updated);
    return updated;
  }

  // Sinkronisasi status ke Order Service. Jika gagal, lakukan kompensasi agar data tetap konsisten.
  async #syncOrder(payment) {
    try {
      await this.orderClient.updatePayment(payment.orderCode, { status: payment.status, method: payment.method, paymentId: payment.id });
    } catch (err) {
      this.db.update('payments', (p) => p.id === payment.id, { status: 'GAGAL', failureReason: err.message });
      Logger.getInstance().warn(`Kompensasi pembayaran ${payment.id}: ${err.message}`);
      throw err;
    }
  }
}

module.exports = PaymentService;
