PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA temp_store = MEMORY;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    public_key TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'blocked', 'archived')),
    ephemeral_toggle INTEGER NOT NULL DEFAULT 0 CHECK (ephemeral_toggle IN (0, 1)),
    ttl_setting INTEGER NOT NULL DEFAULT 0 CHECK (ttl_setting >= 0),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id TEXT NOT NULL,
    payload_encrypted BLOB,
    file_blob_pointer TEXT,
    timestamp INTEGER NOT NULL,
    read_status INTEGER NOT NULL DEFAULT 0 CHECK (read_status IN (0, 1)),
    expiry_timestamp INTEGER,
    message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'file', 'system')),
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(uid) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_timestamp
    ON messages(conversation_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_messages_expiry
    ON messages(expiry_timestamp, read_status);

CREATE INDEX IF NOT EXISTS idx_conversations_status
    ON conversations(status);