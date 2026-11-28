const { getLatestSensorReading } = require('../../lib/blynk');

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

exports.handler = async (event) => {
  if (event && event.httpMethod && event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        error: 'METHOD_NOT_ALLOWED',
        message: 'Gunakan metode GET untuk endpoint /api/latest.',
      }),
    };
  }

  try {
    const result = await getLatestSensorReading();
    return {
      statusCode: result.statusCode,
      headers: JSON_HEADERS,
      body: JSON.stringify(result.body),
    };
  } catch (_err) {
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        error: 'INTERNAL_SERVER_ERROR',
        message: 'Terjadi kesalahan internal saat mengambil data sensor.',
        connected: false,
        deviceOnline: false,
        source: 'blynk',
        status: 'error',
        timestamp: new Date().toISOString(),
      }),
    };
  }
};
