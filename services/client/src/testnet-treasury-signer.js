require('dotenv').config();
const StellarSdk = require('@stellar/stellar-sdk');

const PUBLIC_KEY = process.env.GLOWTALK_TEST_TREASURY_PUBLIC_KEY;
const SECRET_KEY = process.env.GLOWTALK_TEST_TREASURY_SECRET_KEY;
const NETWORK = process.env.STELLAR_NETWORK || 'TESTNET';
const HORIZON_URL = process.env.STELLAR_HORIZON_URL || 'https://horizon-testnet.stellar.org';

function printJson(payload, exitCode = 0, stream = 'stdout') {
  const text = `${JSON.stringify(payload, null, 2)}\n`;
  if (stream === 'stderr') process.stderr.write(text);
  else process.stdout.write(text);
  process.exit(exitCode);
}

function fail(message, extra = {}) {
  printJson({ ok: false, error: message, ...extra }, 1, 'stderr');
}

async function main() {
  if (NETWORK !== 'TESTNET') {
    fail('Refusing to run: this signer check is TESTNET only.', { network: NETWORK });
  }

  if (!PUBLIC_KEY) {
    fail('Missing GLOWTALK_TEST_TREASURY_PUBLIC_KEY in services/client/.env');
  }

  if (!SECRET_KEY) {
    fail('Missing GLOWTALK_TEST_TREASURY_SECRET_KEY in services/client/.env');
  }

  let keypair;
  try {
    keypair = StellarSdk.Keypair.fromSecret(SECRET_KEY);
  } catch {
    fail('Invalid Stellar secret key format.');
  }

  const derivedPublicKey = keypair.publicKey();
  if (derivedPublicKey !== PUBLIC_KEY) {
    fail('Secret key does not match public key.', {
      configuredPublicKey: PUBLIC_KEY,
      derivedPublicKey
    });
  }

  const server = new StellarSdk.Horizon.Server(HORIZON_URL);

  try {
    const account = await server.loadAccount(PUBLIC_KEY);
    printJson({
      ok: true,
      network: NETWORK,
      horizonUrl: HORIZON_URL,
      publicKey: PUBLIC_KEY,
      keyMatch: true,
      accountFound: true,
      sequence: account.sequence,
      balances: account.balances.map((b) => ({
        assetType: b.asset_type,
        assetCode: b.asset_code || 'XLM',
        balance: b.balance
      })),
      submittedTransaction: false,
      fundsMoved: false,
      message: 'Secret key matches public key. Account exists on TESTNET. No funds moved.'
    });
  } catch (err) {
    printJson({
      ok: true,
      network: NETWORK,
      horizonUrl: HORIZON_URL,
      publicKey: PUBLIC_KEY,
      keyMatch: true,
      accountFound: false,
      submittedTransaction: false,
      fundsMoved: false,
      message: 'Secret key matches public key, but account was not found/funded on TESTNET. No funds moved.',
      horizonError: err?.response?.data?.title || err?.message || 'unknown'
    });
  }
}

main().catch((err) => {
  fail('Unexpected treasury check failure.', {
    detail: err?.message || 'unknown'
  });
});
