# GlowTalk API Specification

This is the current working API contract for the one-machine GlowTalk build.

## One-machine local service bases
- Micro: `http://127.0.0.1:3100`
- Heavy API: `http://127.0.0.1:4100`
- Heavy Watcher: `http://127.0.0.1:4160`
- Dashboard: `http://127.0.0.1:5200`

These internal service ports are localhost-only and are not intended for direct public exposure.
Use an Nginx HTTPS reverse proxy later for authenticated public routes.
The dashboard is the only service intended for future public reverse-proxy exposure in this milestone, and it must proxy safe summaries only.

## Dashboard (`127.0.0.1:5200`)

### `GET /`
Returns the mobile-first GlowTalk dashboard HTML.

### `GET /health`
Returns dashboard health metadata.

Current fields include safe booleans only:
- `adminMode`
- `adminTokenRequired`
- `dbConnected`

### `GET /api/status/all`
Returns a server-side safe summary of internal service health.

Behavior:
- calls Micro `/status`, Heavy API `/status`, and Heavy Watcher `/status` from the dashboard server
- returns only safe fields such as service label, online/offline, port, response time, and uptime
- does **not** return `.env` data, database paths, watcher accounts, internal tokens, or secrets
- requires loopback-local dashboard access by default, or `x-dashboard-admin-token` when token mode is enabled
- is read-rate-limited with configurable dashboard env vars

### `GET /api/regressions/summary`
Returns a safe saved regression summary for the dashboard.

Behavior:
- does not run long regression scripts on page load
- reads the latest saved summary file if present
- otherwise falls back to last-known passing state messaging
- uses the same dashboard access control as `/api/status/all`

### `GET /api/snapshot`, `GET /api/meta`, `GET /api/search`, `POST /api/action`
Protected dashboard API surface.

Rules:
- all dashboard API routes require local admin access by default
- when `DASHBOARD_REQUIRE_ADMIN_TOKEN=1`, callers must supply `x-dashboard-admin-token`
- `POST /api/action` is separately rate-limited and must never be left publicly writable

### `GET /api/secure-message-test/status`
Returns the current dashboard-safe status for the Secure Message Network Test panel.

Behavior:
- separates TESTNET from PUBLIC/LIVE status explicitly
- returns only safe display fields such as shortened wallet keys, amount, fee estimate, payment-intent/message ids, tx hash, ledger, and checklist state
- never returns secrets or private keys
- may return a locally signable unsigned PUBLIC transaction envelope for operator review/copying

### `POST /api/secure-message-test/testnet`
Runs the TESTNET secure-message-linked payment harness through the existing verified payment-submit path.

Behavior:
- local-admin only
- may generate/fund fresh TESTNET wallets locally, register them on Micro, create a payment intent, prepare unsigned TESTNET payment XDR, sign/submit locally through the CLI, send a txHash-bound secure message, verify decrypt, verify wrong-`txHash` failure, and verify audit linkage
- keeps signing local only and never stores private keys on Micro or Heavy

### `POST /api/secure-message-test/public/prepare`
Prepares the PUBLIC/LIVE secure-message-linked payment harness without submitting a real transaction.

Behavior:
- local-admin only
- requires preconfigured PUBLIC source/destination wallet public keys on the dashboard host
- creates/refreshes a PUBLIC payment intent and returns a locally signable unsigned transaction envelope plus amount/fee/wallet review details
- does **not** submit any transaction

### `POST /api/secure-message-test/public/confirm`
Confirms and completes the PUBLIC/LIVE secure-message-linked payment harness only after explicit operator confirmation.

Rules:
- local-admin only
- requires exact confirmation phrase `LIVE SECURE TEST`
- requires a locally signed PUBLIC transaction envelope from the operator; the dashboard does not sign and never receives a private key
- submits only after confirmation, then records payment/audit linkage, sends the txHash-bound secure message, verifies decrypt, verifies wrong-`txHash` failure, and checks audit linkage

### `GET /api/dashboard`
Returns safe dashboard content metadata for the UI:
- overview/phase labels
- module completion cards
- secure-flow explainer content
- wallet/testnet status summary
- contacts/identity summary
- roadmap items

## Phase 3A planning status
The routes in the later Phase 3A section below are **planned backend additions only**.
They are not yet live endpoints in the current scaffold.
They are documented here so identity, contacts, and groups can be implemented without drifting away from the current auth, wallet, payment, secure-message, and watcher boundaries.

## Current backend hardening baseline
All backend services now include:
- `helmet`
- `compression`
- `express-rate-limit`
- structured logging via `pino`
- request payload validation via `zod`
- auth groundwork via `bcryptjs` + JWT
- invalid-JSON rejection with JSON error responses
- secret/token/XDR redaction in structured logs
- safe status payloads that expose health/config booleans instead of raw secret-bearing config

## Micro Node (`127.0.0.1:3100`)

### `GET /`
Returns basic service metadata.

### `GET /status`
Canonical health endpoint.

### `GET /health`
Backward-compatible alias for `/status`.
Returns the same JSON payload.

### `POST /message/send`
Create a new plaintext/test message.

Rules:
- JWT required
- message send is rejected when either user has blocked the other via `blocked_users`
- Micro applies the shared interaction guard via reusable block helpers (`hasBlocked`, `hasEitherBlocked`, `assertCanInteract`)
- sender must match the authenticated JWT user
- sender and recipient must both be active members of the existing conversation
- direct conversations require exactly two participants
- route is rate-limited with configurable env vars

Request body:
```json
{
  "conversationId": "conversation-public-uuid",
  "sender": "alice",
  "recipient": "bob",
  "body": "Hello",
  "messageType": "text",
  "encryptionMode": "plaintext",
  "replyToMessagePublicId": "optional-uuid",
  "metadata": {}
}
```

Notes:
- `replyToMessagePublicId` is optional
- when `replyToMessagePublicId` is present, JWT auth is required and the referenced message must be in the same conversation and visible to the caller

Response:
```json
{
  "ok": true,
  "message": {
    "id": 4,
    "publicId": "uuid"
  }
}
```

### `GET /message/poll?recipient=bob&sinceId=0&limit=50`
Returns messages for a recipient, newest last.

Authorization rules:
- JWT required
- `recipient` must match the authenticated user's `publicId` or username
- rows are filtered to messages the authenticated user is actually allowed to see
- secure envelope metadata is never returned from this route without authenticated recipient access

Rows now include:
- legacy numeric `id`
- UUID-style `publicId`
- reply metadata: `replyToMessagePublicId`, `replyPreview`, `replySenderUserPublicId`
- edit metadata: `editedAt`, `editedByUserPublicId`, `editCount`
- delete metadata: `deletedForEveryone`, `deletedForEveryoneAt`, `deletedByUserPublicId`
- viewer-local state: `ownState.deletedForMe`, `ownState.deletedForMeAt`
- `reactions` metadata rows

Visibility rules:
- messages marked `deleted_for_me` are omitted for that viewer only
- messages marked delete-for-everyone remain in the timeline as `[deleted message]`
- secure reply previews stay redacted as `[secure message]` or `[secure group message]`
- replies to deleted messages render `[deleted message]`

Older rows created before UUID normalization may still have `publicId: null`.

### `POST /message/:messagePublicId/edit`
Edits one plain/non-secure message body.

Rules:
- JWT required
- sender only
- secure messages cannot be edited server-side
- delete-for-everyone rows cannot be edited
- group edits still require active group membership

Fields:
- `body`

### `POST /message/:messagePublicId/delete-for-me`
Hides one message for the authenticated viewer only.

Rules:
- JWT required
- caller must still be authorized to view the message when the action is made
- row is not physically deleted
- other viewers still see the message normally

### `POST /message/:messagePublicId/delete-for-everyone`
Redacts one message for all authorized viewers.

Rules:
- JWT required
- sender may always redact their own message
- group owner/admin/moderator may redact group messages when they already have membership authority
- row is not physically deleted
- current timeline preview becomes `[deleted message]`
- secure envelope reads are suppressed to metadata-only placeholder form after delete-for-everyone

### `POST /message/:messagePublicId/reaction`
Adds or replaces the caller's one reaction on a message.

Rules:
- JWT required
- caller must be authorized to view the message
- one reaction per user per message
- reaction must be a short safe string/emoji without control characters

Fields:
- `reaction`

### `DELETE /message/:messagePublicId/reaction`
Removes the caller's reaction from a message.

Rules:
- JWT required
- caller must be authorized to view the message

### `POST /auth/register`
Registers a user account.

Fields:
- `email`
- `username`
- `displayName`
- `password`

Returns:
- `accessToken`
- `refreshToken`
- `user`

### `POST /auth/login`
Logs in with:
- `emailOrUsername`
- `password`
- `devicePublicId` optional

Returns:
- `accessToken`
- `refreshToken`
- `user`

### `POST /auth/refresh`
Accepts `refreshToken` and returns a fresh access token.

### `POST /auth/logout`
Groundwork logout endpoint.
Current behavior revokes the refresh session and clears CLI-local token storage; it does not yet blacklist already-issued access JWTs.

### `GET /auth/me`
Protected by `requireAuth`.
Returns the authenticated user.

### `POST /device/register`
Registers a simulated device identity using public keys only.

