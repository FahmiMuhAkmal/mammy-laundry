// [Layered - Presentation/API Layer]
const { Router, reply, requireInternal, HttpError } = require('../../shared/http');

const PAYMENT_STATUSES = ['MENUNGGU', 'LUNAS'];

function createOrderRoutes(orderService) {
  return new Router()
    .get('/services', () => reply(200, orderService.getCatalog()))
    .get('/stats', () => reply(200, orderService.stats()))
    .post('/orders/quote', ({ body }) => reply(200, orderService.quote(body)))
    .post('/orders', async ({ body }) => reply(201, await orderService.create(body)))
    .get('/orders', ({ query }) => reply(200, orderService.list(query)))
    .get('/orders/by-phone/:phone', ({ params }) => reply(200, orderService.listByPhone(params.phone)))
    .get('/orders/:code', ({ params }) => reply(200, orderService.get(params.code)))
    .patch('/orders/:code/status', ({ params, body }) => reply(200, orderService.advance(params.code, body.note)))
    .post('/orders/:code/cancel', ({ params, body, headers }) =>
      reply(200, orderService.cancel(params.code, { phone: body.phone, isAdmin: headers['x-admin-verified'] === 'true' })))
    .post('/orders/:code/reorder', ({ params }) => reply(201, orderService.reorder(params.code)))
    .delete('/orders/:code', ({ params, headers }) =>
      reply(200, orderService.remove(params.code, { isAdmin: headers['x-admin-verified'] === 'true' })))
    .patch('/orders/:code/payment', ({ params, body, headers }) => {
      requireInternal(headers);
      if (!PAYMENT_STATUSES.includes(body.status)) throw new HttpError(422, 'Status pembayaran tidak valid');
      return reply(200, orderService.updatePayment(params.code, body));
    });
}

module.exports = createOrderRoutes;
