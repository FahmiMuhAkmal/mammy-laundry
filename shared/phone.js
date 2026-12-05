// Normalisasi nomor HP Indonesia agar konsisten di semua service (format 08xxxxxxxxxx).
const PHONE_REGEX = /^(?:\+?62|0)8\d{7,11}$/;

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[\s-]/g, '');
  if (!PHONE_REGEX.test(digits)) return null;
  return digits.replace(/^\+?62/, '0');
}

module.exports = { PHONE_REGEX, normalizePhone };