Fields:
- `userId`
- `deviceLabel`
- `deviceType`
- `platform`
- `publicIdentityKey`
- `publicSigningKey`
- `publicEncryptionKey`
- `keyVersion`
- `trustStatus`

Allowed `trustStatus`:
- `trusted`
- `untrusted`
- `revoked`

No private keys are accepted or stored.

Device registration supports either:
- explicit `userId` in the request body
- authenticated JWT user when `userId` is omitted

### `GET /device/:publicId`
Returns one device record.

Authorization rules:
- authenticated owner only
- valid internal service token may read when needed for internal flows
- non-production dev fallback remains allowed for legacy scaffold/simulation use
- response includes `lifecycle: legacy_simulation_route`

### `GET /device/user/:userId`
Returns all known devices for a user.

Authorization rules match `GET /device/:publicId`.

### `POST /device/:publicId/revoke`
Marks a device as revoked.

Authorization rules match `GET /device/:publicId`.

### `POST /device/:publicId/rotate-keys-sim`
Simulates device key rotation by revoking the old device row and creating a new trusted device row with incremented `keyVersion`.

Authorization rules match `GET /device/:publicId`.

### `POST /conversation/create`
Creates a conversation record.

Fields:
- `type`
- `title`
- `createdByUserId`
- `recipientUserPublicId` for ordinary direct conversations

Use the authenticated creator's ID. The trusted internal service may provision for a registered creator. For an ordinary direct conversation, send a different registered user's public ID as `recipientUserPublicId`. Micro checks blocking and creates both memberships atomically. If the pair already shares an active direct conversation, it returns that conversation.

The result is `{ ok, created, conversation }` with HTTP 201 for creation and HTTP 200 for reuse. The legacy device-membership setup flow omits the recipient.

Allowed `type`:
- `direct`
- `group`
- `secure_direct`
- `secure_group`

### `GET /conversations`
Returns the authenticated user's active conversation list with chat-list UX metadata.

Rules:
- JWT required
- includes direct and group-backed conversations where the viewer is an active member
- excludes archived conversations by default unless `includeArchived=true`
- supports `type=direct|group|all`
- sorted pinned-first, then `lastMessageAt` descending

Per-conversation UX metadata:
- `lastMessageAt`
- `lastMessagePreview`
- `lastMessageType`
- `lastSenderUserPublicId`
- `unreadCount`
- `isPinned`
- `isMuted`
- `isArchived`

Secure preview safety:
- secure direct preview is always `[secure message]`
- secure group preview is always `[secure group message]`
- delete-for-everyone preview is always `[deleted message]`
- delete-for-me is viewer-local and hidden from that viewer's list/timeline reads only
- no secure plaintext, envelope data, keys, or secrets are returned
- if the latest non-secure message has no body preview but does have attachment metadata, preview falls back to `[image]`, `[video]`, `[audio]`, `[document]`, or `[file]`
- deleted attachments do not create preview placeholders
- failed attachment-only replies/previews may fall back to `[file unavailable]` only when no safer body/attachment preview exists

### `GET /conversation/:publicId`
Returns one conversation plus active-member summary and the viewer's own conversation UX state.

Detail metadata includes:
- conversation metadata
- safe direct/group summary metadata
- `activeMemberCount`
- `lastMessageAt`
- `lastMessagePreview`
- `lastMessageType`
- `lastSenderUserPublicId`
- `unreadCount`
- `isPinned`
- `isMuted`
- `isArchived`

### `GET /conversation/user/:userId`
Legacy active membership list for the authenticated user or trusted internal service. New UX list reads should prefer `GET /conversations`.

### `GET /conversation/:publicId/messages`

Returns `{ ok, messages }` for an active member of an ordinary direct conversation. It includes visible incoming and outgoing plaintext text messages exchanged by the pair in ascending ID order. Use the largest returned ID as the next exclusive `sinceId` cursor. Defaults are `sinceId=0` and `limit=50`. The maximum limit is 200.

### `GET /search/conversations`
Returns the authenticated user's searchable conversation list.

Rules:
- JWT required
- searches only conversations where the viewer is currently authorized
- supports safe filters: `q`, `participant`, `group`, `type=direct|group|all`, `archived`, `pinned`, `limit`
- conversation matches come from title, group name/description, and participant profile metadata only
- secure plaintext is never searched or exposed

### `GET /search/messages`
Returns message search results visible to the authenticated viewer.

Rules:
- JWT required
- optional scope filters: `conversationPublicId`, `groupPublicId`, `senderUserPublicId`, `recipientUserPublicId`
- optional metadata filters: `txHash`, `paymentIntentPublicId`, `secure`, `hasAttachments`, `dateFrom`, `dateTo`, `limit`
- plain/non-secure messages may match `q` against body text plus safe metadata
- secure messages never match decrypted/plaintext content
- secure messages may match only safe metadata: message id, conversation, sender, recipient, timestamps, `txHash`, payment-linkage ids, and attachment presence
- secure results return redacted preview/body markers only (`[secure message]` / `[secure group message]`)
- non-members and removed group members are denied when search is explicitly scoped to an inaccessible conversation/group

### `GET /search/attachments`
Returns attachment metadata search results visible to the authenticated viewer.

Rules:
- JWT required
- optional scope filters: `conversationPublicId`, `groupPublicId`, `messagePublicId`
- optional metadata filters: `q`, `attachmentType`, `mimeType`, `fileName`, `dateFrom`, `dateTo`, `limit`
- search matches metadata only: filename, MIME type, attachment type, parent message id, conversation/group scope, and dates
- no file content, secure plaintext, local paths, or storage internals are indexed or returned

### `POST /conversation/:publicId/read`
Marks the authenticated viewer's conversation read state.

Fields:
- `lastReadMessagePublicId` optional

Rules:
- JWT required
- viewer must be an active conversation/group member
- updates `last_read_message_public_id` when supplied
- updates `last_read_at`
- unread count becomes zero through that message boundary

### `POST /conversation/:publicId/pin`
### `POST /conversation/:publicId/unpin`

### `POST /message/:messagePublicId/attachments/metadata`
Creates metadata-only attachment rows for an existing message.

Rules:
- JWT required
- caller must be allowed to access/send in the parent conversation
- metadata only; binary upload is rejected
- no filesystem path exposure
- secure-message attachment content remains future work
- secure-message attachment metadata must use `encryptionMode=secure_envelope_future`

Fields:
- `attachmentType` = `image|video|audio|document|file`
- `fileName`
- `mimeType`
- `fileSizeBytes`
- `storageStatus` = `metadata_only|pending_upload|uploaded|failed|deleted`
- `encryptionMode` = `none|secure_envelope_future`

### `GET /message/:messagePublicId/attachments`
Returns metadata-only attachment rows for one message.

Rules:
- JWT required
- caller must be allowed to access the parent conversation
- no file content is returned

### `GET /conversation/:publicId/attachments`
Returns metadata-only attachment rows for one conversation.

Rules:
- JWT required
- active conversation/group membership required
- supports optional `type=image|video|audio|document|file`
- supports optional `limit`
- secure-message-linked rows remain metadata-safe only

### `GET /attachment/:attachmentPublicId`
Returns one metadata-only attachment detail row.

Rules:
- JWT required
- caller must be allowed to access the parent conversation/group
- no file content, local paths, or private storage internals are returned

### `POST /attachment/:attachmentPublicId/state`
Updates attachment lifecycle metadata only.

Allowed `storageStatus` transitions:
- `metadata_only -> pending_upload`
- `metadata_only -> deleted`
- `pending_upload -> uploaded`
- `pending_upload -> failed`
- `pending_upload -> deleted`
- `failed -> pending_upload`
- `uploaded -> deleted`

Rejected transitions:
- `metadata_only -> uploaded`
- `failed -> uploaded`
- `uploaded -> pending_upload`
- `deleted -> *`

Rules:
- JWT required
- uploader or conversation/group owner/admin only
- multipart/binary upload is rejected
- `uploaded` is metadata simulation only
- `deleted` means soft-deleted metadata, not physical file deletion
- `storageRef` / `thumbnailRef` must be null or safe simulated placeholders only

### `GET /attachment/:attachmentPublicId/state-history`
Returns metadata-only lifecycle history for one attachment.

Fields:
- `attachmentPublicId`
- `fromStatus`
- `toStatus`
- `changedByUserPublicId`
- `failureReason`
- `createdAt`
### `POST /conversation/:publicId/mute`
### `POST /conversation/:publicId/unmute`
### `POST /conversation/:publicId/archive`
### `POST /conversation/:publicId/unarchive`
Per-user conversation state controls.

Rules:
- JWT required
- only the viewer's own state row is mutated
- no effect on other users

### `POST /conversation/:publicId/member/add`
Adds or re-activates a user/device membership.

Requires the authenticated conversation creator or trusted internal service. Existing direct conversations cannot admit a third user. Group-backed membership uses the group APIs.

Fields:
- `userId`
- `devicePublicId`
- `role`
- `status`

Allowed `role`:
- `owner`
- `admin`
- `member`

Allowed `status`:
- `active`
- `left`
- `removed`

### `POST /conversation/:publicId/member/remove`
Marks a user/device membership as removed.

