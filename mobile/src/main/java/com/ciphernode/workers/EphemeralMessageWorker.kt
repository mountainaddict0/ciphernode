package com.ciphernode.workers

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.ciphernode.db.CipherNodeDatabaseHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class EphemeralMessageWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val helper = CipherNodeDatabaseHelper(applicationContext)
        try {
            val database = helper.writableDatabase
            database.execSQL(
                """
                DELETE FROM messages
                WHERE read_status = 1
                  AND expiry_timestamp IS NOT NULL
                  AND expiry_timestamp <= strftime('%s', 'now')
                """.trimIndent()
            )
            Result.success()
        } catch (exception: Exception) {
            Result.retry()
        } finally {
            helper.close()
        }
    }
}