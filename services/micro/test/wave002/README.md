# Wave 002: isolated Micro regression

From the backend checkout on macOS, with Node v22.22.2 and the locked Micro dependencies already present in the local npm cache:

```sh
/usr/bin/env -i PATH=/usr/bin:/bin \
  "$HOME/.nvm/versions/node/v22.22.2/bin/node" \
  services/micro/test/wave002/run.cjs
```

The runner writes one redacted JSON report to stdout. Exit `0` means all checks passed; exit `1` means a check failed or the run was interrupted. A failed contract stops the sequence and marks the remaining contracts skipped. The report contains check names and HTTP statuses, not response bodies, request payloads, identities, IDs, credentials, private paths, or process logs.

## Boundaries

- The runner copies only Micro's source and npm manifest/lock into a private, disposable directory under `services/micro`. It uses a clean home and temp directory, and no project `.env`. It runs `npm ci --offline --ignore-scripts --no-audit --no-fund` under a sandbox that denies networking and access to write outside the disposable directory. The existing npm cache is read-only; the working tree's `node_modules` is not used or replaced.
- A new JWT secret and self-signed TLS identity are created for each run. The child uses a private IPC channel for readiness and shutdown, and listens on an OS-assigned IPv4 loopback port. Requests pin the certificate and verify its loopback identity; a certificate not trusted by the client is rejected before any credentials are sent. The child sandbox permits loopback bind/inbound only and denies outbound connects. No other service is started.
- The runner reaps each exact child; shutdown must acknowledge that HTTP and SQLite are closed and exit normally with code `0`. It starts a second isolated process against the same throwaway SQLite file to verify persistence, then removes the run directory. If a child does not respond, forced termination is a failure, not a clean exit. If it cannot be reaped, the run directory is retained and cleanup is marked failed.
- Coverage: ordinary auth and refresh, duplicate and invalid auth, missing credentials on selected `requireAuth` routes, profile update, contacts, block/unblock, group membership, group plaintext messages and message actions, attachment metadata and metadata-only state, and persistence after restart.
- Out of scope: direct-chat setup through legacy routes, known vulnerability reproduction, secure modes, binary upload/file storage, wallet or payment endpoints, transactions, external networking, other services, and deployment. This runs the actual Micro Express app behind test-only TLS, not the production listener or proxy setup.
