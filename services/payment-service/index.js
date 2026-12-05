// Composition root + API layer Payment Service.
process.env.SERVICE_NAME = 'payment-service';
const path = require('node:path');
const config = require('../../shared/config');
const JsonDatabase = require('../../shared/JsonDatabase');
const { Router, reply, startService, callService } = require('../../shared/http');
const { PaymentMethodFactory } = require('./adapters/paymentMethods');
const PaymentService = require('./PaymentService');

const orderClient = {
  get: (code) => callService(config.services.order, `/orders/${encodeURIComponent(code)}`),
  updatePayment: (code, body) => callService(config.services.order, `/orders/${encodeURIComponent(code)}/payment`, { method: 'PATCH', body }),
};

const paymentService = new PaymentService({
  db: JsonDatabase.connect(path.join(__dirname, 'data', 'payments.json')),
  orderClient,
  methodFactory: PaymentMethodFactory,
});

const router = new Router()
  .get('/payments/methods', () => reply(200, paymentService.methods()))
  .get('/payments', ({ query }) => reply(200, paymentService.list(query)))
  .post('/payments', async ({ body }) => reply(201, await paymentService.create(body)))
  .post('/payments/:id/confirm', async ({ params }) => reply(200, await paymentService.confirm(params.id)));

startService('payment-service', router, config.ports.payment);
