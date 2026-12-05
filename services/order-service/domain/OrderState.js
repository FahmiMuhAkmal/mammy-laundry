// [Behavioral - State] Perilaku "lanjut" & "batal" ditentukan oleh status pesanan saat ini.
const { HttpError } = require('../../../shared/http');

// Satu pesanan bisa berisi banyak layanan: cukup satu item yang perlu dicuci/disetrika
// agar seluruh pesanan melewati tahap tersebut.
const IRONED = ['CUCI_SETRIKA', 'SETRIKA'];
const codesOf = (order) => (order.items || []).map((i) => i.serviceCode);
const needsWashing = (order) => codesOf(order).some((c) => c !== 'SETRIKA');
const needsIroning = (order) => codesOf(order).some((c) => IRONED.includes(c));

class OrderState {
  constructor(order) {
    this.order = order;
  }

  get code() { throw new Error('abstract'); }
  get label() { throw new Error('abstract'); }

  next() {
    throw new HttpError(409, `Pesanan berstatus "${this.label}" tidak dapat diproses lagi`);
  }

  cancel() {
    throw new HttpError(409, `Pesanan berstatus "${this.label}" tidak dapat dibatalkan`);
  }
}

class DiterimaState extends OrderState {
  get code() { return 'DITERIMA'; }
  get label() { return 'Diterima'; }
  next() { return needsWashing(this.order) ? 'DICUCI' : 'DISETRIKA'; }
  cancel() { return 'DIBATALKAN'; }
}

class DicuciState extends OrderState {
  get code() { return 'DICUCI'; }
  get label() { return 'Sedang Dicuci'; }
  next() { return 'DIKERINGKAN'; }
}

class DikeringkanState extends OrderState {
  get code() { return 'DIKERINGKAN'; }
  get label() { return 'Sedang Dikeringkan'; }
  next() { return needsIroning(this.order) ? 'DISETRIKA' : 'DILIPAT'; }
}

class DilipatState extends OrderState {
  get code() { return 'DILIPAT'; }
  get label() { return 'Sedang Dilipat'; }
  next() { return 'SIAP_DIAMBIL'; }
}

class DisetrikaState extends OrderState {
  get code() { return 'DISETRIKA'; }
  get label() { return 'Sedang Disetrika'; }
  next() { return 'SIAP_DIAMBIL'; }
}

class SiapDiambilState extends OrderState {
  get code() { return 'SIAP_DIAMBIL'; }
  get label() { return this.order.addons?.includes('ANTAR_JEMPUT') ? 'Siap Diantar' : 'Siap Diambil'; }
  next() {
    if (this.order.paymentStatus !== 'LUNAS') throw new HttpError(409, 'Pesanan belum lunas, selesaikan pembayaran terlebih dahulu');
    return 'SELESAI';
  }
}

class SelesaiState extends OrderState {
  get code() { return 'SELESAI'; }
  get label() { return 'Selesai'; }
}

class DibatalkanState extends OrderState {
  get code() { return 'DIBATALKAN'; }
  get label() { return 'Dibatalkan'; }
}

const STATE_CLASSES = {
  DITERIMA: DiterimaState,
  DICUCI: DicuciState,
  DIKERINGKAN: DikeringkanState,
  DILIPAT: DilipatState,
  DISETRIKA: DisetrikaState,
  SIAP_DIAMBIL: SiapDiambilState,
  SELESAI: SelesaiState,
  DIBATALKAN: DibatalkanState,
};

function stateOf(order) {
  const StateClass = STATE_CLASSES[order.status];
  if (!StateClass) throw new Error(`Status tidak dikenal: ${order.status}`);
  return new StateClass(order);
}

// Urutan tahapan yang ditampilkan di timeline pelacakan.
function flowFor(order) {
  if (!needsWashing(order)) return ['DITERIMA', 'DISETRIKA', 'SIAP_DIAMBIL', 'SELESAI'];
  const finishing = needsIroning(order) ? 'DISETRIKA' : 'DILIPAT';
  return ['DITERIMA', 'DICUCI', 'DIKERINGKAN', finishing, 'SIAP_DIAMBIL', 'SELESAI'];
}

module.exports = { stateOf, flowFor, STATE_CLASSES };
