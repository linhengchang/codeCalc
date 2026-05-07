#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const { ensureDatabase, getOverview, insertUpload, listCommits } = require('../lib/store');
const { renderDashboard } = require('../lib/page');

function parseArgs(argv) {
  const args = { config: '' };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === '--config' && argv[i + 1]) {
      args.config = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function loadServerConfig(configPath) {
  if (!configPath) {
    return { host: '0.0.0.0', port: 8090, dataDir: path.resolve(process.cwd(), 'server-data') };
  }
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  return {
    host: raw.host || '0.0.0.0',
    port: Number(raw.port || 8090),
    dataDir: path.resolve(path.dirname(configPath), raw.dataDir || './server-data')
  };
}

function sendJson(res, payload, statusCode = 200) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

async function start() {
  const args = parseArgs(process.argv);
  const config = loadServerConfig(args.config);
  const dbInfo = ensureDatabase(config.dataDir);

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/') {
      const overview = getOverview(dbInfo.databasePath);
      const commits = listCommits(dbInfo.databasePath, 100);
      const html = renderDashboard(overview, commits);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && req.url === '/api/stats/overview') {
      sendJson(res, getOverview(dbInfo.databasePath));
      return;
    }

    if (req.method === 'GET' && req.url === '/api/stats/commits') {
      sendJson(res, listCommits(dbInfo.databasePath, 100));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/upload') {
      try {
        const raw = await readBody(req);
        const payload = JSON.parse(raw || '{}');
        insertUpload(dbInfo.databasePath, payload);
        sendJson(res, { ok: true });
      } catch (error) {
        sendJson(res, { ok: false, error: error.message }, 400);
      }
      return;
    }

    sendJson(res, { ok: false, error: 'not found' }, 404);
  });

  server.listen(config.port, config.host, () => {
    process.stdout.write(`CodeCalc server listening on http://${config.host}:${config.port}\n`);
  });
}

start().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exit(1);
});
