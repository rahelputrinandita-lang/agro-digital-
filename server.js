require('dotenv').config();

const express = require('express');
const path = require('path');
const {
  getBlynkConfig,
  isTokenConfigured,
  getHealthPayload,
  getLatestSensorReading,
} = require('./lib/blynk');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const PUBLIC_FILES = new Set([
  '/index.html',
  '/app.js',
  '/styles.css',
  '/manifest.json',
  '/service-worker.js',
]);

app.disable('x-powered-by');

app.get('/api/health', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(getHealthPayload());
});

app.get('/api/latest', async (_req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  try {
    const result = await getLatestSensorReading();
    res.status(result.statusCode).json(result.body);
  } catch (_err) {
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan internal saat mengambil data sensor.',
      connected: false,
      deviceOnline: false,
      source: 'blynk',
      status: 'error',
      timestamp: new Date().toISOString(),
    });
  }
});

// Sajikan hanya aset publik PWA agar file konfigurasi (.env, server.js, lib/) tidak terekspos.
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use('/icons', express.static(path.join(__dirname, 'icons')));

app.use((req, res, next) => {
  if (req.method === 'GET' && PUBLIC_FILES.has(req.path)) {
    res.sendFile(path.join(__dirname, req.path.slice(1)));
    return;
  }
  next();
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint API tidak ditemukan.' });
});

app.listen(PORT, () => {
  const blynkConfig = getBlynkConfig();
  const tokenStatus = isTokenConfigured(blynkConfig.authToken)
    ? 'terkonfigurasi'
    : 'BELUM DIKONFIGURASI (isi BLYNK_AUTH_TOKEN di .env)';
  console.log(`Digital Agriculture PWA berjalan di http://localhost:${PORT}`);
  console.log(`Blynk Base URL: ${blynkConfig.baseUrl} | Auth Token: ${tokenStatus}`);
});
