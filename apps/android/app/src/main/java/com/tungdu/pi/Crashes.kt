package com.tungdu.pi

import android.content.Context
import android.net.Uri
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * The app's crashes go to Scratch on Pi (`packages/scratch`) as "Pi Roam crash ….txt", signed in as the page is, as the
 * iPhone's do. A crash's stack is kept in the app's files and sent on the next start; it waits there until Pi took it.
 */
object Crashes {
    private var started = false

    fun start(context: Context) {
        if (started) return send(context.applicationContext)
        started = true
        val app = context.applicationContext
        val folder = File(app.filesDir, "crashes").apply { mkdirs() }
        val before = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            runCatching {
                val stamp = SimpleDateFormat("yyyy-MM-dd HH.mm.ss", Locale.US).format(Date())
                File(folder, "Pi Roam crash $stamp.txt").writeText("Thread ${thread.name}\n\n${error.stackTraceToString()}")
            }
            before?.uncaughtException(thread, error)
        }
        send(app)
    }

    @Volatile private var sending = false

    /** Sends what waits; what Pi didn't take is tried again on the next start. */
    fun send(context: Context) {
        val prefs = context.getSharedPreferences("pi", Context.MODE_PRIVATE)
        val origin = prefs.getString("address", null)?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" } ?: return
        val files = File(context.filesDir, "crashes").listFiles()?.takeIf { it.isNotEmpty() } ?: return
        if (sending) return
        sending = true
        Thread {
            for (file in files) runCatching {
                val connection = (URL("$origin/x/tung.scratch/file?name=${URLEncoder.encode(file.name, "UTF-8")}&from=Android")
                    .openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    doOutput = true
                    connectTimeout = 15_000
                    readTimeout = 60_000
                    setRequestProperty("Content-Type", "text/plain")
                    setRequestProperty("Origin", origin)
                    prefs.getString("token", null)?.takeIf { it.isNotEmpty() }?.let { setRequestProperty("Authorization", "Bearer $it") }
                }
                connection.outputStream.use { it.write(file.readBytes()) }
                if (connection.responseCode == 200) file.delete()
                connection.disconnect()
            }
            sending = false
        }.start()
    }
}
