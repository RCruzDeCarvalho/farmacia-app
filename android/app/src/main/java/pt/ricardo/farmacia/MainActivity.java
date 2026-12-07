package pt.ricardo.farmacia;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.File;

/** Farmácia de Casa: abre a app web da farmácia numa janela própria. */
public class MainActivity extends Activity {

    static final String ENDERECO = "https://rcruzdecarvalho.github.io/farmacia-app/";

    private WebView web;
    private ValueCallback<Uri[]> escolha;
    private String textoRecebido = null;
    private Uri fotoCamara;
    private static final int PEDIDO_FICHEIROS = 7;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        web.setBackgroundColor(0xFFF4F6F4);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setUserAgentString(s.getUserAgentString() + " FarmaciaDeCasa/" + BuildConfig.VERSION_NAME);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Ponte(), "FarmaciaAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                Uri u = req.getUrl();
                String h = u.getHost();
                if (h != null && h.endsWith("rcruzdecarvalho.github.io")) return false;
                abrirFora(u);
                return true;
            }
        });

        // Links que abrem noutra janela (folhetos, Infomed, Drive) vão para o browser ou para a app certa
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView v, boolean dialogo, boolean gesto, Message msg) {
                WebView temp = new WebView(MainActivity.this);
                temp.setWebViewClient(new WebViewClient() {
                    boolean feito = false;
                    private void abrir(WebView t, Uri u) {
                        if (feito || u == null || "about".equals(u.getScheme())) return;
                        feito = true;
                        abrirFora(u);
                        t.post(t::destroy);
                    }
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView t, WebResourceRequest req) {
                        abrir(t, req.getUrl());
                        return true;
                    }
                    @Override
                    public void onPageStarted(WebView t, String url, android.graphics.Bitmap f) {
                        abrir(t, Uri.parse(url));
                    }
                });
                ((WebView.WebViewTransport) msg.obj).setWebView(temp);
                msg.sendToTarget();
                return true;
            }

            // "Tirar fotografia", "Escolher do telemóvel" e "Carregar PDF"
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (escolha != null) escolha.onReceiveValue(null);
                escolha = cb;
                boolean pdf = false;
                for (String t : p.getAcceptTypes()) if (t != null && t.contains("pdf")) pdf = true;
                Intent camara = pdf ? null : intentCamara();
                Intent i;
                if (!pdf && p.isCaptureEnabled() && camara != null) {
                    i = camara;
                } else {
                    Intent ficheiros = new Intent(Intent.ACTION_GET_CONTENT)
                            .addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(pdf ? "application/pdf" : "image/*");
                    if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE)
                        ficheiros.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    i = Intent.createChooser(ficheiros, pdf ? "Escolher o folheto" : "Escolher fotografias");
                    if (camara != null) i.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camara});
                }
                try {
                    startActivityForResult(i, PEDIDO_FICHEIROS);
                } catch (Exception e) {
                    escolha.onReceiveValue(null);
                    escolha = null;
                    Toast.makeText(MainActivity.this, "Não foi possível abrir a câmara ou os ficheiros.", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url != null && url.startsWith("http")) abrirFora(Uri.parse(url));
        });

        receber(getIntent());
        if (estado != null) web.restoreState(estado);
        else web.loadUrl(ENDERECO);
    }

    /** Texto partilhado de outra app (por exemplo a SMS de uma receita). A página vai buscá-lo. */
    private void receber(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (t != null && t.length() > 0) textoRecebido = t.toString();
        }
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        receber(i);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        verificarVersao();
    }

    /* ---------- versão nova do APK ---------- */
    private long ultimaVerificacao = 0;
    private boolean avisoAberto = false;

    private static int[] partes(String v) {
        String[] s = String.valueOf(v).replaceAll("[^0-9.]", "").split("\\.");
        int[] r = new int[3];
        for (int i = 0; i < Math.min(3, s.length); i++) try { r[i] = Integer.parseInt(s[i]); } catch (Exception e) { }
        return r;
    }

    private static boolean maisNova(String a, String b) {
        int[] x = partes(a), y = partes(b);
        for (int i = 0; i < 3; i++) if (x[i] != y[i]) return x[i] > y[i];
        return false;
    }

    /** Vê no GitHub se há um APK mais recente do que o instalado (no máximo de 6 em 6 horas). */
    private void verificarVersao() {
        long agora = System.currentTimeMillis();
        if (avisoAberto || agora - ultimaVerificacao < 6 * 3600 * 1000L) return;
        ultimaVerificacao = agora;
        new Thread(() -> {
            try {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(
                        "https://api.github.com/repos/RCruzDeCarvalho/farmacia-app/releases/latest").openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                if (c.getResponseCode() != 200) return;
                StringBuilder sb = new StringBuilder();
                try (java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream(), "UTF-8"))) {
                    String l; while ((l = r.readLine()) != null) sb.append(l);
                }
                org.json.JSONObject j = new org.json.JSONObject(sb.toString());
                String tag = j.optString("tag_name", "");
                String apk = null;
                org.json.JSONArray as = j.optJSONArray("assets");
                if (as != null) for (int i = 0; i < as.length(); i++) {
                    String u = as.getJSONObject(i).optString("browser_download_url", "");
                    if (u.endsWith(".apk")) apk = u;
                }
                if (apk == null || !maisNova(tag, BuildConfig.VERSION_NAME)) return;
                final String url = apk, nova = tag.replaceFirst("^v", "");
                runOnUiThread(() -> {
                    if (isFinishing() || avisoAberto) return;
                    avisoAberto = true;
                    new android.app.AlertDialog.Builder(MainActivity.this)
                            .setTitle("Versão nova")
                            .setMessage("Há uma versão nova da Farmácia de Casa (" + nova + "). Tens a " + BuildConfig.VERSION_NAME + ".\n\nO telemóvel vai descarregar o APK. Depois abre-o para instalar por cima.")
                            .setPositiveButton("Actualizar", (d, w) -> abrirFora(Uri.parse(url)))
                            .setNegativeButton("Agora não", null)
                            .setOnDismissListener(d -> avisoAberto = false)
                            .show();
                });
            } catch (Exception e) { }
        }).start();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    private Intent intentCamara() {
        try {
            File pasta = new File(getCacheDir(), "camara");
            pasta.mkdirs();
            File[] velhos = pasta.listFiles();
            if (velhos != null) for (File f : velhos)
                if (System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
            File f = new File(pasta, "foto_" + System.currentTimeMillis() + ".jpg");
            fotoCamara = Uri.parse("content://" + getPackageName() + ".ficheiros/camara/" + f.getName());
            Intent c = new Intent(MediaStore.ACTION_IMAGE_CAPTURE)
                    .putExtra(MediaStore.EXTRA_OUTPUT, fotoCamara)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            c.setClipData(ClipData.newRawUri(f.getName(), fotoCamara));
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido != PEDIDO_FICHEIROS || escolha == null) return;
        Uri[] r = null;
        if (resultado == RESULT_OK) {
            if (dados != null && dados.getClipData() != null && dados.getClipData().getItemCount() > 0
                    && !(dados.getClipData().getItemCount() == 1 && fotoCamara != null && fotoCamara.equals(dados.getClipData().getItemAt(0).getUri()))) {
                ClipData cd = dados.getClipData();
                r = new Uri[cd.getItemCount()];
                for (int i = 0; i < r.length; i++) r[i] = cd.getItemAt(i).getUri();
            } else if (dados != null && dados.getData() != null) {
                r = new Uri[]{dados.getData()};
            } else if (fotoCamara != null && tamanhoCamara() > 0) {
                r = new Uri[]{fotoCamara};
            }
        }
        escolha.onReceiveValue(r);
        escolha = null;
    }

    private long tamanhoCamara() {
        if (fotoCamara == null) return 0;
        File f = new File(new File(getCacheDir(), "camara"), fotoCamara.getLastPathSegment());
        return f.exists() ? f.length() : 0;
    }

    private void abrirFora(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (Exception e) {
            Toast.makeText(this, "Não há nenhuma app para abrir este link.", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** Funções chamadas pela página (window.FarmaciaAndroid). */
    class Ponte {
        @JavascriptInterface
        public String textoPartilhado() {
            String t = textoRecebido;
            textoRecebido = null;
            return t == null ? "" : t;
        }

        @JavascriptInterface
        public String versao() {
            return BuildConfig.VERSION_NAME;
        }

        /** Abre um PDF (ou imagem) da app na aplicação que o telemóvel tiver para isso. */
        @JavascriptInterface
        public boolean abrirFicheiro(String dataUrl, String nome) {
            try {
                int i = dataUrl.indexOf("base64,");
                String tipo = dataUrl.startsWith("data:") && i > 5 ? dataUrl.substring(5, i - 1) : "application/pdf";
                byte[] bytes = android.util.Base64.decode(i >= 0 ? dataUrl.substring(i + 7) : dataUrl, android.util.Base64.DEFAULT);
                File pasta = new File(getCacheDir(), "partilha");
                pasta.mkdirs();
                String n = (nome == null || nome.trim().isEmpty() ? "documento.pdf" : nome.trim()).replaceAll("[^A-Za-z0-9._ -]", "_");
                File f = new File(pasta, n);
                try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(bytes); }
                Uri u = Uri.parse("content://" + getPackageName() + ".ficheiros/partilha/" + Uri.encode(f.getName()));
                Intent v = new Intent(Intent.ACTION_VIEW).setDataAndType(u, tipo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> {
                    try { startActivity(Intent.createChooser(v, "Abrir com")); }
                    catch (Exception e) { Toast.makeText(MainActivity.this, "Não há nenhuma app para abrir PDF.", Toast.LENGTH_SHORT).show(); }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean partilharTexto(String texto) {
            try {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Enviar a lista de compras")));
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }
}
