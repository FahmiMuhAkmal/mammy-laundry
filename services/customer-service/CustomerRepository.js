// [Layered - Data Access Layer] Hanya mengurus penyimpanan data pelanggan.
class CustomerRepository {
  constructor(db) {
    this.db = db; // [SOLID - DIP] database diinjeksi, bukan dibuat di sini
  }

  findByPhone(phone) {
    return this.db.find('customers', (c) => c.phone === phone);
  }

  findById(id) {
    return this.db.find('customers', (c) => c.id === id);
  }

  findAll() {
    return this.db.all('customers');
  }

  create(customer) {
    return this.db.insert('customers', customer);
  }

  update(id, patch) {
    return this.db.update('customers', (c) => c.id === id, patch);
  }
}

module.exports = CustomerRepository;
