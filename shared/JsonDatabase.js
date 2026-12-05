// [Creational - Singleton (per file)] Satu koneksi database untuk setiap file data.
// [Microservices] Setiap service memiliki file database sendiri (database-per-service).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

class JsonDatabase {
  static #instances = new Map();
  static #token = Symbol('JsonDatabase');

  static connect(filePath) {
    const key = path.resolve(filePath);
    if (!JsonDatabase.#instances.has(key)) {
      JsonDatabase.#instances.set(key, new JsonDatabase(key, JsonDatabase.#token));
    }
    return JsonDatabase.#instances.get(key);
  }

  constructor(filePath, token) {
    if (token !== JsonDatabase.#token) throw new Error('Gunakan JsonDatabase.connect()');
    this.filePath = filePath;
    this.data = this.#load();
  }

  #load() {
    try {
      return JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
    } catch {
      return {};
    }
  }

  #persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  #collection(name) {
    if (!this.data[name]) this.data[name] = [];
    return this.data[name];
  }

  all(name) {
    return [...this.#collection(name)];
  }

  find(name, predicate) {
    return this.#collection(name).find(predicate) || null;
  }

  filter(name, predicate) {
    return this.#collection(name).filter(predicate);
  }

  insert(name, doc) {
    const record = { id: doc.id || crypto.randomUUID(), ...doc };
    this.#collection(name).push(record);
    this.#persist();
    return record;
  }

  update(name, predicate, patch) {
    const record = this.#collection(name).find(predicate);
    if (!record) return null;
    Object.assign(record, patch);
    this.#persist();
    return record;
  }

  remove(name, predicate) {
    const items = this.#collection(name);
    const index = items.findIndex(predicate);
    if (index === -1) return false;
    items.splice(index, 1);
    this.#persist();
    return true;
  }
}

module.exports = JsonDatabase;