Requires the authenticated conversation creator or trusted internal service. Accounts added through ordinary direct creation are independent of device membership.

### `POST /secure-session/create`
Creates a legacy-compatible secure conversation session bound to explicit devices and conversation membership.

Rules:
- secure session creation is rejected when either user has blocked the other via `blocked_users`
- this is enforced as a pre-flight interaction check only; session/encryption internals are unchanged
- authenticated sender may create it for their own user id
- valid internal service token may create it for internal scaffolding flows
- non-production dev fallback remains allowed for legacy scaffold/simulation use
- response includes `lifecycle: legacy_simulation_route`
- new device-originated flows should prefer `POST /secure-session/establish`

Fields:
- `conversationPublicId`
- `senderUserId`
- `recipientUserId`
- `senderDevicePublicId`
- `recipientDevicePublicId`
- `sessionMode`
- `sessionVersion`
- `algorithmSuite`
- `keyAgreementMode`
- `status`
- `rotationIntervalHours`
- `rotationMessageLimit`
- `expiresAt`

Allowed `sessionMode`:
- `standard`
- `glowtalk_secure`
- `premium_hybrid_simulated`

Allowed `algorithmSuite`:
- `AES-256-GCM-HKDF-SHA256`
- `FUTURE_X25519_MLKEM768_AES256GCM`

Allowed `keyAgreementMode`:
- `dev_shared_secret_sim`
- `device_x25519_hkdf_v1`
- `x25519_future`
- `hybrid_x25519_mlkem768_future`

`device_x25519_hkdf_v1` rules:
- both devices must expose X25519 public encryption keys
- Micro stores public device keys only and never stores the derived session secret
- the CLI derives the shared session secret locally from the authenticated device's private key plus the peer device's public key, then runs the existing HKDF + AES-256-GCM message flow on top
- authenticated CLI use should be bound to a device via `auth-login --device <devicePublicId>` so wrong-device decrypt attempts fail before plaintext release

Allowed `status`:
- `active`
- `expired`
- `revoked`
- `rotated`

### `POST /secure-session/establish`
Creates a device-originated direct secure session.

Rules:
- JWT required
- authenticated sender must match `senderUserId`
- both participant devices must be trusted active conversation members
- negotiated session secret material is derived locally on each device and is never posted to Micro
- response includes `lifecycle: device_originated_secure_session_v1`

Additional fields:
- `rotationIntervalHours`
- `rotationMessageLimit`
- `establishedByDevicePublicId`
- `establishmentMethod`

### `GET /secure-session/:publicId`
Returns one secure session.

Authorization rules:
- authenticated direct participant or authenticated conversation member only
- valid internal service token may read when needed internally
- non-production dev fallback remains allowed for legacy scaffold/simulation use
- response includes `lifecycle: legacy_simulation_route`

Validation rules now enforced at session creation:
- sender device must exist
- recipient device must exist
- both devices must be `trusted`
- conversation must exist
- both devices must be active conversation members
- revoked/untrusted devices are rejected

Stored secure-session identity fields now include:
- `conversationPublicId`
- `senderDevicePublicId`
- `recipientDevicePublicId`
- `rotationParentSessionPublicId`
- `establishedByDevicePublicId`
- `establishmentMethod`
- `rotationIntervalHours`
- `rotationMessageLimit`
- `rotationReason`
- `healthState`
- `messageCount`
- `sentMessageCount`
- `decryptedMessageCount`
- `lastUsedAt`
- `rotationDueAt`
- `rotatedAt`
- `rotatedFromSessionPublicId`
- `rotatedToSessionPublicId`
- `revokedReason`
- `effectiveStatus`
- `recoveryState`
- `isUsable`
- `lineage.rootSessionPublicId`
- `lineage.chain[]`

Device-derived compatibility rules:
- existing `dev_shared_secret_sim` sessions remain valid and decryptable with the legacy `--session-secret` CLI path
- `device_x25519_hkdf_v1` sessions require no server-side secret storage and remain device-bound because the derived secret is recreated locally from the participating devices each time
- session lifecycle automation is metadata-only: Micro never receives plaintext session secrets
- session health states now apply on reads/lists:
  - `healthy`
  - `aging`
  - `rotation_due`
  - `rotated`
  - `expired`
  - `compromised`
- deterministic recovery states now apply on reads/use:
  - `valid`
  - `rotated`
  - `expired`
  - `revoked_device`
- message-count and time-based rotation thresholds are stored as metadata (`messageCount`, `rotationMessageLimit`, `rotationDueAt`) and preserve lineage when they create successor sessions

### `GET /secure-session/conversation/:conversationPublicId`
Returns secure sessions for a conversation.

Authorization rules match the authenticated conversation viewer model above, with the same internal-token/dev-fallback legacy exceptions.

### `POST /secure-session/:publicId/revoke`
Marks a secure session as `revoked`.

Authorization rules match `GET /secure-session/:publicId`.

### `POST /secure-session/:publicId/rotate-sim`
Simulates legacy-compatible session rotation by creating a new active session row, marking the old one `rotated`, and linking both rows with lineage metadata.

Authorization rules match `GET /secure-session/:publicId`.

Response includes:
- `oldSessionPublicId`
- `newSessionPublicId`
- `sessionVersion`

### `POST /secure-session/:publicId/rotate`
Rotates a device-originated or device-bound direct secure session.

Rules:
- JWT required
- existing session must still be usable (`active`, not expired, no revoked/untrusted participant device)
- allowed `rotationType`: `manual`, `security_event`, `device_change`, `message_count`, `time_based`
- old session becomes `rotated`
- replacement session increments `sessionVersion`
- rotation metadata now includes `rotationReason`, `rotatedAt`, and `rotatedFromSessionPublicId`
- device-change rotation may replace the sender or recipient device public id while preserving ciphertext-only Micro storage boundaries
- automatic successor rotation uses the same metadata path when time-based or message-count thresholds are reached

### `POST /secure-message/simulate`
Stores a simulated GlowTalk Secure encrypted message envelope.

Rules:
- JWT required
- sender must match the authenticated JWT user
- secure-message creation is rejected when either user has blocked the other via `blocked_users`
- this is enforced before envelope storage; encryption/transport internals are unchanged
- when a linked direct secure session is present, Micro updates metadata-only lifecycle counters (`messageCount`, `sentMessageCount`, `lastUsedAt`) and may return `autoRotation` metadata if a successor session is created
- invalid `ttlMode`, malformed `txHash`, and unsupported secure binding metadata are rejected before envelope storage
- route is rate-limited with configurable env vars

This is groundwork only.

It does **not** perform:
- real Stellar signing
- live transaction submission
- premium subscription gating

Request body:
```json
{
  "conversationId": "conv-001",
  "sender": "alice",
  "recipient": "bob",
  "secureSessionPublicId": "optional-session-public-id",
  "ciphertext": "base64...",
  "txHash": "hex-transaction-hash",
  "messageSalt": "base64...",
  "nonce": "base64...",
  "authTag": "base64...",
  "algorithm": "aes-256-gcm",
  "secureMode": "glowtalk_secure",
  "sessionMode": "standard-session-simulated",
  "anchorType": "micro-payment-recipient",
  "ttlMode": "24h",
  "metadata": {
    "source": "client-cli",
    "warning": "txHash is a public anchor, not the only secret"
  }
}
```

Allowed `ttlMode` values:
- `24h`
- `3h`
- `1h`
- `10m`
- `after_decrypt`

Stored envelope fields:
- `secureSessionPublicId`
- `conversationPublicId`
- `senderDevicePublicId`
- `recipientDevicePublicId`
- `sessionMode`
- `sessionVersion`
- `algorithmSuite`
- `keyAgreementMode`
- `txHash`
- `messageSalt`
- `nonce`
- `authTag`
- `algorithm`
- encrypted payload/ciphertext
- `expiresAt`
- `ttlSeconds`
- `deleteAfterDecrypt`
- `decryptedAt`
- `deletedAt`
- `deletionReason`
- metadata `ttl_mode`

### `GET /secure-message/:publicId`
Returns a secure message envelope by public ID.

Authorization rules:
- JWT required
- secure direct envelopes are limited to authenticated direct participants / conversation members
- secure group envelopes are limited to authenticated active group members with messaging access
- no secure envelope metadata is returned to unauthenticated callers or authenticated outsiders

Response includes:
- `publicId`
- `sender`
- `recipient`
- `secureSessionPublicId`
- `txHash`
- `messageSalt`
- `nonce`
- `authTag`
- `algorithm`
- `secureMode`
- `ciphertext`
- `sessionMode`
- `sessionVersion`
- `expiresAt`
- `ttlSeconds`
- `ttlMode`
- `deleteAfterDecrypt`
- `decryptedAt`
- `deletedAt`
- `deletionReason`
- `lifecycleStatus` (`active`, `expired`, `deleted_after_decrypt`, `deleted`)

Behavior:
- expired secure messages return placeholder body `[expired secure message]` and suppress ciphertext
- deleted-after-decrypt secure messages return placeholder body `[deleted message]` and suppress ciphertext
- decrypt attempts against expired/deleted secure messages are denied before plaintext release

### `POST /secure-message/:publicId/decrypt-ack`
Recipient-only secure decrypt acknowledgement.

