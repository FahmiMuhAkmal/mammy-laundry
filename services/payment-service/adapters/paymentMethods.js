// [SOLID - LSP & ISP] Semua metode pembayaran memiliki antarmuka kecil yang sama: pay().
// [Structural - Adapter] QrisPaymentAdapter & EwalletPaymentAdapter membungkus SDK eksternal.
// [Creational - Factory Method] PaymentMethodFactory membuat objek pembayaran sesuai pilihan.
const { HttpError } = require('../../../shared/http');
const { QrisNationalGateway, NusaPayEwalletApi, randomId } = require('./externalProviders');

class PaymentMethod {
  get code() { throw new Error('abstract'); }
  get displayName() { throw new Error('abstract'); }
  get description() { return ''; }

  /** @returns {Promise<{status:'LUNAS'|'MENUNGGU', reference:string, instructions:string, qrString?:string}>} */
  async pay() {
    throw new Error('pay() harus diimplementasikan');
  }
}

class CashPayment extends PaymentMethod {
  get code() { return 'TUNAI'; }
  get displayName() { return 'Tunai di Kasir'; }
  get description() { return 'Bayar langsung saat mengambil / menyerahkan cucian.'; }
  async pay({ amount }) {
    return {
      status: 'MENUNGGU',
      reference: randomId('CASH'),
      instructions: `Silakan bayar Rp${amount.toLocaleString('id-ID')} di kasir Mammy Laundry. Kasir akan mengonfirmasi pembayaran Anda.`,
    };
  }
}

class BankTransferPayment extends PaymentMethod {
  get code() { return 'TRANSFER'; }
  get displayName() { return 'Transfer Bank (Virtual Account)'; }
  get description() { return 'Transfer ke nomor virtual account, dikonfirmasi admin.'; }
  async pay({ amount, phone }) {
    const va = `8808${phone.replace(/\D/g, '').slice(-10).padStart(10, '0')}`;
    return {
      status: 'MENUNGGU',
      reference: va,
      instructions: `Transfer tepat Rp${amount.toLocaleString('id-ID')} ke Virtual Account ${va} (Bank Mammy). Pembayaran dikonfirmasi admin.`,
    };
  }
}

class QrisPaymentAdapter extends PaymentMethod {
  constructor(gateway = new QrisNationalGateway()) {
    super();
    this.gateway = gateway;
  }

  get code() { return 'QRIS'; }
  get displayName() { return 'QRIS'; }
  get description() { return 'Pindai QR dari aplikasi bank / e-wallet apa pun.'; }

  async pay({ amount, orderCode }) {
    const res = await this.gateway.createDynamicQr({ merchantId: 'MAMMY001', amountValue: amount, currency: 'IDR', merchantRef: orderCode });
    if (res.response_code !== '00') throw new HttpError(502, 'Gagal membuat QRIS');
    return {
      status: res.paid ? 'LUNAS' : 'MENUNGGU',
      reference: res.transaction_id,
      qrString: res.qr_string,
      instructions: 'Pembayaran QRIS berhasil diterima. Terima kasih!',
    };
  }
}

class EwalletPaymentAdapter extends PaymentMethod {
  constructor(api = new NusaPayEwalletApi()) {
    super();
    this.api = api;
  }

  get code() { return 'EWALLET'; }
  get displayName() { return 'E-Wallet (NusaPay)'; }
  get description() { return 'Saldo e-wallet terpotong otomatis dari nomor HP Anda.'; }

  async pay({ amount, phone, orderCode }) {
    const res = await this.api.requestDebit(phone, amount * 100, orderCode);
    return {
      status: res.state === 'COMPLETED' ? 'LUNAS' : 'MENUNGGU',
      reference: res.debitId,
      instructions: `Saldo NusaPay ${phone} terpotong Rp${amount.toLocaleString('id-ID')}.`,
    };
  }
}

class PaymentMethodFactory {
  static #registry = new Map([
    ['TUNAI', () => new CashPayment()],
    ['TRANSFER', () => new BankTransferPayment()],
    ['QRIS', () => new QrisPaymentAdapter()],
    ['EWALLET', () => new EwalletPaymentAdapter()],
  ]);

  static create(code) {
    const creator = PaymentMethodFactory.#registry.get(code);
    if (!creator) throw new HttpError(422, `Metode pembayaran "${code}" tidak tersedia`);
    return creator();
  }

  static list() {
    return [...PaymentMethodFactory.#registry.values()].map((create) => {
      const m = create();
      return { code: m.code, name: m.displayName, description: m.description };
    });
  }
}

module.exports = { PaymentMethod, PaymentMethodFactory, QrisPaymentAdapter, EwalletPaymentAdapter };
