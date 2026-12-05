// [Layered - Presentation/API Layer] Menerjemahkan HTTP request ke pemanggilan service.
const { Router, reply } = require('../../shared/http');

function createCustomerRoutes(customerService) {
  return new Router()
    .post('/customers', ({ body }) => reply(200, customerService.findOrCreate(body)))
    .get('/customers', ({ query }) => reply(200, query.phone ? customerService.getByPhone(query.phone) : customerService.list()))
    .get('/customers/:id', ({ params }) => reply(200, customerService.getById(params.id)));
}

module.exports = createCustomerRoutes;