Behavior:
- marks `decryptedAt` on first successful decrypt
- if the message was sent with `ttlMode=after_decrypt`, it also marks `deletedAt` + `deletionReason=deleted_after_decrypt`
- decrypt acknowledgement also updates linked secure-session lifecycle counters (`messageCount`, `decryptedMessageCount`, `lastUsedAt`) and may return `autoRotation` metadata when a successor session is created
- returns the updated secure-message lifecycle view

### `POST /messages/secure/cleanup-expired`
Internal/admin cleanup endpoint for expired secure messages.

Rules:
- internal-write access only
- soft-marks expired secure messages with `deletedAt` + `deletionReason=expired`
- does not hard-delete rows or audit/payment linkage

## Phase 3A / 3B / 3C identity backend additions

Profiles, contacts, block enforcement, and the first groups backend slice are now implemented on Micro + CLI.

### Profiles

#### `GET /profile/:username`
Returns a public-safe profile view by canonical username.

Behavior:
- respects `discoverability`
- returns only public profile fields: `username`, `displayName`, `profilePhotoUrl`, `bio`, `statusText`, `discoverability`
- does not expose wallet/device/subscription/auth/session data
- non-public profiles return `403` for non-owners on this route

#### `GET /profile/user/:userPublicId`
Returns a profile by user public ID.

Behavior:
- lazily creates a default profile for legacy users if one does not exist yet
- owner receives full profile metadata
- non-owner receives the same privacy-filtered public-safe profile shape

#### `POST /profile/update`
Updates owner profile fields.

Allowed fields:
- `username`
- `displayName`
- `profilePhotoUrl`
- `bio`
- `statusText`
- `discoverability`
- `walletVisibility`
- `lastSeenVisibility`

Rules:
- users can update only their own profile
- username uniqueness is enforced by lower-case canonical form
- reserved names are blocked

### Contacts

#### `POST /contacts/request`
Creates a contact request.

Accepted fields:
- `recipientUserPublicId` or
- `recipientUsername`

Rules:
- JWT required
- requester cannot target self
- recipient must exist
- recipient discoverability of `private`/`nobody` rejects the request
- duplicate pending requests in either direction are rejected
- existing active contacts are rejected
- requests are rejected when either user has blocked the other

#### `GET /contacts/requests/incoming`
Returns owner-scoped inbound contact requests for the authenticated user.

Behavior:
- JWT required
- returns request rows with `id`, sender/recipient user ids, `status`, timestamps, direction, and a privacy-safe `counterpartyProfile`

#### `GET /contacts/requests/outgoing`
Returns owner-scoped outbound contact requests for the authenticated user.

Behavior:
- JWT required
- returns the same request shape as the incoming list

#### `POST /contacts/request/accept`
Accepts an inbound contact request.

Fields:
- `id`

Rules:
- JWT required
- only the request recipient may accept
- only pending requests may transition
- successful acceptance creates or re-activates reciprocal owner-scoped contact rows for both users
- acceptance is blocked when either user has blocked the other

#### `POST /contacts/request/reject`
Rejects an inbound contact request.

Fields:
- `id`

Rules:
- JWT required
- only the request recipient may reject
- only pending requests may transition

#### `POST /contacts/request/cancel`
Cancels an outbound contact request.

Fields:
- `id`

Rules:
- JWT required
- only the request sender may cancel
- only pending requests may transition

#### `POST /contacts/block`
Creates or confirms an owner-scoped block relationship.

Accepted fields:
- `targetUserPublicId` or
- `targetUsername`
- optional `reason`

Behavior:
- JWT required
- caller cannot block self
- duplicate block is idempotent/safe
- new contact requests between the two users are blocked while the block exists
- acceptance of pending contact requests between the two users is blocked while the block exists
- does not expose wallet, device, auth, or payment internals

#### `POST /contacts/unblock`
Removes an owner-scoped block relationship if present.

Accepted fields:
- `targetUserPublicId` or
- `targetUsername`

Behavior:
- JWT required
- caller cannot unblock self
- unblocking a non-blocked user is handled safely and returns `removed: false`

#### `GET /contacts/blocked`
Returns the authenticated user's blocked-user list.

Behavior:
- JWT required
- owner-scoped only
- returns privacy-safe profile serialization only for blocked users

#### `GET /contacts`
Returns the authenticated user's active contact list.

Behavior:
- JWT required
- owner-scoped only
- returns active rows only
- each row includes owner-local metadata (`nickname`, `favourite`, `muted`, `blocked`, `status`) plus a privacy-safe profile view

#### `GET /contacts/:userPublicId`
Returns one active owner-scoped contact row.

Behavior:
- JWT required
- only the caller's own contact row may be fetched
- non-contacts and removed contacts return `404`
- response includes only privacy-safe profile serialization for the counterparty profile

#### `POST /contacts/:userPublicId/remove`
Marks one owner-scoped contact row as `removed`.

Behavior:
- JWT required
- owner-scoped only
- contact rows are not deleted
- removed rows no longer appear in `GET /contacts`

#### `POST /contacts/:userPublicId/mute`
Sets owner-local mute state to `true` on one active contact.

#### `POST /contacts/:userPublicId/unmute`
Sets owner-local mute state to `false` on one active contact.

#### `POST /contacts/:userPublicId/favourite`
Sets owner-local favourite state to `true` on one active contact.

#### `POST /contacts/:userPublicId/unfavourite`
Sets owner-local favourite state to `false` on one active contact.

#### `POST /contacts/:userPublicId/nickname`
Sets an owner-local nickname on one active contact.

Accepted fields:
- `nickname`

### Groups

#### `POST /groups/create`
Creates the first live group wrapper around the existing conversation system.

Accepted fields:
- `name`
- optional `description`
- optional `avatarUrl`
- optional `privacy` (`invite_only` only in Step 1)
- optional `groupType` (`standard` only in Step 1)

Behavior:
1. JWT required
2. create exactly one backing conversation row with type `group`
3. create group row linked permanently by `conversationPublicId`
4. create creator membership with role `owner`
5. create the matching active `conversation_members` projection row for that owner

#### `GET /groups/mine`
Returns the authenticated user's active groups.

Behavior:
- JWT required
- owner-scoped to the authenticated user's active memberships only
- returns group metadata, active member count, viewer membership, and privacy-safe member profiles

#### `GET /groups/:groupId`
Returns one active-member-visible group.

Behavior:
- JWT required
- active membership required
- returns only privacy-safe profile data for members

#### `GET /groups/:groupId/members`
Returns active members for one active-member-visible group.

Behavior:
- JWT required
- active membership required
- returns the caller's active membership plus privacy-safe active member rows

#### `GET /groups/:groupId/conversation`
Returns the backing-conversation alignment summary for one active-member-visible group.

Behavior:
- JWT required
- active membership required
- safely backfills a missing backing conversation or missing projected `conversation_members` rows for active members
- returns `groupId`, `conversationPublicId`, `activeGroupMemberCount`, `activeConversationMemberCount`, and `aligned`
- returns `aligned: false` instead of silently rewriting unexpected non-group-managed conversation membership rows

#### `POST /groups/:groupId/message/send`
Sends one normal non-secure group message through the group's backing conversation.

Fields:
- `body`
- `replyToMessagePublicId` optional

Rules:
- JWT required
- active group membership required; authorization comes from `group_members`, not just projected `conversation_members`
- group must already have exactly one backing conversation
- backing conversation alignment is checked before send, with safe repair for missing expected projection rows only
- removed/left users cannot send
- send is blocked if the sender currently fails `assertCanInteract(...)` against any other active group member
- message is stored through the existing conversation/message table path, not a second group-only transport
- stored message is marked with `conversationPublicId`, `groupPublicId`, `senderUserPublicId`, `messageType: group_plain`, and `secureMode: none`

#### `GET /groups/:groupId/messages`
Lists messages for one group from its backing conversation.

Behavior:
- JWT required
- active group membership required; inactive users are denied conservatively even for historical messages
- authorization comes from `group_members`, not just projected `conversation_members`
- returns only messages stored on the backing conversation for that group
- includes privacy-safe sender profile fields when a profile exists
- includes reply metadata, reactions, edit metadata, delete metadata, and viewer-local own-state where safe
- messages hidden with delete-for-me are omitted for that viewer only
- delete-for-everyone rows render `[deleted message]`
- this is normal/non-secure group messaging only; no secure-group guarantees are claimed here

#### `POST /groups/:groupId/secure-message/simulate`
Stores one simulated secure group-message envelope on the group's backing conversation.

Fields:
- `ciphertext`
- `txHash`
- `messageSalt`
- `nonce`
- `authTag`
- `algorithm` (`aes-256-gcm`)
- `secureMode` (`glowtalk_secure_group`)
- optional `secureSessionPublicId`
- optional `secureGroupSessionPublicId`
- optional `allowStaleSession` (dev/testing only; default false)

