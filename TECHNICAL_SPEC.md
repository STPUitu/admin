# Spesifikasi Teknikal — Dashboard Tempahan ITU

---

## 1. Klien API

`gasCall()` menghantar JSON sebagai `POST text/plain` ke URL `/exec`. Token sesi dihantar dalam badan permintaan. `doGet(e)` memberikan pautan ke dashboard atau menolak permintaan yang mengandungi action.

## 2. Tindakan API

| Tindakan | Fungsi |
|---|---|
| `googleLogin` | Semak token ID Google dan keluarkan token sesi |
| `getAllData` / `getAllFeedback` | Baca tempahan atau maklum balas |
| `updateStatus` | Simpan status dan nota untuk satu rekod |
| `updateStatusBatch` | Pulangkan `count`, `updatedIds` dan `errors` |
| `exportCsv` | Eksport rekod mengikut penapis dan status yang dipaparkan |

## 4. Service Worker

`stpu-admin-cache-v10` menyimpan shell statik dalam skop `/admin/`. Navigasi mencuba rangkaian dahulu. Semasa aktivasi, worker membuang cache lama yang bernama awalan `stpu-admin-cache-`.

## 5. ID Rekod (`_id`)

Setiap rekod tempahan mempunyai ID unik yang dibina oleh `getAllData()`:

```
{spreadsheet_id}__{sheet_gid}__{row_number}
```

Contoh: `1eiHYWxtkdOrf9FU__970969483__5`

ID ini digunakan untuk operasi `updateStatus` dan `updateStatusBatch` — backend parse ID untuk locate spreadsheet, sheet (by GID), dan row yang betul.

---

## 6. Header-Based Column Mapping

`getAllData()` dan `getAllFeedback()` dalam `Code.js` tidak bergantung pada index kolum (posisi tetap). Sebaliknya, nilai dimap mengikut **nama header** (case-insensitive, trim whitespace).

Ini membolehkan kolum dalam Google Sheet disusun semula tanpa merosakkan dashboard.

Kolum yang diuruskan khas (status, nota, audit) diasingkan dari kolum data biasa:

| Kolum dalam Sheet | Disimpan sebagai |
|-------------------|------------------|
| `STATUS TEMPAHAN` | `_status` |
| `NOTA ADMIN` | `_notes` |
| `DIKEMASKINI PADA` | `_updatedAt` |
| `DIKEMASKINI OLEH` | `_updatedBy` |

Kolum-kolum ini dicipta secara automatik dalam Sheet jika belum wujud (`getOrCreateColumn()`).

---

## 7. PWA Manifest

```json
{
  "name": "Dashboard Tempahan STPU ITU",
  "short_name": "STPU ITU",
  "start_url": "./index.html",
  "scope": "./",
  "display": "standalone",
  "orientation": "any",
  "theme_color": "#135c2d",
  "background_color": "#f0f4f1"
}
```

`scope: "./"` bermakna PWA hanya aktif dalam path `/admin/` — tidak campur dengan PWA lain di domain yang sama.

---

## 8. Session & Authentication

- Sesi tab menggunakan `sessionStorage`. Token sesi disahkan di GAS melalui `CacheService`.
- Log masuk menggunakan token ID Google dan senarai `ADMIN_EMAILS`. Tempoh cache sesi ialah sehingga enam jam.
- Email notifikasi (bila kemaskini status individu) hanya dihantar jika kolum `Email Address` wujud dalam Sheet sumber dan mengandungi nilai yang sah

---

## 9. Status Tempahan Rasmi

Senarai status rasmi mesti kekal tepat:
- `Baru`
- `Disahkan`
- `Sedang Diproses`
- `Selesai`
- `Tidak Ambil`
- `Dibatalkan`

Status lama/bukan rasmi telah dibuang dari UI dan logic paparan: `Siap Kutip`, `Tak Ambil`, serta semua wording kutip/pickup.

Normalisasi legacy semasa data dibaca:
| Nilai lama | Dinormalisasi kepada |
|------------|----------------------|
| `Siap Kutip` | `Sedang Diproses` |
| `Tak Ambil` | `Tidak Ambil` |

Dashboard stat **Selesai** hanya mengira rekod berstatus `Selesai`; ia tidak lagi menggabungkan status lama.

---

## 10. Responsive Layout

Dashboard menggunakan breakpoint `max-width: 860px`:
- Desktop: sidebar tetap di kiri (220px), kandungan utama ada `margin-left: 220px`
- Mobile: sidebar tersembunyi (`transform: translateX(-100%)`), hamburger button (☰) muncul di topbar untuk toggle sidebar dengan overlay
- Senarai Tempahan desktop kekal menggunakan table sedia ada
- Senarai Tempahan mobile menggunakan card view melalui CSS media query; table disembunyikan pada mobile dan card disembunyikan pada desktop
- Mobile card view menggunakan `filteredData` dan pagination yang sama dengan table desktop
- Kad mobile memaparkan buyer name, source/product, timestamp, phone number jika ada, order number jika ada, status badge, dan button `✏️ Buka` yang memanggil `openModal(row._id)`

---

## 11. Dashboard: Perlu Tindakan

Dashboard mempunyai widget **"⚠ Perlu Tindakan"** yang dikira di frontend sahaja daripada `allData`. Tiada perubahan backend atau GAS call tambahan.

