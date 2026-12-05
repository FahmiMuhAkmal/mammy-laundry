// [Structural - Facade] Satu kelas sederhana yang menyembunyikan detail fetch, header, dan error handling.
// [Client-Server] Browser (client) hanya berbicara dengan API Gateway.
export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

class ApiClient {
  #adminKey = null;

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl;
  }

  setAdminKey(key) {
    this.#adminKey = key || null;
  }

  async #request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.#adminKey) headers['x-admin-key'] = this.#adminKey;
    let res;
    try {
      res = await fetch(this.baseUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.message || 'Terjadi kesalahan', data.details || []);
    return data;
  }

  // ---- Publik ----
  getCatalog() { return this.#request('GET', '/services'); }
  getPaymentMethods() { return this.#request('GET', '/payments/methods'); }
  quote(data) { return this.#request('POST', '/orders/quote', data); }
  createOrder(data) { return this.#request('POST', '/orders', data); }
  getOrder(code) { return this.#request('GET', `/orders/${encodeURIComponent(code)}`); }
  cancelOrder(code, phone) { return this.#request('POST', `/orders/${encodeURIComponent(code)}/cancel`, { phone }); }
  reorder(code) { return this.#request('POST', `/orders/${encodeURIComponent(code)}/reorder`, {}); }
  ordersByPhone(phone) { return this.#request('GET', `/orders/by-phone/${encodeURIComponent(phone)}`); }
  notifications(phone) { return this.#request('GET', `/notifications?phone=${encodeURIComponent(phone)}`); }
  pay(orderCode, method) { return this.#request('POST', '/payments', { orderCode, method }); }

  // ---- Admin ----
  adminLogin(key) { return this.#request('POST', '/admin/login', { key }); }
  listOrders(status) { return this.#request('GET', `/orders${status ? `?status=${encodeURIComponent(status)}` : ''}`); }
  advanceOrder(code) { return this.#request('PATCH', `/orders/${encodeURIComponent(code)}/status`, {}); }
  deleteOrder(code) { return this.#request('DELETE', `/orders/${encodeURIComponent(code)}`); }
  listPayments(status) { return this.#request('GET', `/payments${status ? `?status=${encodeURIComponent(status)}` : ''}`); }
  confirmPayment(id) { return this.#request('POST', `/payments/${encodeURIComponent(id)}/confirm`, {}); }
  stats() { return this.#request('GET', '/stats'); }
  health() { return this.#request('GET', '/health'); }
}

export const api = new ApiClient();
