// Composition root Customer Service: merakit layer-layer (Dependency Injection).
process.env.SERVICE_NAME = 'customer-service';
const path = require('node:path');
const config = require('../../shared/config');
const JsonDatabase = require('../../shared/JsonDatabase');
const { startService } = require('../../shared/http');
const CustomerRepository = require('./CustomerRepository');
const { CustomerService } = require('./CustomerService');
const createCustomerRoutes = require('./CustomerController');

const db = JsonDatabase.connect(path.join(__dirname, 'data', 'customers.json'));
const service = new CustomerService(new CustomerRepository(db));

startService('customer-service', createCustomerRoutes(service), config.ports.customer);
