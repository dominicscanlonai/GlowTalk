# GlowTalk Database Schema

Current schema source of truth: `services/micro/src/db.js`.

## Step 9 impact

Phase 3D Step 9 adds **no new Micro tables** and **no secret-bearing columns**.

## Step 10 impact

Phase 3D Step 10 adds **no schema changes**.

Production-readiness hardening in this milestone is runtime/config-only:
- stricter route protection
- tighter request validation
- rate limits
- log redaction
- safe status/health output
- dashboard runtime-data ignore rules

The device-derived secure-session path intentionally reuses existing tables:
- `devices`
- `auth_sessions`
- `secure_sessions`
- `messages`
- `payment_intents`
- `transactions`

Local device private keys are **not** stored in SQLite. They live only in the client-side keystore file:
- `services/client/.glowtalk-device-keystore.json`

## Relevant tables

### `devices`
Public-device registry only.

Columns:
- `public_id`
- `user_id`
- `device_label`
- `device_type`
- `platform`
- `public_identity_key`
- `public_signing_key`
- `public_encryption_key`
- `key_version`
- `trust_status`
- `created_at`
- `updated_at`
- `revoked_at`

Step 7 usage:
- `public_encryption_key` may now contain an X25519 public key encoded as `x25519-spki-base64:...`
- Micro stores the public key only
- private device keys never enter this table

### `auth_sessions`
Refresh-session storage plus device binding for authenticated CLI sessions.

Columns:
- `public_id`
- `user_public_id`
- `device_public_id`
- `refresh_token_hash`
- `status`
- `created_at`
- `expires_at`
- `revoked_at`

Step 8 usage:
- `device_public_id` binds an authenticated CLI session to one trusted device
- device-bound establish/decrypt/send checks use this binding so wrong-device attempts fail deterministically

### `secure_sessions`
Direct secure-session metadata and lifecycle state.

Columns:
- `public_id`
- `conversation_id`
- `conversation_public_id`
- `sender_user_id`
- `recipient_user_id`
- `sender_device_public_id`
- `recipient_device_public_id`
- `session_mode`
- `session_version`
- `algorithm_suite`
- `key_agreement_mode`
- `status`
- `rotation_parent_session_public_id`
- `established_by_device_public_id`
- `establishment_method`
- `rotation_interval_hours`
- `rotation_message_limit`
- `rotation_reason`
- `health_state`
- `message_count`
- `sent_message_count`
- `decrypted_message_count`
- `last_used_at`
- `rotation_due_at`
- `rotated_at`
- `rotated_from_session_public_id`
- `rotated_to_session_public_id`
- `revoked_reason`
- `created_at`
- `updated_at`
- `expires_at`

Step 9 usage:
- `key_agreement_mode` supports `device_x25519_hkdf_v1`
- device-originated establish stores metadata only: establishing device id, establishment method, rotation interval, message-count threshold, expiry, lineage, counters, and rotation timestamps
- `health_state` tracks metadata-only lifecycle state: `healthy`, `aging`, `rotation_due`, `rotated`, `expired`, `compromised`
- `message_count` is the combined secure send + decrypt acknowledgement counter
- `rotation_due_at` and `rotation_message_limit` drive automatic successor-session creation without exposing secrets
- no derived session secret is stored
- existing `dev_shared_secret_sim` rows remain valid

### `messages`
Ciphertext-only secure-envelope storage.

Secure-message relevant columns:
- `public_id`
- `conversation_public_id`
- `sender`
- `sender_device_public_id`
- `recipient`
- `recipient_device_public_id`
- `body`
- `metadata_json`
- `ciphertext`
- `tx_hash`
- `message_salt`
- `nonce`
- `auth_tag`
- `algorithm`
- `secure_mode`
- `secure_session_public_id`
- `session_mode`
- `session_version`
- `algorithm_suite`
- `key_agreement_mode`
- `anchor_type`
- `expires_at`
- `ttl_seconds`
- `delete_after_decrypt`
- `decrypted_at`
- `deleted_at`
- `deletion_reason`
- `created_at`

Step 8 usage:
- `key_agreement_mode` may now be `device_x25519_hkdf_v1`
- ciphertext storage remains unchanged
- decrypt determinism comes from session metadata + local derivation, not from any stored plaintext device/session secret
- plaintext device/session secrets are never stored

Secure-message TTL usage:
- `metadata_json.ttl_mode` stores the requested TTL mode (`24h`, `3h`, `1h`, `10m`, `after_decrypt`)
- `expires_at` is populated for timed-expiry modes and left null for `after_decrypt`
- `ttl_seconds` stores the resolved duration in seconds for timed-expiry modes
- `delete_after_decrypt` marks one-shot secure envelopes that are deleted after a successful recipient decrypt acknowledgement
- `decrypted_at`, `deleted_at`, and `deletion_reason` preserve lifecycle/audit state without hard-deleting the row
- secure rows remain ciphertext-only; expired/deleted placeholders are derived at read time and ciphertext is suppressed after lifecycle deletion

### `payment_intents`
No Step 7 schema change.

Still used for metadata-safe `hkdf_tx_hash_v1` binding context through:
- `public_id`
- `related_conversation_public_id`
- `related_message_public_id`
- `tx_hash`

### `transactions`
No Step 7 schema change.

Still used for metadata-safe payment/message linkage through:
- `public_id`
- `tx_hash`
- `related_message_public_id`
- `related_audit_event_public_id`

## Step 9 invariants

- Micro stores **public device keys only**
- Micro stores **no private device keys**
- Micro stores **no derived secure-session secrets**
- Secure message rows remain **ciphertext-only**
- Secure TTL enforcement is lifecycle metadata only; it does not introduce plaintext storage
- `hkdf_tx_hash_v1` remains supported and unchanged
- payment architecture and custody model remain unchanged
- direct secure-session lifecycle state is metadata-only: establish/rotate/expire/revoke/auto-rotate decisions never expose plaintext secret material to Micro
- automatic rotation preserves lineage through `rotation_parent_session_public_id`, `rotated_from_session_public_id`, and `rotated_to_session_public_id`
- usage counters support future threshold tuning without changing message encryption, payment, custody, search, or audit architecture