Kategori action item:
| Kategori | Sumber kiraan |
|----------|---------------|
| `Tempahan Baru > 3 hari` | `_status === 'Baru'` dan timestamp lebih 3 hari |
| `Sedang Diproses > 7 hari` | `_status === 'Sedang Diproses'` dan timestamp lebih 7 hari |
| `Tidak Ambil` | `_status === 'Tidak Ambil'` |
| `Tiada No. Telefon` | Tiada kolum/ nilai telefon yang sah |
| `Tiada Email` | Tiada kolum/ nilai email yang sah |

Setiap kategori memaparkan count. Klik kategori menyimpan padanan `_id` di frontend dan membuka **Senarai Tempahan** dengan `filteredData` ditapis kepada rekod tersebut. `clearFilter()` turut mengosongkan action item filter.

Feature ini frontend-only dalam `index.html` dan tidak memerlukan deployment GAS.

---

## 12. Popup 3D dan loading

- Butiran tempahan, butiran maklum balas dan pengesahan log keluar menggunakan `dialog` dengan label yang boleh dibaca teknologi bantuan. Fokus kekal di dalam dialog semasa terbuka. Escape, butang tutup atau batal, dan klik di luar kad menutupnya.
- `showLoading()` menukar teks loader mengikut operasi semasa pengesahan Google, pemuatan dashboard, kemas kini pukal dan eksport CSV. Maklum balas mempunyai loader setempat. Butang simpan status menunjukkan loader dan dinyahaktifkan sepanjang permintaan.
- Animasi CSS `clay-rise` memberi kesan masuk pada kad dan `clay-step` menggerakkan tiga blok loader. Tetapan `prefers-reduced-motion: reduce` menghentikan kedua-dua gerakan.
- Ralat simpan boleh dipaparkan di hadapan dialog melalui popover makluman. Dialog dan loader berada dalam `index.html` GitHub Pages.

---

## 13. Contact Assist dalam Modal Tempahan

Modal tempahan mempunyai seksyen **"📞 Hubungi Pembeli"** yang membantu admin menyediakan mesej kepada pembeli tanpa menghantar apa-apa secara automatik.

Butang yang tersedia:
| Button | Fungsi |
|--------|--------|
| `📲 WhatsApp` | Normalise nombor telefon Malaysia dan buka `https://wa.me/<phone>?text=<message>` |
| `📧 Email` | Buka `mailto:<email>?subject=...&body=...` |
| `📋 Copy Mesej` | Salin mesej ke clipboard |

Mesej dijana dalam Bahasa Malaysia berdasarkan status semasa yang dipilih dalam modal:
- `Selesai` → maklumkan tempahan telah selesai
- `Tidak Ambil` → maklumkan tempahan direkodkan sebagai tidak diambil/dituntut
- `Dibatalkan` → maklumkan tempahan telah dibatalkan
- Status lain → maklumkan status tempahan telah dikemaskini

Feature ini frontend-only dalam `index.html`. Ia tidak memerlukan perubahan GAS, tidak menulis ke Google Sheets, dan tidak auto-send WhatsApp/email.

---

## Kemas kini 26 Disember 2026

### Tindakan API baharu

| `action` | Badan | Respons |
|---|---|---|
| `rekodTempahan` | `{ token, data:{ sumber, nama, ic, tel, alamat, emel?, produk, jumlah, reqId } }` | `{ success, noTempahan, produk, jumlah, unit, telegram, emel, slipUrl, ulang }` atau `{ success:false, error }` |

`rekodTempahanAdmin_()` menghadkan 30 rekod/10 minit/admin, kemudian `UrlFetchApp` ke `/exec` GAS Tempahan dengan `{ action:'tempahAdmin', ts, sig, data }` — `sig = base64url(HMAC-SHA256(ts + '.' + data, TEMPAHAN_HMAC))`. Pengesahan medan sebenar dibuat di GAS Tempahan.

### `sendStatusEmail_`

Apabila `status === 'Selesai'`, e-mel mengandungi kotak peringatan maklum balas dengan pautan `https://stpuitu.github.io/tempah/`.

### CSP (`index.html`)

```
default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client https://accounts.google.com/gsi/ https://cdn.jsdelivr.net/npm/chart.js@4.4.0/;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; font-src 'self' data: https://fonts.gstatic.com;
img-src 'self' data: blob:; connect-src 'self' <URL /exec Admin> https://script.googleusercontent.com https://accounts.google.com/gsi/;
frame-src https://accounts.google.com/gsi/; object-src 'none'; base-uri 'self'; form-action 'none'; manifest-src 'self'; worker-src 'self'
```
Diuji 26 Dis 2026: log masuk, dashboard, senarai, modal, graf, maklum balas, eksport, rekod tempahan, log keluar — 0 sekatan.

### Kemas kini 26 Dis 2026 (petang) — GAS v43 & PWA v19

- `sendStatusEmail_`: nota automatik rekod admin (`Direkod oleh admin <emel> · Sumber: <sumber>[ · Tiada e-mel pembeli]`) dibuang dengan regex sebelum nota dimasukkan ke e-mel pembeli. Nota yang ditaip admin sendiri masih dihantar. Sheet tidak berubah.
- CSP fasa 2: skrip sebaris `index.html` dipindah ke `admin.js` (dimuat `admin.js?v=19`). Semua `onclick`/`oninput`/`onchange` (termasuk HTML yang dijana JS) diganti dengan `data-klik`/`data-input`/`data-ubah` + `data-s`/`data-n`/`data-this`/`data-checked`. Satu penghantar acara (IIFE di hujung `admin.js`) mendengar `click`, `input`, `change` pada `document` dan hanya memanggil fungsi dalam senarai `DIBENARKAN` (30 fungsi). `sw.js` cache `stpu-admin-cache-v19` dan menambah `./admin.js`.
