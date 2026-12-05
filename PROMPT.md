# Prompt Pembuatan Sistem — Mammy Laundry

Salin prompt di bawah ini ke AI coding assistant (Copilot, ChatGPT, Claude, dll.) untuk membangun ulang sistem dari nol.

---

```text
Kamu adalah software architect & full-stack developer senior. Buatkan sistem "Mammy Laundry",
website laundry kiloan yang interaktif, sebagai proyek mata kuliah Advanced Software /
Arsitektur Perangkat Lunak. Sistem WAJIB menerapkan Materi 1–7 berikut dan setiap penerapan
diberi komentar penanda di kode (mis. // [Behavioral - State]).

=== KONTEKS BISNIS ===
- Nama usaha: Mammy Laundry (Makassar). Jam buka setiap hari 08.00–21.00 WITA.
- Lokasi Google Maps: https://maps.app.goo.gl/UudZdD4FZ1FGFaN86 (koordinat -5.1804627, 119.454356).
- Layanan & harga:
  * Cuci Lipat  Rp8.000/kg  (estimasi 2 hari)  ← layanan utama
  * Cuci Setrika Rp10.000/kg (3 hari)
  * Setrika Saja Rp6.000/kg  (1 hari)
  * Bed Cover Besar Rp35.000/pcs (3 hari)
  * Seprei Rp18.000/pcs (2 hari)
- Semua layanan cuci sudah termasuk parfum premium (bukan add-on).
- Add-on: Express 1 Hari (+50% harga layanan, estimasi jadi 1 hari) dan Antar-Jemput (GRATIS,
  khusus area Kompleks Perumahan Anging Mammiri; alamat wajib diisi).
- Diskon (hanya 1 diskon terbaik yang berlaku): MAMMYHEMAT 5%, PELANGGANBARU 15% (khusus pesanan
  pertama), pelanggan loyal 10% bila sudah ≥3 pesanan.
- Satu pesanan boleh berisi BANYAK layanan sekaligus seperti struk asli (maks. 10 item, tidak boleh
  duplikat), contoh: Cuci Lipat 4,3 kg (Rp34.400) + Seprei 1 pcs (Rp18.000) + Bed Cover Besar 1 pcs
  (Rp35.000) → "Item: 6,3", Total Rp87.400. Estimasi pesanan = estimasi item terlama.
- Aturan jumlah per item: kg > 0 s.d. 50 (1 desimal); pcs bilangan bulat 1–20.
- Alur status: Diterima → Dicuci → Dikeringkan → Dilipat (Cuci Lipat/Bed Cover/Seprei) atau Disetrika
  (Cuci Setrika) → Siap Diambil (Siap Diantar bila Antar-Jemput) → Selesai. Setrika Saja:
  Diterima → Disetrika → Siap Diambil → Selesai. Pesanan bisa Dibatalkan hanya saat berstatus
  Diterima, dan hanya bisa Selesai bila sudah Lunas.
- Metode bayar: Tunai, Transfer Bank (Virtual Account, dikonfirmasi admin), QRIS, E-Wallet.

=== TEKNOLOGI ===
- Backend: Node.js ≥ 20 TANPA dependensi npm (pakai node:http, fetch, node:test).
- Frontend: HTML + CSS + JavaScript murni (ES Modules), SPA dengan hash router.
- Penyimpanan: file JSON per service (database-per-service).
- `npm start` menjalankan semua service; `npm test` menjalankan unit test.

=== MATERI 7: ARSITEKTUR MICROSERVICES / SOA ===
Pisahkan menjadi service mandiri (proses & port sendiri):
1. API Gateway :3000 — satu pintu /api/*, menyajikan frontend, auth admin, cache, rate limit,
   health check gabungan (/api/health).
2. customer-service :3001 — data pelanggan (findOrCreate berdasarkan no. HP).
3. order-service :3002 — katalog, hitung harga, buat/lacak/batal/pesan-ulang pesanan, status cucian,
   statistik admin.
4. payment-service :3003 — buat & konfirmasi pembayaran, lalu sinkron ke order-service.
5. notification-service :3004 — simpan & "kirim" notifikasi (WhatsApp, SMS, In-App — simulasi).
Komunikasi antar-service: REST dengan header kunci internal + timeout, dan event (ORDER_CREATED,
ORDER_STATUS_CHANGED, ORDER_PAID, ORDER_CANCELLED) dari order-service ke notification-service.
Terapkan kompensasi: bila sinkron pembayaran ke order-service gagal, tandai pembayaran GAGAL.
Sediakan launcher start.js yang me-restart service yang crash.

=== MATERI 6: LAYERED & CLIENT-SERVER ===
- Client-Server: browser ↔ gateway ↔ service via HTTP/JSON.
- Setiap service berlapis: Controller (routing/API) → Service (logika bisnis) → Domain →
  Repository (akses data) → JsonDatabase. Frontend: components (UI) → store (state) → api (data).

=== MATERI 1: SOLID ===
- SRP: pisahkan Controller, Service, Repository.
- OCP: layanan/add-on/metode bayar baru cukup menambah kelas.
- LSP: semua strategy/state/payment method/channel saling dapat menggantikan.
- ISP: antarmuka kecil (validator hanya check(), proxy hanya forward()).
- DIP: dependensi diinjeksi lewat constructor.

=== MATERI 2: CREATIONAL PATTERN ===
- Singleton: Logger.getInstance(), JsonDatabase.connect(file) (satu instance per file).
- Factory: PaymentMethodFactory.create(kodeMetode).
- Builder: OrderBuilder (withCustomer, addItem (boleh berkali-kali), withAddons, withPromo, withNotes,
  withPricing, build).
- Prototype: order.clone() untuk fitur "Pesan Ulang".

=== MATERI 3: STRUCTURAL PATTERN ===
- Adapter: QrisPaymentAdapter & EwalletPaymentAdapter membungkus API pihak ketiga (simulasi)
  yang antarmukanya berbeda.
- Decorator: add-on membungkus BaseServicePrice (ExpressDecorator +50%, AntarJemputDecorator Rp0
  yang tetap menambah baris rincian "gratis").
- Proxy: di gateway, rantai AuthProxy → CachingProxy → RemoteServiceProxy.
- Facade: API Gateway di server dan kelas ApiClient di frontend.
- Composite: CompositeChannel berisi WhatsAppChannel, SmsChannel, InAppChannel; dan
  CompositeServicePrice yang menggabungkan harga banyak item (total = jumlah, estimasi = terlama)
  sebelum dibungkus Decorator add-on.

=== MATERI 4: BEHAVIORAL PATTERN ===
- Strategy: PerKilogramPricing / PerPiecePricing; PercentageDiscount / NoDiscount.
- State: satu kelas per status pesanan (next(), cancel()).
- Observer: EventBus (publish/subscribe) di order-service; Store reaktif di frontend.
- Chain of Responsibility: CustomerValidator → ItemsValidator (daftar item, duplikat, layanan &
  jumlah per item) → AddonValidator → PromoValidator.

=== MATERI 5: ATRIBUT KUALITAS (NFR) ===
- Performance: cache katalog & metode bayar, debounce kuotasi harga.
- Availability: auto-restart service, timeout, health check, kegagalan notifikasi tidak
  menggagalkan pesanan (Promise.allSettled).
- Security: kunci admin (env ADMIN_KEY, default mammy123), buang header internal dari client,
  blokir endpoint internal, rate limit, Content-Security-Policy, escape HTML anti-XSS,
  pembatalan wajib no. HP pemilik.
- Usability: wizard bertahap, validasi langsung, toast, responsif sampai 320px, prefers-reduced-motion.
- Testability: domain murni, unit test dengan node:test.

=== HALAMAN WEBSITE (interaktif dengan JS) ===
1. Beranda: hero dengan animasi gelembung, kalkulator harga cepat (slider kg), kartu layanan dari API,
   add-on, cara kerja, section keunggulan "Berpengalaman lebih dari 10 tahun" (kartu 10+ Tahun
   Pengalaman, Parfum Premium di Semua Layanan, Gratis Antar-Jemput), lalu di PALING BAWAH section peta Google
   Maps (iframe grayscale + label "TEMUKAN KAMI" + kartu alamat, jam buka, tombol "Buka di Google
   Maps"), dan footer (layanan, jam operasional, lokasi).
2. Pesan: wizard 4 langkah (pilih banyak layanan (checkbox) → jumlah per item + add-on & promo →
   data pelanggan → konfirmasi), ringkasan harga live bergaya struk (item bernomor, "qty × harga",
   baris "Item", Total) dari server, lalu modal sukses berisi kode pesanan dan pilihan bayar.
3. Lacak: cari kode pesanan → progress bar, timeline status, rincian biaya & riwayat, auto-refresh
   5 detik, tombol bayar/batalkan/pesan ulang/salin kode.
4. Riwayat: daftar pesanan & notifikasi berdasarkan nomor HP (disimpan di localStorage).
5. Admin: login kunci admin, kartu statistik, status kesehatan service, filter & cari pesanan,
   tombol majukan status, konfirmasi transfer, batalkan, ikon sampah untuk menghapus pesanan
   Selesai/Dibatalkan dari riwayat (DELETE /api/orders/:kode, khusus admin, dengan konfirmasi);
   auto-refresh.

=== OUTPUT YANG DIHARAPKAN ===
- Struktur folder: shared/, services/<4 service>/, gateway/, frontend/, test/, start.js, package.json.
- Kode lengkap tiap file, siap dijalankan.
- README.md berbahasa Indonesia: cara menjalankan, diagram arsitektur (mermaid), tabel pemetaan
  Materi 1–7 → file/kelas, daftar endpoint, daftar harga, asumsi.
- Unit test untuk pricing, decorator, diskon, chain validator, state, prototype, builder,
  factory+adapter, dan singleton.
```
