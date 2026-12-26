# Dashboard Tempahan — Institut Teknologi Unggas (ITU)

Dashboard admin untuk menguruskan tempahan produk unggas bagi Unit Penetasan, ITU.

**URL**: https://stpuitu.github.io/admin/

---

## Overview

Sistem ini terdiri dari dua bahagian:

1. **GitHub Pages** (`stpuitu.github.io/admin/`) — UI penuh + PWA shell yang boleh dipasang di skrin utama
2. **Google Apps Script** — pure JSON API backend yang membaca/menulis data dari Google Sheets

Pengguna admin membuka GitHub Pages, login, dan dashboard berkomunikasi dengan GAS backend melalui POST (`text/plain` JSON) untuk ambil/kemaskini data.

> **Arkitektur ini mengikuti model yang sama dengan `stpuitu/tempah`** — UI sepenuhnya di GitHub Pages, GAS hanya jadi API.

---

## Arkitektur

```
GitHub Pages (stpuitu.github.io/admin/)
├── index.html    ← UI penuh dashboard + PWA shell (i kecil)
├── sw.js         ← Service Worker
├── manifest.json ← PWA manifest
├── icon-192.png
└── icon-512.png

GAS Project (tempahanitu@gmail.com)
└── Code.gs       ← Pure JSON API: doGet(e) + doPost(e) routing
```

Apabila `index.html` perlu data, ia menghantar **POST** `text/plain` (JSON) ke GAS Web App. Token sesi admin dihantar dalam badan permintaan, **bukan dalam URL**. API GET/JSONP sudah dimatikan (GAS v35, 8 Dis 2026).
Token sesi (CacheService, 6 jam) disahkan di `doPost` untuk semua action kecuali `checkLogin` dan `googleLogin`.

---

## Fail Utama

### `index.html` (i kecil) — GitHub Pages
UI penuh dashboard. Mengandungi:
- Keseluruhan UI (sidebar, hamburger menu, semua page)
- `GAS_URL` — URL GAS `/exec` deployment
- `gasCall()` — helper fetch POST untuk semua panggilan API
- `gasGet()` / `gasPost()` — wrapper (kedua-duanya guna `gasCall()` POST)
- Pendaftaran `sw.js` untuk keupayaan PWA
- Dashboard **"⚠ Perlu Tindakan"** — widget frontend-only yang mengira tindakan dari `allData`
- Senarai Tempahan mobile card view — paparan kad untuk skrin kecil, table kekal untuk desktop
- Contact Assist dalam modal tempahan: WhatsApp, Email, dan Copy Mesej berdasarkan status semasa yang dipilih

### `Index.html` (I besar) — GAS Project
Salinan UI GAS lama untuk rujukan. Dashboard aktif berada di GitHub Pages.

### `Code.gs` — GAS Project
Backend pure API. `doGet(e)` melakukan routing:
- Ada `?action` → ditolak (API GET/JSONP dimatikan); API hanya melalui `doPost`
- Tiada `?action` → pautan ke dashboard di GitHub Pages

Fungsi API yang disokong: `getAllData`, `getAllFeedback`, `googleLogin`, `exportCsv`, `updateStatus`, `updateStatusBatch`.

**GAS deployment mesti di-set:**
- Execute as: **Me (tempahanitu@gmail.com)**
- Who has access: **Anyone** ← bukan "Anyone with Google account"

### `sw.js` — GitHub Pages
Service worker `stpu-admin-cache-v10` menyimpan shell statik dalam skop `/admin/`. Navigasi mencuba rangkaian dahulu, kemudian shell cache jika offline. Panggilan GAS melalui rangkaian.

### `manifest.json` — GitHub Pages
PWA manifest. `name: "STPU Admin — Dashboard Tempahan ITU"`, scope `./`, orientation `"any"`.

---

## Rule: `index.html` (i kecil) vs `Index.html` (I besar)