Rules:
- JWT required
- active group membership required; removed/left users cannot send
- authorization comes from `group_members`, not just projected `conversation_members`
- backing conversation alignment is checked before storage
- uses the existing conversation/message transport path only
- no plaintext is stored
- no server-side decrypt is performed
- blocked pairs still stop the send when the sender cannot currently interact with an active peer in the group
- if `secureSessionPublicId` is supplied, it must already be active and match the same backing conversation plus sender identity
- if `secureGroupSessionPublicId` is supplied, it must already be active, belong to the same group/backing conversation, and include the sender in its active metadata snapshot
- if the linked secure-group session snapshot is stale, linked send is blocked by default with `errorCode = secure_group_session_stale_rotation_required`
- stale linked sends may be force-allowed only through the dev/testing flag `allowStaleSession`; default behavior is to require rotation first

#### `POST /groups/:groupId/secure-session/create-sim`
Creates secure group-session metadata only.

Rules:
- JWT required
- conservative policy: owner/admin only in Step 7A
- active group membership + aligned backing conversation required
- creates metadata rows only; no private keys, plaintext, or real session secrets
- snapshots current active members into `secure_group_session_members`

#### `GET /groups/:groupId/secure-sessions`
Lists secure group-session metadata for one group.

Rules:
- JWT required
- active group membership required
- returns metadata only
- each session view includes:
  - `staleMemberSnapshot`
  - `driftReasons`
  - `activeMemberCount`
  - `sessionSnapshotMemberCount`
- each session view now also includes warning/prompt metadata:
  - `warnings`
  - `warningCodes`
  - `rotationRecommended`
  - `recommendedAction`
  - `viewerCanRotate`
  - `viewerPromptCode`
  - `viewerPrompt`
- list response also includes read-only summary counts:
  - `staleSessionCount`
  - `activeSessionCount`
  - `rotationRecommendedCount`

#### `GET /groups/:groupId/secure-session/:sessionPublicId`
Returns one secure group-session metadata record.

Rules:
- JWT required
- active group membership required
- returns metadata only, including current snapshot/envelope placeholder rows, drift counters, warning metadata, and viewer prompt metadata

#### `GET /groups/secure-health`
Returns global secure-group session health counts for the authenticated user's active groups.

Rules:
- JWT required
- returns safe metadata only
- response is limited to:
  - `totalSessions`
  - `activeSessions`
  - `revokedSessions`
  - `staleSessions`
  - `rotationRecommendedSessions`
- no message content, envelopes, keys, secrets, plaintext, or wallet data are returned

#### `GET /groups/:groupId/secure-health`
Returns one group's secure-session health summary.

Rules:
- JWT required
- active group membership required
- response is limited to:
  - `groupPublicId`
  - `activeSessionCount`
  - `healthySessionCount`
  - `staleSessionCount`
  - `revokedSessionCount`
  - `rotationRecommended`
  - `latestSessionVersion`

#### `GET /groups/secure-sessions-needing-rotation`
Returns metadata-only rotation recommendations across the authenticated user's active groups.

Rules:
- JWT required
- returns only:
  - `groupPublicId`
  - `sessionPublicId`
  - `version`
  - `driftReasons`
  - `recommendedAction`
- no secrets, envelopes, plaintext, or wallet data are returned

#### `POST /groups/:groupId/secure-session/:sessionPublicId/rotate-sim`
Metadata-only secure group-session rotation.

Rules:
- JWT required
- owner/admin only
- old session must be `active`
- marks old session `rotated`
- creates new `active` session with `sessionVersion + 1`
- snapshots current active group members
- no crypto rotation is performed yet
- rotation reasons may include membership drift (for example `membership_drift`)

#### Drift detection and linked-send enforcement

Secure group-session views now compare the session snapshot against current active group membership.

Minimum live drift cases:
- `member_added_after_session`
- `member_removed_after_session`
- `member_left_after_session`
- `device_changed_after_session` when trusted device snapshot drift is observable

Rules:
- group membership changes do **not** auto-rotate yet
- stale sessions stay readable as metadata
- stale sessions return warning metadata and viewer-aware rotation prompts
- linked `group-secure-send-sim --secure-group-session ...` is blocked by default until the session is rotated
- unlinked secure group simulation still works because it does not claim to rely on stale session metadata

Viewer prompt policy:
- owner/admin viewers of stale sessions see `viewerCanRotate = true` with `viewerPromptCode = rotation_available`
- non-owner/admin viewers of stale sessions see `viewerCanRotate = false` with `viewerPromptCode = rotation_required_contact_admin`
- list/get never fail solely because a session is stale

#### `POST /groups/:groupId/secure-session/:sessionPublicId/revoke`
Metadata-only secure group-session revoke.

Rules:
- JWT required
- owner/admin only
- marks session `revoked`
- marks related member/envelope metadata revoked where supported
- no server-side key destruction claim is made because no private keys are stored here

#### `GET /notifications/security`
Returns stored metadata-only security notifications for the authenticated user's active groups.

Rules:
- JWT required
- supports safe query filters:
  - `status`
  - `severity`
  - `groupPublicId`
  - `sessionPublicId`
  - `eventType`
  - `dateFrom`
  - `dateTo`
- active members only see notifications for groups they belong to
- returns stored event metadata only
- event types currently include:
  - `member_added_after_session`
  - `member_removed_after_session`
  - `member_left_after_session`
  - `device_changed_after_session`
- each record may include:
  - `id`
  - `eventType`
  - `groupPublicId`
  - `sessionPublicId`
  - `driftReasons`
  - `recommendedAction`
  - `createdAt`
  - `acknowledgedAt`
-  - `triageStatus`
-  - `severity`
-  - append-only audit timeline metadata
- notifications are not delivered/sent in this slice; they are stored/read only

#### `GET /notifications/security/resolved`
Returns only notifications whose workflow status is `resolved`.

#### `GET /notifications/security/investigating`
Returns only notifications whose workflow status is `investigating`.

#### `GET /notifications/security/:id`
Returns one visible metadata-only security notification detail view.

Rules:
- JWT required
- active group membership required for visibility
- returns only safe metadata:
  - notification metadata
  - current status / severity / triage notes
  - drift reasons
  - recommended action
  - safe group/session public references
  - append-only audit timeline (`created`, `acknowledged`, `triage_updated`)
- never returns secrets, plaintext, encrypted envelopes, wallet-private data, or internal tokens

#### `GET /notifications/security/open`
Returns only workflow-open security notifications for the authenticated user's active groups.

Rules:
- JWT required
- active group membership is required for visibility
- filters out notifications already triaged to `resolved`
- returns only safe metadata fields plus audit-history metadata

#### `GET /notifications/security/summary`
Returns dashboard-safe summary counts for visible security notifications.

Rules:
- JWT required
- limited to:
  - `counts`
  - `status`
  - `severity`
  - `recommendations`
- `counts` now include:
  - `total`
  - `open`
  - `acknowledged`
  - `investigating`
  - `resolved`
  - `highSeverity`
  - `mediumSeverity`
  - `lowSeverity`
  - `rotationRecommended`
  - `staleSessionRelated`
- no message content, envelopes, keys, secrets, plaintext, or wallet data are returned

#### `POST /notifications/security/:id/acknowledge`
Acknowledge one visible security notification.

Rules:
- JWT required
- active owner/admin on the related group required
- may set/update:
  - `acknowledgedAt`
  - `acknowledgedBy`
  - optional `triageNotes`
- may advance `triageStatus` from `new` to `acknowledged`
- preserves append-only audit history
- does not delete, auto-remediate, auto-rotate, or send notifications

#### `POST /notifications/security/:id/triage`
Update triage state on one visible security notification.

Rules:
- JWT required
- active owner/admin on the related group required
- request may set:
  - `triageStatus` (`new`, `acknowledged`, `investigating`, `resolved`)
  - `triageNotes`
  - `severity` (`low`, `medium`, `high`)
- preserves append-only audit history
- does not delete, auto-remediate, auto-rotate, or send notifications

#### `GET /dashboard/secure-health`
Optional dashboard-safe secure health summary.

Rules:
- JWT required
- limited to dashboard-safe `counts`, `status`, `recommendations`, and security-notification count metadata only
- no message content, envelopes, keys, secrets, or wallet data are returned

#### `GET /groups/:groupId/secure-messages`
Lists only simulated secure group-message envelopes for one group.

Behavior:
- JWT required
- active group membership required; removed/left users are denied conservatively
- returns encrypted envelopes only, never plaintext
- returns messages stored on the backing conversation with `secureMode: glowtalk_secure_group`
- messages hidden with delete-for-me are omitted for that viewer only
- delete-for-everyone secure rows remain visible as metadata-safe deleted placeholders
- local CLI decrypt simulation is still client-side only

#### `POST /groups/member/role`
Updates one active member role.

Fields:
- `groupId`
- `userPublicId`
- `role` (`admin` | `moderator` | `member`)

Rules:
- JWT required
- target user must already be an active member
- owner may assign `admin`, `moderator`, or `member`
- admin may assign only `moderator` or `member`
- moderator/member cannot change roles
- demoting the sole active `owner` is blocked
- assigning `owner` through this endpoint is rejected; owner transfer uses `POST /groups/owner/transfer`

#### `POST /groups/owner/transfer`
Transfers ownership to another active member.

Fields:
- `groupId`
- `newOwnerUserPublicId`

Rules:
- JWT required
- only the current active `owner` may transfer ownership
- new owner must already be an active group member
- `assertCanInteract(oldOwner, newOwner, "group_owner_transfer")` is enforced
- blocked pairs cannot transfer ownership while the block exists
- old owner is downgraded to `admin`
- group always retains at least one active `owner`

