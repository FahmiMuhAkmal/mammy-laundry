// Simulasi SDK pihak ketiga. Antarmukanya sengaja BERBEDA-BEDA dan tidak bisa kita ubah,
// sehingga perlu Adapter agar cocok dengan antarmuka PaymentMethod milik sistem.
const crypto = require('node:crypto');

const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const randomId = (prefix) => `${prefix}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

class QrisNationalGateway {
  async createDynamicQr({ merchantId, amountValue, currency, merchantRef }) {
    await delay(150);
    return {
      response_code: '00',
      transaction_id: randomId('QR'),
      qr_string: `00020101021226${merchantId}5204729953033605404${amountValue}5802ID5913MAMMY LAUNDRY62${merchantRef}`,
      currency,
      paid: true, // demo: dianggap langsung dibayar setelah dipindai
    };
  }
}

class NusaPayEwalletApi {
  async requestDebit(msisdn, amountInSen, callbackRef) {
    await delay(150);
    return { debitId: randomId('NP'), state: 'COMPLETED', msisdn, amountInSen, callbackRef };
  }
}

module.exports = { QrisNationalGateway, NusaPayEwalletApi, randomId };
