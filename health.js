const { getHealthPayload } = require('../../lib/blynk');

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
};

exports.handler = async () => {
  return {
    statusCode: 200,
    headers: JSON_HEADERS,
    body: JSON.stringify(getHealthPayload()),
  };
};
