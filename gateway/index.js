// API Gateway: satu pintu masuk bagi client (browser) ke seluruh microservice.
// [Client-Server] Browser = client, Gateway & microservice = server.
// [Structural - Facade] Client cukup mengenal /api/*, tidak perlu tahu alamat tiap service.
process.env.SERVICE_NAME = 'api-gateway';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../shared/config');
const Logger = require('../shared/Logger');
const { readJsonBody, HttpError } = require('../shared/http');
const { RemoteServiceProxy, CachingProxy, AuthProxy, isValidAdminKey, json } = require('./proxies');

const logger = Logger.getInstance();
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const ADMIN_RULES = [
  ['GET', /^\/orders\/?$/],
  ['PATCH', /^\/orders\/[^/]+\/status$/],
  ['DELETE', /^\/orders\/[^/]+\/?$/],
  ['GET', /^\/stats\/?$/],
  ['GET', /^\/customers/],
  ['GET', /^\/payments\/?$/],
  ['POST', /^\/payments\/[^/]+\/confirm$/],
];

const BLOCKED_RULES = [
  ['PATCH', /^\/orders\/[^/]+\/payment$/],
  ['POST', /^\/notifications/],
];

const ROUTES = {
  services: 'order',
  orders: 'order',
  stats: 'order',
  customers: 'customer',
  payments: 'payment',
  notifications: 'notification',
};

const CACHEABLE = (p) => p === '/services' || p === '/payments/methods';

// Rantai proxy per service: Auth -> Cache -> Remote
const pipelines = Object.fromEntries(
  Object.entries(config.services).map(([name, url]) => [
    name,
    new AuthProxy(new CachingProxy(new RemoteServiceProxy(`${name}-service`, url), { cacheable: CACHEABLE }), ADMIN_RULES),
  ]),
);

// ---------- Rate limiter (atribut kualitas: security & availability) ----------
const RATE_LIMIT = 150;
const RATE_WINDOW_MS = 60_000;
const hits = new Map();
function isRateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function send(res, { status, headers, body }) {
  res.writeHead(status, headers);
  res.end(body);
}

async function healthCheck() {
  const checks = await Promise.all(
    Object.entries(config.services).map(async ([name, url]) => {
      const started = Date.now();
      try {
        const r = await fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) });
        return { service: `${name}-service`, status: r.ok ? 'UP' : 'DOWN', latencyMs: Date.now() - started };
      } catch {
        return { service: `${name}-service`, status: 'DOWN', latencyMs: null };
      }
    }),
  );
  const allUp = checks.every((c) => c.status === 'UP');
  return json(allUp ? 200 : 207, { gateway: 'UP', status: allUp ? 'SEMUA LAYANAN NORMAL' : 'SEBAGIAN LAYANAN TERGANGGU', services: checks });
}

function clientIp(req) {
  const forwarded = config.trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
  return forwarded || req.socket.remoteAddress;
}

async function handleApi(req, res, url) {
  const apiPath = url.pathname.replace(/^\/api/, '') || '/';
  if (isRateLimited(clientIp(req))) return send(res, json(429, { message: 'Terlalu banyak permintaan, coba lagi sebentar.' }));

  if (apiPath === '/health') return send(res, await healthCheck());

  if (apiPath === '/admin/login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    if (!isValidAdminKey(body.key)) {
      await new Promise((r) => setTimeout(r, 400)); // memperlambat tebakan brute-force
      return send(res, json(401, { message: 'Kunci admin salah' }));
    }
    return send(res, json(200, { message: 'Login admin berhasil' }));
  }

  if (BLOCKED_RULES.some(([m, r]) => m === req.method && r.test(apiPath))) {
    return send(res, json(403, { message: 'Endpoint internal tidak dapat diakses dari luar' }));
  }

  const serviceName = ROUTES[apiPath.split('/')[1]];
  if (!serviceName) return send(res, json(404, { message: 'Endpoint API tidak ditemukan' }));

  const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? JSON.stringify(await readJsonBody(req)) : undefined;
  const response = await pipelines[serviceName].forward({
    method: req.method,
    path: apiPath + url.search,
    // Header dibangun ulang: header internal dari client (x-internal-key, x-admin-verified) dibuang.
    headers: { 'content-type': 'application/json' },
    clientHeaders: req.headers,
    body,
  });
  return send(res, response);
}

// ---------- Static file server untuk frontend ----------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function serveStatic(req, res, pathname) {
  if (!['GET', 'HEAD'].includes(req.method)) return send(res, json(405, { message: 'Metode tidak diizinkan' }));
  const safePath = path.normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  let filePath = path.join(FRONTEND_DIR, safePath || 'index.html');
  if (!filePath.startsWith(FRONTEND_DIR)) return send(res, json(403, { message: 'Akses ditolak' }));
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
  if (!fs.existsSync(filePath)) filePath = path.join(FRONTEND_DIR, 'index.html');

  res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(filePath).pipe(res);
}

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data:",
      'frame-src https://www.google.com https://maps.google.com',
      "connect-src 'self'",
    ].join('; '),
  );
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  setSecurityHeaders(res);
  const started = Date.now();
  try {
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') await handleApi(req, res, url);
    else serveStatic(req, res, url.pathname);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) logger.error(err.stack);
    if (!res.headersSent) send(res, json(status, { message: status === 500 ? 'Terjadi kesalahan pada gateway' : err.message }));
  } finally {
    if (url.pathname.startsWith('/api/')) logger.info(`${req.method} ${url.pathname} -> ${res.statusCode} (${Date.now() - started}ms)`);
  }
});

server.listen(config.ports.gateway, () => {
  logger.info(`API Gateway & website: http://localhost:${config.ports.gateway}`);
});
