# 🧺 Mammy Laundry

Website laundry interaktif (Vanilla JS SPA) dengan backend **microservices Node.js** — proyek mata kuliah *Advanced Software / Arsitektur Perangkat Lunak* yang menerapkan **Materi 1–7**.

> Harga utama: **Cuci Lipat Rp8.000/kg**.

## Cara Menjalankan

Syarat: **Node.js ≥ 20** (tanpa `npm install`, tidak ada dependensi eksternal).

```bash
cd mammy-laundry
npm start          # menjalankan 4 microservice + API Gateway
npm test           # unit test domain (node:test)
```

Buka **http://localhost:3000**. Login admin di menu **Admin** dengan kunci **`mammy123`** (ubah lewat env `ADMIN_KEY`).

| Proses | Port | Tanggung jawab |
|---|---|---|
| API Gateway + frontend | 3000 | Pintu masuk tunggal, auth admin, cache, rate limit, file statis |
| customer-service | 3001 | Data pelanggan |
| order-service | 3002 | Katalog, harga, pesanan, status cucian |
| payment-service | 3003 | Pembayaran (Tunai, Transfer VA, QRIS, E-Wallet) |
| notification-service | 3004 | Notifikasi (WhatsApp, SMS, In-App — simulasi) |

Data disimpan sebagai file JSON di `services/<nama>/data/` (*database per service*). Hapus folder tersebut untuk reset.

## Deploy Online

Repo GitHub: https://github.com/FahmiMuhAkmal/mammy-laundry

**Render (gratis, permanen):** klik tombol di bawah, login dengan akun GitHub, isi `ADMIN_KEY` (kunci admin online), lalu *Apply*. Render membaca `render.yaml` dan otomatis redeploy setiap ada push ke `main`.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/FahmiMuhAkmal/mammy-laundry)

Catatan paket gratis Render: akun baru wajib verifikasi kartu (otorisasi sementara $1, tidak ditagih); server tidur setelah ±15 menit tanpa pengunjung (akses pertama butuh ±1 menit untuk bangun), dan data JSON kembali kosong setiap redeploy/restart. Alternatif manual: *New → Web Service → Public Git Repository*, build `npm install`, start `npm start`, paket Free, env `ADMIN_KEY`, `TRUST_PROXY=1`, `INTERNAL_KEY`.

**GitHub Codespaces (sementara, yang dipakai saat ini):** *Code → Codespaces → Create codespace on main*. Server otomatis berjalan setiap codespace menyala (`postStartCommand` di `.devcontainer/`). Jadikan link publik dengan `gh codespace ports visibility 3000:public -c <nama-codespace>` (atau tab **Ports** → *Port Visibility → Public*). Kunci admin online disimpan sebagai *Codespaces secret* `ADMIN_KEY`. Codespace berhenti setelah 4 jam tanpa aktivitas; nyalakan lagi dari https://github.com/codespaces.

## Fitur Website

- **Beranda** — hero animasi gelembung, kalkulator harga cepat, kartu layanan, add-on, keunggulan (**berpengalaman 10+ tahun**), **peta lokasi Google Maps** di bagian bawah, footer.
- **Pesan** — wizard 4 langkah; **satu pesanan bisa berisi banyak layanan** (mis. Cuci Lipat 4,3 kg + Seprei + Bed Cover Besar = Rp87.400, seperti struk asli) dengan jumlah per item, ringkasan harga *live* bergaya struk, validasi per langkah, dan modal pembayaran.
- **Lacak** — progress bar, timeline status, rincian biaya, auto-refresh tiap 5 detik, bayar/batal/pesan ulang.
- **Riwayat** — daftar pesanan dan notifikasi berdasarkan nomor HP.
- **Admin** — statistik, health check service, filter/cari pesanan, majukan status, konfirmasi transfer, batalkan pesanan, **ikon 🗑️ hapus riwayat** (khusus pesanan Selesai/Dibatalkan).

## Arsitektur

