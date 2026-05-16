package com.ciphernode.db

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

object CipherNodeSchema {
    const val DATABASE_NAME = "ciphernode.db"
    const val DATABASE_VERSION = 1

    const val CREATE_USERS = """
        CREATE TABLE IF NOT EXISTS users (
            uid TEXT PRIMARY KEY,
            public_key TEXT NOT NULL,
            created_at INTEGER NOT NULL DEFAULT (unixepoch())
        )
    """.trimIndent()

    const val CREATE_CONVERSATIONS = """
        CREATE TABLE IF NOT EXISTS conversations (
            id TEXT PRIMARY KEY,
            status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'blocked', 'archived')),
            ephemeral_toggle INTEGER NOT NULL DEFAULT 0 CHECK (ephemeral_toggle IN (0, 1)),
            ttl_setting INTEGER NOT NULL DEFAULT 0 CHECK (ttl_setting >= 0),
            created_at INTEGER NOT NULL DEFAULT (unixepoch())
        )
    """.trimIndent()

    const val CREATE_MESSAGES = """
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
        )
    """.trimIndent()

    const val CREATE_INDEX_MESSAGES_CONVERSATION = """
        CREATE INDEX IF NOT EXISTS idx_messages_conversation_timestamp
            ON messages(conversation_id, timestamp DESC)
    """.trimIndent()

    const val CREATE_INDEX_MESSAGES_EXPIRY = """
        CREATE INDEX IF NOT EXISTS idx_messages_expiry
            ON messages(expiry_timestamp, read_status)
    """.trimIndent()
}

class CipherNodeDatabaseHelper(context: Context) : SQLiteOpenHelper(
    context,
    CipherNodeSchema.DATABASE_NAME,
    null,
    CipherNodeSchema.DATABASE_VERSION
) {

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.setForeignKeyConstraintsEnabled(true)
        db.enableWriteAheadLogging()
        db.execSQL("PRAGMA synchronous = NORMAL")
        db.execSQL("PRAGMA busy_timeout = 5000")
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(CipherNodeSchema.CREATE_USERS)
        db.execSQL(CipherNodeSchema.CREATE_CONVERSATIONS)
        db.execSQL(CipherNodeSchema.CREATE_MESSAGES)
        db.execSQL(CipherNodeSchema.CREATE_INDEX_MESSAGES_CONVERSATION)
        db.execSQL(CipherNodeSchema.CREATE_INDEX_MESSAGES_EXPIRY)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        var version = oldVersion
        while (version < newVersion) {
            when (version) {
                1 -> {
                    // Initial schema.
                }
                else -> {
                    throw IllegalStateException("Unsupported database migration path: $version -> $newVersion")
                }
            }
            version++
        }
    }
}

class CipherNodeDatabasePool(private val helper: CipherNodeDatabaseHelper) {
    private val writeLock = Any()

    fun <T> read(block: (SQLiteDatabase) -> T): T {
        val database = helper.readableDatabase
        return block(database)
    }

    fun <T> write(block: (SQLiteDatabase) -> T): T {
        synchronized(writeLock) {
            val database = helper.writableDatabase
            database.beginTransaction()
            return try {
                val result = block(database)
                database.setTransactionSuccessful()
                result
            } finally {
                database.endTransaction()
            }
        }
    }

    fun close() {
        helper.close()
    }
}