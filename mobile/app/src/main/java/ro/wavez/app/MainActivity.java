// Owner: Ayan. Aplicația de Android a WAVEZ: aplicația web într-un WebView, cu o punte către telefon.
//
// Pagina vede puntea ca `window.WavezNative` (frontend/src/api/location.ts):
//   startBeacon(json)  pornește codul Bluetooth și locația în fundal (BeaconService)
//   stopBeacon()       le oprește
//   listen(lang)       ascultă o propoziție; rezultatul vine ca eveniment `wavez:speech` {text, final, error}
//   speak(text, lang)  rostește textul; la final vine evenimentul `wavez:spoken`
//   speakAs(text, lang, gender)  la fel, cu vocea aleasă de om: "m" (masculină) sau "f" (feminină)
//   stopSpeaking()
package ro.wavez.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    static final String APP_URL = BuildConfig.APP_URL;
    private static final int REQ_GEO = 1, REQ_MIC = 2, REQ_BEACON = 3, REQ_LISTEN = 4;

    /** Pagina deschisă acum, ca serviciul să-i poată spune ce telefoane a auzit. */
    static volatile MainActivity current;

    private WebView web;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;
    private PermissionRequest micRequest;
    private String pendingBeacons;
    private String pendingListenLang;
    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    /** Vocea aleasă în aplicație: "m" sau "f" (implicit masculină, Helios e nume masculin). */
    private String voiceGender = "m";
    private boolean ttsReady;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // build-ul de test: pagina se poate inspecta de pe laptop (chrome://inspect), ca să vedem erorile
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B1220);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUserAgentString(s.getUserAgentString() + " WavezApp/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptCookie(true);

        web.addJavascriptInterface(new Bridge(), "WavezNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        if (state == null || web.restoreState(state) == null) web.loadUrl(APP_URL);
    }

    @Override
    protected void onStart() {
        super.onStart();
        current = this;
    }

    @Override
    protected void onStop() {
        if (current == this) current = null;
        CookieManager.getInstance().flush();
        super.onStop();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (recognizer != null) recognizer.destroy();
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Trimite un eveniment paginii: `window.dispatchEvent(new CustomEvent(name, {detail}))`. */
    void emit(String name, JSONObject detail) {
        final String js = "window.dispatchEvent(new CustomEvent(" + JSONObject.quote(name) + ",{detail:" + detail + "}))";
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript(js, null);
        });
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private static boolean sameSite(Uri uri) {
        String host = Uri.parse(APP_URL).getHost();
        return host != null && host.equalsIgnoreCase(uri.getHost());
    }

    // ------------------------------------------------ pagina

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (sameSite(uri)) return false;
            try { // linkurile din afară se deschid în browser, nu în aplicație (aici pagina are acces la punte)
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) {
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                    + "<body style='background:#0B1220;color:#E5E7EB;font-family:sans-serif;padding:32px;text-align:center'>"
                    + "<h2>" + getString(R.string.offline_title) + "</h2><p style='color:#9CA3AF;line-height:1.5'>"
                    + getString(R.string.offline_text) + "</p><a href='" + APP_URL + "' style='display:inline-block;"
                    + "margin-top:16px;padding:12px 20px;border-radius:12px;background:#22D3EE;color:#0B1220;"
                    + "text-decoration:none;font-weight:600'>" + getString(R.string.offline_retry) + "</a></body></html>";
            view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            if (!sameSite(Uri.parse(origin))) {
                callback.invoke(origin, false, false);
            } else if (has(Manifest.permission.ACCESS_FINE_LOCATION)) {
                callback.invoke(origin, true, false);
            } else {
                geoOrigin = origin;
                geoCallback = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
            }
        }

        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean mic = false;
            for (String r : request.getResources()) mic |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r);
            if (!mic || !sameSite(request.getOrigin())) {
                request.deny();
            } else if (has(Manifest.permission.RECORD_AUDIO)) {
                request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            } else {
                micRequest = request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (code == REQ_GEO && geoCallback != null) {
            geoCallback.invoke(geoOrigin, ok, false);
            geoCallback = null;
        } else if (code == REQ_MIC && micRequest != null) {
            if (ok) micRequest.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
            else micRequest.deny();
            micRequest = null;
        } else if (code == REQ_BEACON && pendingBeacons != null) {
            startBeaconService(pendingBeacons); // pornește cu ce a primit: fără Bluetooth rămâne locația, și invers
            pendingBeacons = null;
        } else if (code == REQ_LISTEN && pendingListenLang != null) {
            if (ok) listenNow(pendingListenLang);
            else speechEvent("", true, "denied");
            pendingListenLang = null;
        }
    }

    // ------------------------------------------------ puntea către pagină

    /** Publică: WebView cheamă metodele prin reflecție. */
    public class Bridge {
        @JavascriptInterface
        public void startBeacon(String codesJson) {
            runOnUiThread(() -> {
                List<String> missing = new ArrayList<>();
                if (!has(Manifest.permission.ACCESS_FINE_LOCATION)) missing.add(Manifest.permission.ACCESS_FINE_LOCATION);
                if (Build.VERSION.SDK_INT >= 31) {
                    for (String p : new String[]{Manifest.permission.BLUETOOTH_SCAN,
                            Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT})
                        if (!has(p)) missing.add(p);
                }
                if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS))
                    missing.add(Manifest.permission.POST_NOTIFICATIONS);
                if (missing.isEmpty() || BeaconService.running) {
                    startBeaconService(codesJson);
                } else {
                    pendingBeacons = codesJson;
                    requestPermissions(missing.toArray(new String[0]), REQ_BEACON);
                }
            });
        }

        @JavascriptInterface
        public void stopBeacon() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, BeaconService.class)));
        }

        @JavascriptInterface
        public void listen(String lang) {
            runOnUiThread(() -> {
                if (has(Manifest.permission.RECORD_AUDIO)) {
                    listenNow(lang);
                } else {
                    pendingListenLang = lang == null ? "" : lang;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_LISTEN);
                }
            });
        }

        @JavascriptInterface
        public void stopListening() {
            runOnUiThread(() -> {
                if (recognizer != null) recognizer.stopListening();
            });
        }

        @JavascriptInterface
        public void speak(String text, String lang) {
            runOnUiThread(() -> speakNow(text, lang));
        }

        /** Ca `speak`, cu vocea aleasă de om (#206): gender = "m" sau "f". */
        @JavascriptInterface
        public void speakAs(String text, String lang, String gender) {
            runOnUiThread(() -> {
                voiceGender = "f".equals(gender) ? "f" : "m";
                speakNow(text, lang);
            });
        }

        @JavascriptInterface
        public void stopSpeaking() {
            runOnUiThread(() -> {
                if (tts != null) tts.stop();
            });
        }

        /** Ce poate telefonul: {"version", "ble", "speech"}. */
        @JavascriptInterface
        public String info() {
            try {
                return new JSONObject()
                        .put("version", BuildConfig.VERSION_NAME)
                        .put("ble", getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE))
                        .put("speech", SpeechRecognizer.isRecognitionAvailable(MainActivity.this))
                        .put("beacon", BeaconService.running)
                        .toString();
            } catch (Exception e) {
                return "{}";
            }
        }
    }

    private void startBeaconService(String codesJson) {
        try {
            JSONArray codes = new JSONArray(codesJson == null ? "[]" : codesJson);
            if (codes.length() == 0) return;
            boolean location = has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION);
            boolean ble = Build.VERSION.SDK_INT < 31 ? location
                    : has(Manifest.permission.BLUETOOTH_SCAN) && has(Manifest.permission.BLUETOOTH_ADVERTISE);
            if (!location && !ble) return;   // fără nicio permisiune, serviciul nu are ce face și Android l-ar opri
            Intent i = new Intent(this, BeaconService.class)
                    .putExtra(BeaconService.EXTRA_CODE, codes.getString(0))
                    .putExtra(BeaconService.EXTRA_BASE, APP_URL)
                    .putExtra(BeaconService.EXTRA_COOKIE, CookieManager.getInstance().getCookie(APP_URL));
            startForegroundService(i);
        } catch (Exception ignored) { // un cod stricat sau un telefon care refuză serviciul nu oprește pagina
        }
    }

    // ------------------------------------------------ voce (WebView nu are recunoaștere vocală)

    private static Locale locale(String lang) {
        return lang == null || lang.isEmpty() ? new Locale("ro", "RO") : Locale.forLanguageTag(lang);
    }

    private void speechEvent(String text, boolean isFinal, String error) {
        try {
            emit("wavez:speech", new JSONObject().put("text", text).put("final", isFinal)
                    .put("error", error == null ? JSONObject.NULL : error));
        } catch (Exception ignored) {
        }
    }

    private void listenNow(String lang) {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            speechEvent("", true, "unavailable");
            return;
        }
        if (tts != null) tts.stop();
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this);
            recognizer.setRecognitionListener(new RecognitionListener() {
                private String best(Bundle b) {
                    ArrayList<String> list = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    return list == null || list.isEmpty() ? "" : list.get(0);
                }

                @Override public void onResults(Bundle results) { speechEvent(best(results), true, null); }
                @Override public void onPartialResults(Bundle partial) { speechEvent(best(partial), false, null); }
                @Override public void onError(int error) {
                    boolean silence = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
                    speechEvent("", true, silence ? "no-speech" : "error-" + error);
                }
                @Override public void onReadyForSpeech(Bundle params) { }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onEvent(int eventType, Bundle params) { }
            });
        }
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale(lang).toLanguageTag())
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        recognizer.cancel();
        recognizer.startListening(i);
    }

    private void speakNow(final String text, final String lang) {
        if (text == null || text.trim().isEmpty()) return;
        if (tts == null) {
            tts = new TextToSpeech(this, status -> {
                ttsReady = status == TextToSpeech.SUCCESS;
                if (ttsReady) speakNow(text, lang);
                else emit("wavez:spoken", new JSONObject());
            });
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { emit("wavez:spoken", new JSONObject()); }
                @Override public void onError(String id) { emit("wavez:spoken", new JSONObject()); }
            });
            return;
        }
        if (!ttsReady) return;
        tts.setLanguage(locale(lang));
        // vocea de genul cerut, dacă motorul o numește („male” / „female” în nume sau în trăsături);
        // altfel aceeași voce, cu tonul mai jos sau mai sus
        boolean exact = chooseVoice(locale(lang), voiceGender);
        tts.setPitch(exact ? 1.0f : ("f".equals(voiceGender) ? 1.15f : 0.8f));
        tts.setSpeechRate(0.95f);
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wavez");
    }

    private boolean chooseVoice(Locale want, String gender) {
        try {
            java.util.Set<Voice> voices = tts.getVoices();
            if (voices == null) return false;
            String tag = "f".equals(gender) ? "female" : "male";
            for (Voice v : voices) {
                if (v.getLocale() == null || !v.getLocale().getLanguage().equals(want.getLanguage())) continue;
                String name = v.getName().toLowerCase(Locale.ROOT);
                boolean match = name.contains("#" + tag) || name.contains("-" + tag) || name.contains("_" + tag);
                if (!match && v.getFeatures() != null) {
                    for (String f : v.getFeatures()) {
                        if (f != null && f.toLowerCase(Locale.ROOT).contains("gender=" + tag)) match = true;
                    }
                }
                if (match) {
                    tts.setVoice(v);
                    return true;
                }
            }
        } catch (RuntimeException e) {
            // unele motoare TTS nu dau lista de voci: rămâne vocea implicită, cu tonul ajustat
        }
        return false;
    }
}
