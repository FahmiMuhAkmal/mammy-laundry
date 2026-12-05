// Composition root Order Service.
process.env.SERVICE_NAME = 'order-service';
const path = require('node:path');
const config = require('../../shared/config');
const JsonDatabase = require('../../shared/JsonDatabase');
const { startService, callService } = require('../../shared/http');
const { createDefaultCatalog, PriceCalculator } = require('./domain/pricing');
const EventBus = require('./events/EventBus');
const { registerSubscribers } = require('./events/subscribers');
const OrderRepository = require('./OrderRepository');
const OrderService = require('./OrderService');
const createOrderRoutes = require('./OrderController');

const db = JsonDatabase.connect(path.join(__dirname, 'data', 'orders.json'));
const catalog = createDefaultCatalog();
const eventBus = new EventBus();
registerSubscribers(eventBus, config.services.notification);

const customerClient = {
  findOrCreate: (customer) => callService(config.services.customer, '/customers', { method: 'POST', body: customer }),
};

const orderService = new OrderService({
  repository: new OrderRepository(db),
  catalog,
  calculator: new PriceCalculator(catalog),
  customerClient,
  eventBus,
});

startService('order-service', createOrderRoutes(orderService), config.ports.order);
