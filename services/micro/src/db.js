const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function hasColumn(db, tableName, columnName) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return columns.some((column) => column.name === columnName);
}

function ensureColumn(db, tableName, columnName, columnSql) {
  if (!hasColumn(db, tableName, columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnSql}`);
  }
}

function createDatabase(dbPath) {
  ensureDir(dbPath);
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      email TEXT,
      username TEXT,
      display_name TEXT,
      password_hash TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      disabled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      user_public_id TEXT,
      device_public_id TEXT,
      refresh_token_hash TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT,
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      user_public_id TEXT NOT NULL,
      username TEXT NOT NULL,
      canonical_username TEXT NOT NULL,
      display_name TEXT,
      profile_photo_url TEXT,
      bio TEXT,
      status_text TEXT,
      discoverability TEXT NOT NULL DEFAULT 'public',
      wallet_visibility TEXT NOT NULL DEFAULT 'hidden',
      last_seen_visibility TEXT NOT NULL DEFAULT 'contacts',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_user_public_id TEXT NOT NULL,
      recipient_user_public_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      responded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_public_id TEXT NOT NULL,
      contact_user_public_id TEXT NOT NULL,
      nickname TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      favourite INTEGER NOT NULL DEFAULT 0,
      muted INTEGER NOT NULL DEFAULT 0,
      blocked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blocked_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      blocker_user_public_id TEXT NOT NULL,
      blocked_user_public_id TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      conversation_public_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      avatar_url TEXT,
      group_type TEXT NOT NULL DEFAULT 'standard',
      privacy TEXT NOT NULL DEFAULT 'invite_only',
      created_by_user_public_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS group_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      group_public_id TEXT NOT NULL,
      user_public_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status TEXT NOT NULL DEFAULT 'active',
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      left_at TEXT
    );

    CREATE TABLE IF NOT EXISTS group_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      group_public_id TEXT NOT NULL,
      inviter_user_public_id TEXT NOT NULL,
      invitee_user_public_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      responded_at TEXT
    );

    CREATE TABLE IF NOT EXISTS devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      user_id TEXT NOT NULL,
      device_label TEXT NOT NULL,
      device_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      public_identity_key TEXT NOT NULL,
      public_signing_key TEXT NOT NULL,
      public_encryption_key TEXT NOT NULL,
      key_version INTEGER NOT NULL DEFAULT 1,
      trust_status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      type TEXT NOT NULL,
      title TEXT,
      created_by_user_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      conversation_public_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      device_public_id TEXT NOT NULL,
      role TEXT NOT NULL,
      status TEXT NOT NULL,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      left_at TEXT
    );

    CREATE TABLE IF NOT EXISTS conversation_user_state (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_public_id TEXT NOT NULL,
      user_public_id TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_muted INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      last_read_message_public_id TEXT,
      last_read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS secure_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      conversation_id TEXT NOT NULL,
      conversation_public_id TEXT NOT NULL,
      sender_user_id TEXT NOT NULL,
      recipient_user_id TEXT NOT NULL,
      sender_device_public_id TEXT NOT NULL,
      recipient_device_public_id TEXT NOT NULL,
      session_mode TEXT NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      algorithm_suite TEXT NOT NULL,
      key_agreement_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      rotation_parent_session_public_id TEXT,
      established_by_device_public_id TEXT,
      establishment_method TEXT,
      rotation_interval_hours INTEGER,
      rotation_message_limit INTEGER,
      rotation_reason TEXT,
      health_state TEXT,
      message_count INTEGER NOT NULL DEFAULT 0,
      sent_message_count INTEGER NOT NULL DEFAULT 0,
      decrypted_message_count INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT,
      rotation_due_at TEXT,
      rotated_at TEXT,
      rotated_from_session_public_id TEXT,
      rotated_to_session_public_id TEXT,
      revoked_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS secure_group_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      group_id TEXT NOT NULL,
      conversation_public_id TEXT NOT NULL,
      session_version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL,
      algorithm_suite TEXT NOT NULL,
      key_agreement_mode TEXT NOT NULL,
      created_by_user_public_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      rotated_at TEXT,
      revoked_at TEXT,
      rotation_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS secure_group_session_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_public_id TEXT NOT NULL,
      group_id TEXT NOT NULL,
      user_public_id TEXT NOT NULL,
      device_public_id TEXT,
      membership_status TEXT NOT NULL,
      envelope_status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_at TEXT
    );

    CREATE TABLE IF NOT EXISTS secure_group_envelopes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      session_public_id TEXT NOT NULL,
      message_public_id TEXT,
      recipient_user_public_id TEXT NOT NULL,
      recipient_device_public_id TEXT,
      envelope_type TEXT NOT NULL,
      envelope_status TEXT NOT NULL,
      algorithm_suite TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      conversation_id TEXT NOT NULL,
      conversation_public_id TEXT,
      sender TEXT NOT NULL,
      sender_device_public_id TEXT,
      recipient TEXT NOT NULL,
      recipient_device_public_id TEXT,
      body TEXT NOT NULL,
      message_type TEXT NOT NULL DEFAULT 'text',
      encryption_mode TEXT NOT NULL DEFAULT 'plaintext',
      metadata_json TEXT,
      ciphertext TEXT,
      tx_hash TEXT,
      message_salt TEXT,
      nonce TEXT,
      auth_tag TEXT,
      algorithm TEXT,
      secure_mode TEXT,
      secure_session_public_id TEXT,
      secure_group_session_public_id TEXT,
      session_mode TEXT,
      session_version INTEGER,
      algorithm_suite TEXT,
      key_agreement_mode TEXT,
      anchor_type TEXT,
      reply_to_message_public_id TEXT,
      edited_at TEXT,
      edited_by_user_public_id TEXT,
      edit_count INTEGER NOT NULL DEFAULT 0,
      deleted_for_everyone INTEGER NOT NULL DEFAULT 0,
      deleted_for_everyone_at TEXT,
      deleted_by_user_public_id TEXT,
      expires_at TEXT,
      ttl_seconds INTEGER,
      delete_after_decrypt INTEGER NOT NULL DEFAULT 0,
      decrypted_at TEXT,
      deleted_at TEXT,
      deletion_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS message_user_state (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_public_id TEXT NOT NULL,
      user_public_id TEXT NOT NULL,
      deleted_for_me INTEGER NOT NULL DEFAULT 0,
      deleted_for_me_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS message_reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_public_id TEXT NOT NULL,
      user_public_id TEXT NOT NULL,
      reaction TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS message_attachments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      message_public_id TEXT NOT NULL,
      conversation_public_id TEXT NOT NULL,
      group_public_id TEXT,
      uploaded_by_user_public_id TEXT NOT NULL,
      attachment_type TEXT NOT NULL,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      storage_status TEXT NOT NULL DEFAULT 'metadata_only',
      storage_ref TEXT,
      thumbnail_ref TEXT,
      encryption_mode TEXT NOT NULL DEFAULT 'none',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attachment_state_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attachment_public_id TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT NOT NULL,
      changed_by_user_public_id TEXT NOT NULL,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      event_type TEXT NOT NULL,
      sender TEXT,
      recipient TEXT,
      amount TEXT,
      asset_code TEXT,
      transaction_hash TEXT,
      conversation_id TEXT,
      related_message_id INTEGER,
      related_message_public_id TEXT,
      related_transaction_public_id TEXT,
      confirmation_state TEXT,
      payload_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      user_id TEXT NOT NULL,
      stellar_public_key TEXT NOT NULL,
      label TEXT,
      custody_model TEXT NOT NULL,
      network TEXT,
      last_known_balance TEXT,
      last_synced_at TEXT,
      sync_status TEXT,
      sync_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      tx_hash TEXT,
      stellar_operation_id TEXT,
      from_wallet TEXT,
      to_wallet TEXT,
      amount TEXT,
      asset_code TEXT,
      memo TEXT,
      status TEXT,
      related_message_public_id TEXT,
      related_audit_event_public_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      confirmed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS payment_intents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      sender_user_id TEXT NOT NULL,
      recipient_user_id TEXT NOT NULL,
      sender_wallet_public_key TEXT NOT NULL,
      recipient_wallet_public_key TEXT NOT NULL,
      amount TEXT NOT NULL,
      asset_code TEXT NOT NULL,
      memo TEXT,
      status TEXT NOT NULL,
      tx_hash TEXT,
      related_conversation_public_id TEXT,
      related_message_public_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT,
      submitted_at TEXT,
      confirmed_at TEXT,
      failure_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS secure_message_fee_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      message_public_id TEXT,
      secure_session_public_id TEXT,
      conversation_public_id TEXT,
      payer_user_id TEXT NOT NULL,
      payer_role TEXT NOT NULL,
      fee_type TEXT NOT NULL,
      amount_usd TEXT NOT NULL,
      asset_code TEXT NOT NULL,
      xlm_equivalent_estimate TEXT,
      treasury_wallet TEXT,
      payment_intent_public_id TEXT,
      tx_hash TEXT,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT
    );

    CREATE TABLE IF NOT EXISTS secure_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      user_id TEXT NOT NULL,
      plan_code TEXT NOT NULL,
      status TEXT NOT NULL,
      intro_price_usd TEXT,
      intro_months INTEGER,
      standard_price_usd TEXT,
      current_period_start TEXT,
      current_period_end TEXT,
      last_fee_event_public_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS security_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      event_type TEXT NOT NULL,
      group_public_id TEXT NOT NULL,
      session_public_id TEXT NOT NULL,
      drift_reasons_json TEXT,
      recommended_action TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      acknowledged_at TEXT,
      acknowledged_by TEXT,
      triage_status TEXT DEFAULT 'new',
      triage_notes TEXT,
      severity TEXT DEFAULT 'medium'
    );

    CREATE TABLE IF NOT EXISTS security_notification_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      public_id TEXT,
      notification_public_id TEXT NOT NULL,
      action_type TEXT NOT NULL,
      actor_user_public_id TEXT,
      from_triage_status TEXT,
      to_triage_status TEXT,
      from_severity TEXT,
      to_severity TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_profiles_canonical_username ON profiles(canonical_username);
    CREATE INDEX IF NOT EXISTS idx_groups_name ON groups(name);
    CREATE INDEX IF NOT EXISTS idx_conversations_title ON conversations(title);
    CREATE INDEX IF NOT EXISTS idx_conversation_user_state_lookup ON conversation_user_state(user_public_id, conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_public_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_sender_created ON messages(sender, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_recipient_created ON messages(recipient, created_at);
    CREATE INDEX IF NOT EXISTS idx_messages_tx_hash ON messages(tx_hash);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_conversation_created ON message_attachments(conversation_public_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_filename ON message_attachments(file_name);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_mime_type ON message_attachments(mime_type);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_message ON secure_message_fee_events(message_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_payment_intent ON secure_message_fee_events(payment_intent_public_id);
  `);

  const ensure = (table, col, sql) => ensureColumn(db, table, col, sql);
  ensure('users', 'public_id', 'public_id TEXT');
  ensure('users', 'email', 'email TEXT');
  ensure('users', 'username', 'username TEXT');
  ensure('users', 'display_name', 'display_name TEXT');
  ensure('users', 'password_hash', 'password_hash TEXT');
  ensure('users', 'status', "status TEXT DEFAULT 'active'");
  ensure('users', 'created_at', 'created_at TEXT');
  ensure('users', 'updated_at', 'updated_at TEXT');
  ensure('users', 'disabled_at', 'disabled_at TEXT');

  ensure('profiles', 'public_id', 'public_id TEXT');
  ensure('profiles', 'user_public_id', 'user_public_id TEXT');
  ensure('profiles', 'username', 'username TEXT');
  ensure('profiles', 'canonical_username', 'canonical_username TEXT');
  ensure('profiles', 'display_name', 'display_name TEXT');
  ensure('profiles', 'profile_photo_url', 'profile_photo_url TEXT');
  ensure('profiles', 'bio', 'bio TEXT');
  ensure('profiles', 'status_text', 'status_text TEXT');
  ensure('profiles', 'discoverability', "discoverability TEXT DEFAULT 'public'");
  ensure('profiles', 'wallet_visibility', "wallet_visibility TEXT DEFAULT 'hidden'");
  ensure('profiles', 'last_seen_visibility', "last_seen_visibility TEXT DEFAULT 'contacts'");
  ensure('profiles', 'created_at', 'created_at TEXT');
  ensure('profiles', 'updated_at', 'updated_at TEXT');

  ensure('contact_requests', 'sender_user_public_id', 'sender_user_public_id TEXT');
  ensure('contact_requests', 'recipient_user_public_id', 'recipient_user_public_id TEXT');
  ensure('contact_requests', 'status', "status TEXT DEFAULT 'pending'");
  ensure('contact_requests', 'created_at', 'created_at TEXT');
  ensure('contact_requests', 'responded_at', 'responded_at TEXT');

  ensure('contacts', 'owner_user_public_id', 'owner_user_public_id TEXT');
  ensure('contacts', 'contact_user_public_id', 'contact_user_public_id TEXT');
  ensure('contacts', 'nickname', 'nickname TEXT');
  ensure('contacts', 'status', "status TEXT DEFAULT 'active'");
  ensure('contacts', 'favourite', 'favourite INTEGER DEFAULT 0');
  ensure('contacts', 'muted', 'muted INTEGER DEFAULT 0');
  ensure('contacts', 'blocked', 'blocked INTEGER DEFAULT 0');
  ensure('contacts', 'created_at', 'created_at TEXT');
  ensure('contacts', 'updated_at', 'updated_at TEXT');

  ensure('blocked_users', 'public_id', 'public_id TEXT');
  ensure('blocked_users', 'blocker_user_public_id', 'blocker_user_public_id TEXT');
  ensure('blocked_users', 'blocked_user_public_id', 'blocked_user_public_id TEXT');
  ensure('blocked_users', 'reason', 'reason TEXT');
  ensure('blocked_users', 'created_at', 'created_at TEXT');
  ensure('blocked_users', 'updated_at', 'updated_at TEXT');

  ensure('groups', 'public_id', 'public_id TEXT');
  ensure('groups', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('groups', 'name', 'name TEXT');
  ensure('groups', 'description', 'description TEXT');
  ensure('groups', 'avatar_url', 'avatar_url TEXT');
  ensure('groups', 'group_type', "group_type TEXT DEFAULT 'standard'");
  ensure('groups', 'privacy', "privacy TEXT DEFAULT 'invite_only'");
  ensure('groups', 'created_by_user_public_id', 'created_by_user_public_id TEXT');
  ensure('groups', 'created_at', 'created_at TEXT');
  ensure('groups', 'updated_at', 'updated_at TEXT');

  ensure('group_members', 'public_id', 'public_id TEXT');
  ensure('group_members', 'group_public_id', 'group_public_id TEXT');
  ensure('group_members', 'user_public_id', 'user_public_id TEXT');
  ensure('group_members', 'role', "role TEXT DEFAULT 'member'");
  ensure('group_members', 'status', "status TEXT DEFAULT 'active'");
  ensure('group_members', 'joined_at', 'joined_at TEXT');
  ensure('group_members', 'left_at', 'left_at TEXT');

  ensure('group_invites', 'public_id', 'public_id TEXT');
  ensure('group_invites', 'group_public_id', 'group_public_id TEXT');
  ensure('group_invites', 'inviter_user_public_id', 'inviter_user_public_id TEXT');
  ensure('group_invites', 'invitee_user_public_id', 'invitee_user_public_id TEXT');
  ensure('group_invites', 'status', "status TEXT DEFAULT 'pending'");
  ensure('group_invites', 'created_at', 'created_at TEXT');
  ensure('group_invites', 'responded_at', 'responded_at TEXT');

  ensure('auth_sessions', 'public_id', 'public_id TEXT');
  ensure('auth_sessions', 'user_public_id', 'user_public_id TEXT');
  ensure('auth_sessions', 'device_public_id', 'device_public_id TEXT');
  ensure('auth_sessions', 'refresh_token_hash', 'refresh_token_hash TEXT');
  ensure('auth_sessions', 'status', "status TEXT DEFAULT 'active'");
  ensure('auth_sessions', 'created_at', 'created_at TEXT');
  ensure('auth_sessions', 'expires_at', 'expires_at TEXT');
  ensure('auth_sessions', 'revoked_at', 'revoked_at TEXT');

  ensure('devices', 'public_id', 'public_id TEXT');
  ensure('devices', 'user_id', 'user_id TEXT');
  ensure('devices', 'device_label', 'device_label TEXT');
  ensure('devices', 'device_type', 'device_type TEXT');
  ensure('devices', 'platform', 'platform TEXT');
  ensure('devices', 'public_identity_key', 'public_identity_key TEXT');
  ensure('devices', 'public_signing_key', 'public_signing_key TEXT');
  ensure('devices', 'public_encryption_key', 'public_encryption_key TEXT');
  ensure('devices', 'key_version', 'key_version INTEGER');
  ensure('devices', 'trust_status', 'trust_status TEXT');
  ensure('devices', 'updated_at', 'updated_at TEXT');
  ensure('devices', 'revoked_at', 'revoked_at TEXT');

  ensure('conversations', 'public_id', 'public_id TEXT');
  ensure('conversations', 'type', 'type TEXT');
  ensure('conversations', 'title', 'title TEXT');
  ensure('conversations', 'created_by_user_id', 'created_by_user_id TEXT');
  ensure('conversations', 'updated_at', 'updated_at TEXT');

  ensure('conversation_members', 'public_id', 'public_id TEXT');
  ensure('conversation_members', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('conversation_members', 'user_id', 'user_id TEXT');
  ensure('conversation_members', 'device_public_id', 'device_public_id TEXT');
  ensure('conversation_members', 'role', 'role TEXT');
  ensure('conversation_members', 'status', 'status TEXT');
  ensure('conversation_members', 'left_at', 'left_at TEXT');

  ensure('secure_sessions', 'public_id', 'public_id TEXT');
  ensure('secure_sessions', 'conversation_id', 'conversation_id TEXT');
  ensure('secure_sessions', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('secure_sessions', 'sender_user_id', 'sender_user_id TEXT');
  ensure('secure_sessions', 'recipient_user_id', 'recipient_user_id TEXT');
  ensure('secure_sessions', 'sender_device_public_id', 'sender_device_public_id TEXT');
  ensure('secure_sessions', 'recipient_device_public_id', 'recipient_device_public_id TEXT');
  ensure('secure_sessions', 'session_mode', 'session_mode TEXT');
  ensure('secure_sessions', 'session_version', 'session_version INTEGER');
  ensure('secure_sessions', 'algorithm_suite', 'algorithm_suite TEXT');
  ensure('secure_sessions', 'key_agreement_mode', 'key_agreement_mode TEXT');
  ensure('secure_sessions', 'status', 'status TEXT');
  ensure('secure_sessions', 'rotation_parent_session_public_id', 'rotation_parent_session_public_id TEXT');
  ensure('secure_sessions', 'established_by_device_public_id', 'established_by_device_public_id TEXT');
  ensure('secure_sessions', 'establishment_method', 'establishment_method TEXT');
  ensure('secure_sessions', 'rotation_interval_hours', 'rotation_interval_hours INTEGER');
  ensure('secure_sessions', 'rotation_message_limit', 'rotation_message_limit INTEGER');
  ensure('secure_sessions', 'rotation_reason', 'rotation_reason TEXT');
  ensure('secure_sessions', 'health_state', 'health_state TEXT');
  ensure('secure_sessions', 'message_count', 'message_count INTEGER NOT NULL DEFAULT 0');
  ensure('secure_sessions', 'sent_message_count', 'sent_message_count INTEGER NOT NULL DEFAULT 0');
  ensure('secure_sessions', 'decrypted_message_count', 'decrypted_message_count INTEGER NOT NULL DEFAULT 0');
  ensure('secure_sessions', 'last_used_at', 'last_used_at TEXT');
  ensure('secure_sessions', 'rotation_due_at', 'rotation_due_at TEXT');
  ensure('secure_sessions', 'rotated_at', 'rotated_at TEXT');
  ensure('secure_sessions', 'rotated_from_session_public_id', 'rotated_from_session_public_id TEXT');
  ensure('secure_sessions', 'rotated_to_session_public_id', 'rotated_to_session_public_id TEXT');
  ensure('secure_sessions', 'revoked_reason', 'revoked_reason TEXT');
  ensure('secure_sessions', 'updated_at', 'updated_at TEXT');
  ensure('secure_sessions', 'expires_at', 'expires_at TEXT');

  ensure('secure_group_sessions', 'public_id', 'public_id TEXT');
  ensure('secure_group_sessions', 'group_id', 'group_id TEXT');
  ensure('secure_group_sessions', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('secure_group_sessions', 'session_version', 'session_version INTEGER');
  ensure('secure_group_sessions', 'status', 'status TEXT');
  ensure('secure_group_sessions', 'algorithm_suite', 'algorithm_suite TEXT');
  ensure('secure_group_sessions', 'key_agreement_mode', 'key_agreement_mode TEXT');
  ensure('secure_group_sessions', 'created_by_user_public_id', 'created_by_user_public_id TEXT');
  ensure('secure_group_sessions', 'created_at', 'created_at TEXT');
  ensure('secure_group_sessions', 'rotated_at', 'rotated_at TEXT');
  ensure('secure_group_sessions', 'revoked_at', 'revoked_at TEXT');
  ensure('secure_group_sessions', 'rotation_reason', 'rotation_reason TEXT');

  ensure('secure_group_session_members', 'session_public_id', 'session_public_id TEXT');
  ensure('secure_group_session_members', 'group_id', 'group_id TEXT');
  ensure('secure_group_session_members', 'user_public_id', 'user_public_id TEXT');
  ensure('secure_group_session_members', 'device_public_id', 'device_public_id TEXT');
  ensure('secure_group_session_members', 'membership_status', 'membership_status TEXT');
  ensure('secure_group_session_members', 'envelope_status', 'envelope_status TEXT');
  ensure('secure_group_session_members', 'created_at', 'created_at TEXT');
  ensure('secure_group_session_members', 'revoked_at', 'revoked_at TEXT');

  ensure('secure_group_envelopes', 'public_id', 'public_id TEXT');
  ensure('secure_group_envelopes', 'session_public_id', 'session_public_id TEXT');
  ensure('secure_group_envelopes', 'message_public_id', 'message_public_id TEXT');
  ensure('secure_group_envelopes', 'recipient_user_public_id', 'recipient_user_public_id TEXT');
  ensure('secure_group_envelopes', 'recipient_device_public_id', 'recipient_device_public_id TEXT');
  ensure('secure_group_envelopes', 'envelope_type', 'envelope_type TEXT');
  ensure('secure_group_envelopes', 'envelope_status', 'envelope_status TEXT');
  ensure('secure_group_envelopes', 'algorithm_suite', 'algorithm_suite TEXT');
  ensure('secure_group_envelopes', 'created_at', 'created_at TEXT');

  ensure('messages', 'public_id', 'public_id TEXT');
  ensure('messages', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('messages', 'sender_device_public_id', 'sender_device_public_id TEXT');
  ensure('messages', 'recipient_device_public_id', 'recipient_device_public_id TEXT');
  ensure('messages', 'ciphertext', 'ciphertext TEXT');
  ensure('messages', 'tx_hash', 'tx_hash TEXT');
  ensure('messages', 'message_salt', 'message_salt TEXT');
  ensure('messages', 'nonce', 'nonce TEXT');
  ensure('messages', 'auth_tag', 'auth_tag TEXT');
  ensure('messages', 'algorithm', 'algorithm TEXT');
  ensure('messages', 'secure_mode', 'secure_mode TEXT');
  ensure('messages', 'secure_session_public_id', 'secure_session_public_id TEXT');
  ensure('messages', 'secure_group_session_public_id', 'secure_group_session_public_id TEXT');
  ensure('messages', 'session_mode', 'session_mode TEXT');
  ensure('messages', 'session_version', 'session_version INTEGER');
  ensure('messages', 'algorithm_suite', 'algorithm_suite TEXT');
  ensure('messages', 'key_agreement_mode', 'key_agreement_mode TEXT');
  ensure('messages', 'anchor_type', 'anchor_type TEXT');
  ensure('messages', 'reply_to_message_public_id', 'reply_to_message_public_id TEXT');
  ensure('messages', 'edited_at', 'edited_at TEXT');
  ensure('messages', 'edited_by_user_public_id', 'edited_by_user_public_id TEXT');
  ensure('messages', 'edit_count', 'edit_count INTEGER NOT NULL DEFAULT 0');
  ensure('messages', 'deleted_for_everyone', 'deleted_for_everyone INTEGER NOT NULL DEFAULT 0');
  ensure('messages', 'deleted_for_everyone_at', 'deleted_for_everyone_at TEXT');
  ensure('messages', 'deleted_by_user_public_id', 'deleted_by_user_public_id TEXT');
  ensure('messages', 'expires_at', 'expires_at TEXT');
  ensure('messages', 'ttl_seconds', 'ttl_seconds INTEGER');
  ensure('messages', 'delete_after_decrypt', 'delete_after_decrypt INTEGER NOT NULL DEFAULT 0');
  ensure('messages', 'decrypted_at', 'decrypted_at TEXT');
  ensure('messages', 'deleted_at', 'deleted_at TEXT');
  ensure('messages', 'deletion_reason', 'deletion_reason TEXT');

  ensure('message_user_state', 'message_public_id', 'message_public_id TEXT');
  ensure('message_user_state', 'user_public_id', 'user_public_id TEXT');
  ensure('message_user_state', 'deleted_for_me', 'deleted_for_me INTEGER NOT NULL DEFAULT 0');
  ensure('message_user_state', 'deleted_for_me_at', 'deleted_for_me_at TEXT');
  ensure('message_user_state', 'created_at', 'created_at TEXT');
  ensure('message_user_state', 'updated_at', 'updated_at TEXT');

  ensure('message_reactions', 'message_public_id', 'message_public_id TEXT');
  ensure('message_reactions', 'user_public_id', 'user_public_id TEXT');
  ensure('message_reactions', 'reaction', 'reaction TEXT');
  ensure('message_reactions', 'created_at', 'created_at TEXT');
  ensure('message_reactions', 'updated_at', 'updated_at TEXT');

  ensure('message_attachments', 'public_id', 'public_id TEXT');
  ensure('message_attachments', 'message_public_id', 'message_public_id TEXT');
  ensure('message_attachments', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('message_attachments', 'group_public_id', 'group_public_id TEXT');
  ensure('message_attachments', 'uploaded_by_user_public_id', 'uploaded_by_user_public_id TEXT');
  ensure('message_attachments', 'attachment_type', 'attachment_type TEXT');
  ensure('message_attachments', 'file_name', 'file_name TEXT');
  ensure('message_attachments', 'mime_type', 'mime_type TEXT');
  ensure('message_attachments', 'file_size_bytes', 'file_size_bytes INTEGER');
  ensure('message_attachments', 'storage_status', "storage_status TEXT DEFAULT 'metadata_only'");
  ensure('message_attachments', 'storage_ref', 'storage_ref TEXT');
  ensure('message_attachments', 'thumbnail_ref', 'thumbnail_ref TEXT');
  ensure('message_attachments', 'encryption_mode', "encryption_mode TEXT DEFAULT 'none'");
  ensure('message_attachments', 'created_at', 'created_at TEXT');

  ensure('attachment_state_events', 'attachment_public_id', 'attachment_public_id TEXT');
  ensure('attachment_state_events', 'from_status', 'from_status TEXT');
  ensure('attachment_state_events', 'to_status', 'to_status TEXT');
  ensure('attachment_state_events', 'changed_by_user_public_id', 'changed_by_user_public_id TEXT');
  ensure('attachment_state_events', 'failure_reason', 'failure_reason TEXT');
  ensure('attachment_state_events', 'created_at', 'created_at TEXT');

  ensure('audit_events', 'public_id', 'public_id TEXT');
  ensure('audit_events', 'related_message_public_id', 'related_message_public_id TEXT');
  ensure('audit_events', 'related_transaction_public_id', 'related_transaction_public_id TEXT');

  ensure('wallets', 'public_id', 'public_id TEXT');
  ensure('wallets', 'user_id', 'user_id TEXT');
  ensure('wallets', 'stellar_public_key', 'stellar_public_key TEXT');
  ensure('wallets', 'label', 'label TEXT');
  ensure('wallets', 'custody_model', 'custody_model TEXT');
  ensure('wallets', 'network', 'network TEXT');
  ensure('wallets', 'last_known_balance', 'last_known_balance TEXT');
  ensure('wallets', 'last_synced_at', 'last_synced_at TEXT');
  ensure('wallets', 'sync_status', 'sync_status TEXT');
  ensure('wallets', 'sync_error', 'sync_error TEXT');

  ensure('transactions', 'public_id', 'public_id TEXT');
  ensure('transactions', 'tx_hash', 'tx_hash TEXT');
  ensure('transactions', 'stellar_operation_id', 'stellar_operation_id TEXT');
  ensure('transactions', 'from_wallet', 'from_wallet TEXT');
  ensure('transactions', 'to_wallet', 'to_wallet TEXT');
  ensure('transactions', 'amount', 'amount TEXT');
  ensure('transactions', 'asset_code', 'asset_code TEXT');
  ensure('transactions', 'memo', 'memo TEXT');
  ensure('transactions', 'status', 'status TEXT');
  ensure('transactions', 'related_message_public_id', 'related_message_public_id TEXT');
  ensure('transactions', 'related_audit_event_public_id', 'related_audit_event_public_id TEXT');
  ensure('transactions', 'confirmed_at', 'confirmed_at TEXT');

  ensure('payment_intents', 'public_id', 'public_id TEXT');
  ensure('payment_intents', 'sender_user_id', 'sender_user_id TEXT');
  ensure('payment_intents', 'recipient_user_id', 'recipient_user_id TEXT');
  ensure('payment_intents', 'sender_wallet_public_key', 'sender_wallet_public_key TEXT');
  ensure('payment_intents', 'recipient_wallet_public_key', 'recipient_wallet_public_key TEXT');
  ensure('payment_intents', 'amount', 'amount TEXT');
  ensure('payment_intents', 'asset_code', 'asset_code TEXT');
  ensure('payment_intents', 'memo', 'memo TEXT');
  ensure('payment_intents', 'status', 'status TEXT');
  ensure('payment_intents', 'tx_hash', 'tx_hash TEXT');
  ensure('payment_intents', 'related_conversation_public_id', 'related_conversation_public_id TEXT');
  ensure('payment_intents', 'related_message_public_id', 'related_message_public_id TEXT');
  ensure('payment_intents', 'created_at', 'created_at TEXT');
  ensure('payment_intents', 'cancelled_at', 'cancelled_at TEXT');
  ensure('payment_intents', 'submitted_at', 'submitted_at TEXT');
  ensure('payment_intents', 'confirmed_at', 'confirmed_at TEXT');
  ensure('payment_intents', 'failure_reason', 'failure_reason TEXT');

  ensure('secure_message_fee_events', 'public_id', 'public_id TEXT');
  ensure('secure_message_fee_events', 'message_public_id', 'message_public_id TEXT');
  ensure('secure_message_fee_events', 'secure_session_public_id', 'secure_session_public_id TEXT');
  ensure('secure_message_fee_events', 'conversation_public_id', 'conversation_public_id TEXT');
  ensure('secure_message_fee_events', 'payer_user_id', 'payer_user_id TEXT');
  ensure('secure_message_fee_events', 'payer_role', 'payer_role TEXT');
  ensure('secure_message_fee_events', 'fee_type', 'fee_type TEXT');
  ensure('secure_message_fee_events', 'amount_usd', 'amount_usd TEXT');
  ensure('secure_message_fee_events', 'asset_code', 'asset_code TEXT');
  ensure('secure_message_fee_events', 'xlm_equivalent_estimate', 'xlm_equivalent_estimate TEXT');
  ensure('secure_message_fee_events', 'treasury_wallet', 'treasury_wallet TEXT');
  ensure('secure_message_fee_events', 'payment_intent_public_id', 'payment_intent_public_id TEXT');
  ensure('secure_message_fee_events', 'tx_hash', 'tx_hash TEXT');
  ensure('secure_message_fee_events', 'status', 'status TEXT');
  ensure('secure_message_fee_events', 'created_at', 'created_at TEXT');
  ensure('secure_message_fee_events', 'paid_at', 'paid_at TEXT');

  ensure('secure_subscriptions', 'public_id', 'public_id TEXT');
  ensure('secure_subscriptions', 'user_id', 'user_id TEXT');
  ensure('secure_subscriptions', 'plan_code', 'plan_code TEXT');
  ensure('secure_subscriptions', 'status', 'status TEXT');
  ensure('secure_subscriptions', 'intro_price_usd', 'intro_price_usd TEXT');
  ensure('secure_subscriptions', 'intro_months', 'intro_months INTEGER');
  ensure('secure_subscriptions', 'standard_price_usd', 'standard_price_usd TEXT');
  ensure('secure_subscriptions', 'current_period_start', 'current_period_start TEXT');
  ensure('secure_subscriptions', 'current_period_end', 'current_period_end TEXT');
  ensure('secure_subscriptions', 'last_fee_event_public_id', 'last_fee_event_public_id TEXT');
  ensure('secure_subscriptions', 'created_at', 'created_at TEXT');
  ensure('secure_subscriptions', 'updated_at', 'updated_at TEXT');
  ensure('secure_subscriptions', 'cancelled_at', 'cancelled_at TEXT');

  ensure('security_notifications', 'public_id', 'public_id TEXT');
  ensure('security_notifications', 'event_type', 'event_type TEXT');
  ensure('security_notifications', 'group_public_id', 'group_public_id TEXT');
  ensure('security_notifications', 'session_public_id', 'session_public_id TEXT');
  ensure('security_notifications', 'drift_reasons_json', 'drift_reasons_json TEXT');
  ensure('security_notifications', 'recommended_action', 'recommended_action TEXT');
  ensure('security_notifications', 'created_at', 'created_at TEXT');
  ensure('security_notifications', 'acknowledged_at', 'acknowledged_at TEXT');
  ensure('security_notifications', 'acknowledged_by', 'acknowledged_by TEXT');
  ensure('security_notifications', 'triage_status', "triage_status TEXT DEFAULT 'new'");
  ensure('security_notifications', 'triage_notes', 'triage_notes TEXT');
  ensure('security_notifications', 'severity', "severity TEXT DEFAULT 'medium'");

  ensure('security_notification_audit', 'public_id', 'public_id TEXT');
  ensure('security_notification_audit', 'notification_public_id', 'notification_public_id TEXT');
  ensure('security_notification_audit', 'action_type', 'action_type TEXT');
  ensure('security_notification_audit', 'actor_user_public_id', 'actor_user_public_id TEXT');
  ensure('security_notification_audit', 'from_triage_status', 'from_triage_status TEXT');
  ensure('security_notification_audit', 'to_triage_status', 'to_triage_status TEXT');
  ensure('security_notification_audit', 'from_severity', 'from_severity TEXT');
  ensure('security_notification_audit', 'to_severity', 'to_severity TEXT');
  ensure('security_notification_audit', 'notes', 'notes TEXT');
  ensure('security_notification_audit', 'created_at', 'created_at TEXT');

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_public_id ON users(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
    CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_public_id ON profiles(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_user_public_id ON profiles(user_public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_canonical_username ON profiles(canonical_username);
    CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);
    CREATE INDEX IF NOT EXISTS idx_profiles_discoverability ON profiles(discoverability);

    CREATE INDEX IF NOT EXISTS idx_contact_requests_sender_user_public_id ON contact_requests(sender_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_contact_requests_recipient_user_public_id ON contact_requests(recipient_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_contact_requests_status ON contact_requests(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_owner_contact_pair ON contacts(owner_user_public_id, contact_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_owner_user_public_id ON contacts(owner_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_contact_user_public_id ON contacts(contact_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_status ON contacts(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_users_public_id ON blocked_users(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_users_pair ON blocked_users(blocker_user_public_id, blocked_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_blocked_users_blocker_user_public_id ON blocked_users(blocker_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked_user_public_id ON blocked_users(blocked_user_public_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_public_id ON groups(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_conversation_public_id ON groups(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_groups_created_by_user_public_id ON groups(created_by_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_groups_privacy ON groups(privacy);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_public_id ON group_members(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_group_user_pair ON group_members(group_public_id, user_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_members_group_public_id ON group_members(group_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_members_user_public_id ON group_members(user_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_members_status ON group_members(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_group_invites_public_id ON group_invites(public_id);
    CREATE INDEX IF NOT EXISTS idx_group_invites_group_public_id ON group_invites(group_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_invites_inviter_user_public_id ON group_invites(inviter_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_invites_invitee_user_public_id ON group_invites(invitee_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_group_invites_status ON group_invites(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_sessions_public_id ON auth_sessions(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_sessions_refresh_token_hash ON auth_sessions(refresh_token_hash);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_public_id ON auth_sessions(user_public_id);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_device_public_id ON auth_sessions(device_public_id);
    CREATE INDEX IF NOT EXISTS idx_auth_sessions_status ON auth_sessions(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_devices_public_id ON devices(public_id);
    CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);
    CREATE INDEX IF NOT EXISTS idx_devices_trust_status ON devices(trust_status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_public_id ON conversations(public_id);
    CREATE INDEX IF NOT EXISTS idx_conversations_created_by_user_id ON conversations(created_by_user_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_conversation_members_public_id ON conversation_members(public_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_members_conversation_public_id ON conversation_members(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_members_user_id ON conversation_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_members_device_public_id ON conversation_members(device_public_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_conversation_user_state_pair ON conversation_user_state(conversation_public_id, user_public_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_user_state_conversation_public_id ON conversation_user_state(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_user_state_user_public_id ON conversation_user_state(user_public_id);
    CREATE INDEX IF NOT EXISTS idx_conversation_user_state_is_archived ON conversation_user_state(is_archived);
    CREATE INDEX IF NOT EXISTS idx_conversation_user_state_is_pinned ON conversation_user_state(is_pinned);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_sessions_public_id ON secure_sessions(public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_conversation_public_id ON secure_sessions(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_status ON secure_sessions(status);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_health_state ON secure_sessions(health_state);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_sender_device_public_id ON secure_sessions(sender_device_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_recipient_device_public_id ON secure_sessions(recipient_device_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_sessions_rotation_due_at ON secure_sessions(rotation_due_at);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_group_sessions_public_id ON secure_group_sessions(public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_sessions_group_id ON secure_group_sessions(group_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_sessions_conversation_public_id ON secure_group_sessions(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_sessions_status ON secure_group_sessions(status);

    CREATE INDEX IF NOT EXISTS idx_secure_group_session_members_session_public_id ON secure_group_session_members(session_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_session_members_group_id ON secure_group_session_members(group_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_session_members_user_public_id ON secure_group_session_members(user_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_session_members_device_public_id ON secure_group_session_members(device_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_session_members_membership_status ON secure_group_session_members(membership_status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_group_envelopes_public_id ON secure_group_envelopes(public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_envelopes_session_public_id ON secure_group_envelopes(session_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_envelopes_message_public_id ON secure_group_envelopes(message_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_envelopes_recipient_user_public_id ON secure_group_envelopes(recipient_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_envelopes_recipient_device_public_id ON secure_group_envelopes(recipient_device_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_group_envelopes_status ON secure_group_envelopes(envelope_status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_public_id ON messages(public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_secure_session_public_id ON messages(secure_session_public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_secure_group_session_public_id ON messages(secure_group_session_public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_public_id ON messages(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_reply_to_message_public_id ON messages(reply_to_message_public_id);
    CREATE INDEX IF NOT EXISTS idx_messages_deleted_for_everyone ON messages(deleted_for_everyone);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_message_user_state_message_user ON message_user_state(message_public_id, user_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_user_state_user_public_id ON message_user_state(user_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_user_state_deleted_for_me ON message_user_state(deleted_for_me);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_message_reactions_message_user ON message_reactions(message_public_id, user_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_reactions_message_public_id ON message_reactions(message_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_reactions_user_public_id ON message_reactions(user_public_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_message_attachments_public_id ON message_attachments(public_id);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_message_public_id ON message_attachments(message_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_conversation_public_id ON message_attachments(conversation_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_group_public_id ON message_attachments(group_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_uploaded_by_user_public_id ON message_attachments(uploaded_by_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_attachment_type ON message_attachments(attachment_type);
    CREATE INDEX IF NOT EXISTS idx_message_attachments_storage_status ON message_attachments(storage_status);

    CREATE INDEX IF NOT EXISTS idx_attachment_state_events_attachment_public_id ON attachment_state_events(attachment_public_id);
    CREATE INDEX IF NOT EXISTS idx_attachment_state_events_changed_by_user_public_id ON attachment_state_events(changed_by_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_attachment_state_events_to_status ON attachment_state_events(to_status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_events_public_id ON audit_events(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_wallets_public_id ON wallets(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_public_id ON transactions(public_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_tx_hash ON transactions(tx_hash);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_stellar_operation_id ON transactions(stellar_operation_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_intents_public_id ON payment_intents(public_id);
    CREATE INDEX IF NOT EXISTS idx_payment_intents_tx_hash ON payment_intents(tx_hash);
    CREATE INDEX IF NOT EXISTS idx_payment_intents_sender_user_id ON payment_intents(sender_user_id);
    CREATE INDEX IF NOT EXISTS idx_payment_intents_recipient_user_id ON payment_intents(recipient_user_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_message_fee_events_public_id ON secure_message_fee_events(public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_message_public_id ON secure_message_fee_events(message_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_payer_user_id ON secure_message_fee_events(payer_user_id);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_payment_intent_public_id ON secure_message_fee_events(payment_intent_public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_tx_hash ON secure_message_fee_events(tx_hash);
    CREATE INDEX IF NOT EXISTS idx_secure_message_fee_events_status ON secure_message_fee_events(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_subscriptions_public_id ON secure_subscriptions(public_id);
    CREATE INDEX IF NOT EXISTS idx_secure_subscriptions_user_id ON secure_subscriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_secure_subscriptions_status ON secure_subscriptions(status);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_security_notifications_public_id ON security_notifications(public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_event_type ON security_notifications(event_type);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_group_public_id ON security_notifications(group_public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_session_public_id ON security_notifications(session_public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_acknowledged_at ON security_notifications(acknowledged_at);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_triage_status ON security_notifications(triage_status);
    CREATE INDEX IF NOT EXISTS idx_security_notifications_severity ON security_notifications(severity);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_security_notification_audit_public_id ON security_notification_audit(public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notification_audit_notification_public_id ON security_notification_audit(notification_public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notification_audit_actor_user_public_id ON security_notification_audit(actor_user_public_id);
    CREATE INDEX IF NOT EXISTS idx_security_notification_audit_action_type ON security_notification_audit(action_type);
  `);

  return db;
}

module.exports = { createDatabase };
