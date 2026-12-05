// Notification Service
// [Structural - Composite] CompositeChannel diperlakukan sama seperti satu channel tunggal.
process.env.SERVICE_NAME = 'notification-service';
const path = require('node:path');
const config = require('../../shared/config');
const JsonDatabase = require('../../shared/JsonDatabase');
const Logger = require('../../shared/Logger');
const { Router, reply, startService, requireInternal, HttpError } = require('../../shared/http');
const { normalizePhone } = require('../../shared/phone');

const db = JsonDatabase.connect(path.join(__dirname, 'data', 'notifications.json'));
const logger = Logger.getInstance();
const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

// ---------- Channel (Component) ----------
class NotificationChannel {
  async send() { throw new Error('send() harus diimplementasikan'); }
}

class WhatsAppChannel extends NotificationChannel {
  async send(msg) {
    logger.info(`[WhatsApp -> ${msg.phone}] ${msg.title}`);
    return 'whatsapp';
  }
}

class SmsChannel extends NotificationChannel {
  async send(msg) {
    logger.info(`[SMS -> ${msg.phone}] ${msg.title}`);
    return 'sms';
  }
}

class InAppChannel extends NotificationChannel {
  async send(msg) {
    db.insert('notifications', { ...msg, read: false });
    return 'in-app';
  }
}

// ---------- Composite ----------
class CompositeChannel extends NotificationChannel {
  #children = [];

  add(channel) {
    this.#children.push(channel);
    return this;
  }

  async send(msg) {
    const results = await Promise.allSettled(this.#children.map((c) => c.send(msg)));
    return results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  }
}

const channel = new CompositeChannel()
  .add(new WhatsAppChannel())
  .add(new SmsChannel())
  .add(new InAppChannel());

// ---------- Template pesan per event ----------
const TEMPLATES = {
  ORDER_CREATED: (o) => ({
    title: `Pesanan ${o.code} diterima`,
    body: `Halo ${o.customer.name}, pesanan ${o.summary || `${o.serviceName} ${o.quantity} ${o.unit}`} senilai ${rupiah(o.pricing.total)} sudah kami terima. Estimasi selesai ${new Date(o.estimatedDoneAt).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}.`,
  }),
  ORDER_STATUS_CHANGED: (o) => ({
    title: `Status ${o.code}: ${o.statusLabel}`,
    body: o.status === 'SIAP_DIAMBIL'
      ? `Cucian Anda sudah ${o.statusLabel.toLowerCase()}! ${o.paymentStatus === 'LUNAS' ? 'Pembayaran sudah lunas.' : `Jangan lupa pembayaran ${rupiah(o.pricing.total)}.`}`
      : `Cucian Anda kini berstatus "${o.statusLabel}".`,
  }),
  ORDER_PAID: (o) => ({
    title: `Pembayaran ${o.code} lunas`,
    body: `Terima kasih! Pembayaran ${rupiah(o.pricing.total)} via ${o.paymentMethod} telah kami terima.`,
  }),
  ORDER_CANCELLED: (o) => ({
    title: `Pesanan ${o.code} dibatalkan`,
    body: 'Pesanan Anda telah dibatalkan. Sampai jumpa di pesanan berikutnya!',
  }),
};

const router = new Router()
  .post('/notifications', async ({ body, headers }) => {
    requireInternal(headers);
    const template = TEMPLATES[body.event];
    if (!template || !body.order) throw new HttpError(422, 'Event notifikasi tidak dikenal');
    const message = {
      event: body.event,
      orderCode: body.order.code,
      phone: body.order.customer.phone,
      ...template(body.order),
      createdAt: new Date().toISOString(),
    };
    const deliveredVia = await channel.send(message);
    return reply(202, { delivered: deliveredVia });
  })
  .get('/notifications', ({ query }) => {
    const phone = normalizePhone(query.phone);
    if (!phone) throw new HttpError(422, 'Nomor HP tidak valid');
    const items = db.filter('notifications', (n) => n.phone === phone).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return reply(200, items.slice(0, 50));
  });

startService('notification-service', router, config.ports.notification);
