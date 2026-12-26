# Panduan Deploy — Dashboard Tempahan ITU

---

## A. Kemaskini GAS Backend (`Code.js`)

> **WAJIB buat New Version setiap kali edit `Code.js`** — tanpanya, deployment lama kekal guna kod lama walaupun selepas `clasp push`.

### Langkah-langkah:

1. Edit `Code.js` dalam GAS editor (atau local, kemudian sync manual)
2. Buka GAS project: https://script.google.com → buka project
3. Klik **Deploy → Manage deployments**
4. Klik ikon edit ✏️ pada deployment semasa (bukan cipta deployment baru)
5. Pada dropdown "Version": pilih **New version**
6. Klik **Deploy**

URL `/exec` kekal sama selepas deploy — tiada perubahan diperlukan pada `EXEC_URL` dalam `index.html`.

### Semakan selepas deploy GAS

- Semak Google Sign-In menggunakan akaun dalam `ADMIN_EMAILS`.
- Uji simpan status `Tidak Ambil`, kemas kini pukal dengan keputusan separa, dan eksport CSV pada rekod ujian.
- Deploy GAS sebelum frontend untuk mengaktifkan keputusan pukal per rekod dan padanan status CSV.

### Jika tambah scope baharu:
Scope baharu memerlukan authorization sebelum boleh deploy:
1. Dalam GAS editor, jalankan mana-mana fungsi yang guna scope baru (contoh: jalankan `sendStatusEmail`)
2. GAS akan minta "Review Permissions" — klik dan benarkan dengan akaun `tempahanitu@gmail.com`
3. Baru buat New Version dan Deploy

---

## B. Kemaskini GitHub Pages (`index.html`, `sw.js`, `manifest.json`)

Fail-fail ini diserve terus oleh GitHub Pages dari branch `main`. Tiada build step diperlukan.

### Langkah-langkah:

```bash
# Stage fail yang diubah sahaja (jangan guna git add .)
git add index.html
# atau
git add sw.js manifest.json

git commit -m "keterangan perubahan"
git push origin main
```

GitHub Pages auto-update dalam masa ~1-2 minit selepas push.

### Nota frontend semasa

- `index.html` menghantar POST `text/plain` (JSON) dengan token sesi dalam badan permintaan (bukan URL). API GET/JSONP dimatikan sejak GAS v35 (8 Dis 2026)
- Service Worker cache semasa: `stpu-admin-cache-v10`
- Navigasi dalam skop `/admin/` menggunakan network-first dan kembali ke cache shell jika luar talian. POST ke Apps Script melalui rangkaian.
- Selepas terbit perubahan popup atau loader, semak log masuk, muat semula dashboard, butiran tempahan, butiran maklum balas dan pengesahan log keluar. Sahkan **Batal** mengekalkan sesi. Guna rekod ujian untuk semak simpan status, kemas kini pukal dan eksport.
- `manifest.json` menggunakan orientation `"any"`
- Status rasmi tempahan: `Baru`, `Disahkan`, `Sedang Diproses`, `Selesai`, `Tidak Ambil`, `Dibatalkan`
- Status lama `Siap Kutip` dinormalisasi kepada `Sedang Diproses`; `Tak Ambil` dinormalisasi kepada `Tidak Ambil`
- Wording kutip/pickup lama telah dibuang dari UI dan mesej Contact Assist
- Dashboard stat **Selesai** kini mengira `Selesai` sahaja
- Dashboard **"⚠ Perlu Tindakan"** dikira frontend-only daripada `allData`:
  - `Tempahan Baru > 3 hari`
  - `Sedang Diproses > 7 hari`
  - `Tidak Ambil`
  - `Tiada No. Telefon`
  - `Tiada Email`
  - Klik kategori membuka Senarai Tempahan yang ditapis kepada rekod sepadan
  - Reset filter mengosongkan action item filter
- Senarai Tempahan mobile kini menggunakan card view, manakala desktop kekal menggunakan table sedia ada
- Mobile card view menggunakan `filteredData` dan pagination yang sama seperti desktop table
- Mobile card memaparkan buyer name, source/product, timestamp, phone number jika ada, order number jika ada, status badge, dan button **"✏️ Buka"**
- Contact Assist **"📞 Hubungi Pembeli"** berada dalam modal tempahan dan hanya frontend-only:
  - WhatsApp membuka `wa.me` dengan mesej siap diisi
  - Email membuka `mailto:` dengan subject/body siap diisi
  - Copy Mesej salin mesej ke clipboard
  - Tiada auto-send
  - Mesej ikut status semasa yang dipilih dalam modal: `Selesai` = tempahan telah selesai, `Tidak Ambil` = tempahan direkodkan sebagai tidak diambil/dituntut, `Dibatalkan` = tempahan telah dibatalkan, status lain = status tempahan telah dikemaskini

Perubahan Contact Assist, Perlu Tindakan, dan mobile card view tidak memerlukan deployment GAS kerana tiada perubahan backend.

### Jika `EXEC_URL` perlu ditukar:
Situasi ini berlaku hanya jika GAS deployment dipadam dan deployment baru dicipta (URL berubah). Kemaskini dalam `index.html`:

```javascript
const EXEC_URL = 'https://script.google.com/macros/s/SCRIPT_ID_BARU/exec';
```

Kemudian commit dan push seperti biasa.

---

## C. Remote Git

Repo ini push ke `STPUitu/admin`:

```bash
git remote set-url origin https://github.com/STPUitu/admin.git
git push origin main
```

---

## D. Nota Penting

- `Index.html` (I besar) hanya wujud dalam GAS project — **jangan commit ke GitHub repo**
- `index.html` (i kecil) hanya dalam GitHub repo — **jangan sync ke GAS project**
- Kedua-dua fail berbeza sepenuhnya — jangan campur
- Selepas push ke GitHub, tunggu ~2 minit sebelum test di browser (GitHub Pages ada delay)
- Jika Service Worker cache lama masih aktif di browser, buka DevTools → Application → Storage → "Clear site data" untuk force refresh

## Sejarah deployment (Disember 2026)

| GAS Admin | Tarikh | Perubahan | PWA |
|---|---|---|---|
| v39 | 25 Dis | hardening (semakan admin setiap permintaan, nota selamat, had) | — |
| v40 | 25 Dis | e-mel status batch | v16 |
| — | 26 Dis | CSP | v17 |
| v41 | 26 Dis | `rekodTempahan` | v18 |
| v42 | 26 Dis | peringatan maklum balas dalam e-mel Selesai | — |
| v43 | 26 Dis | nota auto rekod admin tidak dihantar dalam e-mel pembeli | — |
| — | 26 Dis | CSP fasa 2: `admin.js`, tiada `'unsafe-inline'` | v19 |

Setiap deployment mesti ada **Description** yang jelas. Selepas mengubah `index.html`, naikkan `?v=` aset dan `CACHE_NAME` dalam `sw.js`. Kunci `TEMPAHAN_HMAC` mesti sama dengan `ADMIN_HMAC` di projek Tempahan Produk Unggas.

**Rollback:** GAS → Manage deployments → Edit → pilih v42. PWA v19 → revert 3 commit CSP fasa 2 (`admin.js`, `index.html`, `sw.js`) untuk kembali ke v18. Aset yang perlu dinaikkan `?v=` kini termasuk `admin.js`.
