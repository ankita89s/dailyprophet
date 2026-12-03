package com.ankita.dailyprophet

import android.Manifest
import android.content.ContentValues
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import org.json.JSONObject
import java.io.File

/**
 * Hosts the shared web app (../../web, bundled as assets) and gives it native powers through
 * the `DPNative` bridge: Google sign-in for Drive (Google blocks its sign-in pages inside web
 * views), real notifications with Done/Snooze, file picking and saving exports to Downloads.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var web: WebView
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val pickFiles = registerForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        fileCallback?.onReceiveValue(uris.toTypedArray())
        fileCallback = null
    }

    private val consent = registerForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) { res ->
        if (res.resultCode == RESULT_OK) {
            try {
                deliverToken(Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(res.data))
            } catch (e: Exception) {
                deliverError(e.message ?: "sign-in failed")
            }
        } else deliverError("sign-in cancelled")
    }

    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Reminders.ensureChannel(this)
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)

        // Serve the bundled web app from a stable https origin, so its local storage persists.
        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        setContentView(web)
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
        }
        web.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == APP_HOST) return false
                startActivity(Intent(Intent.ACTION_VIEW, request.url)) // links (Google Calendar, recipes…) open outside
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                pickFiles.launch("*/*")
                return true
            }
        }
        web.addJavascriptInterface(Bridge(), "DPNative")
        if (savedInstanceState == null) web.loadUrl("https://$APP_HOST/assets/index.html${routeFrom(intent)}")
        else web.restoreState(savedInstanceState)

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() { if (web.canGoBack()) web.goBack() else finish() }
        })
    }

    override fun onSaveInstanceState(outState: Bundle) { super.onSaveInstanceState(outState); web.saveState(outState) }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val route = routeFrom(intent)
        if (route.isNotEmpty()) js("location.hash = ${JSONObject.quote(route)}")
    }

    override fun onResume() {
        super.onResume()
        js("window.__dpNativeResume && window.__dpNativeResume()")
    }

    private fun routeFrom(intent: Intent?): String = intent?.getStringExtra(EXTRA_ROUTE)?.let { "#/$it" } ?: ""

    /** Methods the web app calls as `window.DPNative.*`. They run on a background thread. */
    inner class Bridge {
        @JavascriptInterface fun platform(): String = "android"
        @JavascriptInterface fun requestToken(interactive: Boolean) = runOnUiThread { authorize(interactive) }
        @JavascriptInterface fun scheduleReminders(json: String) = Reminders.schedule(applicationContext, json)
        @JavascriptInterface fun takeActions(): String = Reminders.takeActions(applicationContext)
        @JavascriptInterface fun saveFile(name: String, mime: String, base64: String) = runOnUiThread { saveExport(name, mime, base64) }
    }

    // ---- Google sign-in for Drive (needs an Android OAuth client: package name + SHA-1) ----
    private fun authorize(interactive: Boolean) {
        val request = AuthorizationRequest.builder()
            .setRequestedScopes(listOf(Scope(DRIVE_FILE), Scope("email"), Scope("openid")))
            .build()
        Identity.getAuthorizationClient(this).authorize(request)
            .addOnSuccessListener { result ->
                val pending = result.pendingIntent
                if (result.hasResolution() && pending != null) {
                    if (interactive) consent.launch(IntentSenderRequest.Builder(pending.intentSender).build())
                    else deliverError("needs_consent")
                } else deliverToken(result)
            }
            .addOnFailureListener { e -> deliverError(e.message ?: "sign-in failed") }
    }

    private fun deliverToken(result: AuthorizationResult) {
        val token = result.accessToken ?: return deliverError("Google returned no access token")
        val reply = JSONObject()
            .put("token", token)
            .put("expiresIn", 3300)
            .put("scope", result.grantedScopes.joinToString(" "))
        js("window.__dpNativeToken($reply)")
    }

    private fun deliverError(message: String) = js("window.__dpNativeToken(${JSONObject().put("error", message)})")

    private fun js(code: String) = runOnUiThread { if (::web.isInitialized) web.evaluateJavascript(code, null) }

    // ---- exports (zip / json / csv) → Downloads/DailyProphet, or a share sheet on older phones ----
    private fun saveExport(name: String, mime: String, base64: String) {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime.ifBlank { "application/octet-stream" })
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/DailyProphet")
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: error("could not create the file")
                contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
                Toast.makeText(this, "Saved to Downloads/DailyProphet/$name", Toast.LENGTH_LONG).show()
            } else {
                val dir = File(cacheDir, "exports").apply { mkdirs() }
                val file = File(dir, name).apply { writeBytes(bytes) }
                val uri = FileProvider.getUriForFile(this, "$packageName.files", file)
                startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION), name))
            }
        } catch (e: Exception) {
            Toast.makeText(this, "Could not save: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    companion object {
        const val APP_HOST = "appassets.androidplatform.net"
        const val DRIVE_FILE = "https://www.googleapis.com/auth/drive.file"
        const val EXTRA_ROUTE = "route"
    }
}
