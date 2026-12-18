// Ponte entre o site e o app Android (injetada pelo app em cada página do EURONAV).
// Faz no Android o que o navegador faria: baixar arquivos gerados (PDF/XLSX),
// abrir PDFs (planos de laminação), abrir links externos e copiar texto.
(function () {
  if (window.__euronavAndroid || !window.AndroidApp) return;
  window.__euronavAndroid = true;
  var ponte = window.AndroidApp;

  // guarda os arquivos gerados para ainda tê-los depois do revokeObjectURL
  var guardados = {};
  var criarUrl = URL.createObjectURL;
  var revogarUrl = URL.revokeObjectURL;
  URL.createObjectURL = function (obj) {
    var url = criarUrl.apply(URL, arguments);
    if (obj instanceof Blob) guardados[url] = obj;
    return url;
  };
  URL.revokeObjectURL = function (url) {
    setTimeout(function () { delete guardados[url]; }, 120000);
    return revogarUrl.apply(URL, arguments);
  };

  function obterBlob(url, pronto) {
    if (guardados[url]) return pronto(guardados[url]);
    fetch(url).then(function (r) { return r.blob(); }).then(pronto)
      .catch(function () { ponte.aviso('Não foi possível abrir o arquivo.'); });
  }

  var EXT = {
    'application/pdf': 'pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'text/csv': 'csv', 'application/json': 'json', 'image/png': 'png', 'image/jpeg': 'jpg'
  };
  function nomePara(tipo) {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    var ext = EXT[(tipo || '').split(';')[0]] || 'bin';
    return 'EURONAV-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.' + ext;
  }

  function entregar(blob, nome, abrir) {
    var leitor = new FileReader();
    leitor.onload = function () {
      var s = String(leitor.result);
      ponte.salvarArquivo(s.slice(s.indexOf(',') + 1), nome || nomePara(blob.type), blob.type || '', !!abrir);
    };
    leitor.onerror = function () { ponte.aviso('Não foi possível salvar o arquivo.'); };
    leitor.readAsDataURL(blob);
  }

  // <a download href="blob:..."> (botões de baixar PDF/XLSX/backup do app)
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.href || '';
    var arquivo = href.indexOf('blob:') === 0 || href.indexOf('data:') === 0;
    if (arquivo) {
      e.preventDefault();
      var nome = a.getAttribute('download');
      obterBlob(href, function (b) { entregar(b, nome || nomePara(b.type), !a.hasAttribute('download')); });
    }
  }, true);

  function abrirEndereco(url) {
    if (!url) return;
    var abs;
    try { abs = new URL(String(url), location.href).href; } catch (e) { abs = String(url); }
    if (abs.indexOf('blob:') === 0 || abs.indexOf('data:') === 0) {
      obterBlob(abs, function (b) { entregar(b, nomePara(b.type), true); });
    } else if (abs !== 'about:blank') {
      ponte.abrirLink(abs);
    }
  }

  // window.open: devolve uma "janela" que encaminha o endereço para o Android
  window.open = function (url) {
    var fechada = false;
    var loc = {
      assign: abrirEndereco, replace: abrirEndereco,
      toString: function () { return 'about:blank'; }
    };
    Object.defineProperty(loc, 'href', { get: function () { return 'about:blank'; }, set: abrirEndereco });
    var janela = {
      document: { write: function () { }, writeln: function () { }, open: function () { }, close: function () { }, title: '' },
      close: function () { fechada = true; }, focus: function () { }, blur: function () { }, opener: window
    };
    Object.defineProperty(janela, 'closed', { get: function () { return fechada; } });
    Object.defineProperty(janela, 'location', { get: function () { return loc; }, set: abrirEndereco });
    if (url && String(url) !== 'about:blank') abrirEndereco(url);
    return janela;
  };

  // copiar texto (o WebView nem sempre libera a área de transferência do navegador)
  var copiar = function (texto) { ponte.copiar(String(texto)); return Promise.resolve(); };
  try {
    if (navigator.clipboard) navigator.clipboard.writeText = copiar;
    else Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true });
  } catch (e) { }

  document.documentElement.classList.add('app-android');
})();
