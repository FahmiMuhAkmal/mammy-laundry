// Menjalankan seluruh microservice + API Gateway sebagai proses terpisah.
// Service yang crash otomatis di-restart (atribut kualitas: availability / fault tolerance).
const { fork } = require('node:child_process');
const path = require('node:path');

const SERVICES = [
  'services/customer-service/index.js',
  'services/order-service/index.js',
  'services/payment-service/index.js',
  'services/notification-service/index.js',
  'gateway/index.js',
];
const MAX_RESTARTS = 5;
const children = new Map();
let shuttingDown = false;

function launch(script, restarts = 0) {
  const child = fork(path.join(__dirname, script), [], { stdio: 'inherit' });
  children.set(script, child);
  child.on('exit', (code) => {
    if (shuttingDown) return;
    if (restarts >= MAX_RESTARTS) {
      console.error(`✖ ${script} berhenti (kode ${code}) dan melewati batas restart.`);
      return;
    }
    const wait = 1000 * (restarts + 1);
    console.warn(`⚠ ${script} berhenti (kode ${code}). Restart dalam ${wait / 1000} detik...`);
    setTimeout(() => launch(script, restarts + 1), wait);
  });
}

function shutdown() {
  shuttingDown = true;
  for (const child of children.values()) child.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

console.log('🧺 Menjalankan Mammy Laundry (microservices)...');
SERVICES.forEach((s) => launch(s));