| | `index.html` | `Index.html` |
|--|--------------|--------------|
| **Huruf** | i kecil | I besar |
| **Lokasi** | GitHub Pages repo | GAS project |
| **Fungsi** | UI penuh + PWA shell | Legacy GAS template (tidak aktif) |
| **Edit bila** | Ubah UI, API call, layout | — |
| **Deploy ke** | `git push origin main` | — |

GitHub **case-sensitive** — kedua-dua fail berbeza. Jangan keliru semasa `git add`.

---

## Cara Deploy

### Kemaskini GitHub Pages (`index.html`, `sw.js`, `manifest.json`)

```bash
git add index.html sw.js manifest.json
git commit -m "keterangan perubahan"
git push https://STPUitu@github.com/STPUitu/admin.git main
```

GitHub Pages auto-update dalam masa ~1-2 minit.

### Kemaskini GAS Backend (`Code.gs`)

**WAJIB buat New Version setiap kali edit `Code.gs`** — tanpanya, URL lama kekal guna kod lama.

1. Edit `Code.gs` dalam GAS editor
2. Klik **Deploy → Manage deployments**
3. Klik ikon edit ✏️ pada deployment aktif (`STPU-FixPWA`)
4. Tukar "Version" kepada **New version**
5. Klik **Deploy** — URL `/exec` kekal sama

---

## Cara Install PWA

### Desktop (Chrome / Edge)
1. Buka **https://stpuitu.github.io/admin/**
2. Klik ikon install (⊕) di address bar → "Install"
3. Dashboard buka dalam tetingkap standalone

### Android (Chrome)
1. Buka **https://stpuitu.github.io/admin/**
2. Notifikasi "App installed" akan muncul automatik, atau
3. Menu (⋮) → "Add to Home screen"

### iPhone / iPad (Safari)
1. Buka **https://stpuitu.github.io/admin/** dalam Safari
2. Butang Share (□↑) → "Add to Home Screen"

### iPad (Chrome)
> **Nota**: iPad Chrome memerlukan GAS deployment di-set **Who has access: Anyone** (bukan "Anyone with Google account"). Jika masih gagal, guna Safari pada iPad.

---

## Sumber Data

Dashboard membaca dari 6 Google Sheet tempahan dan 1 Google Sheet maklumbalas (3 tab). Rujuk array `SOURCES` dan `FEEDBACK_SOURCES` dalam `Code.gs`.

**Aliran status tempahan:**
`Baru` → `Disahkan` → `Sedang Diproses` → `Selesai` / `Tidak Ambil` / `Dibatalkan`

Status rasmi sistem adalah tepat:
- `Baru`
- `Disahkan`
- `Sedang Diproses`
- `Selesai`
- `Tidak Ambil`
- `Dibatalkan`

Status lama/bukan rasmi seperti `Siap Kutip`, `Tak Ambil`, dan semua wording kutip/pickup telah dibuang dari UI. Untuk data lama dalam Sheet, `Siap Kutip` dinormalisasi kepada `Sedang Diproses`, dan `Tak Ambil` dinormalisasi kepada `Tidak Ambil` semasa data dibaca.

Stat dashboard **Selesai** kini mengira `Selesai` sahaja.

Email notifikasi dihantar ke pembeli secara automatik (BM + EN) setiap kali status dikemaskini secara individu. Bulk update tidak hantar email.

### Dashboard: Perlu Tindakan

Dashboard mempunyai widget **"⚠ Perlu Tindakan"** yang dikira sepenuhnya di frontend daripada `allData`; tiada backend call atau deployment GAS diperlukan.

Kategori yang dipaparkan:
- `Tempahan Baru > 3 hari`
- `Sedang Diproses > 7 hari`
- `Tidak Ambil`
- `Tiada No. Telefon`
- `Tiada Email`

Setiap kategori menunjukkan count. Klik kategori akan membuka **Senarai Tempahan** dengan rekod yang sepadan sahaja. Butang Reset pada filter akan mengosongkan action filter tersebut.

### Senarai Tempahan Mobile

