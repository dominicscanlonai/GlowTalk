'use strict';

const { withIsolatedMicro } = require('../services/micro/test/wave002/isolation.cjs');

const stop = new AbortController();
const shutdown = new Promise(resolve => {
  stop.signal.addEventListener('abort', resolve, { once: true });
});
const cancel = () => stop.abort();
process.once('SIGINT', cancel);
process.once('SIGTERM', cancel);

withIsolatedMicro(async ({ origin, caFile }) => {
  process.stdout.write(JSON.stringify({ origin, caFile }) + '\n');
  await shutdown;
}, undefined, stop.signal).catch(error => {
  if (!stop.signal.aborted) {
    console.error(error.message);
    process.exitCode = 1;
  }
}).finally(() => {
  process.removeListener('SIGINT', cancel);
  process.removeListener('SIGTERM', cancel);
});