#### `POST /groups/member/remove`
Removes one active member from a group.

Fields:
- `groupId`
- `userPublicId`

Rules:
- JWT required
- target user must already be an active member
- owner may remove any active member except the sole active `owner`
- admin may remove only `moderator`/`member`
- moderator may remove only `member`
- member cannot remove others
- caller cannot remove self here; use `POST /groups/leave`
- removal marks membership `removed`, so the removed user no longer sees the group as active
- the matching group-managed `conversation_members` projection row is marked `removed`

#### `POST /groups/invite`
Creates a direct user-to-user group invite.

Accepted fields:
- `groupId`
- `inviteeUserPublicId` or
- `inviteeUsername`

Rules:
- JWT required
- only active `owner`/`admin` members may invite
- caller cannot invite self
- invitee must exist
- `assertCanInteract(inviter, invitee, "group_invite")` is enforced
- blocked users cannot be invited
- active members cannot be re-invited
- duplicate pending invites are rejected

#### `GET /groups/invites/incoming`
Returns incoming group invites for the authenticated user.

Behavior:
- JWT required
- invitee-scoped only
- includes privacy-safe inviter profile plus group summary

#### `GET /groups/:groupId/invites`
Returns group invites for one group.

Behavior:
- JWT required
- active membership required
- only active `owner`/`admin` members may list group invites
- includes invite `status`, `createdAt`, `respondedAt`, plus privacy-safe inviter/invitee profile fields

#### `POST /groups/invite/cancel`
Cancels one group invite.

Fields:
- `inviteId`

Rules:
- JWT required
- invite creator may cancel their own pending invite
- active `owner`/`admin` members may cancel any pending invite in the group
- non-pending invites return an idempotent safe response without changing state
- cancelled invites cannot later be accepted

#### `POST /groups/invite/accept`
Accepts an incoming group invite.

Fields:
- `inviteId`

Rules:
- JWT required
- only the invitee may accept
- only pending invites may transition
- blocked pairs cannot accept while the block exists
- acceptance creates or re-activates an active `group_members` row for the invitee
- acceptance also creates or re-activates the matching active group-managed `conversation_members` projection row

#### `POST /groups/invite/reject`
Rejects an incoming group invite.

Fields:
- `inviteId`

Rules:
- JWT required
- only the invitee may reject
- only pending invites may transition

#### `POST /groups/leave`
Allows an active member to leave a group.

Fields:
- `groupId`

Rules:
- JWT required
- active membership required
- leaving marks membership `left`
- the matching group-managed `conversation_members` projection row is marked `left`
- the sole active `owner` cannot leave until ownership is transferred some other way

## Current authorization rules for this slice

- profile owner rules remain owner-scoped
- contact reads remain owner-scoped
- blocked users cannot use contact/message/secure-session/secure-message/payment-intent entry flows against the blocker
- groups reuse the current conversation system rather than introducing a second message transport
- every group has exactly one permanent backing conversation through `groups.conversation_public_id`
- `group_members` is the social/governance source of truth; group-backed `conversation_members` rows are a synchronized transport projection
- direct writes to group-backed conversation membership are rejected; membership changes must flow through group APIs
- group invites reuse the shared `assertCanInteract(...)` block seam from day one
- owner transfer now reuses the same shared block seam through `group_owner_transfer`
- normal group messaging now rides the existing backing conversation transport with `group_members`-based authorization
- secure group-message simulation is now live on the existing backing conversation transport, but real secure group-session fanout remains future work
- notifications and production secure group delivery remain future work
- `algorithmSuite`
- `keyAgreementMode`
- `anchorType`
- `createdAt`

No plaintext is returned.

Security warning:
GlowTalk Secure is blockchain-anchored encryption. It is not “encrypting with a public transaction hash alone.” The security comes from combining the tx hash with private session key material and message salt.

Simulation warning:
Successful simulated decryption does not mean production E2EE is complete. It proves the envelope/key-derivation design works.

Decrypt compatibility checks now include:
- supported `algorithmSuite`
- session status must be `active`
- recipient device must still be `trusted`
- secure session/message `sessionMode` must match
- secure session/message `sessionVersion` must match
- secure session/message `algorithmSuite` must match
- secure session/message `keyAgreementMode` must match when a session is linked
- rotated/revoked sessions are blocked under the current strict policy

## Secure monetisation + treasury foundation

GlowTalk Secure provides blockchain-anchored premium secure messaging.

Users may choose:
- pay-as-you-go secure messaging
- monthly secure subscription
- enterprise secure plans

Micro-fees may be routed to a configurable treasury wallet.
The fee system is configurable and initially simulated only.

Documented Micro commercial env values:
- `PLATFORM_TREASURY_WALLET=`
- `SECURE_MESSAGE_SENDER_FEE_USD=0.05`
- `SECURE_MESSAGE_RECEIVER_UNLOCK_FEE_USD=0.05`
- `SECURE_SUB_INTRO_PRICE_USD=8.99`
- `SECURE_SUB_INTRO_MONTHS=3`
- `SECURE_SUB_STANDARD_PRICE_USD=16.99`

### `POST /secure-message/:publicId/fee/simulate-send`
Creates a simulated `secure_send_fee` event for a secure message.

Authorization rules:
- authenticated sender may create it
- valid internal service token may create it
- unauthenticated fallback is allowed only when Micro is not running in production

### `POST /secure-message/:publicId/fee/simulate-unlock`
Creates a simulated `secure_unlock_fee` event for a secure message.

Authorization rules:
- authenticated recipient may create it
- valid internal service token may create it
- unauthenticated fallback is allowed only when Micro is not running in production

### `GET /secure-message/:publicId/fees`
Returns fee events linked to one secure message.

Authorization rules:
- authenticated participants may read them
- valid internal service token may read them
- unauthenticated fallback is allowed only when Micro is not running in production

### `GET /treasury/fee-events?limit=50&userId=<optional>`
Returns treasury/accounting fee events.

Fee-event fields now include:
- `publicId`
- `messagePublicId`
- `secureSessionPublicId`
- `conversationPublicId`
- `payerUserId`
- `payerRole`
- `feeType`
- `amountUsd`
- `assetCode`
- `xlmEquivalentEstimate`
- `treasuryWallet`
- `paymentIntentPublicId`
- `txHash`
- `status`
- `createdAt`
- `paidAt`

Allowed `payerRole` values:
- `sender`
- `receiver`

Allowed `feeType` values:
- `secure_send_fee`
- `secure_unlock_fee`
- `subscription_intro`
- `subscription_standard`
- `enterprise_plan`

Allowed `status` values:
- `simulated`
- `pending`
- `paid`
- `waived`
- `failed`

Authorization rules:
- authenticated users only see fee events relevant to themselves
- valid internal service token may read all fee events
- unauthenticated fallback is allowed only when Micro is not running in production

### `POST /subscription/simulate`
Creates or refreshes a simulated GlowTalk Secure subscription record and emits a matching fee event.

### `GET /subscription/:userId/status`
Returns the latest simulated subscription state plus recent subscription fee events for that user.

Current milestone boundary:
- accounting and entitlement groundwork only
- no Stripe
- no app-store billing
- no fiat/card processing
- no mandatory gating
- no mainnet charging

## Auth env groundwork
Documented Micro auth env values:
- `JWT_SECRET=dev-only-change-me`
- `JWT_EXPIRES_IN=15m`
- `REFRESH_TOKEN_EXPIRES_DAYS=30`

Production rule:
- Micro refuses to start in production if `JWT_SECRET` is missing

Development rule:
- documented fallback is allowed only when `NODE_ENV != production`

### `POST /wallet/register`
Registers or updates a public wallet for a user.

Request body:
```json
{
  "userId": "alice",
  "stellarPublicKey": "GALICEPUBLICKEY...",
  "label": "Alice Wallet",
  "custodyModel": "self-custody",
  "network": "TESTNET"
}
```

Notes:
- public-key registration groundwork only
- no private key storage
- no production custody/signing logic yet
- Micro stores wallet metadata only

Authorization rules:
- authenticated user can register only their own wallet (`userId` must match JWT user public ID)
- no unauthenticated dev fallback remains on this route

### `POST /wallet/sync-result`
Stores a normalized wallet visibility snapshot relayed from Heavy.

Request body:
```json
{
  "userId": "alice",
  "walletPublicId": "uuid",
  "stellarPublicKey": "G...",
  "network": "TESTNET",
  "lastKnownBalance": "10000.0000000",
  "lastSyncedAt": "2026-05-30T18:02:36.856Z",
  "syncStatus": "ok",
  "syncError": null
}
```

Stored wallet metadata fields now include:
- `network`
- `stellarPublicKey`
- `lastKnownBalance`
- `lastSyncedAt`
- `syncStatus`
- `syncError`

Authorization rules:
- accepts authenticated owner request when `userId` matches the JWT user public ID
- also accepts a valid internal service token from Heavy via `x-internal-service-token`
- no unauthenticated dev fallback remains on this route

Failure-safety rule:
- if a sync failure reports no balance, Micro preserves the previously known balance instead of inventing a new one

