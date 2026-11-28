const http = require('http');
const https = require('https');

const PLACEHOLDER_TOKENS = new Set([
  '',
  'isi_token_blynk_anda_di_sini',
  'your_blynk_auth_token_here',
  'your_token_here',
]);

function getBlynkConfig() {
  return {
    baseUrl: (process.env.BLYNK_BASE_URL || 'https://blynk.cloud').trim().replace(/\/+$/, ''),
    authToken: (process.env.BLYNK_AUTH_TOKEN || '').trim(),
    moisturePin: (process.env.BLYNK_MOISTURE_PIN || 'v0').trim(),
    lightPin: (process.env.BLYNK_LIGHT_PIN || 'v1').trim(),
    timeoutMs: Number(process.env.BLYNK_TIMEOUT_MS) || 8000,
  };
}

function isTokenConfigured(token) {
  return Boolean(token) && !PLACEHOLDER_TOKENS.has(String(token).toLowerCase());
}

/**
 * Mengambil respons teks dari URL HTTP/HTTPS dengan batas waktu tertentu
 * tanpa menyertakan Auth Token pada pesan error.
 */
function requestText(targetUrl, timeoutMs) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(targetUrl);
    } catch (_err) {
      reject(Object.assign(new Error('Konfigurasi BLYNK_BASE_URL tidak valid.'), { code: 'INVALID_URL' }));
      return;
    }

    const client = parsedUrl.protocol === 'https:' ? https : http;
    const req = client.get(parsedUrl, { timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(body);
          return;
        }
        const safeErr = new Error(`Blynk API mengembalikan status HTTP ${res.statusCode}.`);
        safeErr.code = 'BLYNK_HTTP_ERROR';
        safeErr.statusCode = res.statusCode;
        reject(safeErr);
      });
    });

    req.on('timeout', () => {
      req.destroy(Object.assign(new Error('Permintaan ke Blynk Cloud melewati batas waktu.'), { code: 'ETIMEDOUT' }));
    });

    req.on('error', (err) => {
      const safeErr = new Error(err.message || 'Gagal menghubungi Blynk Cloud.');
      safeErr.code = err.code || 'NETWORK_ERROR';
      reject(safeErr);
    });
  });
}

function buildBlynkUrl(config, endpointPath, extraParams = []) {
  const base = `${config.baseUrl}/external/api/${endpointPath}?token=${encodeURIComponent(config.authToken)}`;
  if (extraParams.length === 0) return base;
  // Blynk /external/api/get menggunakan ?token=...&v0&v1 tanpa '=' pada nama pin.
  const pinQuery = extraParams.map((p) => encodeURIComponent(p)).join('&');
  return `${base}&${pinQuery}`;
}

function extractPinNumber(payload, pinName) {
  if (!payload || typeof payload !== 'object') return null;
  const candidates = [pinName, pinName.toLowerCase(), pinName.toUpperCase()];
  for (const key of candidates) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) {
      const raw = payload[key];
      if (raw === null || raw === undefined || raw === '') return null;
      const num = Number(raw);
      return Number.isFinite(num) ? num : null;
    }
  }
  return null;
}

function parseBooleanFlag(text) {
  const normalized = String(text || '').trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return null;
}

function mapBlynkErrorMessage(err) {
  if (err.code === 'ETIMEDOUT') {
    return 'Koneksi ke Blynk Cloud timeout. Periksa jaringan server.';
  }
  if (err.statusCode === 400 || err.statusCode === 401) {
    return 'Auth Token atau konfigurasi datastream Blynk ditolak (HTTP 400/401). Periksa environment variables.';
  }
  if (err.code === 'INVALID_URL') {
    return err.message;
  }
  return 'Gagal mengambil data sensor dari Blynk Cloud.';
}

function getHealthPayload() {
  const config = getBlynkConfig();
  return {
    ok: true,
    configured: isTokenConfigured(config.authToken),
    timestamp: new Date().toISOString(),
  };
}

async function getLatestSensorReading() {
  const config = getBlynkConfig();
  const now = new Date().toISOString();

  if (!isTokenConfigured(config.authToken)) {
    return {
      statusCode: 503,
      body: {
        error: 'BLYNK_NOT_CONFIGURED',
        message: 'BLYNK_AUTH_TOKEN belum dikonfigurasi di environment variables server/Netlify.',
        connected: false,
        deviceOnline: false,
        source: 'blynk',
        status: 'unconfigured',
        timestamp: now,
      },
    };
  }

  const getUrl = buildBlynkUrl(config, 'get', [config.moisturePin, config.lightPin]);
  const hwUrl = buildBlynkUrl(config, 'isHardwareConnected');

  const [sensorResult, hardwareResult] = await Promise.allSettled([
    requestText(getUrl, config.timeoutMs),
    requestText(hwUrl, config.timeoutMs),
  ]);

  if (sensorResult.status === 'rejected') {
    const err = sensorResult.reason;
    const statusCode = err.code === 'ETIMEDOUT' ? 504 : 502;
    console.error(`[Blynk] Error: ${err.code || 'UNKNOWN'} - ${err.message}`);
    return {
      statusCode,
      body: {
        error: 'BLYNK_FETCH_FAILED',
        message: mapBlynkErrorMessage(err),
        connected: false,
        deviceOnline: false,
        source: 'blynk',
        status: 'error',
        timestamp: now,
      },
    };
  }

  let parsedPayload;
  try {
    parsedPayload = JSON.parse(sensorResult.value);
  } catch (_err) {
    return {
      statusCode: 502,
      body: {
        error: 'INVALID_BLYNK_RESPONSE',
        message: 'Respons dari Blynk Cloud bukan format JSON yang valid.',
        connected: false,
        deviceOnline: false,
        source: 'blynk',
        status: 'error',
        timestamp: now,
      },
    };
  }

  // Nilai FC-28 (V0) dipertahankan sebagai ADC mentah sebelum ada data kalibrasi.
  const moisture = extractPinNumber(parsedPayload, config.moisturePin);
  const light = extractPinNumber(parsedPayload, config.lightPin);

  if (moisture === null || light === null) {
    return {
      statusCode: 502,
      body: {
        error: 'INVALID_SENSOR_PAYLOAD',
        message: `Datastream ${config.moisturePin.toUpperCase()} atau ${config.lightPin.toUpperCase()} tidak tersedia atau bukan angka.`,
        connected: false,
        deviceOnline: false,
        source: 'blynk',
        status: 'error',
        timestamp: now,
      },
    };
  }

  const hardwareFlag = hardwareResult.status === 'fulfilled'
    ? parseBooleanFlag(hardwareResult.value)
    : null;
  const deviceOnline = hardwareFlag === true;

  return {
    statusCode: 200,
    body: {
      moisture,
      light,
      timestamp: now,
      connected: true,
      deviceOnline,
      source: 'blynk',
      status: deviceOnline ? 'online' : 'device_offline',
      message: deviceOnline
        ? 'Terhubung ke Blynk IoT (ESP32 online).'
        : 'Blynk terhubung, namun ESP32 sedang offline (menampilkan data terakhir).',
    },
  };
}

module.exports = {
  getBlynkConfig,
  isTokenConfigured,
  getHealthPayload,
  getLatestSensorReading,
};
