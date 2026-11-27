# Wave 002: isolated Micro regression

Run from the repository root with Node v22.22.2 and OpenSSL:

```sh
npm --prefix services/micro ci --ignore-scripts
node services/micro/test/wave002/run.cjs
```

On macOS the install populates the default npm cache for the sandboxed offline
install. Linux requires `/usr/bin/python3` and `libseccomp.so.2` and uses the
locked installed dependencies from the checkout. The fixture does not install
packages or download anything during Linux regression.

The runner writes one redacted JSON report to stdout. Exit `0` means all checks passed; exit `1` means a check failed or the run was interrupted. A failed contract stops the sequence and marks the remaining contracts skipped. The report contains check names and HTTP statuses, not response bodies, request payloads, identities, IDs, credentials, private paths, or process logs.

## Boundaries

- The runner copies Micro's source and npm manifest/lock into a private, disposable directory under `services/micro`. It uses a clean home and temp directory, and no project `.env`. On macOS it runs `npm ci --offline --ignore-scripts --no-audit --no-fund` under a sandbox that denies networking and access to write outside the disposable directory. The existing npm cache is read-only; the working tree's `node_modules` is not used or replaced on macOS. On Linux the child uses a link to the checkout's installed dependencies and its syscall filter denies outbound `connect(2)`, verified by a startup probe. Linux does not impose the macOS write sandbox.
- A new JWT secret and local CA and TLS identity are created for each run. The child uses a private IPC channel for readiness and shutdown, and listens on an OS-assigned IPv4 loopback port. Requests pin the certificate and verify its loopback identity; a certificate not trusted by the client is rejected before any credentials are sent. The child binds explicitly to IPv4 loopback. The macOS sandbox restricts network bind and inbound traffic to loopback. No other service is started.
- The runner reaps each exact child; shutdown must acknowledge that HTTP and SQLite are closed and exit normally with code `0`. It starts a second isolated process against the same throwaway SQLite file to verify persistence, then removes the run directory. If a child does not respond, forced termination is a failure, not a clean exit. If it cannot be reaped, the run directory is retained and cleanup is marked failed.
- Coverage: ordinary auth and refresh, duplicate and invalid auth, missing credentials on selected `requireAuth` routes, profile update, contacts, block/unblock, authorized direct-conversation creation and reuse, membership-checked ordinary sends and paginated history, group membership, group plaintext messages and message actions, attachment metadata and metadata-only state, and persistence after restart.
- Out of scope: legacy secure-session setup, secure modes, binary upload/file storage, wallet or payment endpoints, transactions, external networking, other services, and deployment. This runs the actual Micro Express app behind test-only TLS, not the production listener or proxy setup.