### `GET /wallet/public/:publicId`
Returns the current registered wallet metadata for a wallet public ID.

This read path is protected with the same ownership/dev-fallback rules as wallet reads by user ID.

### `GET /wallet/:userId`
Returns the current registered wallet metadata for a user.

Authorization rules:
- authenticated user can read only their own wallet
- dev unauthenticated fallback is allowed only when `NODE_ENV != production`
- production rejects unauthenticated wallet reads

### `POST /payment-intent/create`
Creates a non-custodial payment intent record on Micro.

Request body:
```json
{
  "senderUserId": "user-a-public-id",
  "recipientUserId": "user-b-public-id",
  "senderWalletPublicKey": "GSENDER...",
  "recipientWalletPublicKey": "GRECIPIENT...",
  "amount": "12.3456789",
  "assetCode": "XLM",
  "memo": "phase1 test",
  "status": "draft",
  "relatedConversationPublicId": null,
  "relatedMessagePublicId": null
}
```

Stored fields:
- `publicId`
- `senderUserId`
- `recipientUserId`
- `senderWalletPublicKey`
- `recipientWalletPublicKey`
- `amount`
- `assetCode`
- `memo`
- `status`
- `txHash`
- `relatedConversationPublicId`
- `relatedMessagePublicId`
- `createdAt`
- `cancelledAt`
- `submittedAt`
- `confirmedAt`
- `failureReason`

Allowed statuses:
- `draft`
- `pending_signature`
- `submitted`
- `confirmed`
- `failed`
- `cancelled`

Current milestone rules:
- sender must authenticate as the owner of `senderUserId` unless an internal service token is used
- sender/recipient wallet public keys must match registered Micro wallet metadata for those users
- payment-intent creation is rejected when either user has blocked the other via `blocked_users`
- the block denial happens as a pre-flight interaction check only; payment execution/submission logic is unchanged
- this records intent only; it does not sign or submit any payment
- route is rate-limited with configurable env vars

### `GET /payment-intent/:publicId`
Returns one payment intent.

Authorization rules:
- authenticated sender or recipient may read it
- valid internal service token may read it
- no unauthenticated fallback remains on this route

### `GET /payment-intent/user/:userId`
Returns payment intents where the user is either sender or recipient.

Authorization rules:
- authenticated user can read only their own user-scoped list
- valid internal service token may read it
- no unauthenticated fallback remains on this route

### `POST /payment-intent/:publicId/cancel`
Cancels a payment intent.

Current rule:
- sender may cancel while the intent is still pre-submission
- intents already in `submitted` or `confirmed` are rejected for cancellation
- cancellation records `cancelledAt`

### `POST /payment-intent/:publicId/status`
Updates payment-intent execution state.

Request body:
```json
{
  "status": "submitted",
  "txHash": "stellar-tx-hash",
  "submittedAt": "2026-05-31T09:33:00.000Z",
  "confirmedAt": null,
  "failureReason": null
}
```

Allowed update statuses in this milestone:
- `pending_signature`
- `submitted`
- `confirmed`
- `failed`

Rules:
- sender or valid internal service token may update status
- `submitted` requires `txHash`
- `confirmed` requires `txHash` either in the request or already stored
- `failed` requires `failureReason`
- this endpoint is intended for CLI-driven TESTNET flow now and later watcher confirmation linkage

### `POST /transactions/record`
Creates or updates a normalized transaction record.

Authorization rules:
- valid internal service token required in all runtime modes
- authenticated end users do not receive write access through this route

Request body:
```json
{
  "txHash": "sim-...",
  "stellarOperationId": "sim-op-...",
  "fromWallet": "GALICEPUBLICKEY...",
  "toWallet": "GBOBPUBLICKEY...",
  "amount": "2.5000000",
  "assetCode": "XLM",
  "memo": "client-cli simulated payment",
  "status": "simulated",
  "relatedMessagePublicId": "uuid-or-null",
  "relatedAuditEventPublicId": null,
  "confirmedAt": null
}
```

### `GET /transactions?limit=50`
Returns recent normalized transaction rows.

Authorization rules:
- authenticated users only see transactions where they are a participant/owner
- wallet ownership currently means the transaction `fromWallet` or `toWallet` matches one of the user's registered public wallets
- linked message/session/conversation metadata can also make a transaction visible to the authenticated user
- valid internal service token may read all rows when needed for internal flows
- no unauthenticated fallback remains on this route

### `GET /transactions/:publicId`
Returns a single normalized transaction row.

Authorization rules:
- authenticated user must be a participant/owner for that transaction
- valid internal service token may read any transaction
- no unauthenticated fallback remains on this route

### `POST /audit/relay`
Stores a payment/audit event relayed from Heavy.

Authorization rules:
- valid internal service token required in all runtime modes
- authenticated end users do not receive write access through this route

Request bodies may now include:
- `relatedMessagePublicId`
- `relatedTransactionPublicId`

When `relatedTransactionPublicId` is supplied, Micro links the audit event back to the recorded transaction.

### `GET /audit/events?limit=50`
Returns recent audit events.

Authorization rules:
- authenticated users only see audit rows tied to their wallet/message/transaction participation
- valid internal service token may read all rows when needed internally
- no unauthenticated fallback remains on this route

Rows now include:
- legacy numeric `id`
- UUID-style `publicId`
- optional `relatedMessagePublicId`
- optional `relatedTransactionPublicId`

Current scaffold note:
- legacy simulation routes remain present for scaffold compatibility, but sensitive reads are auth-scoped, secure send/send are JWT-gated, and internal writes require `x-internal-service-token`

## Heavy API (`127.0.0.1:4100`)

### `GET /`
Returns basic service metadata.

### `GET /status`
Canonical service health endpoint.

Returns safe booleans/metadata such as DB connectivity, token-configured state, and network alignment. It no longer exposes raw DB paths.

### `GET /ping`
Backward-compatible connectivity check.
This remains a **Heavy -> Micro connectivity check**, not just local service health.
It checks the Micro canonical `/status` endpoint.

### `GET /audit?limit=50`
Returns locally stored payment/audit events from Heavy DB.

### `GET /payments?limit=50`
Returns Stellar-derived payment events from Heavy DB.
Payment rows now include a UUID-style `publicId` when created after normalization.

### `POST /control/restart`
Deliberately returns `501` in the scaffold.
Production restart control should be authenticated and wired to PM2 explicitly later.

## Heavy Watcher API (`127.0.0.1:4160`)

### `GET /`
Returns basic watcher metadata.

### `GET /status`
Canonical watcher health/status endpoint.

### `GET /watcher/status`
Backward-compatible alias for `/status`.
Returns the same JSON payload.

### `GET /health`
Legacy health alias.
Returns the same JSON payload as `/status`.

### `POST /simulate/payment`
Validated payment-event simulation endpoint for local testing.

Authorization rules:
- valid `x-internal-service-token` required
- route is rate-limited with configurable env vars

Request body:
```json
{
  "txHash": "sim-optional-explicit-hash",
  "stellarOperationId": "sim-optional-explicit-operation-id",
  "fromWallet": "GALICEPUBLICKEY...",
  "toWallet": "GBOBPUBLICKEY...",
  "amount": "1.0000000",
  "assetCode": "XLM",
  "memo": "client-cli simulated payment",
  "relatedMessagePublicId": "optional-message-public-id"
}
```

Behavior:
- validates payload with `zod`
- stores a local watcher payment event
- POSTs `/transactions/record` to Micro
- POSTs `/audit/relay` to Micro
- returns both relay results

Response:
```json
{
  "ok": true,
  "simulated": true,
  "transactionHash": "sim-...",
  "stellarOperationId": "sim-op-...",
  "publicId": "uuid",
  "stellarId": "sim-op-...",
  "transactionResult": {
    "ok": true,
    "created": true,
    "transaction": {
      "publicId": "uuid"
    }
  },
  "auditRelayResult": {
    "ok": true,
    "auditEvent": {
      "publicId": "uuid"
    }
  }
}
```

## Client CLI

Base file:
- `services/client/src/index.js`

Wallet visibility warning:
- `xlm-generate-testnet-wallet` is DEV/TESTNET only
- printed secret keys must never be stored on Micro
- printed secret keys must never be committed
- no production custody has been implemented
- PUBLIC self-custody payment submission is verified only through local CLI signing
- message-linked live payment submission is not yet verified

Commands:
- `status`
- `send`
- `poll`
- `wallet-register`
- `wallet-get`
- `wallet-sync`
- `xlm-account`
- `xlm-balance`
- `xlm-payments`
- `xlm-transactions`
- `xlm-generate-testnet-wallet`
- `xlm-fund-testnet`
- `tx-list`
- `tx-get`
- `audit-events`
- `payment-sim`
- `payment-intent-create`
- `payment-intent-get`
- `secure-session-create`
- `secure-session-get`
- `secure-session-list`
- `secure-session-revoke`
- `secure-session-rotate-sim`
- `secure-send-sim`
- `secure-decrypt-sim`
- `secure-fee-sim-send`
- `secure-fee-sim-unlock`
- `secure-fee-list`
- `search-conversations`
- `search-messages`
- `search-attachments`
- `treasury-fee-events`
- `subscription-sim-create`
- `subscription-sim-status`
- `audit-test` (backward-compatible alias flow)
- `xlm-prepare-payment`
- `xlm-submit-payment`

