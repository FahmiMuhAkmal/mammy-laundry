// [Structural - Proxy] Semua proxy memiliki antarmuka sama: forward(request) -> response.
//   RemoteServiceProxy : meneruskan request ke microservice sebenarnya (remote proxy)
//   CachingProxy       : menyimpan response GET agar lebih cepat (atribut kualitas: performance)
//   AuthProxy          : memeriksa hak akses admin (protection proxy, atribut kualitas: security)
const crypto = require('node:crypto');
const config = require('../shared/config');

const json = (status, data) => ({
  status,
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: Buffer.from(JSON.stringify(data)),
});

class RemoteServiceProxy {
  constructor(name, baseUrl) {
    this.name = name;
    this.baseUrl = baseUrl;
  }

  async forward({ method, path, headers, body }) {
    try {
      const res = await fetch(this.baseUrl + path, {
        method,
        headers,
        body: ['GET', 'HEAD'].includes(method) ? undefined : body,
        signal: AbortSignal.timeout(config.requestTimeoutMs),
      });
      return {
        status: res.status,
        headers: { 'content-type': res.headers.get('content-type') || 'application/json' },
        body: Buffer.from(await res.arrayBuffer()),
      };
    } catch {
      // Graceful degradation (atribut kualitas: availability)
      return json(503, { message: `Layanan ${this.name} sedang tidak tersedia, coba lagi sebentar.` });
    }
  }
}

class CachingProxy {
  #cache = new Map();

  constructor(inner, { ttlMs = 60_000, cacheable = () => false } = {}) {
    this.inner = inner;
    this.ttlMs = ttlMs;
    this.cacheable = cacheable;
  }

  async forward(request) {
    const key = `${request.method} ${request.path}`;
    if (request.method !== 'GET' || !this.cacheable(request.path)) return this.inner.forward(request);

    const hit = this.#cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return { ...hit.response, headers: { ...hit.response.headers, 'x-cache': 'HIT' } };

    const response = await this.inner.forward(request);
    if (response.status === 200) this.#cache.set(key, { response, expiresAt: Date.now() + this.ttlMs });
    return { ...response, headers: { ...response.headers, 'x-cache': 'MISS' } };
  }
}

const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest();
const isValidAdminKey = (key) => Boolean(key) && crypto.timingSafeEqual(sha256(key), sha256(config.adminKey));

class AuthProxy {
  constructor(inner, adminRules = []) {
    this.inner = inner;
    this.adminRules = adminRules;
  }

  #requiresAdmin({ method, path }) {
    const pathname = path.split('?')[0];
    return this.adminRules.some(([m, regex]) => m === method && regex.test(pathname));
  }

  async forward(request) {
    const isAdmin = isValidAdminKey(request.clientHeaders['x-admin-key']);
    if (this.#requiresAdmin(request) && !isAdmin) return json(401, { message: 'Akses admin diperlukan' });
    const headers = { ...request.headers, 'x-admin-verified': String(isAdmin) };
    return this.inner.forward({ ...request, headers });
  }
}

module.exports = { RemoteServiceProxy, CachingProxy, AuthProxy, isValidAdminKey, json };