Pada skrin desktop, Senarai Tempahan kekal menggunakan table sedia ada. Pada skrin mobile, rekod dipaparkan sebagai kad menggunakan `filteredData` dan pagination yang sama seperti table.

Kad mobile memaparkan nama pembeli, sumber/produk, timestamp, nombor telefon jika ada, nombor tempahan jika ada, status badge, dan butang **"✏️ Buka"** untuk membuka modal tempahan.

### Popup 3D dan loading (16 Disember 2026)

Dialog tempahan, maklum balas dan log keluar dipaparkan di tengah skrin. Gunakan Escape, **Tutup**, **Batal** atau klik di luar kad untuk menutup dialog.

Loader tiga blok Clay dipaparkan semasa pengesahan akaun Google, pemuatan dashboard dan maklum balas, simpan status, kemas kini pukal dan penyediaan CSV. Teks loading menyatakan operasi semasa. Tetapan **Kurangkan Gerakan** menghentikan animasi dialog dan blok loader.

### Hubungi Pembeli / Contact Assist

Dalam modal tempahan, seksyen **"📞 Hubungi Pembeli"** membantu admin menyediakan mesej kepada pembeli:
- **📲 WhatsApp** — buka WhatsApp dengan mesej siap diisi
- **📧 Email** — buka email client dengan subject dan body siap diisi
- **📋 Copy Mesej** — salin mesej ke clipboard

Mesej dijana dalam Bahasa Malaysia mengikut status semasa yang dipilih dalam modal. Status `Selesai` memaklumkan tempahan telah selesai, status `Tidak Ambil` memaklumkan tempahan direkodkan sebagai tidak diambil/dituntut, status `Dibatalkan` memaklumkan tempahan telah dibatalkan, dan status lain memaklumkan bahawa status tempahan telah dikemaskini.

Contact Assist adalah **frontend-only**. Ia tidak auto-send apa-apa, tidak menulis ke Sheet, dan tidak memerlukan deployment GAS.

---

## Maklumat Projek

- **GAS Akaun**: tempahanitu@gmail.com
- **GitHub Repo**: https://github.com/STPUitu/admin

