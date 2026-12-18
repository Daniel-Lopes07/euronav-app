// Teste do app Android num emulador (roda no GitHub Actions).
// Instala a versão de teste, abre o app, comanda o WebView pelo DevTools e confere:
// site carregado, ponte ativa, baixar arquivo (Downloads), abrir PDF, copiar,
// botão voltar e escolher foto. Tira fotos da tela em cada passo.
// Uso: node emulador.mjs <apk-de-teste> <pasta-de-saida>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const [apk, saida] = process.argv.slice(2);
const PACOTE = 'app.euronav.producao.teste';
const ATIVIDADE = `${PACOTE}/app.euronav.producao.MainActivity`;
fs.mkdirSync(saida, { recursive: true });

const linhas = [];
let falhas = 0;
const log = s => { console.log(s); linhas.push(s); };
const confere = (cond, msg) => { if (cond) log('OK    ' + msg); else { log('FALHA ' + msg); falhas++; } };
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const espera = ms => new Promise(r => setTimeout(r, ms));
const tela = nome => fs.writeFileSync(`${saida}/${nome}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
const tecla = k => adb('shell', 'input', 'keyevent', k);
const naFrente = () => {
  const d = adb('shell', 'dumpsys', 'activity', 'activities');
  const m = d.match(/(topResumedActivity|mResumedActivity)[^\n]*/);
  return m ? m[0] : '';
};

let ws, seq = 0;
const pendentes = new Map();
async function conectar() {
  const pid = adb('shell', 'pidof', PACOTE).trim();
  const unix = adb('shell', 'cat', '/proc/net/unix');
  const sock = (unix.match(new RegExp('webview_devtools_remote_' + pid + '\\b')) || unix.match(/webview_devtools_remote_\d+/) || [])[0];
  if (!sock) throw new Error('WebView sem DevTools');
  adb('forward', '--remove-all');
  adb('forward', 'tcp:9222', 'localabstract:' + sock);
  const paginas = await (await fetch('http://127.0.0.1:9222/json')).json();
  const pag = paginas.find(p => p.type === 'page') || paginas[0];
  ws = new WebSocket(pag.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pendentes.has(m.id)) { pendentes.get(m.id)(m); pendentes.delete(m.id); }
  };
  return pag.url;
}
const cdp = (method, params = {}) => new Promise(ok => {
  const id = ++seq; pendentes.set(id, ok); ws.send(JSON.stringify({ id, method, params }));
});
async function js(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) return 'ERRO: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
}
async function voltarParaApp() {
  if (!naFrente().includes(PACOTE)) { tecla('KEYCODE_BACK'); await espera(1500); }
  if (!naFrente().includes(PACOTE)) { adb('shell', 'am', 'start', '-n', ATIVIDADE); await espera(2500); }
}
function limitesWebView() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  const xml = adb('shell', 'cat', '/sdcard/ui.xml');
  const m = xml.match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  return m ? { x: +m[1], y: +m[2] } : { x: 0, y: 0 };
}

async function esperarPagina(seg) {
  for (let i = 0; i < seg; i++) {
    try { if ((await js('document.title')) === 'EURONAV Produção' && (await js('document.readyState')) === 'complete') return true; } catch { }
    await espera(1000);
  }
  return false;
}

async function principal() {
  // espera a internet do emulador
  for (let i = 0; i < 45; i++) {
    try { adb('shell', 'ping', '-c', '1', '-W', '2', 'github.com'); log('Internet do emulador ok'); break; } catch { await espera(2000); }
  }
  adb('install', '-r', apk);
  adb('shell', 'am', 'start', '-W', '-n', ATIVIDADE);
  await espera(8000);
  const url = await conectar();
  const carregou = await esperarPagina(90);
  await espera(3000);
  tela('1-abertura');
  log('Endereço aberto: ' + url);
  confere(/^https:\/\/[a-z0-9-]+\.github\.io\/[^/]+\//.test(url), 'abre o site do app no GitHub Pages');
  confere(carregou, 'página do EURONAV carregada');
  confere((await js('!!window.__euronavAndroid && typeof AndroidApp')) === 'object', 'ponte com o Android ativa');
  confere(String(await js('document.body.innerText')).includes('Acesso restrito'), 'sem chave mostra "Acesso restrito"');
  confere(String(await js('navigator.userAgent')).includes('EuronavAndroid'), 'identificação do app no navegador');

  // chave falsa só para liberar as telas (não acessa dado nenhum)
  await js(`localStorage.setItem('euronav-nuvem', JSON.stringify({dono:'teste-sem-acesso-euronav',repo:'repo-inexistente',token:'invalido'})); setTimeout(()=>location.reload(),100); 'ok'`);
  await espera(4000);
  await conectar();
  await esperarPagina(60);
  await espera(4000);
  confere((await js('!!window.__euronavAndroid')) === true, 'ponte ativa de novo depois de recarregar');
  const texto = String(await js('document.body.innerText'));
  confere(texto.includes('RDO') && !texto.includes('Acesso restrito'), 'tela inicial com os módulos');
  tela('2-inicio');

  // baixar arquivo gerado pelo app (planilha de horas, via ExcelJS)
  adb('shell', 'rm', '-rf', '/sdcard/Download/EURONAV');
  const mes = new Date().toISOString().slice(0, 7);
  log('exportarHoras: ' + await js(`(async()=>{ for(let i=0;i<40&&typeof ExcelJS==='undefined';i++) await new Promise(r=>setTimeout(r,250)); await A.exportarHoras('${mes}'); return 'chamado'; })()`));
  await espera(4000);
  tela('3-planilha-salva');
  let lista = '';
  try { lista = adb('shell', 'ls', '/sdcard/Download/EURONAV/'); } catch { }
  log('Downloads/EURONAV: ' + lista.trim().replace(/\s+/g, ' | '));
  confere(/HORAS-.*\.xlsx/.test(lista), 'planilha XLSX salva em Downloads/EURONAV');
  tecla('KEYCODE_BACK'); await espera(1500);

  // baixar com nome e tipo definidos (como o PDF do RDO)
  await js(`baixar(new Blob(['%PDF-1.4\\n%teste\\n'], {type:'application/pdf'}), 'RDO-TESTE.pdf'); 'ok'`);
  await espera(3000);
  try { lista = adb('shell', 'ls', '/sdcard/Download/EURONAV/'); } catch { }
  confere(lista.includes('RDO-TESTE.pdf'), 'PDF salvo em Downloads/EURONAV com o nome certo');
  tecla('KEYCODE_BACK'); await espera(1500);

  // abrir PDF como o plano de laminação (janela nova + blob)
  const antes = await js('location.href');
  log('abrir PDF: ' + await js(`(()=>{ const w = window.open('', '_blank'); if (w) w.document.write('<p>Abrindo…</p>'); const u = URL.createObjectURL(new Blob(['%PDF-1.4\\n%teste\\n'], {type:'application/pdf'})); if (w) w.location.href = u; return w ? 'janela' : 'sem janela'; })()`));
  await espera(4000);
  tela('4-abrir-pdf');
  let abertos = '';
  try { abertos = adb('shell', 'run-as', PACOTE, 'ls', 'cache/abertos'); } catch { }
  confere(/\.pdf/.test(abertos), 'PDF entregue ao leitor do aparelho');
  await voltarParaApp();
  confere((await js('location.href')) === antes && String(await js('document.body.innerText')).includes('RDO'), 'app continua aberto depois do PDF');

  // copiar texto
  confere((await js(`navigator.clipboard.writeText('EURONAV teste').then(()=>'copiado')`)) === 'copiado', 'copiar texto');

  // link externo abre fora do app
  await js(`window.open('https://www.example.com/', '_blank'); 'ok'`);
  await espera(4000);
  tela('5-link-externo');
  await voltarParaApp();
  confere((await js('location.href')) === antes, 'link externo não troca a página do app');

  // botão voltar
  await js(`location.hash = '#rdo'; 'ok'`);
  await espera(2000);
  tela('6-rdo');
  tecla('KEYCODE_BACK'); await espera(2000);
  confere(['', '#home'].includes(await js('location.hash')), 'voltar no RDO leva ao início');
  await js(`abrirModal('<h3>Teste</h3>'); 'ok'`);
  await espera(800);
  tecla('KEYCODE_BACK'); await espera(1500);
  confere((await js(`document.getElementById('modal').hidden`)) === true, 'voltar fecha a janela aberta');

  // escolher foto no RDO (seletor do Android com câmera)
  await js(`location.hash = '#rdo'; 'ok'`);
  await espera(2000);
  const r = await js(`(()=>{ const l=[...document.querySelectorAll('label')].find(x=>x.textContent.includes('Foto')); if(!l) return null; l.scrollIntoView({block:'center'}); const b=l.getBoundingClientRect(); return {x:b.left+b.width/2, y:b.top+b.height/2, dpr:devicePixelRatio}; })()`);
  if (r) {
    await espera(800);
    const r2 = await js(`(()=>{ const l=[...document.querySelectorAll('label')].find(x=>x.textContent.includes('Foto')); const b=l.getBoundingClientRect(); return {x:b.left+b.width/2, y:b.top+b.height/2, dpr:devicePixelRatio}; })()`);
    const o = limitesWebView();
    adb('shell', 'input', 'tap', String(Math.round(o.x + r2.x * r2.dpr)), String(Math.round(o.y + r2.y * r2.dpr)));
    await espera(3500);
    tela('7-escolher-foto');
    const frente = naFrente();
    log('Na frente: ' + frente);
    confere(!frente.includes(ATIVIDADE.split('/')[1]) || frente.includes('Chooser') || frente.includes('Resolver'), 'botão de foto abre o seletor do Android');
    tecla('KEYCODE_BACK'); await espera(2000);
    await voltarParaApp();
    confere(String(await js('document.body.innerText')).includes('Imagens'), 'cancelar a foto volta ao RDO');
  } else confere(false, 'botão de foto encontrado no RDO');

  // voltar no início sai do app sem fechar; ao abrir de novo continua onde estava
  await js(`location.hash = '#home'; window.__marca = 123; 'ok'`);
  await espera(1500);
  tecla('KEYCODE_BACK'); await espera(2000);
  confere(!naFrente().includes(PACOTE), 'voltar no início sai do app');
  adb('shell', 'am', 'start', '-W', '-n', ATIVIDADE);
  await espera(3000);
  confere((await js('window.__marca')) === 123, 'ao abrir de novo continua sem recarregar');
  tela('8-reaberto');
}

try {
  await principal();
} catch (e) {
  confere(false, 'erro no teste: ' + (e && e.stack || e));
}
try { fs.writeFileSync(`${saida}/logcat.txt`, adb('logcat', '-d', '-v', 'time')); } catch { }
log(falhas ? `\n${falhas} verificação(ões) falharam` : '\nTodas as verificações passaram');
fs.writeFileSync(`${saida}/resultado.txt`, linhas.join('\n') + '\n');
try { ws && ws.close(); } catch { }
process.exit(falhas ? 1 : 0);
