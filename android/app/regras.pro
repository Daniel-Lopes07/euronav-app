# Métodos chamados pelo site (window.AndroidApp): os nomes não podem mudar
-keepclassmembers class app.euronav.producao.MainActivity$Ponte {
    @android.webkit.JavascriptInterface <methods>;
}
