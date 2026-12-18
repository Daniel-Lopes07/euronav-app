package app.euronav.producao;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * App Android do EURONAV Produção: abre o app web publicado e completa o que o
 * navegador faria (baixar PDF/XLSX, abrir planos de laminação, escolher fotos e
 * arquivos, copiar texto e o botão voltar).
 */
public class MainActivity extends Activity {

    private static final int PEDIDO_ARQUIVO = 10;
    private static final int COR_TOPO = Color.parseColor("#1F3A5F");
    private static final int COR_FUNDO = Color.parseColor("#EEF0F3");

    private WebView web;
    private ProgressBar barra;
    private LinearLayout telaErro;
    private Uri inicio;
    private String scriptPonte;
    private volatile boolean paginaDoApp;
    private final Handler relogio = new Handler(Looper.getMainLooper());
    private int tentativas;
    private ConnectivityManager.NetworkCallback avisoRede;

    private ValueCallback<Uri[]> retornoArquivo;
    private Uri fotoUri;
    private File fotoArquivo;

    // ---------------------------------------------------------------- ciclo de vida

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        inicio = Uri.parse(BuildConfig.APP_URL);
        scriptPonte = lerAsset("ponte.js");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) getWindow().setStatusBarColor(COR_TOPO);

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(COR_FUNDO);

        web = new WebView(this);
        web.setBackgroundColor(COR_FUNDO);
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        barra = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        barra.setMax(100);
        barra.setIndeterminate(false);
        barra.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#4A7FC1")));
        barra.setVisibility(View.GONE);
        raiz.addView(barra, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4), Gravity.TOP));

        telaErro = montarTelaErro();
        raiz.addView(telaErro, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(raiz);
        configurarWeb();
        vigiarRede();

        if (BuildConfig.APP_URL.isEmpty()) {
            mostrarErro("Endereço do app não configurado nesta versão.");
            return;
        }
        if (estado == null || web.restoreState(estado) == null) web.loadUrl(inicio.toString());
    }

    @Override
    protected void onSaveInstanceState(Bundle saida) {
        super.onSaveInstanceState(saida);
        web.saveState(saida);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        relogio.removeCallbacksAndMessages(null);
        if (avisoRede != null) {
            try {
                ((ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE)).unregisterNetworkCallback(avisoRede);
            } catch (Exception ignorado) {
            }
        }
        if (web != null) {
            web.stopLoading();
            web.destroy();
        }
        super.onDestroy();
    }

    /** Voltar: fecha a janela aberta, depois volta para o início do app, depois sai. */
    @Override
    public void onBackPressed() {
        if (telaErro.getVisibility() == View.VISIBLE || !paginaDoApp) {
            if (web.canGoBack() && telaErro.getVisibility() != View.VISIBLE) web.goBack();
            else moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript(
                "(function(){try{var m=document.getElementById('modal');"
                        + "if(m&&!m.hidden){if(typeof fecharModal==='function')fecharModal();else m.hidden=true;return 'modal';}"
                        + "var b=document.getElementById('btnVoltar');if(b&&!b.hidden){b.click();return 'voltar';}"
                        + "}catch(e){}return 'sair';})()",
                r -> {
                    if (r == null || r.contains("sair")) moveTaskToBack(true);
                });
    }

    // ---------------------------------------------------------------- WebView

    private void configurarWeb() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " EuronavAndroid/" + BuildConfig.VERSION_NAME);

        CookieManager.getInstance().setAcceptCookie(true);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);

        web.addJavascriptInterface(new Ponte(), "AndroidApp");
        web.setWebViewClient(new Cliente());
        web.setWebChromeClient(new Cromo());
        web.setDownloadListener((url, agente, disposicao, tipo, tamanho) -> {
            Uri u = Uri.parse(url);
            String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            if (esquema.equals("http") || esquema.equals("https")) abrirFora(u);
        });
    }

    private void injetarPonte() {
        if (paginaDoApp && scriptPonte != null) web.evaluateJavascript(scriptPonte, null);
    }

    /** Endereços do próprio app abrem aqui; o resto (GitHub, WhatsApp, e-mail…) abre no aparelho. */
    private boolean doApp(Uri u) {
        if (u == null || u.getHost() == null || inicio.getHost() == null) return false;
        String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!esquema.equals("https")) return false;
        if (!u.getHost().equalsIgnoreCase(inicio.getHost())) return false;
        String base = inicio.getPath() == null ? "/" : inicio.getPath();
        String caminho = u.getPath() == null ? "/" : u.getPath();
        String semBarra = base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
        return caminho.startsWith(base) || caminho.equals(semBarra);
    }

    private boolean paginaDoAppNoEndereco(Uri u) {
        if (!doApp(u)) return false;
        String caminho = u.getPath() == null ? "/" : u.getPath();
        return caminho.endsWith("/") || caminho.endsWith("/index.html") || caminho.equals(inicio.getPath());
    }

    private class Cliente extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
            Uri u = pedido.getUrl();
            if (doApp(u)) return false;
            String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            if (esquema.equals("blob") || esquema.equals("data") || esquema.equals("about") || esquema.equals("javascript")) return true;
            abrirFora(u);
            return true;
        }

        @Override
        public void onPageStarted(WebView v, String url, android.graphics.Bitmap icone) {
            paginaDoApp = doApp(Uri.parse(url));
            injetarPonte();
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (telaErro.getVisibility() != View.VISIBLE) tentativas = 0;
            paginaDoApp = doApp(Uri.parse(url));
            injetarPonte();
            barra.setVisibility(View.GONE);
            CookieManager.getInstance().flush();
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest pedido, WebResourceError erro) {
            if (pedido.isForMainFrame()) mostrarErro("Sem conexão com o app. Confira a internet e tente de novo.");
        }
    }

    private class Cromo extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView v, int progresso) {
            barra.setProgress(progresso);
            barra.setVisibility(progresso < 100 ? View.VISIBLE : View.GONE);
        }

        @Override
        public boolean onJsAlert(WebView v, String url, String mensagem, JsResult resultado) {
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(mensagem)
                    .setPositiveButton("OK", (d, w) -> resultado.confirm())
                    .setOnCancelListener(d -> resultado.confirm())
                    .show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView v, String url, String mensagem, JsResult resultado) {
            new AlertDialog.Builder(MainActivity.this)
                    .setMessage(mensagem)
                    .setPositiveButton("OK", (d, w) -> resultado.confirm())
                    .setNegativeButton("Cancelar", (d, w) -> resultado.cancel())
                    .setOnCancelListener(d -> resultado.cancel())
                    .show();
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> retorno, FileChooserParams params) {
            if (retornoArquivo != null) retornoArquivo.onReceiveValue(null);
            retornoArquivo = retorno;
            fotoUri = null;
            fotoArquivo = null;

            boolean imagem = false;
            String[] tipos = params.getAcceptTypes();
            if (tipos != null) for (String t : tipos) {
                if (t != null && t.trim().toLowerCase(Locale.ROOT).startsWith("image/")) imagem = true;
            }

            Intent escolher = new Intent(Intent.ACTION_GET_CONTENT);
            escolher.addCategory(Intent.CATEGORY_OPENABLE);
            escolher.setType(imagem ? "image/*" : "*/*");
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) escolher.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);

            Intent seletor = Intent.createChooser(escolher, imagem ? "Tirar foto ou escolher imagem" : "Escolher arquivo");
            if (imagem) {
                Intent camera = intentCamera();
                if (camera != null) seletor.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
            }
            try {
                startActivityForResult(seletor, PEDIDO_ARQUIVO);
            } catch (ActivityNotFoundException e) {
                retornoArquivo.onReceiveValue(null);
                retornoArquivo = null;
                aviso("Nenhum app para escolher arquivos neste aparelho.");
            }
            return true;
        }
    }

    private Intent intentCamera() {
        try {
            File pasta = new File(getCacheDir(), "fotos");
            if (!pasta.exists() && !pasta.mkdirs()) return null;
            limparAntigos(pasta);
            fotoArquivo = new File(pasta, "foto-" + carimbo() + ".jpg");
            fotoUri = FileProvider.getUriForFile(this, autoridade(), fotoArquivo);
            Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            camera.putExtra(MediaStore.EXTRA_OUTPUT, fotoUri);
            camera.setClipData(ClipData.newRawUri("", fotoUri));
            camera.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return camera;
        } catch (Exception e) {
            fotoUri = null;
            fotoArquivo = null;
            return null;
        }
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido != PEDIDO_ARQUIVO || retornoArquivo == null) return;
        Uri[] escolhidos = null;
        if (resultado == RESULT_OK) {
            List<Uri> lista = new ArrayList<>();
            if (dados != null && dados.getClipData() != null) {
                ClipData clip = dados.getClipData();
                for (int i = 0; i < clip.getItemCount(); i++) {
                    Uri u = clip.getItemAt(i).getUri();
                    if (u != null) lista.add(u);
                }
            }
            if (lista.isEmpty() && dados != null && dados.getData() != null) lista.add(dados.getData());
            if (lista.isEmpty() && fotoArquivo != null && fotoArquivo.length() > 0) lista.add(fotoUri);
            if (!lista.isEmpty()) escolhidos = lista.toArray(new Uri[0]);
        }
        retornoArquivo.onReceiveValue(escolhidos);
        retornoArquivo = null;
    }

    // ---------------------------------------------------------------- ponte com o site

    /** Chamada pelo ponte.js (window.AndroidApp). */
    class Ponte {
        @JavascriptInterface
        public void salvarArquivo(String base64, String nome, String tipo, boolean abrir) {
            if (!paginaDoApp || base64 == null) return;
            try {
                byte[] dados = Base64.decode(base64, Base64.DEFAULT);
                String mime = tipoDoArquivo(tipo, nome);
                String nomeFinal = nomeSeguro(nome, mime);
                if (abrir) {
                    File pasta = new File(getCacheDir(), "abertos");
                    if (!pasta.exists()) pasta.mkdirs();
                    limparAntigos(pasta);
                    File f = new File(pasta, nomeFinal);
                    if (f.exists()) f = new File(pasta, System.currentTimeMillis() % 100000 + "-" + nomeFinal);
                    gravar(f, dados);
                    Uri u = FileProvider.getUriForFile(MainActivity.this, autoridade(), f);
                    runOnUiThread(() -> abrirArquivo(u, mime));
                } else {
                    Uri u = gravarEmDownloads(dados, nomeFinal, mime);
                    runOnUiThread(() -> avisarSalvo(u, mime, nomeFinal));
                }
            } catch (Exception e) {
                aviso("Não foi possível salvar o arquivo: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void copiar(String texto) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("EURONAV", texto == null ? "" : texto));
            });
        }

        @JavascriptInterface
        public void abrirLink(String url) {
            if (!paginaDoApp || url == null) return;
            runOnUiThread(() -> {
                Uri u = Uri.parse(url);
                if (paginaDoAppNoEndereco(u)) web.loadUrl(url);
                else abrirFora(u);
            });
        }

        @JavascriptInterface
        public void aviso(String mensagem) {
            MainActivity.this.aviso(mensagem);
        }

        @JavascriptInterface
        public String versao() {
            return BuildConfig.VERSION_NAME;
        }
    }

    // ---------------------------------------------------------------- arquivos

    private String autoridade() {
        return BuildConfig.APPLICATION_ID + ".arquivos";
    }

    private Uri gravarEmDownloads(byte[] dados, String nome, String mime) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver cr = getContentResolver();
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, nome);
            cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/EURONAV");
            cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (u == null) throw new IOException("sem acesso à pasta Downloads");
            try (OutputStream os = cr.openOutputStream(u)) {
                if (os == null) throw new IOException("sem acesso à pasta Downloads");
                os.write(dados);
            }
            cv.clear();
            cv.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(u, cv, null, null);
            return u;
        }
        File pasta = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (pasta == null) pasta = new File(getFilesDir(), "Download");
        if (!pasta.exists()) pasta.mkdirs();
        File f = new File(pasta, nome);
        gravar(f, dados);
        return FileProvider.getUriForFile(this, autoridade(), f);
    }

    private void avisarSalvo(Uri u, String mime, String nome) {
        String onde = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? "Downloads › EURONAV" : "a pasta do app";
        new AlertDialog.Builder(this)
                .setTitle("Arquivo salvo")
                .setMessage(nome + "\n\nFica em " + onde + ".")
                .setPositiveButton("Abrir", (d, w) -> abrirArquivo(u, mime))
                .setNeutralButton("Compartilhar", (d, w) -> compartilhar(u, mime))
                .setNegativeButton("OK", null)
                .show();
    }

    private void abrirArquivo(Uri u, String mime) {
        Intent ver = new Intent(Intent.ACTION_VIEW);
        ver.setDataAndType(u, mime);
        ver.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(ver);
        } catch (ActivityNotFoundException e) {
            aviso(mime.equals("application/pdf")
                    ? "Nenhum leitor de PDF neste aparelho. Instale um (ex.: Google Drive) e tente de novo."
                    : "Nenhum app para abrir este arquivo neste aparelho.");
        }
    }

    private void compartilhar(Uri u, String mime) {
        Intent enviar = new Intent(Intent.ACTION_SEND);
        enviar.setType(mime);
        enviar.putExtra(Intent.EXTRA_STREAM, u);
        enviar.setClipData(ClipData.newRawUri("", u));
        enviar.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivity(Intent.createChooser(enviar, "Compartilhar"));
        } catch (ActivityNotFoundException e) {
            aviso("Nenhum app para compartilhar.");
        }
    }

    private void abrirFora(Uri u) {
        try {
            Intent ver = new Intent(Intent.ACTION_VIEW, u);
            ver.addCategory(Intent.CATEGORY_BROWSABLE);
            startActivity(ver);
        } catch (ActivityNotFoundException e) {
            aviso("Nenhum app para abrir: " + u);
        }
    }

    private static void gravar(File f, byte[] dados) throws IOException {
        try (FileOutputStream os = new FileOutputStream(f)) {
            os.write(dados);
        }
    }

    /** Apaga cópias temporárias com mais de 2 dias. */
    private static void limparAntigos(File pasta) {
        File[] arquivos = pasta.listFiles();
        if (arquivos == null) return;
        long limite = System.currentTimeMillis() - 2L * 24 * 60 * 60 * 1000;
        for (File f : arquivos) if (f.isFile() && f.lastModified() < limite) f.delete();
    }

    private static String tipoDoArquivo(String tipo, String nome) {
        if (tipo != null) {
            String t = tipo.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (!t.isEmpty() && !t.equals("application/octet-stream")) return t;
        }
        String ext = extensao(nome);
        String doNome = ext.isEmpty() ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
        return doNome != null ? doNome : "application/octet-stream";
    }

    private static String nomeSeguro(String nome, String mime) {
        String n = nome == null ? "" : nome.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (n.isEmpty() || n.startsWith(".")) n = "EURONAV-" + carimbo() + n;
        if (extensao(n).isEmpty()) {
            String ext = MimeTypeMap.getSingleton().getExtensionFromMimeType(mime);
            if (ext != null) n = n + "." + ext;
        }
        return n.length() > 120 ? n.substring(n.length() - 120) : n;
    }

    private static String extensao(String nome) {
        if (nome == null) return "";
        int p = nome.lastIndexOf('.');
        return p >= 0 && p < nome.length() - 1 ? nome.substring(p + 1).toLowerCase(Locale.ROOT) : "";
    }

    private static String carimbo() {
        return new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new Date());
    }

    // ---------------------------------------------------------------- telas e avisos

    private LinearLayout montarTelaErro() {
        LinearLayout tela = new LinearLayout(this);
        tela.setOrientation(LinearLayout.VERTICAL);
        tela.setGravity(Gravity.CENTER);
        tela.setBackgroundColor(COR_FUNDO);
        tela.setPadding(dp(32), dp(32), dp(32), dp(32));
        tela.setClickable(true);

        TextView titulo = new TextView(this);
        titulo.setText("EURONAV Produção");
        titulo.setTextColor(COR_TOPO);
        titulo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        titulo.setGravity(Gravity.CENTER);
        tela.addView(titulo);

        TextView texto = new TextView(this);
        texto.setId(View.generateViewId());
        texto.setTag("mensagem");
        texto.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        texto.setTextColor(Color.parseColor("#444444"));
        texto.setGravity(Gravity.CENTER);
        texto.setPadding(0, dp(16), 0, dp(24));
        tela.addView(texto);

        Button tentar = new Button(this);
        tentar.setText("Tentar de novo");
        tentar.setBackgroundTintList(ColorStateList.valueOf(COR_TOPO));
        tentar.setTextColor(Color.WHITE);
        tentar.setOnClickListener(v -> {
            tentativas = 0;
            tentarDeNovo();
        });
        tela.addView(tentar);
        tela.setVisibility(View.GONE);
        return tela;
    }

    private void mostrarErro(String mensagem) {
        TextView t = telaErro.findViewWithTag("mensagem");
        if (t != null) t.setText(mensagem);
        telaErro.setVisibility(View.VISIBLE);
        // tenta de novo sozinho: 3 s, 6 s, 12 s… (até 1 minuto entre tentativas)
        if (BuildConfig.APP_URL.isEmpty()) return;
        relogio.removeCallbacksAndMessages(null);
        long atraso = Math.min(60000L, 3000L << Math.min(tentativas, 5));
        tentativas++;
        relogio.postDelayed(this::tentarDeNovo, atraso);
    }

    private void tentarDeNovo() {
        if (telaErro.getVisibility() != View.VISIBLE) return;
        relogio.removeCallbacksAndMessages(null);
        telaErro.setVisibility(View.GONE);
        web.loadUrl(inicio.toString());
    }

    /** Quando a internet volta, recarrega se o app estava na tela de "sem conexão". */
    private void vigiarRede() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
            avisoRede = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network rede) {
                    relogio.postDelayed(MainActivity.this::tentarDeNovo, 1500);
                }
            };
            cm.registerDefaultNetworkCallback(avisoRede);
        } catch (Exception e) {
            avisoRede = null;
        }
    }

    private void aviso(String mensagem) {
        runOnUiThread(() -> Toast.makeText(this, mensagem, Toast.LENGTH_LONG).show());
    }

    private int dp(int valor) {
        return Math.round(valor * getResources().getDisplayMetrics().density);
    }

    private String lerAsset(String nome) {
        try (InputStream in = getAssets().open(nome)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            return null;
        }
    }
}
