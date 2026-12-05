// [Layered - Business Logic Layer] Use case pesanan laundry.
const { HttpError } = require('../../shared/http');
const { normalizePhone } = require('../../shared/phone');
const { ADDONS, PROMOS, LOYAL_MIN_ORDERS, MAX_ITEMS, roundQty, toItems } = require('./domain/pricing');
const { createQuoteValidationChain, createOrderValidationChain } = require('./domain/validators');
const OrderBuilder = require('./domain/OrderBuilder');
const { generateOrderCode } = require('./domain/Order');

const DELETABLE_STATUSES = ['SELESAI', 'DIBATALKAN'];

class OrderService {
  // [SOLID - DIP] semua dependensi diinjeksi lewat constructor
  constructor({ repository, catalog, calculator, customerClient, eventBus }) {
    Object.assign(this, { repository, catalog, calculator, customerClient, eventBus });
  }

  getCatalog() {
    return {
      services: this.catalog.list(),
      addons: Object.values(ADDONS).map(({ decorate, ...addon }) => addon),
      promos: Object.entries(PROMOS).map(([code, p]) => ({ code, description: p.description })),
      loyalty: { minOrders: LOYAL_MIN_ORDERS, percent: 10 },
      maxItems: MAX_ITEMS,
    };
  }

  #normalizeInput(raw = {}) {
    const items = toItems(raw).map((item) => {
      const quantity = Number(item?.quantity);
      return {
        serviceCode: String(item?.serviceCode || ''),
        quantity: Number.isFinite(quantity) ? roundQty(quantity) : NaN,
      };
    });
    return {
      customerName: String(raw.customerName || '').trim(),
      phone: String(raw.phone || '').trim(),
      address: String(raw.address || '').trim(),
      items,
      addons: raw.addons === undefined ? [] : raw.addons,
      promoCode: String(raw.promoCode || '').trim().toUpperCase() || null,
      notes: String(raw.notes || '').trim().slice(0, 200),
    };
  }

  #previousOrders(phone) {
    const normalized = normalizePhone(phone);
    return normalized ? this.repository.countActiveByPhone(normalized) : 0;
  }

  #validate(chain, input, previousOrders) {
    const errors = chain.validate({ input, previousOrders, catalog: this.catalog, addonsCatalog: ADDONS, errors: [] });
    if (errors.length) throw new HttpError(422, errors[0], errors);
  }

  #findOrFail(code) {
    const order = this.repository.findByCode(String(code).toUpperCase());
    if (!order) throw new HttpError(404, `Pesanan dengan kode ${code} tidak ditemukan`);
    return order;
  }

  quote(raw) {
    const input = this.#normalizeInput(raw);
    const previousOrders = this.#previousOrders(input.phone);
    this.#validate(createQuoteValidationChain(), input, previousOrders);
    return { ...this.calculator.calculate({ ...input, previousOrders }), previousOrders };
  }

  async create(raw) {
    const input = this.#normalizeInput(raw);
    const previousOrders = this.#previousOrders(input.phone);
    this.#validate(createOrderValidationChain(), input, previousOrders);

    const customer = await this.customerClient.findOrCreate({ name: input.customerName, phone: input.phone, address: input.address });
    const pricing = this.calculator.calculate({ ...input, previousOrders });

    const builder = new OrderBuilder().withCustomer(customer);
    for (const item of input.items) builder.addItem(this.catalog.get(item.serviceCode), item.quantity);
    const order = builder
      .withAddons(input.addons)
      .withPromo(input.promoCode)
      .withNotes(input.notes)
      .withPricing(pricing)
      .build();
    while (this.repository.existsCode(order.code)) order.code = generateOrderCode();

    this.repository.insert(order);
    this.eventBus.publish('ORDER_CREATED', order.toJSON());
    return order.toJSON();
  }

  get(code) {
    return this.#findOrFail(code).toJSON();
  }

  list({ status } = {}) {
    return this.repository
      .findAll()
      .filter((o) => !status || o.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => o.toJSON());
  }

  listByPhone(phone) {
    const normalized = normalizePhone(phone);
    if (!normalized) throw new HttpError(422, 'Nomor HP tidak valid');
    return this.repository
      .findByPhone(normalized)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => o.toJSON());
  }

  advance(code, note) {
    const order = this.#findOrFail(code);
    order.advance(note);
    this.repository.save(order);
    this.eventBus.publish('ORDER_STATUS_CHANGED', order.toJSON());
    return order.toJSON();
  }

  cancel(code, { phone, isAdmin }) {
    const order = this.#findOrFail(code);
    if (!isAdmin && normalizePhone(phone) !== order.customer.phone) {
      throw new HttpError(403, 'Nomor HP tidak sesuai dengan pemilik pesanan');
    }
    order.cancel(isAdmin ? 'Dibatalkan oleh admin' : 'Dibatalkan oleh pelanggan');
    this.repository.save(order);
    this.eventBus.publish('ORDER_CANCELLED', order.toJSON());
    return order.toJSON();
  }

  remove(code, { isAdmin }) {
    if (!isAdmin) throw new HttpError(401, 'Akses admin diperlukan');
    const order = this.#findOrFail(code);
    if (!DELETABLE_STATUSES.includes(order.status)) {
      throw new HttpError(409, 'Hanya pesanan Selesai atau Dibatalkan yang bisa dihapus dari riwayat');
    }
    this.repository.delete(order.code);
    return { code: order.code, deleted: true };
  }

  updatePayment(code, payment) {
    const order = this.#findOrFail(code);
    order.updatePayment(payment);
    this.repository.save(order);
    if (payment.status === 'LUNAS') this.eventBus.publish('ORDER_PAID', order.toJSON());
    return order.toJSON();
  }

  reorder(code) {
    const original = this.#findOrFail(code);
    const copy = original.clone();
    while (this.repository.existsCode(copy.code)) copy.code = generateOrderCode();
    // Add-on / layanan yang sudah dihapus dari katalog (mis. Parfum Premium) tidak ikut disalin.
    copy.addons = copy.addons.filter((a) => ADDONS[a]);
    copy.items = copy.items
      .filter((i) => this.catalog.get(i.serviceCode))
      .map((i) => {
        const s = this.catalog.get(i.serviceCode);
        return { serviceCode: s.code, serviceName: s.name, unit: s.unit, unitPrice: s.unitPrice, quantity: i.quantity };
      });
    if (!copy.items.length) throw new HttpError(422, 'Layanan pada pesanan ini sudah tidak tersedia');
    copy.applyPricing(this.calculator.calculate({
      items: copy.items,
      addons: copy.addons,
      previousOrders: this.repository.countActiveByPhone(copy.customer.phone),
    }));
    this.repository.insert(copy);
    this.eventBus.publish('ORDER_CREATED', copy.toJSON());
    return copy.toJSON();
  }

  stats() {
    const orders = this.repository.findAll();
    const today = new Date().toISOString().slice(0, 10);
    const byStatus = {};
    for (const o of orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    const valid = orders.filter((o) => o.status !== 'DIBATALKAN');
    return {
      totalOrders: orders.length,
      todayOrders: orders.filter((o) => o.createdAt.startsWith(today)).length,
      activeOrders: valid.filter((o) => o.status !== 'SELESAI').length,
      unpaidOrders: valid.filter((o) => o.paymentStatus !== 'LUNAS').length,
      revenue: valid.filter((o) => o.paymentStatus === 'LUNAS').reduce((sum, o) => sum + o.pricing.total, 0),
      totalKg: roundQty(valid.flatMap((o) => o.items).filter((i) => i.unit === 'kg').reduce((sum, i) => sum + i.quantity, 0)),
      byStatus,
    };
  }
}

module.exports = OrderService;
