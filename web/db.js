const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const migrations = [
  {
    version: 1,
    statements: [
      "PRAGMA foreign_keys = ON;",
      "PRAGMA journal_mode = WAL;",
      "PRAGMA synchronous = NORMAL;",
      "PRAGMA temp_store = MEMORY;",
      "CREATE TABLE IF NOT EXISTS users (uid TEXT PRIMARY KEY, public_key TEXT NOT NULL, created_at INTEGER NOT NULL DEFAULT (unixepoch()));",
      "CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'blocked', 'archived')), ephemeral_toggle INTEGER NOT NULL DEFAULT 0 CHECK (ephemeral_toggle IN (0, 1)), ttl_setting INTEGER NOT NULL DEFAULT 0 CHECK (ttl_setting >= 0), created_at INTEGER NOT NULL DEFAULT (unixepoch()));",
      "CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, sender_id TEXT NOT NULL, payload_encrypted BLOB, file_blob_pointer TEXT, timestamp INTEGER NOT NULL, read_status INTEGER NOT NULL DEFAULT 0 CHECK (read_status IN (0, 1)), expiry_timestamp INTEGER, message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text', 'file', 'system')), FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE, FOREIGN KEY (sender_id) REFERENCES users(uid) ON DELETE CASCADE);",
      "CREATE INDEX IF NOT EXISTS idx_messages_conversation_timestamp ON messages(conversation_id, timestamp DESC);",
      "CREATE INDEX IF NOT EXISTS idx_messages_expiry ON messages(expiry_timestamp, read_status);",
      "CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);",
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL DEFAULT (unixepoch()));"
    ]
  }
];

function ensureDirectory(filePath) {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
}

function applyMigrations(database) {
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");
  database.pragma("synchronous = NORMAL");
  database.pragma("temp_store = MEMORY");
  database.pragma("busy_timeout = 5000");

  database.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL DEFAULT (unixepoch()));");
  const appliedVersions = new Set(
    database.prepare("SELECT version FROM schema_migrations ORDER BY version ASC").all().map((row) => row.version)
  );

  const transaction = database.transaction(() => {
    for (const migration of migrations) {
      if (appliedVersions.has(migration.version)) {
        continue;
      }

      for (const statement of migration.statements) {
        if (statement.startsWith("PRAGMA ") || statement.includes("schema_migrations")) {
          database.exec(statement);
        } else {
          database.exec(statement);
        }
      }

      database.prepare("INSERT INTO schema_migrations(version) VALUES (?)").run(migration.version);
    }
  });

  transaction();
}

class SQLiteConnectionPool {
  constructor(filePath, { maxReaders = 2 } = {}) {
    this.filePath = filePath;
    this.maxReaders = maxReaders;
    this.writeDatabase = null;
    this.readDatabases = [];
    this.readCursor = 0;
  }

  open() {
    if (this.writeDatabase) {
      return this;
    }

    ensureDirectory(this.filePath);
    this.writeDatabase = new Database(this.filePath);
    applyMigrations(this.writeDatabase);

    this.readDatabases = [];
    for (let index = 0; index < this.maxReaders; index += 1) {
      const reader = new Database(this.filePath, { readonly: true, fileMustExist: true });
      reader.pragma("foreign_keys = ON");
      reader.pragma("busy_timeout = 5000");
      this.readDatabases.push(reader);
    }

    return this;
  }

  acquireReader() {
    if (!this.readDatabases.length) {
      throw new Error("SQLite pool not opened.");
    }

    const reader = this.readDatabases[this.readCursor % this.readDatabases.length];
    this.readCursor += 1;
    return reader;
  }

  execute(sql, params = []) {
    if (!this.writeDatabase) {
      throw new Error("SQLite pool not opened.");
    }

    return this.writeDatabase.prepare(sql).run(params);
  }

  queryAll(sql, params = []) {
    const reader = this.acquireReader();
    return reader.prepare(sql).all(params);
  }

  close() {
    for (const reader of this.readDatabases) {
      reader.close();
    }
    this.readDatabases = [];

    if (this.writeDatabase) {
      this.writeDatabase.close();
      this.writeDatabase = null;
    }
  }
}

class MessageRepository {
  constructor(pool) {
    this.pool = pool;
  }

  insertMessage(message) {
    const statement = this.pool.writeDatabase.prepare(
      "INSERT INTO messages (id, conversation_id, sender_id, payload_encrypted, file_blob_pointer, timestamp, read_status, expiry_timestamp, message_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    try {
      statement.run([
        message.id,
        message.conversationId,
        message.senderId,
        message.payloadEncrypted,
        message.fileBlobPointer ?? null,
        message.timestamp,
        message.readStatus ? 1 : 0,
        message.expiryTimestamp ?? null,
        message.messageType
      ]);
    } finally {
      statement.free();
    }
  }

  purgeExpiredMessages(currentEpochSeconds = Math.floor(Date.now() / 1000)) {
    const statement = this.pool.writeDatabase.prepare(
      "DELETE FROM messages WHERE read_status = 1 AND expiry_timestamp IS NOT NULL AND expiry_timestamp <= ?"
    );
    try {
      statement.run([currentEpochSeconds]);
    } finally {
      statement.free();
    }
  }

  getConversationMessages(conversationId) {
    return this.pool.queryAll(
      "SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC",
      [conversationId]
    );
  }
}

function initializeCipherNodeDatabase() {
  const pool = new SQLiteConnectionPool(path.resolve(process.cwd(), "ciphernode.sqlite"), { maxReaders: 2 });
  pool.open();
  return {
    pool,
    repository: new MessageRepository(pool)
  };
}

module.exports = {
  SQLiteConnectionPool,
  MessageRepository,
  initializeCipherNodeDatabase,
  migrations
};