// [Layered - Business Logic Layer] Aturan bisnis pelanggan.
const { HttpError } = require('../../shared/http');
const { normalizePhone } = require('../../shared/phone');

class CustomerService {
  constructor(repository) {
    this.repository = repository;
  }

  findOrCreate({ name, phone, address }) {
    const normalized = normalizePhone(phone);
    const cleanName = String(name || '').trim();
    if (!normalized) throw new HttpError(422, 'Nomor HP tidak valid (contoh: 081234567890)');
    if (cleanName.length < 3) throw new HttpError(422, 'Nama minimal 3 karakter');

    const existing = this.repository.findByPhone(normalized);
    if (existing) {
      return this.repository.update(existing.id, {
        name: cleanName,
        address: String(address || existing.address || '').trim(),
        updatedAt: new Date().toISOString(),
      });
    }
    return this.repository.create({
      name: cleanName,
      phone: normalized,
      address: String(address || '').trim(),
      createdAt: new Date().toISOString(),
    });
  }

  getById(id) {
    const customer = this.repository.findById(id);
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    return customer;
  }

  getByPhone(phone) {
    const normalized = normalizePhone(phone);
    const customer = normalized && this.repository.findByPhone(normalized);
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    return customer;
  }

  list() {
    return this.repository.findAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

module.exports = { CustomerService };