```mermaid
flowchart LR
  B["Browser (SPA Vanilla JS)"] -->|HTTP /api/*| G["API Gateway :3000<br/>AuthProxy → CachingProxy → RemoteServiceProxy"]
  G --> C["customer-service :3001"]
  G --> O["order-service :3002"]
  G --> P["payment-service :3003"]
  G --> N["notification-service :3004"]
  O -->|REST findOrCreate| C
  O -->|Event ORDER_* via Observer| N
  P -->|REST get / update payment| O
  C --- DC[(customers.json)]
  O --- DO[(orders.json)]
  P --- DP[(payments.json)]
  N --- DN[(notifications.json)]
```

Setiap service memakai lapisan yang sama (**Layered Architecture**):

```
Controller (Presentation/API)  →  Service (Business Logic)  →  Domain  →  Repository (Data Access)  →  JsonDatabase
```

## Pemetaan Materi 1–7 ke Kode

### Materi 1 — Prinsip SOLID

| Prinsip | Penerapan | File |
|---|---|---|
| **S**ingle Responsibility | Controller hanya routing, Service hanya aturan bisnis, Repository hanya akses data | `services/order-service/OrderController.js`, `OrderService.js`, `OrderRepository.js` |
| **O**pen/Closed | Layanan, add-on, dan metode bayar baru ditambah dengan kelas baru tanpa mengubah kalkulator | `domain/pricing.js`, `payment-service/adapters/paymentMethods.js` |
| **L**iskov Substitution | Semua `PricingStrategy`, `OrderState`, `PaymentMethod`, `NotificationChannel` bisa saling menggantikan | `pricing.js`, `OrderState.js`, `paymentMethods.js`, `notification-service/index.js` |
| **I**nterface Segregation | Setiap validator hanya mengimplementasikan `check()`; client gateway hanya memakai `forward()` | `domain/validators.js`, `gateway/proxies.js` |
| **D**ependency Inversion | Dependensi diinjeksi lewat constructor (`repository`, `calculator`, `customerClient`, `eventBus`) | `OrderService.js`, `order-service/index.js` |

### Materi 2 — Creational Pattern

| Pattern | Kelas | File |
|---|---|---|
| Singleton | `Logger.getInstance()`, `JsonDatabase` (satu instance per file data) | `shared/Logger.js`, `shared/JsonDatabase.js` |
| Factory Method | `PaymentMethodFactory.create('QRIS')` | `payment-service/adapters/paymentMethods.js` |
| Builder | `new OrderBuilder().withCustomer().addItem().addItem()...build()` | `order-service/domain/OrderBuilder.js` |
| Prototype | `order.clone()` untuk fitur **Pesan Ulang** | `order-service/domain/Order.js` |

### Materi 3 — Structural Pattern

| Pattern | Kelas | File |
|---|---|---|
| Adapter | `QrisPaymentAdapter`, `EwalletPaymentAdapter` membungkus API pihak ketiga (`QrisNationalGateway`, `NusaPayEwalletApi`) | `payment-service/adapters/*.js` |
| Decorator | `ExpressDecorator` (+50%) dan `AntarJemputDecorator` (gratis) membungkus `BaseServicePrice` | `order-service/domain/pricing.js` |
| Proxy | `AuthProxy` → `CachingProxy` → `RemoteServiceProxy` | `gateway/proxies.js` |
| Facade | API Gateway (`/api/*`) di server dan `ApiClient` di frontend | `gateway/index.js`, `frontend/js/api.js` |
| Composite | `CompositeChannel` berisi WhatsApp + SMS + In-App; `CompositeServicePrice` menggabungkan harga banyak item dalam satu pesanan | `notification-service/index.js`, `order-service/domain/pricing.js` |

### Materi 4 — Behavioral Pattern

| Pattern | Kelas | File |
|---|---|---|
| Strategy | `PerKilogramPricing`, `PerPiecePricing`; `PercentageDiscount` / `NoDiscount` | `order-service/domain/pricing.js` |
| State | `DiterimaState` → `DicuciState` → … → `SelesaiState` / `DibatalkanState` | `order-service/domain/OrderState.js` |
| Observer | `EventBus` + subscriber notifikasi & audit log; `Store` di frontend | `order-service/events/*.js`, `frontend/js/store.js` |
| Chain of Responsibility | `CustomerValidator → ItemsValidator → AddonValidator → PromoValidator` | `order-service/domain/validators.js` |

### Materi 5 — Atribut Kualitas / Kebutuhan Non-Fungsional

