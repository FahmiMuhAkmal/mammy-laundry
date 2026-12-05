// Konfigurasi terpusat: setiap service membaca port & alamat service lain dari sini.
const env = process.env;

const ports = {
  // PORT diisi otomatis oleh platform hosting (Render, Codespaces, dll.)
  gateway: Number(env.PORT || env.GATEWAY_PORT || 3000),
  customer: Number(env.CUSTOMER_PORT || 3001),
  order: Number(env.ORDER_PORT || 3002),
  payment: Number(env.PAYMENT_PORT || 3003),
  notification: Number(env.NOTIFICATION_PORT || 3004),
};

const host = '127.0.0.1';
const url = (port) => `http://${host}:${port}`;

module.exports = {
  host,
  ports,
  services: {
    customer: url(ports.customer),
    order: url(ports.order),
    payment: url(ports.payment),
    notification: url(ports.notification),
  },
  adminKey: env.ADMIN_KEY || 'mammy123',
  internalKey: env.INTERNAL_KEY || 'mammy-internal-secret',
  requestTimeoutMs: Number(env.REQUEST_TIMEOUT_MS || 4000),
  // Aktifkan saat berjalan di belakang reverse proxy agar IP asli pengunjung terbaca.
  trustProxy: env.TRUST_PROXY === '1',
};