Examples:
```bash
cd /root/.openclaw/workspace/projects/glowtalk/services/client
node src/index.js status
node src/index.js send "Hello from CLI"
node src/index.js poll --since 0
node src/index.js wallet-register --user alice --key GALICEPUBLICKEY... --label "Alice Wallet" --network TESTNET
node src/index.js wallet-get --user alice
node src/index.js xlm-account GALICEPUBLICKEY...
node src/index.js xlm-balance GALICEPUBLICKEY...
node src/index.js xlm-payments GALICEPUBLICKEY... --limit 5
node src/index.js xlm-transactions GALICEPUBLICKEY... --limit 5
node src/index.js wallet-sync alice
node src/index.js xlm-generate-testnet-wallet
node src/index.js xlm-fund-testnet GALICEPUBLICKEY...
node src/index.js audit-events --limit 10
node src/index.js payment-sim --amount 2.5000000 --related-message <message-public-id>
node src/index.js payment-intent-create --sender <sender-user-id> --recipient <recipient-user-id> --amount 12.3456789 --memo "phase1 test"
node src/index.js payment-intent-get <payment-intent-public-id>
node src/index.js xlm-prepare-payment --payment-intent <payment-intent-public-id>
node src/index.js xlm-submit-payment --xdr "<unsignedXdr>" --secret "<TESTNET_SECRET>" --payment-intent <payment-intent-public-id>
node src/index.js secure-session-create --session-mode glowtalk_secure
node src/index.js secure-session-get <session-public-id>
node src/index.js secure-session-list --conversation conv-001
node src/index.js secure-send-sim "Sensitive premium message" --secure-session <session-public-id> --session-secret "dev-secret-1"
node src/index.js auth-login --email-or-username <user> --password <password> --device <device-public-id>
node src/index.js secure-session-create --conversation <conversation-public-id> --sender <sender-user-public-id> --recipient <recipient-user-public-id> --sender-device <sender-device-public-id> --recipient-device <recipient-device-public-id> --session-mode glowtalk_secure --key-agreement-mode device_x25519_hkdf_v1
node src/index.js secure-send-sim "Device-derived premium message" --secure-session <session-public-id> --binding-mode hkdf_tx_hash_v1 --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-send-sim "Bound premium message" --secure-session <session-public-id> --session-secret "dev-secret-1" --binding-mode hkdf_tx_hash_v1 --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "dev-secret-1"
node src/index.js secure-decrypt-sim <message-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "dev-secret-1" --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-override <other-session-public-id>
node src/index.js tx-list --limit 20
node src/index.js tx-get <transaction-public-id>
node src/index.js audit-test
```

## Heavy API wallet visibility endpoints

### `GET /xlm/account/:publicKey`
Loads a Stellar account from Horizon and returns:
- `network`
- `publicKey`
- `accountExists`
- `balances`
- `nativeXlmBalance`
- `lastLedger`
- signer/threshold details when available

### `GET /xlm/account/:publicKey/balance`
Returns wallet balance visibility data only.

### `GET /xlm/account/:publicKey/payments`
Returns recent Horizon payment records for the account.
Supports `?limit=`.

### `GET /xlm/account/:publicKey/transactions`
Returns recent Horizon transaction records for the account.
Supports `?limit=`.

### `POST /xlm/sync-wallet`
Heavy wallet visibility sync endpoint.
Heavy fetches Horizon account/balance state and relays a normalized snapshot to Micro via `POST /wallet/sync-result`.

Authorization rules:
- valid `x-internal-service-token` required
- route is rate-limited with configurable env vars

### `POST /xlm/prepare-payment`
Prepares an unsigned TESTNET Stellar payment transaction.

Request body:
```json
{
  "sourcePublicKey": "GSENDER...",
  "destinationPublicKey": "GRECIPIENT...",
  "amount": "12.3456789",
  "memo": "phase1 test",
  "network": "TESTNET"
}
```

Response includes:
- `unsignedTransactionXdr`
- `fee`
- `sequence`
- `network`
- `memo`
- `expiresAt`

Boundary rules:
- TESTNET only in this milestone
- Heavy prepares unsigned XDR only
- Heavy does not accept, store, or use secret keys
- Heavy does not submit the payment in this phase
- route is rate-limited with configurable env vars

### TESTNET submit path for this milestone
GlowTalk currently submits signed TESTNET payments directly from the CLI to TESTNET Horizon.

Reason:
- lowest-risk path for keeping secrets entirely out of Micro and Heavy

CLI submit behavior:
- parses unsigned XDR locally
- signs locally with user-provided TESTNET secret key
- submits directly to TESTNET Horizon
- never sends the secret key to Micro or Heavy
- may update the related payment intent status on Micro after submission

Error handling:
- missing account => `account_not_found`
- TESTNET missing account => return `TESTNET account does not exist yet. Fund with Friendbot first.`
- Horizon failure => `horizon_unavailable`

Supported env:
- `STELLAR_NETWORK=TESTNET|PUBLIC`
- `STELLAR_HORIZON_URL=...`
- `INTERNAL_SERVICE_TOKEN=dev-internal-token-change-me`
- optional Heavy API-only overrides:
  - `HEAVY_API_STELLAR_NETWORK`
  - `HEAVY_API_STELLAR_HORIZON_URL`

## Historical note
Earlier scaffold revisions had:
- simpler validation
- no structured logging
- no UUID-style public IDs
- no watcher simulation endpoint

## Expected local verification
```bash
curl http://127.0.0.1:3100/status
curl http://127.0.0.1:4100/status
curl http://127.0.0.1:4100/ping
curl http://127.0.0.1:4160/status

cd /root/.openclaw/workspace/projects/glowtalk/services/client
node src/index.js status
node src/index.js send "Wallet linkage test message"
node src/index.js poll --since 0
node src/index.js wallet-register --user alice --key GALICEPUBLICKEY... --label "Alice Wallet" --network TESTNET
node src/index.js wallet-get --user alice
node src/index.js xlm-account GALICEPUBLICKEY...
node src/index.js xlm-balance GALICEPUBLICKEY...
node src/index.js xlm-payments GALICEPUBLICKEY... --limit 5
node src/index.js xlm-transactions GALICEPUBLICKEY... --limit 5
node src/index.js wallet-sync alice
node src/index.js payment-sim --amount 2.5000000 --related-message <message-public-id>
node src/index.js tx-list --limit 20
node src/index.js secure-session-create --session-mode glowtalk_secure
node src/index.js secure-session-get <session-public-id>
node src/index.js secure-send-sim "Premium anchored message test" --secure-session <session-public-id> --session-secret "dev-secret-1"
node src/index.js auth-login --email-or-username <user> --password <password> --device <device-public-id>
node src/index.js secure-session-create --conversation <conversation-public-id> --sender <sender-user-public-id> --recipient <recipient-user-public-id> --sender-device <sender-device-public-id> --recipient-device <recipient-device-public-id> --session-mode glowtalk_secure --key-agreement-mode device_x25519_hkdf_v1
node src/index.js secure-send-sim "Device-derived premium anchored message test" --secure-session <session-public-id> --binding-mode hkdf_tx_hash_v1 --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-send-sim "Premium anchored bound message test" --secure-session <session-public-id> --session-secret "dev-secret-1" --binding-mode hkdf_tx_hash_v1 --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-decrypt-sim <message-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "dev-secret-1"
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "dev-secret-1" --tx-hash <tx-hash> --payment-intent <payment-intent-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "dev-secret-1" --require-unlock-fee
node src/index.js secure-fee-sim-send <message-public-id> --xlm-estimate "0.42"
node src/index.js secure-fee-sim-unlock <message-public-id> --xlm-estimate "0.42"
node src/index.js secure-fee-list <message-public-id>
node src/index.js treasury-fee-events --limit 20
node src/index.js subscription-sim-create --user <user-public-id> --fee-type subscription_intro
node src/index.js subscription-sim-status --user <user-public-id>
node src/index.js secure-decrypt-sim <message-public-id> --session-secret "wrong-secret"
node src/index.js secure-session-revoke <session-public-id>
node src/index.js secure-session-rotate-sim <session-public-id>
node src/index.js secure-session-list --conversation conv-001
node src/index.js audit-test --amount 3.0000000
```

`hkdf_tx_hash_v1` notes:
- `txHash` is public binding material, never the sole secret
- the secure-session secret remains the root key material
- when `--binding-mode hkdf_tx_hash_v1` is used on `secure-send-sim`, `--secure-session` and `--tx-hash` are required
- for `device_x25519_hkdf_v1`, the root key material is recreated locally from the authenticated device's X25519 private key and the peer device's X25519 public key; Micro still stores public keys only
- optional metadata-safe linkage fields are carried in message metadata and authorized secure-message responses:
  - `paymentIntentPublicId`
  - `transactionPublicId`
  - `secureBindingVersion`
  - `bindingMode`
  - `bindingContextHash`
- wrong secret, wrong `txHash`, or wrong `paymentIntentPublicId` fail via AES-GCM authentication without releasing plaintext
- wrong device or wrong secure-session override also fail without releasing plaintext in the device-derived path