| Atribut | Penerapan |
|---|---|
| Performance | `CachingProxy` meng-cache katalog & metode bayar; debounce kuotasi harga di frontend |
| Availability / Fault tolerance | `start.js` me-restart service yang crash; timeout antar-service; kegagalan notifikasi tidak menggagalkan pesanan (`EventBus` memakai `Promise.allSettled`); health check `/api/health` |
| Security | Kunci admin, header internal dibuang di gateway, endpoint internal diblokir, rate limit 150 req/menit, CSP & security headers, escape HTML (anti-XSS), verifikasi nomor HP saat pembatalan |
| Modifiability | Pattern di atas + konfigurasi terpusat (`shared/config.js`) |
| Usability | Wizard bertahap, validasi langsung, toast, desain responsif, mendukung `prefers-reduced-motion` |
| Testability | Domain murni bebas I/O, diuji di `test/domain.test.js` |
| Consistency | Kompensasi: pembayaran ditandai `GAGAL` jika sinkronisasi ke order-service gagal (`PaymentService.#syncOrder`) |

### Materi 6 — Layered & Client-Server

- **Client-Server**: browser (client) ↔ gateway & service (server) lewat HTTP/JSON.
- **Layered**: `Controller → Service → Domain → Repository → JsonDatabase` di tiap service. Frontend juga berlapis: `components (UI) → store (state) → api (akses data)`.

### Materi 7 — SOA / Microservices

- 4 service mandiri, masing-masing berjalan di proses dan port sendiri dengan **database sendiri**.
- **API Gateway** sebagai pintu masuk tunggal.
- Komunikasi sinkron REST (`callService`) dengan kunci internal dan timeout, ditambah komunikasi berbasis event (Observer → notification-service).
- Penanganan kegagalan terdistribusi: kompensasi pembayaran dan degradasi anggun (*graceful degradation*) untuk notifikasi.

## Endpoint API (melalui Gateway `/api`)

| Method | Path | Akses |
|---|---|---|
| GET | `/services` | publik (cache) |
| POST | `/orders/quote` | publik |
| POST | `/orders` | publik |
| GET | `/orders/:code` | publik |
| GET | `/orders/by-phone/:phone` | publik |
| POST | `/orders/:code/cancel` | publik (wajib no. HP pemilik) / admin |
| POST | `/orders/:code/reorder` | publik |
| GET | `/payments/methods` | publik (cache) |
| POST | `/payments` | publik |
| GET | `/notifications?phone=` | publik |
| GET | `/health` | publik |
| POST | `/admin/login` | publik |
| GET | `/orders`, `/stats`, `/customers`, `/payments` | admin (`x-admin-key`) |
| PATCH | `/orders/:code/status` | admin |
| POST | `/payments/:id/confirm` | admin |

## Daftar Harga

| Layanan | Harga | Estimasi |
|---|---|---|
| **Cuci Lipat** | **Rp8.000/kg** | 2 hari |
| Cuci Setrika | Rp10.000/kg | 3 hari |
| Setrika Saja | Rp6.000/kg | 1 hari |
| Bed Cover Besar | Rp35.000/pcs | 3 hari |
| Seprei | Rp18.000/pcs | 2 hari |

Semua layanan cuci **sudah termasuk parfum premium**. Add-on: Express 1 Hari (+50% harga layanan), Antar-Jemput (**gratis** khusus area Kompleks Perumahan Anging Mammiri). Promo: `MAMMYHEMAT` (5%), `PELANGGANBARU` (15%, pesanan pertama), diskon loyal 10% setelah 3 pesanan. Hanya **satu diskon terbaik** yang dipakai.

## Asumsi

- Harga selain Cuci Lipat, add-on, promo, dan jam operasional (08.00–21.00 WITA) adalah contoh dan bisa diubah di `services/order-service/domain/pricing.js` serta `frontend/index.html`.
- Alamat di kartu peta merupakan perkiraan dari titik Google Maps yang diberikan (Anging Mammiri Residence, Karunrung, Rappocini, Makassar).
- QRIS, E-Wallet, WhatsApp, dan SMS hanya **simulasi**; tidak ada transaksi atau pesan sungguhan.
