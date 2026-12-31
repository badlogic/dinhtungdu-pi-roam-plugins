package com.tungdu.pi

import android.app.Activity
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

/**
 * What is shared from another app, as a sheet over it: a line to add, and Send sends it to Alfred (Assistants' share route)
 * while the person stays where they were. Pictures, voice memos and other files go with it, attached as the web chat attaches
 * them, the same as on the iPhone. A link to Pi itself goes on to the app.
 *
 * The sheet is as tall as what was shared: a link is a row over the message box, long words grow it up to the status bar,
 * then scroll. In Studio's look (`packages/studio/tokens.module.css`), as the iPhone's share sheet is.
 */
class ShareActivity : Activity() {
    private val address get() = getSharedPreferences("pi", MODE_PRIVATE).getString("address", null)
        ?.let { Uri.parse(it) }?.let { "${it.scheme}://${it.authority}" }

    private val dark get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    // Studio's colours: the ground, the panes on it, ink, second ink and one hairline.
    private fun pick(light: String, dark: String) = Color.parseColor(if (this.dark) dark else light)
    private val ink get() = pick("#161615", "#F3F3F1")
    private val faint get() = pick("#595955", "#A1A19D")
    private val sheetColor get() = pick("#F1F1EF", "#0B0B0C")
    private val cardColor get() = pick("#FFFFFF", "#151517")
    private val hair get() = pick("#12161614", "#13FFFFFF")

