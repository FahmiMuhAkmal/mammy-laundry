// Observer konkret yang mendengarkan event pesanan.
const Logger = require('../../../shared/Logger');
const { callService } = require('../../../shared/http');

const ORDER_EVENTS = ['ORDER_CREATED', 'ORDER_STATUS_CHANGED', 'ORDER_PAID', 'ORDER_CANCELLED'];

function registerSubscribers(eventBus, notificationUrl) {
  // Subscriber 1: kirim notifikasi ke Notification Service (komunikasi antar-microservice).
  for (const event of ORDER_EVENTS) {
    eventBus.subscribe(event, (order) =>
      callService(notificationUrl, '/notifications', { method: 'POST', body: { event, order } }),
    );
  }

  // Subscriber 2: audit log semua event.
  eventBus.subscribe('*', (order, event) =>
    Logger.getInstance().event(`${event} ${order.code} -> ${order.statusLabel} (bayar: ${order.paymentStatus})`),
  );
}

module.exports = { registerSubscribers, ORDER_EVENTS };
