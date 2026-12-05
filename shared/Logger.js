// [Creational - Singleton] Satu instance logger dipakai bersama di seluruh proses.
const COLORS = { INFO: '\x1b[36m', WARN: '\x1b[33m', ERROR: '\x1b[31m', EVENT: '\x1b[35m' };
const RESET = '\x1b[0m';

class Logger {
  static #instance = null;
  static #allowCreate = false;

  static getInstance() {
    if (!Logger.#instance) {
      Logger.#allowCreate = true;
      Logger.#instance = new Logger();
      Logger.#allowCreate = false;
    }
    return Logger.#instance;
  }

  constructor() {
    if (!Logger.#allowCreate) throw new Error('Gunakan Logger.getInstance()');
    this.serviceName = process.env.SERVICE_NAME || 'app';
  }

  #write(level, message, meta) {
    const time = new Date().toISOString().slice(11, 19);
    const extra = meta ? ` ${JSON.stringify(meta)}` : '';
    const line = `${COLORS[level] || ''}[${time}] [${this.serviceName}] ${level}${RESET} ${message}${extra}`;
    (level === 'ERROR' ? console.error : console.log)(line);
  }

  info(message, meta) { this.#write('INFO', message, meta); }
  warn(message, meta) { this.#write('WARN', message, meta); }
  error(message, meta) { this.#write('ERROR', message, meta); }
  event(message, meta) { this.#write('EVENT', message, meta); }
}

module.exports = Logger;