    private lateinit var shared: String
    private var files: List<Uri> = emptyList()
    private lateinit var field: EditText
    private lateinit var send: ImageButton
    private var sending = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim() ?: ""
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() && !text.contains(it) }
        val link = Regex("https?://\\S+").find(text)?.value
        val home = address?.let { Uri.parse(it).host }
        files = if (intent.action == Intent.ACTION_SEND_MULTIPLE) intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM) ?: emptyList()
        else listOfNotNull(intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM))
        if (address == null || (files.isEmpty() && link != null && text == link && Uri.parse(link).host == home)) return toApp()
        shared = listOfNotNull(subject, text.takeIf { it.isNotEmpty() }).joinToString("\n")
        Shortcuts.offerAlfred(this)
        val title = when {
            files.size == 1 -> nameOf(files[0])
            files.isNotEmpty() -> "${files.size} ${if (files.all { typeOf(it).startsWith("image/") }) "pictures" else "files"}"
            else -> subject ?: link?.let { Uri.parse(it).host?.removePrefix("www.") }
        }
        setContentView(sheet(title, text, link))
        field.requestFocus()
    }

    private fun dp(value: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value.toFloat(), resources.displayMetrics).toInt()

    private fun round(color: Int, radius: Int, top: Boolean = false, edge: Boolean = false) = GradientDrawable().apply {
        setColor(color)
        val r = dp(radius).toFloat()
        cornerRadii = if (top) floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f) else FloatArray(8) { r }
        if (edge) setStroke(1, hair)
    }

    private fun icon(res: Int, tint: Int, size: Int, onClick: () -> Unit) = ImageButton(this).apply {
        setImageResource(res)
        setColorFilter(tint)
        background = null
        layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
        setOnClickListener { onClick() }
    }

    private fun sheet(title: String?, text: String, link: String?): View {
        val root = FrameLayout(this)
        // A press above the sheet puts it away, as the share sheet's own do.
        root.setOnClickListener { finish() }
        val sheet = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = round(sheetColor, 24, top = true)
            setPadding(dp(12), dp(4), dp(12), dp(8))
            isClickable = true
        }
        root.addView(sheet, FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, Gravity.BOTTOM))
        root.setOnApplyWindowInsetsListener { _, insets ->
            val bottom = insets.getInsets(WindowInsets.Type.ime() or WindowInsets.Type.navigationBars()).bottom
            sheet.setPadding(dp(12), dp(4), dp(12), dp(8) + bottom)
            // Long words grow the sheet up to the status bar, and no further.
            root.setPadding(0, insets.getInsets(WindowInsets.Type.statusBars()).top + dp(8), 0, 0)
            insets
        }

        val head = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        head.addView(icon(R.drawable.ic_close, faint, 44) { finish() })
        head.addView(TextView(this).apply {
            this.text = "Alfred"
            setTextColor(ink)
            textSize = 16f
            typeface = Typeface.create(Typeface.DEFAULT, 600, false)
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        head.addView(icon(R.drawable.ic_open, faint, 44) { toApp() })
        sheet.addView(head)

        if (text.isNotEmpty() || files.isNotEmpty()) {
            val card = LinearLayout(this).apply { setPadding(dp(12), dp(12), dp(12), dp(12)) }
            // The pictures themselves, else a mark for what was shared: a voice memo, a film, a file or a link.
            val pictures = files.filter { typeOf(it).startsWith("image/") }.take(3)
            for (picture in pictures) card.addView(ImageView(this).apply {
                setImageURI(picture)
                scaleType = ImageView.ScaleType.CENTER_CROP
                background = round(cardColor, 8)
                clipToOutline = true
            }, LinearLayout.LayoutParams(dp(36), dp(36)).apply { marginEnd = dp(6) })
            val type = files.firstOrNull()?.let { typeOf(it) } ?: ""
            val mark = when {
                pictures.isNotEmpty() -> null
                type.startsWith("audio/") -> R.drawable.ic_voice
                type.startsWith("video/") -> R.drawable.ic_film
                files.isNotEmpty() -> R.drawable.ic_file
                link != null -> R.drawable.ic_link
                else -> null
            }
            if (mark != null) card.addView(ImageView(this).apply {
                setImageResource(mark)
                setColorFilter(faint)
            }, LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginEnd = dp(12) })
            if (pictures.isNotEmpty()) card.gravity = if (text.isEmpty()) Gravity.CENTER_VERTICAL else Gravity.TOP
            val words = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            if (title != null) words.addView(TextView(this).apply {
                this.text = title
                setTextColor(ink)
                textSize = 14f
                typeface = Typeface.create(Typeface.DEFAULT, 500, false)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            })
            if (text.isNotEmpty()) words.addView(TextView(this).apply {
                this.text = text
                setTextColor(faint)
                textSize = 14f
            })
            card.addView(words, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
            // All of what was shared; with a weight, the card gives way when the sheet reaches the top, and scrolls.
            val scroll = ScrollView(this).apply {
                background = round(cardColor, 14, edge = true)
                clipToOutline = true
            }
            scroll.addView(card)
            sheet.addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT, 1f).apply { topMargin = dp(4) })
        }

        val box = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            background = round(cardColor, 20, edge = true)
            setPadding(dp(12), dp(6), dp(6), dp(6))
        }
        field = EditText(this).apply {
            hint = "Message"
            setHintTextColor(faint)
            setTextColor(ink)
            textSize = 16f
            background = null
            maxLines = 5
            imeOptions = EditorInfo.IME_FLAG_NO_ENTER_ACTION
        }
        box.addView(field, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        send = ImageButton(this).apply {
            setImageResource(R.drawable.ic_send)
            setColorFilter(pick("#FFFFFF", "#161615"))
            background = round(ink, 18)
            setOnClickListener { send() }
        }
        box.addView(send, LinearLayout.LayoutParams(dp(36), dp(36)))
        sheet.addView(box, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })
        return root
    }

    private fun send() {
        if (sending) return
        val line = field.text.toString().trim()
        val message = listOf(line, shared).filter { it.isNotEmpty() }.joinToString("\n\n")
        if (message.isEmpty() && files.isEmpty()) return
        val origin = address ?: return toApp()
        sending = true
        send.alpha = 0.4f
        Thread {
            val status = runCatching { toAlfred(origin, message) }.getOrDefault(0)
            runOnUiThread {
                sending = false
                send.alpha = 1f
                when (status) {
                    200 -> {
                        Toast.makeText(this, "Sent to Alfred", Toast.LENGTH_SHORT).show()
                        finish()
                    }
                    401, 403 -> {
                        Toast.makeText(this, "Opening Pi once: the next share sends by itself", Toast.LENGTH_LONG).show()
                        toApp()
                    }
                    else -> Toast.makeText(this, "Couldn't send it. Try again.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    /**
     * The message to Alfred, each file attached as the web chat attaches one: Pi says where it lands, the bytes go to Pi's own
     * upload, and the message carries a chip for each. The status of the first step Pi refused, else of the message.
     */
    private fun toAlfred(origin: String, message: String): Int {
        val attached = JSONArray()
        for (uri in files) {
            val (status, answer) = call("POST", "$origin/x/tung.assistants/share/attach", origin, "application/json") {
                it.write(JSONObject().put("name", nameOf(uri)).toString().toByteArray())
            }
            if (status != 200) return status
            val spot = JSONObject(answer)
            val (landed) = call("PUT", URL(URL(origin), spot.getString("url")).toString(), origin, "application/octet-stream") { out ->
                contentResolver.openInputStream(uri)?.use { it.copyTo(out) }
            }
            if (landed != 200) return landed
            attached.put(spot.getJSONObject("file"))
        }
        return call("POST", "$origin/x/tung.assistants/share", origin, "application/json") {
            it.write(JSONObject().put("text", message).put("files", attached).toString().toByteArray())
        }.first
    }

    /** A request to Pi, signed in as the page is: its status and what came back. */
    private fun call(method: String, url: String, origin: String, type: String, write: (OutputStream) -> Unit): Pair<Int, String> {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.doOutput = true
            connection.connectTimeout = 15_000
            connection.readTimeout = 120_000
            connection.setChunkedStreamingMode(64 * 1024)
            connection.setRequestProperty("Content-Type", type)
            connection.setRequestProperty("Origin", origin)
            getSharedPreferences("pi", MODE_PRIVATE).getString("token", null)?.takeIf { it.isNotEmpty() }
                ?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            connection.outputStream.use(write)
            val status = connection.responseCode
            return status to if (status == 200) connection.inputStream.bufferedReader().use { it.readText() } else ""
        } finally {
            connection.disconnect()
        }
    }

    private fun typeOf(uri: Uri) = contentResolver.getType(uri) ?: "application/octet-stream"

    private fun nameOf(uri: Uri) = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) it.getString(0) else null
    } ?: uri.lastPathSegment ?: "File"

    /** Opens the app with what was shared, where Alfred's popup takes it (or a link to Pi opens). */
    private fun toApp() {
        val line = if (::field.isInitialized) field.text.toString().trim() else ""
        val forward = Intent(intent)
        if (line.isNotEmpty()) forward.putExtra(Intent.EXTRA_TEXT, listOf(line, shared).filter { it.isNotEmpty() }.joinToString("\n\n"))
        startActivity(forward.setClass(this, MainActivity::class.java)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
    }
}
