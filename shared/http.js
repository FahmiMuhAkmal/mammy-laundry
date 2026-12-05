// Framework HTTP mini (tanpa dependensi) untuk semua microservice.
// [Client-Server] Setiap service adalah server HTTP; service lain/gateway adalah client-nya.
const http = require('node:http');
const Logger = require('./Logger');
const config = require('./config');

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const reply = (status, body) => ({ status, body });

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJsonBody(req, limitBytes = 100_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new HttpError(413, 'Ukuran data terlalu besar'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new HttpError(400, 'Format JSON tidak valid'));
      }
    });
    req.on('error', reject);
  });
}

class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler) {
    const keys = [];
    const source = pattern.replace(/\/:(\w+)/g, (_, key) => {
      keys.push(key);
      return '/([^/]+)';
    });
    this.routes.push({ method, regex: new RegExp(`^${source}/?$`), keys, handler });
    return this;
  }

  get(pattern, handler) { return this.add('GET', pattern, handler); }
  post(pattern, handler) { return this.add('POST', pattern, handler); }
  patch(pattern, handler) { return this.add('PATCH', pattern, handler); }
  delete(pattern, handler) { return this.add('DELETE', pattern, handler); }

  match(method, pathname) {
    for (const route of this.routes) {
      if (route.method !== method) continue;
      const m = pathname.match(route.regex);
      if (m) {
        const params = {};
        route.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        return { handler: route.handler, params };
      }
    }
    return null;
  }
}

function createServiceServer(name, router) {
  const logger = Logger.getInstance();
  const startedAt = Date.now();
  router.get('/health', () => reply(200, { service: name, status: 'UP', uptimeSec: Math.round((Date.now() - startedAt) / 1000) }));

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const started = Date.now();
    try {
      const found = router.match(req.method, url.pathname);
      if (!found) throw new HttpError(404, 'Endpoint tidak ditemukan');
      const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await readJsonBody(req) : {};
      const result = await found.handler({
        params: found.params,
        query: Object.fromEntries(url.searchParams),
        body,
        headers: req.headers,
      });
      sendJson(res, result.status, result.body);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) logger.error(`${req.method} ${url.pathname} gagal: ${err.message}`);
      sendJson(res, status, {
        message: status >= 500 && !err.status ? 'Terjadi kesalahan pada server' : err.message,
        details: err.details,
      });
    } finally {
      if (url.pathname !== '/health') logger.info(`${req.method} ${url.pathname} -> ${res.statusCode} (${Date.now() - started}ms)`);
    }
  });
}

function startService(name, router, port) {
  const logger = Logger.getInstance();
  const server = createServiceServer(name, router);
  server.listen(port, config.host, () => logger.info(`${name} berjalan di http://${config.host}:${port}`));
  return server;
}

// Client untuk komunikasi antar-service (sinkron via HTTP/REST) dengan timeout.
async function callService(baseUrl, path, { method = 'GET', body, headers = {} } = {}) {
  let response;
  try {
    response = await fetch(baseUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-internal-key': config.internalKey, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
  } catch {
    throw new HttpError(503, `Layanan ${baseUrl} sedang tidak tersedia`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new HttpError(response.status, data.message || 'Permintaan antar-service gagal', data.details);
  return data;
}

function requireInternal(headers) {
  if (headers['x-internal-key'] !== config.internalKey) throw new HttpError(403, 'Endpoint internal');
}

module.exports = { HttpError, Router, reply, sendJson, readJsonBody, startService, callService, requireInternal };
