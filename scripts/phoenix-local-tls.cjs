'use strict';

// Smoke-only transport. Production launches do not preload this module.
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const {syncBuiltinESMExports} = require('node:module');

const options = {
  key: fs.readFileSync(process.env.PHOENIX_SMOKE_TLS_KEY),
  cert: fs.readFileSync(process.env.SSL_CERT_FILE),
  minVersion: 'TLSv1.2',
};
http.createServer = listener => {
  if (typeof listener !== 'function') throw new Error('Expected an HTTP request listener');
  return https.createServer(options, listener);
};
syncBuiltinESMExports();

const nativeFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input);
  if (url.hostname !== '127.0.0.1' || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Smoke transport requires an IPv4 loopback HTTP peer');
  }
  url.protocol = 'https:';
  return nativeFetch(url, {...init, redirect: 'error'});
};
