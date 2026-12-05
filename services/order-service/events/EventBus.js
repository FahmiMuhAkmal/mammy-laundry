// [Behavioral - Observer] Publisher-subscriber di dalam Order Service.
// Kegagalan subscriber (mis. notification-service mati) tidak menggagalkan transaksi utama.
const Logger = require('../../../shared/Logger');

class EventBus {
  #subscribers = new Map();

  subscribe(eventName, handler) {
    if (!this.#subscribers.has(eventName)) this.#subscribers.set(eventName, new Set());
    this.#subscribers.get(eventName).add(handler);
    return () => this.#subscribers.get(eventName).delete(handler);
  }

  publish(eventName, payload) {
    const handlers = [...(this.#subscribers.get(eventName) || []), ...(this.#subscribers.get('*') || [])];
    return Promise.allSettled(
      handlers.map((handler) =>
        Promise.resolve()
          .then(() => handler(payload, eventName))
          .catch((err) => Logger.getInstance().warn(`Subscriber gagal untuk ${eventName}: ${err.message}`)),
      ),
    );
  }
}

module.exports = EventBus;
