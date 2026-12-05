// [Layered - Data Access Layer]
const { Order } = require('./domain/Order');

class OrderRepository {
  constructor(db) {
    this.db = db;
  }

  #toEntity(record) {
    return record ? Order.fromRecord(record) : null;
  }

  findByCode(code) {
    return this.#toEntity(this.db.find('orders', (o) => o.code === code));
  }

  existsCode(code) {
    return Boolean(this.db.find('orders', (o) => o.code === code));
  }

  findAll() {
    return this.db.all('orders').map((r) => this.#toEntity(r));
  }

  findByPhone(phone) {
    return this.db.filter('orders', (o) => o.customer.phone === phone).map((r) => this.#toEntity(r));
  }

  countActiveByPhone(phone) {
    return this.db.filter('orders', (o) => o.customer.phone === phone && o.status !== 'DIBATALKAN').length;
  }

  insert(order) {
    this.db.insert('orders', order.toRecord());
    return order;
  }

  save(order) {
    this.db.update('orders', (o) => o.code === order.code, order.toRecord());
    return order;
  }

  delete(code) {
    return this.db.remove('orders', (o) => o.code === code);
  }
}

module.exports = OrderRepository;
