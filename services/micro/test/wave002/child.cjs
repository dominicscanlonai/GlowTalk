'use strict';

// Only the parent of this dedicated test process can signal readiness or shutdown.
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

if (process.platform !== 'darwin' || !process.connected || !process.send ||
    process.env.NODE_ENV !== 'production' || process.env.MICRO_PORT !== '0' ||
    process.env.MICRO_HOST !== '127.0.0.1') {
  process.exit(1);
}

const { app, closeDatabase } = require(path.resolve('src/server.js'));
const server = https.createServer({
  key: fs.readFileSync('tls.key'),
  cert: fs.readFileSync('tls.crt'),
  minVersion: 'TLSv1.2',
}, app);

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close((error) => {
    if (error && error.code !== 'ERR_SERVER_NOT_RUNNING') throw error;
    closeDatabase();
    if (process.connected) {
      process.send({ type: 'closed' }, () => {
        if (process.connected) process.disconnect();
      });
    }
  });
}

process.on('message', (message) => {
  if (message?.type === 'stop') stop();
});
process.once('disconnect', stop);
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
server.listen({ host: '127.0.0.1', port: 0, exclusive: true }, () => {
  if (!process.connected) return stop();
  const { address, port } = server.address();
  process.send({ type: 'ready', address, port });
});