## Log masuk (Dis 2026)
- Log masuk **Google Sign-In sahaja** (projek OAuth "STPU Sign-In", origin https://stpuitu.github.io). Token ID dihantar secara POST ke GAS (`googleLogin`), disahkan di server (aud, iss, exp, email_verified) dan e-mel mesti ada dalam `ADMIN_EMAILS` (`Code.js`): tempahanitu@gmail.com, burn.kajang@gmail.com, nuradibah@dvs.gov.my.
- Untuk tambah/buang admin: ubah `ADMIN_EMAILS` dalam GAS, simpan, deploy Version baharu.
- GAS memerlukan kebenaran UrlFetch (jalankan `sediaGoogleLoginSekali` sekali dari editor).
- Eksport CSV menutup sel berawalan `=`, `+`, `-`, `@` (CSV injection).
- Log masuk kata laluan lama (`checkLogin_`) dimatikan dalam GAS (Version 33); pemalar `ADMIN_USERNAME`/`ADMIN_PASSWORD` dalam Script Properties tidak lagi digunakan dan boleh dibuang.
- Pautan masuk: footer laman utama ("Kegunaan admin sahaja") atau terus https://stpuitu.github.io/admin/. Butang Google di /daftar/ ialah untuk pelanggan, bukan admin.

## Tema 3D (24 Disember 2026)

- `tema.css` mengatasi gaya asal: kad nombor, log masuk dan popup 3D. Jadual tempahan kekal rata supaya cepat dibaca.
- Tempahan baharu datang daripada borang STPU di `tempah` (bukan Google Form) dan masuk ke 6 sheet yang sama.

## Animasi telur (24 Disember 2026)

`telur.js` dan `telur.css` memaparkan telur di tengah skrin semasa menyimpan: ia bergoyang sehingga server menjawab, kemudian menetas. Fail yang sama digunakan oleh `tempah`, `daftar` dan `admin`; ubah ketiga-tiganya bersama. Tetapan **Kurangkan Gerakan** dihormati.

---

## 🆕 Kemas kini 25–26 Disember 2026

| Perkara | Versi |
|---|---|
| Senarai admin disemak pada **setiap** permintaan; ralat umum; nota admin maks 500 aksara & selamat formula; had batch 200; had log masuk 60/10 minit | GAS v39 |
| E-mel status kepada pembeli untuk kemas kini tunggal **dan** batch (semak kuota) | GAS v40, PWA v16 |
| **CSP** pada `index.html` — skrip luar disekat kecuali Google Sign-In & Chart.js; `connect-src` hanya `/exec` Admin | PWA v17 |
| Menu **➕ Rekod Tempahan** — admin rekod tempahan bagi pihak pembeli (walk-in / WhatsApp / telefon) | GAS v41, PWA v18 |
| E-mel status **Selesai** mengandungi peringatan "⭐ Kongsi maklum balas" dengan pautan ke Tempahan Saya | GAS v42 |
| Nota automatik `Direkod oleh admin … · Sumber: …` **tidak** lagi dipaparkan dalam e-mel status kepada pembeli (kekal dalam sheet untuk rujukan dalaman) | GAS v43 |
| **CSP fasa 2** — semua skrip dipindah ke `admin.js`; `'unsafe-inline'` dibuang daripada `script-src` | PWA v19 |

### Rekod Tempahan (bagi pihak pembeli)

- Medan: sumber, nama, IC, telefon, alamat, produk, kuantiti (**minimum sama** seperti online), e-mel pembeli (**pilihan**).
- Aliran: PWA → GAS Admin (`rekodTempahan`, sesi admin disahkan) → GAS Tempahan (`tempahAdmin`, tandatangan HMAC). Baris ditulis ke sheet produk yang sama (lajur A–H, `NO TEMPAHAN` formula, status `Baru`), nota `Direkod oleh admin … · Sumber: …`.
- Slip PDF sentiasa dijana. Jika e-mel diisi: slip dihantar ke pembeli, tempahan muncul dalam Tempahan Saya, dan e-mel status dihantar pada setiap perubahan.
- Selepas rekod: butang **Buka Slip PDF**, **WhatsApp Pembeli**, **Salin Mesej**.
- Had 30 rekod / 10 minit / admin. Klik berganda tidak merekod dua kali (`reqId`).

### CSP

Satu tag `<meta http-equiv="Content-Security-Policy">` dalam `index.html`. Sejak PWA v19 (fasa 2) **tiada skrip sebaris**: semua kod dalam `admin.js`, dan `script-src` tidak lagi membenarkan `'unsafe-inline'`.

**Peraturan untuk butang baharu:** jangan guna `onclick="…"` (akan disekat). Guna atribut data:

| Atribut | Maksud |
|---|---|
| `data-klik="namaFungsi"` / `data-input="…"` / `data-ubah="…"` | fungsi dipanggil pada click / input / change |
| `data-s="teks"` | hantar argumen teks |
| `data-n="5"` | hantar argumen nombor |
| `data-this="1"` | hantar elemen itu sendiri |
| `data-checked="1"` | hantar `el.checked` (kotak semak) |

Nama fungsi mesti ditambah ke senarai `DIBENARKAN` di hujung `admin.js`, jika tidak klik diabaikan. **Jika menambah sumber luar baharu (CDN, API), kemas kini CSP dahulu** atau ia akan disekat.

### Script Properties

`TEMPAHAN_HMAC` — kunci HMAC (sama nilai dengan `ADMIN_HMAC` di GAS Tempahan). Tidak disimpan dalam repo.

### Rollback

GAS: Manage deployments → pilih v41/v40/v39. PWA: revert commit dan naikkan `CACHE_NAME` dalam `sw.js`. CSP: buang satu baris `<meta http-equiv="Content-Security-Policy">`.
