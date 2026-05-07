'use strict';

const http = require('http');
const https = require('https');
const { URL } = require('url');

function postJson(urlString, payload, callback) {
  const url = new URL(urlString);
  const client = url.protocol === 'https:' ? https : http;
  const body = JSON.stringify(payload);

  const req = client.request({
    hostname: url.hostname,
    port: url.port || (url.protocol === 'https:' ? 443 : 80),
    path: url.pathname + (url.search || ''),
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    },
    timeout: 5000
  }, (res) => {
    res.on('data', () => {});
    res.on('end', () => callback(null, res.statusCode >= 200 && res.statusCode < 300));
  });

  req.on('error', (error) => callback(error, false));
  req.on('timeout', () => {
    req.destroy(new Error('request timeout'));
  });
  req.write(body);
  req.end();
}

module.exports = {
  postJson
};
