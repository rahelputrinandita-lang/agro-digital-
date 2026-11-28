# Digital Agriculture PWA

PWA monitoring kondisi tanah dan pencahayaan tanaman menggunakan ESP32, FC-28 (Soil Moisture), BH1750 (Ambient Light), dan Blynk IoT.

## Arsitektur
- **Frontend PWA**: `index.html`, `app.js`, `styles.css`, `service-worker.js`, `manifest.json`
- **Logika Blynk Bersama**: `lib/blynk.js` (membaca `V0` dan `V1` dari Blynk HTTPS API melalui environment variables tanpa membocorkan token ke frontend)
- **Backend Lokal**: `server.js` (Node.js + Express) untuk menjalankan PWA + `/api/latest` secara lokal
- **Backend Netlify**: `netlify/functions/latest.js` & `netlify/functions/health.js` dengan konfigurasi `netlify.toml` (redirect `/api/latest` → `/.netlify/functions/latest`)

## Konfigurasi Environment (`.env` / Netlify Environment Variables)
Variabel yang dibutuhkan backend:
```env
PORT=3000
BLYNK_BASE_URL=https://blynk.cloud
BLYNK_AUTH_TOKEN=
BLYNK_MOISTURE_PIN=v0
BLYNK_LIGHT_PIN=v1
BLYNK_TIMEOUT_MS=8000
```
- **Lokal**: isi `BLYNK_AUTH_TOKEN` di file `.env` (file `.env` diabaikan oleh `.gitignore`).
- **Netlify**: tambahkan `BLYNK_AUTH_TOKEN` dan `BLYNK_BASE_URL=https://blynk.cloud` pada **Site configuration → Environment variables** di dashboard Netlify (jangan menaruh token di frontend atau Git).

## Menjalankan Secara Lokal
```powershell
npm.cmd install
npm.cmd start
```
Buka `http://localhost:3000`.

## Persiapan Upload ke GitHub
1. **Jangan pernah meng-upload file `.env` atau folder `node_modules/` ke GitHub.** File `.gitignore` sudah mengabaikannya secara otomatis bila menggunakan Git.
2. Jika meng-upload manual lewat browser GitHub, pastikan hanya file proyek yang di-upload (jangan sertakan `.env` dan `node_modules/`).
3. File yang wajib ikut ke GitHub:
   - `index.html`, `app.js`, `styles.css`, `manifest.json`, `service-worker.js`, `icons/`
   - `server.js`, `package.json`, `package-lock.json`, `lib/blynk.js`
   - `netlify.toml`, `netlify/functions/latest.js`, `netlify/functions/health.js`
   - `.env.example`, `.gitignore`, `README.md`

## Deployment ke Netlify (Terhubung ke GitHub)
1. Hubungkan repositori GitHub proyek ini di Netlify (**Add new site → Import an existing project → GitHub**).
2. Pengaturan build akan otomatis membaca `netlify.toml` (`publish = "."`, `functions = "netlify/functions"`).
3. Di dashboard Netlify, buka **Site configuration → Environment variables**, lalu tambahkan:
   - `BLYNK_AUTH_TOKEN` = Auth Token ESP32 dari Blynk Console *(Scope: pilih All / Functions, jangan taruh di kode)*
   - `BLYNK_BASE_URL` = `https://blynk.cloud`
   - `BLYNK_MOISTURE_PIN` = `v0`
   - `BLYNK_LIGHT_PIN` = `v1`
4. Lakukan **Deploys → Trigger deploy → Clear cache and deploy site**.
5. Verifikasi endpoint setelah deploy:
   - `https://<site-anda>.netlify.app/api/health` → harus menampilkan `"ok": true, "configured": true`
   - `https://<site-anda>.netlify.app/api/latest` → harus menampilkan data JSON `moisture`, `light`, dan `timestamp`
   - `https://<site-anda>.netlify.app/` → membuka PWA dalam `MODE REAL-TIME`

## Endpoint API
### `GET /api/latest`
Mengembalikan data terbaru dari Blynk IoT (`V0` = FC-28 ADC mentah, `V1` = BH1750 lux):
```json
{
  "moisture": 2180,
  "light": 1240,
  "timestamp": "2026-11-28T10:00:00.000Z",
  "connected": true,
  "deviceOnline": true,
  "source": "blynk",
  "status": "online",
  "message": "Terhubung ke Blynk IoT (ESP32 online)."
}
```
> Catatan: `moisture` tetap dipertahankan sebagai nilai ADC mentah FC-28 sebelum tersedia data kalibrasi.

## Fitur
- Dashboard sensor (FC-28 ADC & BH1750 lux)
- Indikator status koneksi sensor (Blynk/ESP32 Online, ESP32 Offline, Error, Simulasi) dan waktu pembaruan terakhir
- Grafik dan riwayat lokal (maksimum 20 pembacaan)
- Analisis DIKW
- Rekomendasi kondisi tanaman
- Tombol switch antara **Mode Real-Time (Blynk)** dan **Mode Simulasi** di header agar aplikasi tetap dapat diuji tanpa ESP32
- Manifest dan service worker PWA
