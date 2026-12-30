'use strict';
/* =========================================================
   EURONAV Produção — rascunho do app web (PWA)
   Dados: localStorage do aparelho + data/db.json no servidor local
   ========================================================= */

// ---------- utilitários ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : n; };
const fmtN = n => (Math.round(n * 100) / 100).toLocaleString('pt-BR');

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hoje = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDias = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const dow = s => parse(s).getDay();
const fimDeSemana = s => [0, 6].includes(dow(s));
const fmt = s => s ? s.split('-').reverse().join('/') : '-';
const fmtCurto = s => s ? `${s.slice(8)}/${s.slice(5, 7)}` : '';
const segunda = s => { const g = dow(s); return addDias(s, g === 0 ? -6 : 1 - g); };
// feriados nacionais (fixos + móveis pela Páscoa) e os locais cadastrados no app (S.config.feriados)
function pascoa(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1; return iso(new Date(y, mes - 1, dia)); }
const _feriadosAno = {};
function feriadosNacionais(y) {
  if (_feriadosAno[y]) return _feriadosAno[y];
  const p = pascoa(y), f = (md, nome) => [y + '-' + md, nome];
  return _feriadosAno[y] = [f('01-01', 'Confraternização Universal'), [addDias(p, -48), 'Carnaval'], [addDias(p, -47), 'Carnaval'], [addDias(p, -2), 'Sexta-feira Santa'], f('04-21', 'Tiradentes'), f('05-01', 'Dia do Trabalho'), [addDias(p, 60), 'Corpus Christi'],
    f('09-07', 'Independência'), f('10-12', 'Nossa Senhora Aparecida'), f('11-02', 'Finados'), f('11-15', 'Proclamação da República'), f('11-20', 'Consciência Negra'), f('12-25', 'Natal')].sort((a, b) => a[0].localeCompare(b[0]));
}
const feriadosLocais = () => (typeof S !== 'undefined' && S && S.config && S.config.feriados) || [];
const nomeFeriado = s => { const n = feriadosNacionais(+s.slice(0, 4)).find(x => x[0] === s); if (n) return n[1]; const l = feriadosLocais().find(x => x.data === s); return l ? (l.nome || 'Feriado') : ''; };
const ehFeriado = s => !!nomeFeriado(s);
const diaUtil = s => !fimDeSemana(s) && !ehFeriado(s);
const diaUtilAnterior = s => { let d = addDias(s, -1); while (!diaUtil(d)) d = addDias(d, -1); return d; };
const diasEntre = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const diasUteis = (a, b) => { let n = 0; for (let d = a; d <= b; d = addDias(d, 1)) if (diaUtil(d)) n++; return n; };
const NOMES_DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const codigoRDO = d => `RDO-EN${d.slice(8)}${d.slice(5, 7)}${d.slice(2, 4)}`;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
function abrirModal(html) { $('#modalCaixa').innerHTML = html; $('#modal').hidden = false; }
function fecharModal() { $('#modal').hidden = true; }
const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };

// ---------- dados base (planilha "Quantidade estimada para produção") ----------
const PECAS = ['Casco', 'Convés', 'Sede', 'Contra-casco', 'Painel', 'Banco Rivali', 'Tampas', 'Encostos', 'Assentos', 'Plataformas', 'Mesas', 'Detalhe costado', 'Tampa banco Rivali', 'Interno do banheiro'];
const MATERIAIS = [
  ['Manta 300g/m²', 'kg', [0, 0, 0, 0, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0]],
  ['Manta 450g/m²', 'kg', [22, 45, 8, 45, 8, 4, 8, 18, 21, 4, 3, 0.5, 4, 5]],
  ['Tecido uni-axial 606', 'kg', [0, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Tecido bi-axial 806', 'kg', [70, 60, 10, 40, 0.5, 0.5, 1, 0, 0, 1.5, 0, 0, 1.5, 0]],
  ['Resina AME6100', 'kg', [70, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Resina 52T-22', 'kg', [60, 240, 50, 170, 20, 20, 20, 25, 30, 8, 8, 1, 2, 1]],
  ['Catalisador', 'kg', [1.3, 2.4, 0.5, 1.7, 0.2, 0.2, 0.2, 0.25, 0.3, 0.08, 0.08, 0.01, 0.02, 0.01]],
  ['Aerosil', 'kg', [2, 2, 2, 1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.5, 0.5, 0.1, 0.1, 0.5]],
  ['Microesfera', 'kg', [0.5, 0.5, 0.5, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.5, 0.5, 0.1, 0.1, 0.5]],
  ['Talco industrial (magnesita)', 'kg', [0, 0, 0, 0, 0.2, 0.2, 0.2, 0, 0, 0.2, 0, 0, 0, 0.2]],
  ['Compensado naval 15mm', 'm²', [0, 1, 0, 0, 0.25, 0.25, 0, 0, 0, 0, 0, 0, 0, 0]],
  ['Cera desmoldante TR', 'un', [1, 2, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0]],
  ['Cera desmoldante Tec Glaze', 'un', [2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['Desmoldante PVA verde', 'L', [0, 0, 0, 0, 0.5, 0.5, 0.5, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5]],
  ['Thinner de limpeza', 'L', [10, 10, 10, 5, 5, 5, 5, 5, 5, 5, 5, 5, 0, 5]],
  ['Diluente monômero de estireno', 'L', [2, 2, 2, 2, 0.5, 0.5, 1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1]],
  ['Gelcoat branco NGA 2000', 'kg', [35, 25, 15, 20, 7, 2, 5, 10, 10, 5, 5, 1, 2, 6]],
  ['Divinicell 10mm', 'm²', [0, 0, 0, 0, 2, 1, 0, 0, 0, 2, 2, 0.25, 1, 0]],
  ['Divinicell 15mm', 'm²', [0, 12, 0, 0, 0, 0, 3, 0, 0, 2, 2, 0.25, 0, 0]],
  ['Coremat 5mm', 'm', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]],
  ['Cola VE tipo A GT 60', 'kg', [5, 10, 0, 0, 2, 2, 4, 0, 0, 1, 1, 1, 1, 2]],
];
// características que o cliente escolhe no configurador do site da EURONAV
const CORES_BARCO = [
  ['estofado', 'Estofado', ['Branco Ultra', 'Ice Gray', 'Marfim', 'Areia', 'Caramelo', 'Cinza Arizona', 'Pueblo', 'Taupe']],
  ['piso', 'Piso em EVA', ['Cinza', 'Madeira', 'Ocre', 'Preto']],
  ['listras', 'Listras do piso', ['Branco']],
  ['capotas', 'Capotas', ['Cinza', 'Bege', 'Azul', 'Verde', 'Vinho', 'Linen', 'Silver', 'Captain Navy', 'Oyster', 'Cadet Grey', 'Black', 'Natural', 'Blue Chine']],
  ['tubulao', 'Tubulões (flutuante)', [['PVC Sansuy', ['Cinza claro', 'Azul marinho', 'Azul royal', 'Preto', 'Vermelho', 'Verde', 'Bege']], ['Hypalon Orca', ['Ice white', 'Off white', 'Yellow Colorado', 'Colonial', 'Purple NB']]]],
  ['motor', 'Motor', ['Mercury 150 hp', 'Mercury 200 hp', 'Yamaha 150 hp', 'Yamaha 200 hp']],
];
// opcionais em grupos (como no configurador); os da linha de produção continuam valendo para as peças
const GRUPOS_OPCIONAIS = [
  ['Kit Conforto', ['Kit Conforto (vaso elétrico, ducha, amortecedores inox)']],
  ['Kit Lazer', ['Pia e fogão', 'Churrasqueira a gás com tábua e suporte', 'Caixa térmica 26,5 L']],
  ['Kit Fundeio', ['Kit Fundeio (guincho elétrico, corrente inox, trava, cabo 10 m)']],
  ['Extras', ['Capota de proa', 'Carreta de encalhe']],
  ['Navegação', ['GPS no console', 'VesselView (painel com GPS integrado)']],
  ['Peças e montagem', ['Mesa de proa', 'Banco Rivali', 'Kit inox premium', 'Capota rígida', '1 motor', '2 motores']],
];
const OPCIONAIS = GRUPOS_OPCIONAIS.flatMap(g => g[1]);
// peças que só entram no barco quando o opcional é escolhido (ajustável)
const PECAS_POR_OPCIONAL = { 'Banco Rivali': ['Banco Rivali', 'Tampa banco Rivali'], 'Mesa de proa': ['Mesas'] };
const FUNCOES = ['Marceneiro', 'Acabador', 'Laminador', 'Ajudante', 'Montador'];
const STATUS = ['Aberta', 'Em andamento', 'Concluída'];

function padrao() {
  return {
    versao: 1, atualizadoEm: '',
    config: { projeto: 'RIVALI 750/EURONAV', horario: '07:30 às 12:30 / 13:30 às 17:00', assinatura: '' },
    responsaveis: [], // nomes ficam nos dados (RDO › + Adicionar nome), não no código
    colaboradores: [], // cadastrados no Quadro de horário › Colaboradores (ficam nos dados, não no código)
    materiais: MATERIAIS.map(([nome, unid, q]) => ({ nome, unid, porPeca: Object.fromEntries(PECAS.map((p, i) => [p, q[i]])) })),
    barcos: [], tarefas: [], horarios: {}, rdos: {},
    estoque: null,
    docs: [
      { id: uid(), peca: 'Casco', arquivo: 'CASCO/PLANO LAMINAÇÃO CASCO REV1.pdf', autor: '', revisao: 'REV1', data: '' },
      { id: uid(), peca: 'Contra-casco', arquivo: 'CONTRA-CASCO/CONTRA-CASCO A.pdf', autor: '', revisao: 'A', data: '' },
      { id: uid(), peca: 'Convés', arquivo: 'CONVÉS/PLANO LAMINAÇÃO CONVES REV0.pdf', autor: '', revisao: 'REV0', data: '' },
      { id: uid(), peca: 'Sede', arquivo: '', autor: '', revisao: '', data: '' },
      { id: uid(), peca: 'Painel', arquivo: '', autor: '', revisao: '', data: '' },
      { id: uid(), peca: 'Banco Rivali', arquivo: '', autor: '', revisao: '', data: '' },
    ],
    chamados: [],
  };
}

// ---------- persistência / sincronização ----------
let S, servidorOk = false, nuvemOk = null, timerSalvar, timerNuvem, nuvemSha = null;
// carimbo (atualizadoEm) da última cópia da nuvem que este aparelho leu ou gravou: serve para notar quando outro aparelho gravou depois
let nuvemVisto = null;

// ---- nuvem: arquivo db.json num repositório PRIVADO do GitHub (o token fica só neste aparelho) ----
const nuvemCfg = () => { try { return JSON.parse(localStorage.getItem('euronav-nuvem') || 'null'); } catch { return null; } };
// no site (usuario.github.io) o dono do repositório de dados sai do próprio endereço: a pessoa só cola a chave
const REPO_DADOS_PADRAO = 'euronav-dados';
const donoDoSite = () => /\.github\.io$/i.test(location.hostname) ? location.hostname.split('.')[0] : '';
// descobre se a chave pode gravar no repositório de dados sem mudar nada nele: cria um blob solto (sem commit,
// sempre o mesmo conteúdo, não aparece em lugar nenhum). Chave só de leitura recebe 403/404.
async function chavePodeGravar(c) {
  const r = await fetch(`https://api.github.com/repos/${c.dono}/${c.repo}/git/blobs`, { method: 'POST', headers: nuvemHdr(c), body: JSON.stringify({ content: 'euronav', encoding: 'utf-8' }) });
  if (r.ok || r.status === 422) return true; // 422 = passou da permissão e só recusou o conteúdo
  const msg = await r.text().catch(() => '');
  if (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(msg)) throw new Error('limite de uso do GitHub, tente de novo em alguns minutos');
  if (r.status === 403 || r.status === 404) return false;
  throw new Error('não consegui verificar a chave (GitHub ' + r.status + ')');
}
// perfil somente visualização: chave do GitHub só de leitura; vê todas as abas e não grava nada (no computador da empresa vale sempre o acesso completo)
const leitura = () => !!(nuvemCfg() || {}).leitura && !servidorOk;
let baseLeitura = null, revertendo = false, avisoLeitura = 0, ultimoRevert = 0;
const nuvemUrl = c => `https://api.github.com/repos/${c.dono}/${c.repo}/contents/db.json`;
const nuvemHdr = (c, raw) => ({ Authorization: 'Bearer ' + c.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
async function nuvemSha_(c) {
  const r = await fetch(nuvemUrl(c) + '?t=' + Date.now(), { headers: nuvemHdr(c), cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return (await r.json()).sha;
}
async function nuvemLer(c) {
  const r = await fetch(nuvemUrl(c) + '?t=' + Date.now(), { headers: nuvemHdr(c, true), cache: 'no-store' });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return JSON.parse(await r.text() || '{}');
}
function base64Utf8(txt) {
  const bytes = new TextEncoder().encode(txt); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function nuvemGravar(c) {
  const corpo = sha => JSON.stringify({ message: 'App EURONAV: dados ' + new Date().toLocaleString('pt-BR'), content: base64Utf8(JSON.stringify(S)), ...(sha ? { sha } : {}) });
  const enviado = S.atualizadoEm;
  let r = await fetch(nuvemUrl(c), { method: 'PUT', headers: nuvemHdr(c), body: corpo(nuvemSha) });
  if (r.status === 409 || r.status === 422) {
    // a nuvem mudou desde a última leitura: se outro aparelho gravou dados depois, não sobrescreve (a cópia daqui fica guardada como segurança)
    const n = await nuvemLer(c);
    if (n.versao && volume(n) > 0 && n.atualizadoEm !== nuvemVisto && n.atualizadoEm !== enviado) {
      try { localStorage.setItem('euronav-db-conflito', JSON.stringify(S)); } catch { }
      S = n; nuvemSha = await nuvemSha_(c); nuvemVisto = n.atualizadoEm; salvarLocal(); render();
      toast('Os dados foram alterados em outro aparelho: carreguei a versão da nuvem. A sua última alteração ficou guardada neste aparelho.');
      return;
    }
    nuvemSha = await nuvemSha_(c); r = await fetch(nuvemUrl(c), { method: 'PUT', headers: nuvemHdr(c), body: corpo(nuvemSha) });
  }
  if (r.status === 403 && !servidorOk) { // chave só de leitura: passa para o perfil de visualização
    // 403 por limite de uso do GitHub não é falta de permissão: mantém o perfil e tenta de novo na próxima gravação
    const msg = await r.clone().text().catch(() => '');
    if (r.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(msg)) throw new Error('GitHub 403 (limite de uso)');
    // guarda a cópia deste aparelho como segurança antes de trocar pela da nuvem
    try { localStorage.setItem('euronav-db-conflito', JSON.stringify(S)); } catch { }
    localStorage.setItem('euronav-nuvem', JSON.stringify({ ...c, leitura: true })); const n = await nuvemLer(c); baseLeitura = JSON.stringify(n); S = n; marcarSync(); render();
    toast('Esta chave é só de leitura: o app ficou no modo de visualização'); return;
  }
  if (!r.ok) throw new Error('GitHub ' + r.status);
  nuvemSha = (await r.json()).content.sha; nuvemVisto = enviado;
}

// quantidade de dados de uma cópia: uma cópia vazia (aparelho novo, site recém-configurado) nunca apaga uma com dados
const volume = s => s && s.versao ? Object.keys(s.rdos || {}).length + (s.colaboradores || []).length + Object.values(s.horarios || {}).filter(d => d && Object.keys(d).length).length : 0;
const vazia = (s, outra) => volume(s) === 0 && volume(outra) > 0;
async function carregar() {
  let local = null;
  try { local = JSON.parse(localStorage.getItem('euronav-db') || 'null'); } catch { }
  const fontes = [];
  try {
    const r = await fetch('api/db', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { fontes.push(await r.json()); servidorOk = true; }
  } catch { }
  const c = nuvemCfg();
  if (c) { try { nuvemSha = await nuvemSha_(c); const n = await nuvemLer(c); nuvemVisto = n.atualizadoEm || null; fontes.push(n); nuvemOk = true; } catch (e) { console.warn(e); nuvemOk = false; } }
  // visualização: vale só a cópia da nuvem, e nada é gravado
  if (leitura()) { const n = fontes[fontes.length - 1]; S = n && n.versao ? n : (local && local.versao ? local : padrao()); baseLeitura = JSON.stringify(S); if (n && n.versao) salvarLocal(); marcarSync(); return; }
  // fica com a cópia mais recente entre aparelho, servidor local e nuvem
  let validas = [local, ...fontes].filter(x => x && x.versao);
  if (validas.some(x => volume(x) > 0)) validas = validas.filter(x => volume(x) > 0);
  S = validas.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''))[0] || padrao();
  if (fontes.some(f => !f.versao || f.atualizadoEm !== S.atualizadoEm) || (local && local.atualizadoEm !== S.atualizadoEm)) { salvarLocal(); enviar(); }
  // a agenda pessoal fica fixa no primeiro responsável cadastrado (gravado nos dados)
  if (!S.config.donoAgenda && S.responsaveis[0]) { S.config.donoAgenda = S.responsaveis[0]; salvarLocal(); }
  S.tarefas.forEach(t => { if (t.tipo === 'macro' && !t.dono) t.dono = donoAgenda(); });
  await importarHistorico();
  ajustarSextas();
  marcarSync();
}
// Histórico (RDOs de 2026, colaboradores, ponto e estoque) gerado das planilhas da empresa.
// Só existe no computador da empresa (pasta importacao/); entra uma vez e não apaga nada já lançado.
const PACOTES_IMPORTACAO = ['historico-2026.json', 'estoque-lm.json', 'recuperacao-2026-12-16.json', 'colaboradores-2026-12-16.json', 'assinatura-2026-12-17.json'];
async function importarHistorico() { for (const p of PACOTES_IMPORTACAO) await importarPacote(p); }
async function importarPacote(arq) {
  let h;
  try {
    const r = await fetch('importacao/' + arq, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
    h = await r.json();
  } catch { return; }
  S.importados = S.importados || [];
  if (!h.id || S.importados.includes(h.id)) return;
  if (h.tipo === 'recuperacao') { recuperar(h); S.importados.push(h.id); salvar(); return; }
  if (!h.rdos) { // pacote só de estoque
    if (h.estoque && (!S.estoque || (S.estoque.importadoEm || '') < h.estoque.importadoEm)) { S.estoque = h.estoque; window._estF = null; }
    S.importados.push(h.id); salvar();
    setTimeout(() => toast(`Estoque atualizado: ${h.estoque.linhas.length} itens, com os materiais das LMs`), 900);
    return;
  }
  h.colaboradores = h.colaboradores || []; h.responsaveis = h.responsaveis || [];
  const porNome = n => S.colaboradores.find(c => norm(c.nome) === norm(n));
  h.colaboradores.forEach(c => { if (!porNome(c.nome)) S.colaboradores.push({ id: uid(), nome: c.nome, funcao: c.funcao }); });
  h.responsaveis.forEach(n => { if (!S.responsaveis.some(x => norm(x) === norm(n))) S.responsaveis.push(n); });
  let nr = 0, nh = 0;
  Object.values(h.rdos).forEach(r => {
    if (!S.rdos[r.data]) {
      S.rdos[r.data] = { data: r.data, responsavel: r.responsavel || S.responsaveis[0] || '', atividades: r.atividades.map(a => ({ id: uid(), texto: a.texto, inicio: a.inicio || '', fim: a.fim || '', tarefaId: '' })),
        ocorrencias: r.ocorrencias || '', descricao: r.descricao || '', materiais: (r.materiais || []).map(m => ({ desc: m.desc, qtd: m.qtd })), imagens: [], origem: r.origem };
      nr++;
    }
    // ponto: quem aparece no RDO estava presente; o RDO não traz hora, então vale o horário padrão
    const hd = S.horarios[r.data] = S.horarios[r.data] || {};
    r.presentes.forEach(p => {
      const c = porNome(p.nome); if (!c || hd[c.id]) return;
      hd[c.id] = { chegada: '07:30', saidaAlmoco: '12:30', retornoAlmoco: '13:30', saida: saidaPadrao(r.data), origem: 'RDO' }; nh++;
    });
  });
  if (h.estoque && (!S.estoque || (S.estoque.importadoEm || '') < h.estoque.importadoEm)) S.estoque = h.estoque;
  S.importados.push(h.id);
  salvar();
  setTimeout(() => toast(`Histórico 2026 carregado: ${nr} RDOs, ${S.colaboradores.length} colaboradores, ${nh} pontos e estoque`), 600);
}
// recuperação: devolve o que foi lançado à mão e se perdeu (RDOs, ponto, tarefas, horas do mapeamento) sem apagar nada atual
function recuperar(h) {
  const porNome = n => S.colaboradores.find(c => norm(c.nome) === norm(n));
  let nr = 0, nh = 0, nt = 0, nm = 0;
  // colaboradores removidos voltam com o mesmo id, para o ponto antigo deles voltar a contar
  let nc = 0; (h.colaboradores || []).forEach(c => { if (porNome(c.nome)) return; if (S.colaboradores.some(x => x.id === c.id)) return; S.colaboradores.push({ id: c.id || uid(), nome: c.nome, funcao: c.funcao }); nc++; });
  Object.entries(h.rdos || {}).forEach(([d, r]) => { if (!S.rdos[d]) { S.rdos[d] = r; nr++; } });
  Object.entries(h.horarios || {}).forEach(([d, pessoas]) => {
    const hd = S.horarios[d] = S.horarios[d] || {};
    Object.entries(pessoas).forEach(([nome, reg]) => { const c = porNome(nome); if (!c) return;
      if (!hd[c.id] || hd[c.id].origem === 'RDO') { hd[c.id] = { ...reg, tarefaId: '' }; nh++; } });
  });
  (h.tarefas || []).forEach(t => { if (S.tarefas.some(x => x.titulo === t.titulo && x.inicio === t.inicio)) return;
    const { colabNomes, ...resto } = t; S.tarefas.push({ ...resto, colaboradores: (colabNomes || []).map(n => porNome(n)?.id).filter(Boolean) }); nt++; });
  macros().forEach(m => { const o = (h.macros || {})[m.codigo]; if (!o) return;
    if (!m.horas && o.horas) { m.horas = o.horas; nm++; } if ((m.prev == null || m.prev === '') && o.prev) m.prev = o.prev; if ((m.efetivo === '' || m.efetivo == null) && o.efetivo !== '') m.efetivo = o.efetivo; });
  if (h.macrosAutor && !S.macros.autor) S.macros.autor = h.macrosAutor;
  if (h.assinatura && !S.config.assinatura) S.config.assinatura = h.assinatura;
  (h.responsaveis || []).forEach(n => { if (!S.responsaveis.some(x => norm(x) === norm(n))) S.responsaveis.push(n); });
  setTimeout(() => toast(`Recuperado: ${nc ? nc + ' colaboradores, ' : ''}${nr} RDOs, ${nh} horários, ${nt} tarefas e ${nm} horas do mapeamento`), 1200);
}function salvarLocal() {
  try { localStorage.setItem('euronav-db', JSON.stringify(S)); }
  catch { // cota do aparelho cheia (fotos): guarda sem imagens; servidor/nuvem ficam com a cópia completa
    try { const leve = { ...S, rdos: Object.fromEntries(Object.entries(S.rdos).map(([k, r]) => [k, { ...r, imagens: [] }])) }; localStorage.setItem('euronav-db', JSON.stringify(leve)); } catch { }
  }
}
function salvar() {
  if (leitura()) { // desfaz qualquer alteração: volta para a cópia da nuvem
    if (revertendo || !baseLeitura) return;
    // gravação feita pela própria tela ao abrir (logo depois de desfazer): só volta os dados, sem redesenhar de novo
    if (Date.now() - ultimoRevert < 1500) { S = JSON.parse(baseLeitura); return; }
    revertendo = true; ultimoRevert = Date.now();
    try { S = JSON.parse(baseLeitura); render(); } finally { revertendo = false; }
    if (Date.now() - avisoLeitura > 4000) { avisoLeitura = Date.now(); toast('Acesso somente para visualização: alterações não são salvas'); }
    return;
  }
  S.atualizadoEm = new Date().toISOString();
  salvarLocal();
  clearTimeout(timerSalvar); timerSalvar = setTimeout(enviarServidor, 500);
  clearTimeout(timerNuvem); timerNuvem = setTimeout(enviarNuvem, 2500); // agrupa várias edições num envio só
}
async function enviarServidor() {
  if (!servidorOk && location.protocol !== 'http:') return;
  try { const r = await fetch('api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) }); servidorOk = r.ok && (r.headers.get('content-type') || '').includes('json'); }
  catch { servidorOk = false; }
  marcarSync();
}
async function enviarNuvem() {
  const c = nuvemCfg(); if (!c || leitura()) return;
  try { await nuvemGravar(c); nuvemOk = true; } catch (e) { console.warn(e); nuvemOk = false; }
  marcarSync();
}
const enviar = () => { enviarServidor(); enviarNuvem(); };
// recarrega da nuvem quando volta para o app (pega o que foi lançado no outro computador)
document.addEventListener('visibilitychange', async () => {
  const c = nuvemCfg(); if (document.hidden || !c || !S) return;
  try {
    const n = await nuvemLer(c);
    if (leitura() && n.versao && n.atualizadoEm !== JSON.parse(baseLeitura || '{}').atualizadoEm) { baseLeitura = JSON.stringify(n); S = n; salvarLocal(); render(); toast('Atualizado com a nuvem'); return; }
    if (leitura()) return;
    if (n.versao && !vazia(n, S) && (vazia(S, n) || n.atualizadoEm > S.atualizadoEm)) { S = n; nuvemSha = await nuvemSha_(c); nuvemVisto = n.atualizadoEm; salvarLocal(); render(); toast('Atualizado com a nuvem'); }
  } catch { }
});
function marcarSync() {
  const e = $('#sync'); const c = nuvemCfg();
  const ok = c ? nuvemOk : servidorOk;
  e.className = 'sync ' + (ok ? 'ok' : 'off');
  document.body.classList.toggle('leitura', leitura());
  e.title = c ? (nuvemOk ? 'Sincronizado na nuvem (GitHub)' : 'Nuvem configurada, mas sem conexão: dados guardados neste aparelho')
    : (servidorOk ? 'Sincronizado com o servidor local' : 'Sem servidor nem nuvem: dados só neste aparelho');
}

// cadastro da embarcação: cores, motor e opcionais
const resumoCores = b => CORES_BARCO.filter(([k]) => (b.config || {})[k]).map(([k, rot]) => rot.split(' (')[0] + ': ' + b.config[k]).join(' · ');
function htmlCaracteristicas(b) {
  const c = b.config || {}, id = b.id;
  const opcoes = (lista, v) => lista.map(o => Array.isArray(o) ? `<optgroup label="${esc(o[0])}">${o[1].map(x => { const val = o[0].split(' ')[0] + ' · ' + x; return `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(x)}</option>`; }).join('')}</optgroup>`
    : `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
  const legado = (b.opcionais || []).filter(o => !OPCIONAIS.includes(o));
  return `<label class="campo"><span>Nome do barco (opcional)</span><input type="text" value="${esc(c.nome || '')}" placeholder="aparece nos tubulões, na proa" onchange="A.barcoCfg('${id}','nome',this.value.trim())"></label>
    <div class="grade-cfg">${CORES_BARCO.map(([k, rot, lista]) => `<label class="campo"><span>${rot}</span><select onchange="A.barcoCfg('${id}','${k}',this.value)"><option value="">—</option>${opcoes(lista, c[k])}</select></label>`).join('')}</div>
    <p class="muted" style="margin:0 0 8px">De série: mesa e solário na proa, banheiro com vaso sanitário manual.</p>
    ${GRUPOS_OPCIONAIS.map(([g, its]) => `<div class="grupo-opc"><span class="rot">${g}</span><div class="chips">${its.map(o => `<span class="chip ${(b.opcionais || []).includes(o) ? 'on' : ''}" onclick="A.opcional('${id}','${esc(o)}')">${esc(o)}</span>`).join('')}</div></div>`).join('')}
    ${legado.length ? `<div class="grupo-opc"><span class="rot">Outros</span><div class="chips">${legado.map(o => `<span class="chip on" onclick="A.opcional('${id}','${esc(o)}')">${esc(o)}</span>`).join('')}</div></div>` : ''}`;
}

// ---------- consultas ----------
const barco = id => S.barcos.find(b => b.id === id);
const tarefa = id => S.tarefas.find(t => t.id === id);
const colab = id => S.colaboradores.find(c => c.id === id);
const nomeBarco = b => b ? `${b.inscricao || 's/ inscrição'} · ${b.modelo || ''}`.trim() : '';
function pecasDoBarco(b) {
  const extras = Object.values(PECAS_POR_OPCIONAL).flat();
  const escolhidas = (b.opcionais || []).flatMap(o => PECAS_POR_OPCIONAL[o] || []);
  return PECAS.filter(p => !extras.includes(p) || escolhidas.includes(p));
}
const ativaEm = (t, a, b = a) => { const i = t.inicio || t.prazo, f = t.prazo || t.inicio; return i && i <= b && f >= a; };
function tarefasDoDia(d) {
  return S.tarefas.filter(t => t.status !== 'Concluída' && (ativaEm(t, d) || (t.prazo && t.prazo < d)))
    .sort((a, b) => (b.critico - a.critico) || (a.prazo || '').localeCompare(b.prazo || ''));
}
function materiaisDaPeca(peca) { return S.materiais.map(m => [m, num(m.porPeca[peca])]).filter(([, q]) => q > 0); }
function demandaBarco(b) {
  const res = {};
  pecasDoBarco(b).forEach(p => materiaisDaPeca(p).forEach(([m, q]) => res[m.nome] = (res[m.nome] || 0) + q));
  return res;
}
// material previsto entre a e b (proporcional aos dias úteis de cada peça que cai no período)
function demandaPeriodo(a, b) {
  const res = {};
  S.barcos.forEach(bc => pecasDoBarco(bc).forEach(p => {
    const pc = (bc.pecas || {})[p]; if (!pc || !(pc.inicio || pc.fim)) return;
    const ini = pc.inicio || pc.fim, fim = pc.fim || pc.inicio;
    const ia = ini > a ? ini : a, ib = fim < b ? fim : b; if (ia > ib) return;
    const frac = (diasUteis(ia, ib) || 0) / (diasUteis(ini, fim) || 1);
    materiaisDaPeca(p).forEach(([m, q]) => res[m.nome] = (res[m.nome] || 0) + q * frac);
  }));
  return res;
}

// ---------- ícones ----------
const ICO = {
  rdo: '<path d="M6 2h9l5 5v15H6z M14 2v6h6 M9 13h8 M9 17h8 M9 9h3"/>',
  cronograma: '<path d="M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M7 14h3 M7 17h3 M13 14h4"/>',
  horario: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  estoque: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10"/>',
  engenharia: '<path d="M4 20h16 M6 16l6-12 6 12 M8.5 11h7"/>',
  controle: '<path d="M2 15h20l-3 5H5z M6 15V9h9l3 6 M9 9V5"/>',
};
const icone = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICO[k]}</svg>`;

// ---------- roteamento ----------
const PAGINAS = {};
function rota() {
  const h = location.hash.slice(1) || 'home';
  const [caminho, qs] = h.split('?');
  const [pag, id] = caminho.split('/');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  // acesso: completo só no computador da empresa (servidor local) ou no aparelho com a chave da nuvem.
  // Quem recebe o link vê apenas o mapeamento de processos publicado (#mapa).
  let P = PAGINAS[pag] || PAGINAS.home;
  if (!acessoTotal() && !(MAPA_COMPARTILHADO && P === PAGINAS.mapa)) P = PAGINAS.bloqueado;
  document.body.classList.toggle('visitante', !acessoTotal());
  $('#btnVoltar').hidden = P === PAGINAS.home;
  $('#tituloPagina').textContent = P.titulo;
  P.render(id, q);
  window.scrollTo(0, 0);
}
const render = () => { const y = window.scrollY; rota(); window.scrollTo(0, y); };
const acessoTotal = () => servidorOk || !!nuvemCfg() || location.protocol === 'file:';

PAGINAS.bloqueado = {
  titulo: 'Acesso restrito',
  render() {
    $('#btnVoltar').hidden = true;
    $('#app').innerHTML = `<div class="secao" style="max-width:520px;margin:30px auto;text-align:center">
      <h2 style="justify-content:center">Acesso restrito</h2>
      <p class="muted">Este aplicativo é de uso interno da EURONAV. O acesso é liberado pelo responsável, com uma chave para cada pessoa.</p>
      ${MAPA_COMPARTILHADO ? '<p><a class="btn prim" href="#mapa">Ver mapeamento de processos</a></p>' : ''}
      <details ${MAPA_COMPARTILHADO ? '' : 'open'} style="margin-top:18px;text-align:left"><summary class="muted">Tenho a chave de acesso</summary>
        <p class="muted">Cole a chave que o responsável passou. Não precisa de conta no GitHub: o site identifica sozinho se a chave é para editar ou só para ver.</p>
        <button class="btn" onclick="A.configNuvem()">Liberar acesso neste aparelho</button></details>
    </div>`;
  }
};

// ---- mapeamento compartilhado (somente leitura) ----
const SITE_REPO_PADRAO = 'euronav-app';
const MAPA_COMPARTILHADO = false; // link #mapa desligado: por enquanto o app é só do responsável
function htmlMapeamento(itens, fm, onFiltro) {
  const todos = [...new Set(itens.map(m => m.molde))];
  const moldes = fm ? todos.filter(x => x === fm) : todos;
  const hh = m => (m.horas || 0) * (+m.efetivo || 0);
  const soma = (l, fn) => l.reduce((s, m) => s + (fn(m) || 0), 0);
  const h = min => min ? fmtHoras(Math.round(min)) : '';
  const vis = itens.filter(m => moldes.includes(m.molde));
  return `<div class="linha" style="margin-bottom:8px"><select class="fixo" style="width:auto" onchange="${onFiltro}"><option value="">Todos os moldes (${todos.length})</option>${todos.map(x => `<option ${x === fm ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
    <div class="rolagem"><table class="tab"><tr><th>Código</th><th>Molde</th><th>Processo</th><th class="num">Efetivo</th><th class="num">Horas</th><th class="num">Homem-hora</th></tr>
    ${moldes.map(mo => { const ms = itens.filter(m => m.molde === mo); return ms.map(m => `<tr><td><b>${esc(m.codigo)}</b></td><td>${esc(m.molde)}</td><td>${esc(m.processo)}</td><td class="num">${m.efetivo ?? ''}</td><td class="num">${h(m.horas)}</td><td class="num">${h(hh(m))}</td></tr>`).join('')
      + `<tr><td></td><td colspan="3" class="muted">Subtotal ${esc(mo)}</td><td class="num"><b>${h(soma(ms, m => m.horas))}</b></td><td class="num"><b>${h(soma(ms, hh))}</b></td></tr>`; }).join('')}
    <tr><th colspan="4">Total${fm ? ' · ' + esc(fm) : ' da embarcação'}</th><th class="num">${h(soma(vis, m => m.horas)) || '0h'}</th><th class="num">${h(soma(vis, hh)) || '0h'}</th></tr></table></div>`;
}
let mapaPublicado = null;
PAGINAS.mapa = {
  titulo: 'Mapeamento de processos',
  async render() {
    $('#btnVoltar').hidden = !acessoTotal();
    if (!mapaPublicado) {
      $('#app').innerHTML = '<p class="muted" style="padding:20px">Carregando…</p>';
      try { const r = await fetch('mapeamento.json?t=' + Date.now(), { cache: 'no-store' }); mapaPublicado = r.ok ? await r.json() : { itens: [] }; } catch { mapaPublicado = { itens: [] }; }
    }
    const p = mapaPublicado;
    $('#app').innerHTML = `<div class="secao"><h2>Mapeamento de macro-processos</h2>
      <p class="muted">${p.autor ? 'Autor: ' + esc(p.autor) + ' · ' : ''}${p.data ? 'Data: ' + fmt(p.data) + ' · ' : ''}${p.publicadoEm ? 'Atualizado em ' + new Date(p.publicadoEm).toLocaleString('pt-BR') : ''} · somente leitura</p>
      ${p.itens && p.itens.length ? htmlMapeamento(p.itens, window._mapaMolde || '', "window._mapaMolde=this.value;PAGINAS.mapa.render()") : '<p class="muted">O mapeamento ainda não foi publicado.</p>'}
    </div>`;
  }
};

// =========================================================
// HOME
// =========================================================
PAGINAS.home = {
  titulo: 'Início',
  render() {
    const d = hoje();
    const tiles = [
      ['rdo', '1 · RDO´s', 'Relatório diário'], ['cronograma', '2 · Cronograma', 'Hoje, semana e mês'],
      ['horario', '3 · Quadro de horário', 'Ponto e planejamento'], ['estoque', '4 · Estoque', 'Almoxarifado e compras'],
      ['engenharia', '5 · Engenharia', 'Planos de laminação'], ['controle', '6 · Controle', 'Barcos e demanda'],
    ];
    const nHor = Object.values(S.horarios[d] || {}).filter(h => h.chegada).length;
    $('#app').innerHTML = `
      <div class="grade">${tiles.map(([k, t, s]) => `<a class="tile" href="#${k}"><span class="ico">${icone(k)}</span><b>${t}</b><small>${s}</small></a>`).join('')}</div>
      <div class="secao resumo"><h2>Hoje · ${fmt(d)}</h2>
        <p>${tarefasDoDia(d).length} atividade(s) no cronograma · RDO ${S.rdos[d] ? '<span class="ok">iniciado</span>' : '<span class="alerta">não iniciado</span>'} · ${nHor}/${S.colaboradores.length} colaboradores com chegada registrada</p>
        <p class="muted">${nuvemCfg() ? (nuvemOk ? 'Dados sincronizados na nuvem: aparecem em todos os computadores e no celular configurados.' : 'Nuvem configurada, mas sem conexão agora: os dados ficam neste aparelho até voltar.')
          : servidorOk ? 'Dados salvos neste aparelho e no servidor local.' : 'Os dados ficam só neste aparelho.'}
          <button class="btn peq" onclick="A.configNuvem()">${nuvemCfg() ? 'Nuvem: configurar' : 'Usar em vários computadores'}</button></p>
        ${S.barcos.length ? '' : '<button class="btn" onclick="A.exemplo()">Carregar barco de exemplo (para testar)</button>'}
      </div>`;
  }
};

// =========================================================
// 1 · RDO
// =========================================================
function ultimoRdoAntes(d) { const ds = Object.keys(S.rdos).filter(k => k < d).sort(); return ds.length ? S.rdos[ds[ds.length - 1]] : null; }
function novoRdo(d) {
  const ant = S.rdos[diaUtilAnterior(d)] || ultimoRdoAntes(d);
  const atividades = [];
  if (ant) ant.atividades.filter(a => !a.fim).forEach(a => atividades.push({ id: uid(), texto: a.texto, inicio: a.inicio || ant.data, fim: '', tarefaId: a.tarefaId || '' }));
  tarefasDoDia(d).filter(t => t.tipo !== 'macro').forEach(t => {
    if (!atividades.some(a => a.tarefaId === t.id || norm(a.texto) === norm(t.titulo)))
      atividades.push({ id: uid(), texto: t.titulo, inicio: t.inicio || d, fim: '', tarefaId: t.id });
  });
  return { data: d, responsavel: (ant && ant.responsavel) || S.responsaveis[0] || '', atividades, ocorrencias: '', descricao: '', materiais: [], imagens: [] };
}
const rascunhos = {}; // RDO montado na tela mas ainda não salvo
const rdoRascunho = d => S.rdos[d] || rascunhos[d] || (rascunhos[d] = novoRdo(d));
const rdoAtual = d => S.rdos[d] || (S.rdos[d] = rdoRascunho(d));
// feriados que ficam fora dos dias úteis: nacionais (automáticos) + locais (cadastrados aqui)
function htmlFeriados(d) {
  const y = +d.slice(0, 4), loc = feriadosLocais().slice().sort((a, b) => a.data.localeCompare(b.data));
  return `<details class="secao" ${window._ferAberto ? 'open' : ''}><summary>Feriados descontados dos dias úteis · ${y}${ehFeriado(d) ? `  <span class="alerta">hoje: ${esc(nomeFeriado(d))}</span>` : ''}</summary>
    <p class="muted">Nacionais (automáticos): ${feriadosNacionais(y).map(([dt, n]) => fmtCurto(dt) + ' ' + n).join(' · ')}</p>
    <p class="muted" style="margin-bottom:6px">Feriados estaduais, municipais ou recessos da fábrica:</p>
    ${loc.length ? `<table class="tab">${loc.map(x => `<tr><td>${fmt(x.data)}</td><td>${esc(x.nome || '')}</td><td><button class="x" onclick="A.feriadoDel('${x.data}')">×</button></td></tr>`).join('')}</table>` : '<p class="muted">Nenhum cadastrado.</p>'}
    <div class="linha" style="margin-top:8px"><input type="date" id="ferData" class="fixo" style="width:auto"><input type="text" id="ferNome" placeholder="Nome do feriado"><button class="btn peq prim fixo" onclick="A.feriadoNovo()">+ Feriado</button></div>
  </details>`;
}
// dias efetivos = dias com trabalho: RDOs anteriores em que a atividade aparece sem estar parada + o dia atual se não ficou parada
function diasEfetivos(a, d) {
  const ini = a.inicio || d;
  const antes = Object.values(S.rdos).filter(r => r.data >= ini && r.data < d && r.atividades.some(x => norm(x.texto) === norm(a.texto) && !x.parada)).length;
  return antes + (a.parada ? 0 : 1);
}
// dias totais = dias úteis (segunda a sexta, sem feriados) desde o início da atividade até a conclusão ou a data do RDO
const diasTotais = (a, d) => a.inicio ? diasUteis(a.inicio, a.fim || d) : '';
function equipeDoDia(d) {
  const hd = S.horarios[d] || {};
  return FUNCOES.map(f => {
    // efetivo: quem estava escalado no dia (presente ou com falta); real: quem chegou
    const todos = S.colaboradores.filter(c => c.funcao === f && hd[c.id] && (hd[c.id].chegada || hd[c.id].falta));
    const pres = todos.filter(c => hd[c.id] && hd[c.id].chegada);
    return { funcao: f, efetivo: todos.length, real: pres.length, nomes: pres.map(c => c.nome), comHora: pres.map(c => `${c.nome} (${hd[c.id].chegada}–${hd[c.id].saida || '?'})`) };
  });
}
function faltasDoDia(d) {
  const hd = S.horarios[d] || {};
  return S.colaboradores.filter(c => hd[c.id] && hd[c.id].falta).map(c => c.nome + (hd[c.id].motivo ? ` (${hd[c.id].motivo})` : ''));
}
// horários de cada colaborador no dia (vem do quadro de horário)
function pontoDoDia(d) {
  const hd = S.horarios[d] || {};
  return S.colaboradores.filter(c => hd[c.id] && (hd[c.id].chegada || hd[c.id].saida)).map(c => {
    const h = hd[c.id]; const t = tarefa(h.tarefaId);
    return { nome: c.nome, funcao: c.funcao, chegada: h.chegada || '', saidaAlmoco: h.saidaAlmoco || '', retornoAlmoco: h.retornoAlmoco || '', saida: h.saida || '', horas: horasTrab(h), atividade: t ? t.titulo : '' };
  });
}

PAGINAS.rdo = {
  titulo: 'RDO´s',
  render(_, q) {
    const d = q.d || hoje();
    const existe = !!S.rdos[d];
    if (!existe) rascunhos[d] = novoRdo(d); // remonta o rascunho com o cronograma atual
    const r = rdoRascunho(d);
    const ant = diaUtilAnterior(d);
    const lista = Object.keys(S.rdos).sort().reverse();
    const equipe = equipeDoDia(d);
    $('#app').innerHTML = `
    <div class="secao">
      <div class="linha">
        <label class="campo"><span>Data</span><input type="date" value="${d}" onchange="location.hash='#rdo?d='+this.value"></label>
        <label class="campo"><span>Código</span><input type="text" value="${codigoRDO(d)}" disabled></label>
      </div>
      <div class="linha">
        <button class="btn fixo" onclick="location.hash='#rdo?d=${ant}'">← RDO do dia útil anterior (${fmtCurto(ant)})</button>
        <button class="btn fixo" onclick="location.hash='#rdo?d=${hoje()}'">Hoje</button>
        ${lista.length ? `<select class="fixo" onchange="if(this.value)location.hash='#rdo?d='+this.value"><option value="">RDOs salvos…</option>${lista.map(k => `<option value="${k}" ${k === d ? 'selected' : ''}>${fmt(k)}</option>`).join('')}</select>` : ''}
      </div>
      ${existe ? '' : '<p class="muted">RDO novo: as atividades abaixo vieram do dia útil anterior e do cronograma. Ele é salvo assim que você alterar algo.</p>'}
    </div>

    <div class="secao"><h2>Responsável</h2>
      <div class="linha">
        <select id="rdoResp" onchange="A.rdoCampo('${d}','responsavel',this.value)">${S.responsaveis.map(n => `<option ${n === r.responsavel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <button class="btn fixo" onclick="A.novoResponsavel('${d}')">+ Adicionar nome</button>
      </div>
      <label class="campo" style="max-width:320px;margin-top:8px"><span>Assinatura do responsável (sai no PDF)</span><input type="text" value="${esc(S.config.assinatura || '')}" onchange="S.config.assinatura=this.value.trim();salvar()"></label>
    </div>

    <div class="secao"><h2>Atividades <span class="acoes">
        <button class="btn peq" onclick="A.rdoPuxar('${d}')">Puxar do dia anterior / cronograma</button>
        <button class="btn peq prim" onclick="A.rdoAddAtiv('${d}')">+ Atividade</button></span></h2>
      ${r.atividades.length ? '' : '<p class="muted">Nenhuma atividade. Use os botões acima.</p>'}
      ${r.atividades.map((a, i) => `
        <div class="tarefa" style="grid-template-columns:22px 1fr 24px">
          <span class="muted">${i + 1}</span>
          <input type="text" value="${esc(a.texto)}" placeholder="Descrição da atividade" onchange="A.rdoAtiv('${d}','${a.id}','texto',this.value)">
          <button class="x" onclick="A.rdoDelAtiv('${d}','${a.id}')">×</button>
          <div class="t-meta">
            <label><span class="rot">Início</span><input type="date" value="${a.inicio || ''}" style="width:auto" onchange="A.rdoAtiv('${d}','${a.id}','inicio',this.value)"></label>
            <button class="btn peq ${a.parada ? 'verm' : ''}" title="Marque se a atividade ficou parada neste dia" onclick="A.rdoAtiv('${d}','${a.id}','parada',${a.parada ? 'false' : 'true'})">${a.parada ? '⏸ Parada hoje' : '▶ Realizada hoje'}</button>
            <label><input type="checkbox" ${a.fim ? 'checked' : ''} onchange="A.rdoAtiv('${d}','${a.id}','fim',this.checked?'${d}':'')"> Concluída hoje</label>
            <span class="muted">Dias totais (úteis): ${a.inicio ? diasTotais(a, d) : '-'} · efetivos: ${diasEfetivos(a, d)}</span>
          </div>
        </div>`).join('')}
    </div>

    ${htmlFeriados(d)}

    <div class="secao"><h2>Imagens <span class="acoes"><label class="btn peq prim">+ Foto / arquivo<input type="file" accept="image/*" multiple hidden onchange="A.rdoFotos('${d}',this.files)"></label></span></h2>
      <div class="fotos">${r.imagens.map((im, i) => `<div class="foto"><img src="${im}"><button class="x" onclick="A.rdoDelFoto('${d}',${i})">×</button></div>`).join('') || '<p class="muted">Sem imagens. O modelo do RDO comporta 6 no anexo.</p>'}</div>
    </div>

    <div class="secao"><h2>Ocorrências</h2>
      <textarea placeholder="Ocorrências, observações e impedimentos (uma por linha)" onchange="A.rdoCampo('${d}','ocorrencias',this.value)">${esc(r.ocorrencias)}</textarea>
    </div>

    <div class="secao"><h2>Descrição</h2>
      <textarea placeholder="Descrição das atividades executadas (uma por linha)" onchange="A.rdoCampo('${d}','descricao',this.value)">${esc(r.descricao)}</textarea>
    </div>

    <div class="secao"><h2>Materiais utilizados <span class="acoes"><button class="btn peq" onclick="A.rdoAddMat('${d}')">+ Material</button></span></h2>
      ${(r.materiais || []).map((m, i) => `<div class="linha" style="margin-bottom:6px">
        <input type="text" list="listaMat" value="${esc(m.desc)}" placeholder="Material" onchange="A.rdoMat('${d}',${i},'desc',this.value)">
        <input type="text" class="fixo" style="width:90px" value="${esc(m.qtd)}" placeholder="Qtd" onchange="A.rdoMat('${d}',${i},'qtd',this.value)">
        <button class="x fixo" onclick="A.rdoDelMat('${d}',${i})">×</button></div>`).join('') || '<p class="muted">Opcional.</p>'}
      <datalist id="listaMat">${S.materiais.map(m => `<option value="${esc(m.nome)}">`).join('')}</datalist>
    </div>

    <div class="secao"><h2>Colaboradores <span class="acoes"><a class="btn peq prim" href="#horario?d=${d}">Abrir quadro de horário</a></span></h2>
      <table class="tab"><tr><th>Função</th><th class="num">Efetivo</th><th class="num">Real</th><th>Presentes</th></tr>
      ${equipe.map(e => `<tr><td>${e.funcao}</td><td class="num">${e.efetivo}</td><td class="num">${e.real}</td><td>${esc(e.nomes.join('; '))}</td></tr>`).join('')}
      <tr><th>Total</th><th class="num">${equipe.reduce((s, e) => s + e.efetivo, 0)}</th><th class="num">${equipe.reduce((s, e) => s + e.real, 0)}</th><th></th></tr></table>
      ${faltasDoDia(d).length ? `<p class="alerta" style="margin:10px 0 0">Faltas: ${esc(faltasDoDia(d).join('; '))} <span class="muted">(vai para as ocorrências do PDF/XLSX)</span></p>` : ''}
      <h3 style="font-size:14px;margin:14px 0 6px">Horários do dia (quadro de horário)</h3>
      ${pontoDoDia(d).length ? `<div class="rolagem"><table class="tab"><tr><th>Colaborador</th><th>Chegada</th><th>Saída almoço</th><th>Retorno</th><th>Saída</th><th>Horas</th><th>Atividade</th></tr>
      ${pontoDoDia(d).map(p => `<tr><td><b>${esc(p.nome)}</b> <span class="muted">${esc(p.funcao)}</span></td><td>${p.chegada}</td><td>${p.saidaAlmoco}</td><td>${p.retornoAlmoco}</td><td>${p.saida}</td><td>${p.horas}</td><td>${esc(p.atividade)}</td></tr>`).join('')}</table></div>`
        : `<p class="muted">Nenhum horário lançado para ${fmt(d)}. Preencha no quadro de horário (mesma data) e volte aqui.</p>`}
    </div>

    <div class="rodape-acoes">
      <button class="btn prim" onclick="A.gerarPDF('${d}')">Gerar PDF</button>
      <button class="btn prim" onclick="A.gerarXLSX('${d}')">Gerar XLSX</button>
    </div>`;
  }
};

// =========================================================
// 2 · CRONOGRAMA
// =========================================================
function cardTarefa(t) {
  const atras = t.status !== 'Concluída' && t.prazo && t.prazo < hoje();
  const b = barco(t.barcoId);
  const cls = t.status === 'Em andamento' ? 'andamento' : t.status === 'Concluída' ? 'concluida' : '';
  return `<div class="tarefa ${t.critico ? 'critico' : ''} ${t.status === 'Concluída' ? 'feita' : ''}">
    <input type="checkbox" ${t.status === 'Concluída' ? 'checked' : ''} onchange="A.concluir('${t.id}',this.checked)">
    <div class="t-titulo" style="cursor:pointer" onclick="A.editarTarefa('${t.id}')">${esc(t.titulo)}
      ${b ? `<span class="barco-tag">${esc(b.inscricao || b.modelo)}</span>` : ''} ${t.tipo === 'macro' ? '<span class="tag">macro</span>' : ''}</div>
    <button class="x" title="Excluir" onclick="A.excluirTarefa('${t.id}')">×</button>
    <div class="t-desc">${esc(t.descricao || 'Situação e solução')}</div>
    <div class="t-meta">
      <span><span class="rot">Dono</span>${esc(t.dono || '—')}</span>
      <span><span class="rot">Prazo</span><span class="${atras ? 'atrasado' : ''}">${fmt(t.prazo)}</span></span>
      ${t.status === 'Concluída' && t.concluidaEm ? `<span><span class="rot">Concluída</span>${fmt(t.concluidaEm)}</span>` : ''}
      <button class="btn peq" onclick="A.editarTarefa('${t.id}')">Editar</button>
      <select class="status ${cls}" onchange="A.statusTarefa('${t.id}',this.value)">${STATUS.map(s => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <button class="crit ${t.critico ? 'on' : ''}" onclick="A.critico('${t.id}')">Crítico</button>
    </div></div>`;
}
const donoAgenda = () => S.config.donoAgenda || S.responsaveis[0] || '';
// primeiro nome, nome e sobrenome ou o nome completo contam como do dono da agenda
function ehDaAgenda(t) {
  const dono = norm(t.dono); if (!dono) return false;
  const nome = norm(donoAgenda()).split(' ');
  return dono.split(' ').every(p => nome.includes(p));
}
PAGINAS.cronograma = {
  titulo: 'Cronograma',
  render(_, q) {
    const d = hoje();
    const filtro = q.b || '';
    const sem = q.s || segunda(d);
    const mes = q.m || d.slice(0, 7);
    // agenda pessoal: só as atividades do dono da agenda
    const ts = S.tarefas.filter(t => ehDaAgenda(t) && (!filtro || t.barcoId === filtro));
    const doDia = tarefasDoDia(d).filter(t => ehDaAgenda(t) && (!filtro || t.barcoId === filtro));
    // concluídas hoje ou nos últimos 7 dias (podem ser editadas ou reabertas)
    const concluidas = ts.filter(t => t.status === 'Concluída' && ((t.concluidaEm && t.concluidaEm >= addDias(d, -7)) || ativaEm(t, addDias(d, -7), d)))
      .sort((a, b) => (b.concluidaEm || b.prazo || '').localeCompare(a.concluidaEm || a.prazo || ''));
    const link = o => '#cronograma?' + new URLSearchParams({ b: filtro, s: sem, m: mes, ...o }).toString();
    const dias = Array.from({ length: 6 }, (_, i) => addDias(sem, i));
    // mês
    const [y, m] = mes.split('-').map(Number);
    const nd = new Date(y, m, 0).getDate();
    const diasMes = Array.from({ length: nd }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
    const noMes = ts.filter(t => ativaEm(t, diasMes[0], diasMes[nd - 1]))
      .sort((a, b) => (a.barcoId || '').localeCompare(b.barcoId || '') || (a.tipo === 'macro' ? -1 : 1) - (b.tipo === 'macro' ? -1 : 1) || (a.inicio || a.prazo).localeCompare(b.inicio || b.prazo));
    const mesAnt = iso(new Date(y, m - 2, 1)).slice(0, 7), mesProx = iso(new Date(y, m, 1)).slice(0, 7);
    $('#app').innerHTML = `
    <div class="secao"><div class="linha">
      <select onchange="location.hash='${link({ b: '' }).replace('b=', 'x=')}&b='+this.value"><option value="">Todos os barcos</option>${S.barcos.map(b => `<option value="${b.id}" ${b.id === filtro ? 'selected' : ''}>${esc(nomeBarco(b))}</option>`).join('')}</select>
      <button class="btn prim fixo" onclick="A.editarTarefa('', '${filtro}')">+ Nova atividade</button>
    </div></div>

    <div class="secao" style="padding:0;overflow:hidden"><p class="muted" style="padding:10px 16px 0;margin:0">Agenda de ${esc(donoAgenda())}</p><h2 style="padding:4px 16px 0">Minhas atividades de hoje · ${fmt(d)} <span class="muted">${doDia.length} pendente(s)</span></h2>
      ${doDia.map(cardTarefa).join('') || '<p class="muted" style="padding:0 16px 14px">Nada programado para hoje. Gere o cronograma a partir da aba Controle ou adicione atividades.</p>'}
    </div>

    ${concluidas.length ? `<details class="secao" style="padding:0;overflow:hidden" ${window._concl ? 'open' : ''} ontoggle="window._concl=this.open"><summary style="padding:14px 16px">Concluídas recentemente (${concluidas.length}) · toque para editar ou reabrir</summary>
      ${concluidas.map(cardTarefa).join('')}</details>` : ''}

    <div class="secao"><h2>Semana ${fmtCurto(sem)} a ${fmtCurto(addDias(sem, 5))}
      <span class="acoes"><a class="btn peq" href="${link({ s: addDias(sem, -7) })}">‹</a><a class="btn peq" href="${link({ s: segunda(d) })}">Atual</a><a class="btn peq" href="${link({ s: addDias(sem, 7) })}">›</a></span></h2>
      <div class="rolagem"><div class="semana">${dias.map(dd => `<div class="dia ${dd === d ? 'hoje' : ''}"><h4>${NOMES_DIA[dow(dd)]} ${fmtCurto(dd)}</h4>
        ${ts.filter(t => ativaEm(t, dd)).map(t => `<div class="mini ${t.critico ? 'critico' : ''} ${t.status === 'Concluída' ? 'concluida' : ''}" onclick="A.editarTarefa('${t.id}')" style="cursor:pointer"><b>${esc(t.titulo)}</b><br><span class="muted">${esc(t.dono || '')}${barco(t.barcoId) ? ' · ' + esc(barco(t.barcoId).inscricao) : ''}</span></div>`).join('')}
      </div>`).join('')}</div></div>
    </div>

    <div class="secao"><h2>Mês · ${MESES[m - 1]} ${y}
      <span class="acoes"><a class="btn peq" href="${link({ m: mesAnt })}">‹</a><a class="btn peq" href="${link({ m: d.slice(0, 7) })}">Atual</a><a class="btn peq" href="${link({ m: mesProx })}">›</a></span></h2>
      ${noMes.length ? `<div class="rolagem"><table class="gantt"><tr><th class="nome">Atividade</th>${diasMes.map(dd => `<th class="${fimDeSemana(dd) ? 'fds' : ''} ${dd === d ? 'hoje' : ''}">${dd.slice(8)}</th>`).join('')}</tr>
        ${noMes.map(t => `<tr><td class="nome" onclick="A.editarTarefa('${t.id}')" style="cursor:pointer">${t.tipo === 'macro' ? '<b>' : '&nbsp;&nbsp;'}${esc(t.titulo)}${t.tipo === 'macro' ? '</b>' : ''} <span class="muted">${esc([barco(t.barcoId)?.inscricao, t.dono].filter(Boolean).join(' · '))}</span></td>
          ${diasMes.map(dd => `<td class="${fimDeSemana(dd) ? 'fds' : ''} ${ativaEm(t, dd) ? 'on ' + (t.critico ? 'critico ' : '') + (t.status === 'Concluída' ? 'concluida' : '') : ''}"></td>`).join('')}</tr>`).join('')}
      </table></div>` : '<p class="muted">Sem atividades neste mês.</p>'}
    </div>
    ${gerenciador()}`;
  }
};
// gerenciador: todas as atividades (de todos os responsáveis), editáveis direto na tabela
function gerenciador() {
  const g = window._ger = window._ger || { b: '', r: '', st: 'abertas', q: '' };
  const nomes = [...new Set([...S.responsaveis, ...S.tarefas.map(t => t.dono).filter(Boolean)])];
  const ts = S.tarefas.filter(t => (!g.b || t.barcoId === g.b) && (!g.r || norm(t.dono) === norm(g.r))
      && (g.st === 'todas' || (g.st === 'abertas' ? t.status !== 'Concluída' : t.status === g.st))
      && (!g.q || norm(t.titulo + ' ' + (t.descricao || '')).includes(norm(g.q))))
    .sort((a, b) => (a.inicio || a.prazo || '9').localeCompare(b.inicio || b.prazo || '9'));
  const sel = (k, opts, v) => `<select class="fixo" style="width:auto" onchange="window._ger.${k}=this.value;render()">${opts.map(([val, txt]) => `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(txt)}</option>`).join('')}</select>`;
  const campo = (t, k) => `onchange="A.tarefaCampo('${t.id}','${k}',this.value)"`;
  return `<div class="secao"><h2>Gerenciador de atividades <span class="muted">${ts.length} de ${S.tarefas.length}</span>
      <span class="acoes"><button class="btn peq prim" onclick="A.novaLinhaTarefa()">+ Atividade</button></span></h2>
    <p class="muted">Todas as atividades do cronograma, de todos os responsáveis. Altere direto na tabela: salva na hora.</p>
    <div class="linha" style="margin-bottom:10px">
      ${sel('b', [['', 'Todos os barcos'], ...S.barcos.map(b => [b.id, nomeBarco(b)])], g.b)}
      ${sel('r', [['', 'Todos os responsáveis'], ...nomes.map(n => [n, n])], g.r)}
      ${sel('st', [['abertas', 'Não concluídas'], ['todas', 'Todos os status'], ...STATUS.map(s => [s, s])], g.st)}
      <input type="text" placeholder="Buscar atividade" value="${esc(g.q)}" onchange="window._ger.q=this.value;render()">
    </div>
    <datalist id="gerDonos">${nomes.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    ${ts.length ? `<div class="rolagem"><table class="tab ger"><tr><th>Atividade</th><th>Barco</th><th>Responsável</th><th>Colaboradores</th><th>Início</th><th>Fim</th><th>Status</th><th></th></tr>
    ${ts.map(t => `<tr class="${t.critico ? 'crit-linha' : ''}">
      <td style="min-width:200px"><input type="text" value="${esc(t.titulo)}" ${campo(t, 'titulo')}>${t.tipo === 'macro' ? '<span class="tag">macro</span>' : ''}</td>
      <td><select ${campo(t, 'barcoId')}><option value="">—</option>${S.barcos.map(b => `<option value="${b.id}" ${b.id === t.barcoId ? 'selected' : ''}>${esc(b.inscricao || nomeBarco(b))}</option>`).join('')}</select></td>
      <td style="min-width:150px"><input type="text" list="gerDonos" value="${esc(t.dono || '')}" ${campo(t, 'dono')}></td>
      <td style="min-width:170px">${(t.colaboradores || []).map(cid => colab(cid) ? `<span class="tag">${esc(colab(cid).nome)} <a style="cursor:pointer" onclick="A.tarefaColab('${t.id}','${cid}',false)">×</a></span>` : '').join(' ')}
        <select style="width:auto" onchange="A.tarefaColab('${t.id}',this.value,true)"><option value="">+</option>${S.colaboradores.filter(c => !(t.colaboradores || []).includes(c.id)).map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></td>
      <td><input type="date" value="${t.inicio || ''}" ${campo(t, 'inicio')}></td>
      <td><input type="date" value="${t.prazo || ''}" class="${t.status !== 'Concluída' && t.prazo && t.prazo < hoje() ? 'atrasado' : ''}" ${campo(t, 'prazo')}></td>
      <td><select ${campo(t, 'status')}>${STATUS.map(s => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td style="white-space:nowrap"><button class="crit ${t.critico ? 'on' : ''}" onclick="A.critico('${t.id}')">!</button> <button class="btn peq" onclick="A.editarTarefa('${t.id}')">Mais</button> <button class="x" onclick="A.excluirTarefa('${t.id}')">×</button></td></tr>`).join('')}
    </table></div>` : '<p class="muted">Nenhuma atividade com esses filtros.</p>'}
  </div>`;
}

// =========================================================
// 3 · QUADRO DE HORÁRIO
// =========================================================
function minutosTrab(h) {
  const m = s => { if (!s) return null; const [a, b] = s.split(':').map(Number); return a * 60 + b; };
  const c = m(h.chegada), sa = m(h.saidaAlmoco), ra = m(h.retornoAlmoco), s = m(h.saida);
  if (h.falta || c == null || s == null) return 0;
  let t = s - c; if (sa != null && ra != null) t -= (ra - sa);
  return Math.max(t, 0);
}
// saída padrão: 16:30 na sexta-feira, 17:00 de segunda a quinta
const saidaPadrao = d => new Date(d + 'T12:00').getDay() === 5 ? '16:30' : '17:00';
// pontos gerados automaticamente (vindos do RDO) em sextas passam para 16:30, uma vez
function ajustarSextas() {
  if (S.config.sexta1630) return; let n = 0;
  Object.entries(S.horarios || {}).forEach(([d, hd]) => { if (saidaPadrao(d) !== '16:30') return;
    Object.values(hd || {}).forEach(h => { if (h && h.origem === 'RDO' && h.saida === '17:30') { h.saida = '16:30'; n++; } }); });
  S.config.sexta1630 = true; if (n) salvar(); else salvarLocal(); return n;
}
// quem aparece para preencher o ponto: presente no mês da data ou no anterior, já lançado no dia,
// ou recém-cadastrado (sem nenhum ponto). Os demais seguem no relatório mensal.
function colabsDoPonto(d) {
  const mes = d.slice(0, 7), [y, m] = mes.split('-').map(Number), ant = iso(new Date(y, m - 2, 1)).slice(0, 7);
  const presente = h => h && !h.falta && (h.chegada || h.saida);
  return S.colaboradores.filter(c => {
    if ((S.horarios[d] || {})[c.id]) return true;
    let algum = false;
    for (const [dia, hd] of Object.entries(S.horarios)) { const h = (hd || {})[c.id]; if (!h) continue; algum = true;
      if ((dia.startsWith(mes) || dia.startsWith(ant)) && presente(h)) return true; }
    return !algum;
  });
}
const fmtHoras = min => `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}`;
// horas do mês por colaborador (a partir do quadro de horário)
function relatorioHoras(mes) {
  const dias = Object.keys(S.horarios).filter(d => d.startsWith(mes));
  return S.colaboradores.map(c => {
    let min = 0, dt = 0, faltas = 0, incomp = 0, q1 = 0, q2 = 0;
    dias.forEach(d => { const h = (S.horarios[d] || {})[c.id]; if (!h) return;
      if (h.falta) { faltas++; return; }
      const m = minutosTrab(h); if (m) { min += m; dt++; if (+d.slice(8) <= 15) q1 += m; else q2 += m; } else if (h.chegada || h.saida) incomp++; });
    return { c, min, dt, faltas, incomp, q1, q2 };
  }).filter(r => r.min || r.faltas || r.incomp).sort((a, b) => b.min - a.min);
}
function secaoRelatorioHoras(dRef) {
  const mes = window._relMes || dRef.slice(0, 7);
  const [y, m] = mes.split('-').map(Number);
  const rel = relatorioHoras(mes);
  const tot = rel.reduce((s, r) => s + r.min, 0);
  const mesAnt = iso(new Date(y, m - 2, 1)).slice(0, 7), mesProx = iso(new Date(y, m, 1)).slice(0, 7);
  return `<div class="secao"><h2>Relatório de horas · ${MESES[m - 1]} ${y}
      <span class="acoes"><button class="btn peq" onclick="window._relMes='${mesAnt}';render()">‹</button><button class="btn peq" onclick="window._relMes='';render()">Atual</button><button class="btn peq" onclick="window._relMes='${mesProx}';render()">›</button>
      ${rel.length ? `<button class="btn peq prim" onclick="A.exportarHoras('${mes}')">Exportar XLSX</button>` : ''}</span></h2>
    ${rel.length ? `<table class="tab"><tr><th>Funcionário</th><th>Função</th><th class="num">Dias trabalhados</th><th class="num">Faltas</th><th class="num">1ª quinzena<br><span class="muted">01 a 15</span></th><th class="num">2ª quinzena<br><span class="muted">16 a ${String(new Date(y, m, 0).getDate())}</span></th><th class="num">Horas no mês</th></tr>
      ${rel.map(r => `<tr><td><b>${esc(r.c.nome)}</b></td><td class="muted">${esc(r.c.funcao)}</td><td class="num">${r.dt}</td><td class="num ${r.faltas ? 'alerta' : ''}">${r.faltas || ''}</td><td class="num">${r.q1 ? fmtHoras(r.q1) : ''}</td><td class="num">${r.q2 ? fmtHoras(r.q2) : ''}</td><td class="num"><b>${fmtHoras(r.min)}</b>${r.incomp ? ` <span class="muted" title="dias com ponto incompleto (sem chegada ou saída)">(+${r.incomp} incompleto)</span>` : ''}</td></tr>`).join('')}
      <tr><th colspan="4">Total da equipe</th><th class="num">${fmtHoras(rel.reduce((s, r) => s + r.q1, 0))}</th><th class="num">${fmtHoras(rel.reduce((s, r) => s + r.q2, 0))}</th><th class="num">${fmtHoras(tot)}</th></tr></table>`
      : '<p class="muted">Nenhum horário lançado neste mês.</p>'}
  </div>`;
}
// opções do quadro de horário: barco › macro-processo
function opcoesMacro(h) {
  const sel = `${h.macroBarco || ''}|${h.macroId || ''}`;
  const op = (b, m) => { const v = `${b}|${m.id}`; return `<option value="${v}" ${v === sel ? 'selected' : ''}>${esc(m.codigo)} ${esc(m.molde)} · ${esc(m.processo)}</option>`; };
  const grupos = S.barcos.map(b => `<optgroup label="${esc(b.inscricao || nomeBarco(b))}">${macros().map(m => op(b.id, m)).join('')}</optgroup>`).join('');
  return `<option value="|">—</option>${grupos}<optgroup label="${S.barcos.length ? 'Sem barco definido' : 'Macro-processos'}">${macros().map(m => op('', m)).join('')}</optgroup>`;
}
function horasTrab(h) {
  const m = s => { if (!s) return null; const [a, b] = s.split(':').map(Number); return a * 60 + b; };
  const c = m(h.chegada), sa = m(h.saidaAlmoco), ra = m(h.retornoAlmoco), s = m(h.saida);
  if (c == null || s == null) return '';
  let t = s - c; if (sa != null && ra != null) t -= (ra - sa);
  return `${Math.floor(t / 60)}h${String(t % 60).padStart(2, '0')}`;
}
PAGINAS.horario = {
  titulo: 'Quadro de horário',
  render(_, q) {
    const d = q.d || hoje();
    const hd = S.horarios[d] || {};
    const ativas = tarefasDoDia(d);
    $('#app').innerHTML = `
    <div class="secao"><div class="linha">
      <label class="campo"><span>Data</span><input type="date" value="${d}" onchange="location.hash='#horario?d='+this.value"></label>
      <button class="btn fixo" onclick="A.horPadrao('${d}')">Preencher horário padrão</button>
      <button class="btn fixo" onclick="A.gerenciarColab()">Colaboradores</button>
      <a class="btn fixo" href="#rdo?d=${d}">Ir para o RDO</a>
    </div></div>

    <div class="secao"><h2>Ponto do dia · ${NOMES_DIA[dow(d)]} ${fmt(d)}${(() => { const oc = S.colaboradores.length - colabsDoPonto(d).length; return oc ? `<span class="acoes"><label class="muted" style="font-size:13px;font-weight:normal"><input type="checkbox" ${window._pontoTodos ? 'checked' : ''} onchange="window._pontoTodos=this.checked;render()"> mostrar também ${oc} sem presença no mês atual e no anterior</label></span>` : ''; })()}</h2>
      <div class="rolagem"><table class="tab hor"><tr><th>Colaborador</th><th>Falta</th><th>Chegada</th><th>Saída almoço</th><th>Retorno almoço</th><th>Saída</th><th>Horas</th><th>Atividade planejada (cronograma)</th></tr>
      ${(window._pontoTodos ? S.colaboradores : colabsDoPonto(d)).map(c => { const h = hd[c.id] || {}; const f = k => `<td><input type="time" ${h.falta ? 'disabled' : ''} value="${h[k] || ''}" onchange="A.hor('${d}','${c.id}','${k}',this.value)"></td>`; return `<tr ${h.falta ? 'style="background:#fdecea"' : ''}>
        <td><b>${esc(c.nome)}</b><br><span class="muted">${esc(c.funcao)}</span></td>
        <td><label style="white-space:nowrap"><input type="checkbox" ${h.falta ? 'checked' : ''} onchange="A.falta('${d}','${c.id}',this.checked)"> Falta</label>
          ${h.falta ? `<input type="text" placeholder="motivo" value="${esc(h.motivo || '')}" style="margin-top:4px;min-width:110px" onchange="A.hor('${d}','${c.id}','motivo',this.value)">` : ''}</td>
        ${f('chegada')}${f('saidaAlmoco')}${f('retornoAlmoco')}${f('saida')}
        <td>${h.falta ? '<span class="alerta">falta</span>' : horasTrab(h)}</td>
        <td><select onchange="A.hor('${d}','${c.id}','tarefaId',this.value)"><option value="">—</option>${ativas.map(t => `<option value="${t.id}" ${(h.tarefaId || (h.falta ? '' : (ativas.find(x => (x.colaboradores || []).includes(c.id)) || {}).id)) === t.id ? 'selected' : ''}>${esc(t.titulo)}${barco(t.barcoId) ? ' · ' + esc(barco(t.barcoId).inscricao) : ''}</option>`).join('')}</select></td></tr>`; }).join('')}
      </table></div>
    </div>

    <div class="secao"><h2>Planejamento do dia (do cronograma)</h2>
      ${ativas.length ? `<table class="tab"><tr><th>Atividade</th><th>Dono</th><th>Equipe alocada</th><th>Prazo</th></tr>
      ${ativas.map(t => `<tr><td>${esc(t.titulo)} ${t.critico ? '<span class="alerta">●</span>' : ''}</td><td>${esc(t.dono || '')}</td>
        <td>${S.colaboradores.filter(c => (hd[c.id] || {}).tarefaId === t.id || (!(hd[c.id] || {}).tarefaId && (t.colaboradores || []).includes(c.id))).map(c => `<span class="tag">${esc(c.nome)}</span>`).join('') || '<span class="muted">ninguém</span>'}</td>
        <td class="${t.prazo < d ? 'alerta' : ''}">${fmt(t.prazo)}</td></tr>`).join('')}</table>` : '<p class="muted">Nenhuma atividade no cronograma para este dia.</p>'}
    </div>
    ${secaoRelatorioHoras(d)}`;
  }
};

// =========================================================
// 4 · ESTOQUE / ALMOXARIFADO
// =========================================================
function itensEstoque() {
  const e = S.estoque; if (!e) return [];
  return e.linhas.map(l => ({ nome: String(l[e.colNome] ?? '').trim(), qtd: num(l[e.colQtd]), unid: e.colUnid >= 0 ? String(l[e.colUnid] ?? '') : '' })).filter(i => i.nome);
}
function acharNoEstoque(nomeMat, itens) {
  const tk = norm(nomeMat).split(' ').filter(t => t.length >= 2);
  let melhor = null, nota = 0;
  itens.forEach(i => { const n = ' ' + norm(i.nome) + ' '; const s = tk.filter(t => n.includes(' ' + t + ' ') || n.includes(t)).length / tk.length; if (s > nota) { nota = s; melhor = i; } });
  return nota >= 0.6 ? melhor : null;
}
function analiseEstoque() {
  const d = hoje(), s1 = segunda(d), s2 = addDias(s1, 7);
  const sem1 = demandaPeriodo(s1, addDias(s1, 6)), sem2 = demandaPeriodo(s2, addDias(s2, 6));
  const itens = itensEstoque();
  return S.materiais.map(m => {
    const it = acharNoEstoque(m.nome, itens);
    const u1 = sem1[m.nome] || 0, u2 = sem2[m.nome] || 0;
    const est = it ? it.qtd : null;
    const saldo = est == null ? null : est - u1 - u2;
    return { m, it, est, u1, u2, saldo, comprar: saldo != null && saldo < 0 ? -saldo : 0 };
  });
}
PAGINAS.estoque = {
  titulo: 'Estoque / Almoxarifado',
  render() {
    const e = S.estoque;
    const an = analiseEstoque();
    const s1 = segunda(hoje());
    $('#app').innerHTML = `
    <div class="secao"><h2>Planilha de estoque do dia</h2>
      <div class="linha"><label class="btn prim fixo">Importar planilha (.xlsx / .csv)<input type="file" accept=".xlsx,.csv" hidden onchange="A.importarEstoque(this.files[0])"></label>
      <span class="muted">${e ? `Última: <b>${esc(e.arquivo)}</b> em ${new Date(e.importadoEm).toLocaleString('pt-BR')} · ${itensEstoque().length} itens` : 'Nenhuma planilha importada ainda.'}</span></div>
      ${e ? `<div class="linha" style="margin-top:10px">
        <label class="campo"><span>Coluna do material</span><select onchange="A.mapEst('colNome',this.value)">${e.cabecalho.map((c, i) => `<option value="${i}" ${i === e.colNome ? 'selected' : ''}>${esc(c || 'Coluna ' + (i + 1))}</option>`).join('')}</select></label>
        <label class="campo"><span>Coluna da quantidade</span><select onchange="A.mapEst('colQtd',this.value)">${e.cabecalho.map((c, i) => `<option value="${i}" ${i === e.colQtd ? 'selected' : ''}>${esc(c || 'Coluna ' + (i + 1))}</option>`).join('')}</select></label>
        <label class="campo"><span>Coluna da unidade</span><select onchange="A.mapEst('colUnid',this.value)"><option value="-1">—</option>${e.cabecalho.map((c, i) => `<option value="${i}" ${i === e.colUnid ? 'selected' : ''}>${esc(c || 'Coluna ' + (i + 1))}</option>`).join('')}</select></label>
      </div>` : ''}
    </div>

    <div class="secao"><h2>Previsão de uso × estoque <span class="acoes"><button class="btn peq prim" onclick="A.analisarIA()">Analisar com IA</button></span></h2>
      <p class="muted">Uso previsto a partir das datas das peças de cada barco (aba Controle) e da planilha de material para 1 barco. Semana atual ${fmtCurto(s1)}–${fmtCurto(addDias(s1, 6))}, próxima ${fmtCurto(addDias(s1, 7))}–${fmtCurto(addDias(s1, 13))}.</p>
      <div class="rolagem"><table class="tab"><tr><th>Material</th><th>Un.</th><th class="num">Estoque</th><th class="num">Uso semana</th><th class="num">Uso próx. semana</th><th class="num">Saldo</th><th class="num">Comprar</th></tr>
      ${an.map(a => `<tr><td>${esc(a.m.nome)}${a.it ? `<br><span class="muted">${esc(a.it.nome)}</span>` : (e ? '<br><span class="muted">não achado na planilha</span>' : '')}</td><td>${esc(a.m.unid)}</td>
        <td class="num">${a.est == null ? '—' : fmtN(a.est)}</td><td class="num">${fmtN(a.u1)}</td><td class="num">${fmtN(a.u2)}</td>
        <td class="num ${a.saldo != null && a.saldo < 0 ? 'alerta' : ''}">${a.saldo == null ? '—' : fmtN(a.saldo)}</td><td class="num ${a.comprar ? 'alerta' : ''}">${a.comprar ? fmtN(a.comprar) : ''}</td></tr>`).join('')}
      </table></div>
    </div>

    ${e ? tabelaEstoque(e) : ''}`;
  }
};
// planilha completa, com filtro por aba/classificação e busca
function tabelaEstoque(e) {
  const f = window._estF = window._estF || { cls: '', grp: '', q: '', baixo: false };
  const ix = re => e.cabecalho.findIndex(c => re.test(c || ''));
  const cCls = ix(/classifica/i), cEnd = ix(/endere/i), cMin = ix(/m[ií]nimo/i), cIdeal = ix(/ideal/i), cNec = ix(/necessidade|reposi/i), cGrp = ix(/^grupo/i), cOri = ix(/^origem/i);
  const v = (l, i) => i >= 0 ? (l[i] ?? '') : '';
  const grupos = cGrp >= 0 ? [...new Set(e.linhas.map(l => String(v(l, cGrp))).filter(Boolean))].sort() : [];
  const classes = cCls >= 0 ? [...new Set(e.linhas.map(l => String(v(l, cCls))).filter(Boolean))] : [];
  const linhas = e.linhas.filter(l => String(l[e.colNome] ?? '').trim()).filter(l =>
    (!f.cls || String(v(l, cCls)) === f.cls) && (!f.grp || String(v(l, cGrp)) === f.grp) && (!f.q || norm(l[e.colNome]).includes(norm(f.q))) && (!f.baixo || (cMin >= 0 && num(l[e.colQtd]) < num(v(l, cMin)))));
  const nBaixo = cMin >= 0 ? e.linhas.filter(l => num(l[e.colQtd]) < num(v(l, cMin))).length : 0;
  return `<div class="secao"><h2>Planilha de estoque · ${esc(e.arquivo)} <span class="muted">${linhas.length} de ${e.linhas.length} itens${nBaixo ? ` · <span class="alerta">${nBaixo} abaixo do mínimo</span>` : ''}</span></h2>
    <div class="linha" style="margin-bottom:10px">
      ${grupos.length ? `<select class="fixo" style="width:auto" onchange="window._estF.grp=this.value;render()"><option value="">Todas as categorias</option>${grupos.map(c => `<option ${c === f.grp ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` : ''}
      <input type="text" placeholder="Buscar item" value="${esc(f.q)}" onchange="window._estF.q=this.value;render()">
      ${cMin >= 0 ? `<label class="fixo" style="white-space:nowrap"><input type="checkbox" ${f.baixo ? 'checked' : ''} onchange="window._estF.baixo=this.checked;render()"> Só abaixo do mínimo</label>` : ''}
    </div>
    <div class="rolagem"><table class="tab"><tr><th>Item</th>${cGrp >= 0 ? '<th>Categoria</th>' : ''}${cEnd >= 0 ? '<th>Endereço</th>' : ''}<th>Un.</th><th class="num">Atual</th>${cMin >= 0 ? '<th class="num">Mín.</th>' : ''}${cIdeal >= 0 ? '<th class="num">Ideal</th>' : ''}${cNec >= 0 ? '<th class="num">Repor</th>' : ''}</tr>
    ${linhas.map(l => { const baixo = cMin >= 0 && num(l[e.colQtd]) < num(v(l, cMin)); return `<tr><td>${esc(l[e.colNome])}</td>${cGrp >= 0 ? `<td class="muted">${esc(v(l, cGrp))}</td>` : ''}${cEnd >= 0 ? `<td class="muted">${esc(v(l, cEnd))}</td>` : ''}
      <td>${esc(e.colUnid >= 0 ? l[e.colUnid] ?? '' : '')}</td><td class="num ${baixo ? 'alerta' : ''}">${fmtN(num(l[e.colQtd]))}</td>${cMin >= 0 ? `<td class="num">${fmtN(num(v(l, cMin)))}</td>` : ''}${cIdeal >= 0 ? `<td class="num">${fmtN(num(v(l, cIdeal)))}</td>` : ''}${cNec >= 0 ? `<td class="num">${num(v(l, cNec)) ? fmtN(num(v(l, cNec))) : ''}</td>` : ''}</tr>`; }).join('')}
    </table></div></div>`;
}
function cellVal(v) {
  if (v && typeof v === 'object') {
    if (v instanceof Date) return iso(v);
    if ('result' in v) return v.result; if (v.richText) return v.richText.map(t => t.text).join(''); if ('text' in v) return v.text;
    return '';
  }
  return v ?? '';
}

// =========================================================
// 5 · ENGENHARIA
// =========================================================
let arquivosLam = null;
let lamNuvem = null; // caminhos dos PDFs guardados na nuvem (pasta laminacao/ do repositório de dados)
async function listarLam() {
  if (arquivosLam) return arquivosLam;
  try { const r = await fetch('api/laminacao', { cache: 'no-store' }); arquivosLam = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : []; } catch { arquivosLam = []; }
  lamNuvem = [];
  const c = nuvemCfg();
  if (c) try {
    const r = await fetch(`https://api.github.com/repos/${c.dono}/${c.repo}/git/trees/HEAD?recursive=1&t=${Date.now()}`, { headers: nuvemHdr(c), cache: 'no-store' });
    if (r.ok) lamNuvem = (await r.json()).tree.filter(x => x.type === 'blob' && /^laminacao\/.+\.pdf$/i.test(x.path)).map(x => x.path.slice(10));
  } catch { }
  // fora da empresa, a lista vem da nuvem
  // fora da empresa a lista vem da nuvem; na empresa entram também os PDFs enviados pelo site
  const doNuvem = p => ({ pasta: p.includes('/') ? p.split('/').slice(-2)[0] : '', nome: p.split('/').pop(), caminho: p, modificado: '', soNuvem: true });
  arquivosLam = [...arquivosLam, ...lamNuvem.filter(p => !arquivosLam.some(a => a.caminho === p)).map(doNuvem)];
  return arquivosLam;
}
const urlNuvemArq = (c, caminho) => `https://api.github.com/repos/${c.dono}/${c.repo}/contents/laminacao/${caminho.split('/').map(encodeURIComponent).join('/')}`;
async function abrirPdfLam(caminho) {
  if (servidorOk && arquivosLam && arquivosLam.some(a => a.caminho === caminho && !a.soNuvem))
    return window.open('lam/' + caminho.split('/').map(encodeURIComponent).join('/'), '_blank');
  const c = nuvemCfg();
  if (!c || !(lamNuvem || []).includes(caminho)) return toast('Esse PDF ainda não está na nuvem. No computador da empresa, use "Enviar PDFs para a nuvem" na Engenharia.');
  const w = window.open('', '_blank'); if (w) w.document.write('<p style="font-family:sans-serif">Abrindo plano de laminação…</p>');
  try {
    const r = await fetch(urlNuvemArq(c, caminho), { headers: nuvemHdr(c, true), cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub ' + r.status);
    const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'application/pdf' }));
    if (w) w.location.href = url; else window.open(url, '_blank');
  } catch (e) { if (w) w.close(); toast('Não abriu: ' + e.message); }
}
function base64Bytes(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
PAGINAS.engenharia = {
  titulo: 'Engenharia',
  async render() {
    const arqs = await listarLam();
    const info = a => arqs.find(x => x.caminho === a);
    // garante uma caixa para cada peça da embarcação
    let criou = false;
    PECAS.forEach(p => { if (!S.docs.some(dc => norm(dc.peca) === norm(p))) { S.docs.push({ id: uid(), peca: p, arquivo: '', autor: '', revisao: '', data: '' }); criou = true; } });
    if (criou && !leitura()) salvar();
    const ordem = p => { const i = PECAS.findIndex(x => norm(x) === norm(p)); return i < 0 ? 99 : i; };
    const docs = S.docs.slice().sort((a, b) => ordem(a.peca) - ordem(b.peca));
    const faltas = dc => {
      const f = info(dc.arquivo), l = [];
      if (!dc.arquivo) l.push('documento do plano de laminação'); else if (arqs.length && !f) l.push('arquivo não encontrado na pasta');
      if (!dc.autor) l.push('autor'); if (!dc.revisao) l.push('revisão'); if (!dc.data && !f) l.push('data da revisão');
      return l;
    };
    const pend = docs.filter(dc => faltas(dc).length);
    $('#app').innerHTML = `
    <div class="secao"><h2>Pendências de documentação <span class="muted">${pend.length} de ${docs.length} peças</span></h2>
      ${pend.length ? `<table class="tab"><tr><th>Peça</th><th>O que falta</th></tr>${pend.map(dc => `<tr style="cursor:pointer" onclick="A.editarDoc('${dc.id}')"><td><b>${esc(dc.peca)}</b></td><td class="alerta" style="font-weight:500">${faltas(dc).join(', ')}</td></tr>`).join('')}</table>` : '<p class="ok">Todos os planos estão completos.</p>'}
    </div>
    <div class="secao"><h2>Planos de laminação por peça <span class="acoes"><button class="btn peq prim" onclick="A.enviarPlano('')">Enviar plano (PDF)</button><button class="btn peq" onclick="A.editarDoc('')">+ Caixa</button></span></h2>
      <div class="docs">${docs.map(dc => {
        const f = info(dc.arquivo), fl = faltas(dc);
        return `<div class="doc" onclick="A.abrirDoc('${dc.id}')" style="${fl.length ? 'border-left:3px solid var(--vermelho)' : 'border-left:3px solid var(--verde)'}">
          <b>${esc(dc.peca)}</b>
          <div class="leg">Autor: ${esc(dc.autor || '—')}<br>Revisão: ${esc(dc.revisao || '—')}<br>Data da revisão: ${dc.data ? fmt(dc.data) : (f ? fmt(f.modificado) + ' (arquivo)' : '—')}</div>
          ${dc.arquivo ? `<span class="muted" style="font-size:12px">${esc(dc.arquivo.split('/').pop())}</span>` : ''}
          ${!f && dc.arquivo && !dc.link ? '<span class="semarq">PDF só no computador da empresa (envie para a nuvem)</span>' : ''}
          ${fl.length ? `<span class="semarq" style="color:var(--vermelho)">Falta: ${fl.join(', ')}</span>` : '<span class="ok" style="font-size:12px">Completo</span>'}
          <span class="linha" style="gap:6px"><button class="btn peq fixo" onclick="event.stopPropagation();A.editarDoc('${dc.id}')">Editar legenda</button><button class="btn peq fixo" onclick="event.stopPropagation();A.enviarPlano('${dc.id}')">Enviar PDF</button>${dc.arquivo && nuvemCfg() && (lamNuvem || []).includes(dc.arquivo) ? `<button class="btn peq verm fixo" onclick="event.stopPropagation();A.removerPlano(decodeURIComponent('${encodeURIComponent(dc.arquivo)}'))">Remover PDF</button>` : ''}</span>
        </div>`; }).join('')}</div>
    </div>

    <div class="secao"><h2>Todos os PDFs de laminação <span class="muted">${arqs.length}</span>
      ${servidorOk && nuvemCfg() && arqs.some(a => !lamNuvem.includes(a.caminho)) ? `<span class="acoes"><button class="btn peq prim" onclick="A.enviarLam()">Enviar PDFs para a nuvem (${arqs.filter(a => !lamNuvem.includes(a.caminho)).length})</button></span>` : ''}</h2>
      ${arqs.length ? `<table class="tab"><tr><th>Pasta</th><th>Arquivo</th><th>Data</th><th>Nuvem</th><th></th></tr>${arqs.map(a => `<tr style="cursor:pointer" onclick="abrirPdfLam(decodeURIComponent('${encodeURIComponent(a.caminho)}'))">
        <td>${esc(a.pasta)}</td><td><b>${esc(a.nome)}</b></td><td>${a.modificado ? fmt(a.modificado) : ''}</td><td>${lamNuvem.includes(a.caminho) ? '<span class="ok">✓</span>' : nuvemCfg() ? '<span class="muted">não enviado</span>' : '<span class="muted">—</span>'}</td>
        <td>${nuvemCfg() && lamNuvem.includes(a.caminho) ? `<button class="x" title="Remover este PDF da nuvem" onclick="event.stopPropagation();A.removerPlano(decodeURIComponent('${encodeURIComponent(a.caminho)}'))">×</button>` : ''}</td></tr>`).join('')}</table>`
        : `<p class="muted">${nuvemCfg() ? 'Nenhum PDF na nuvem ainda. No computador da empresa, abra esta página e toque em "Enviar PDFs para a nuvem".' : 'Abra pelo INICIAR APP.bat no computador da empresa, ou configure a nuvem na tela inicial.'}</p>`}
      ${servidorOk && !nuvemCfg() ? '<p class="muted">Para abrir estes PDFs no site e no celular, configure a nuvem na tela inicial (Usar em vários computadores) e envie os PDFs.</p>' : ''}
    </div>

    <div class="secao"><h2>Chamados <span class="acoes"><button class="btn peq prim" onclick="A.novoChamado()">+ Abrir chamado</button></span></h2>
      ${S.chamados.length ? `<table class="tab"><tr><th>Data</th><th>Tipo</th><th>Plano</th><th>Descrição</th><th>Autor</th><th>Status</th></tr>
      ${S.chamados.slice().reverse().map(c => `<tr><td>${fmt(c.data)}</td><td>${esc(c.tipo)}</td><td>${esc(c.peca)}</td><td>${esc(c.texto)}</td><td>${esc(c.autor)}</td>
        <td><select onchange="A.statusChamado('${c.id}',this.value)">${['Aberto', 'Em análise', 'Resolvido'].map(s => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</table>`
        : '<p class="muted">Nenhum chamado. Use para indicar possível erro no plano de laminação, sugestão ou correção.</p>'}
    </div>`;
  }
};

// =========================================================
// 6 · CONTROLE
// =========================================================
function progressoBarco(b) {
  const ms = S.tarefas.filter(t => t.barcoId === b.id && t.tipo === 'macro');
  if (!ms.length) return null;
  return Math.round(100 * ms.filter(t => t.status === 'Concluída').length / ms.length);
}
function colabsDoBarco(b) {
  const ids = new Set(b.colaboradores || []);
  Object.values(S.horarios).forEach(hd => Object.entries(hd).forEach(([cid, h]) => { const t = tarefa(h.tarefaId); if (t && t.barcoId === b.id) ids.add(cid); }));
  return [...ids].map(colab).filter(Boolean);
}
// ---------- mapeamento de macro-processos (código · molde · processo · efetivo · horas) ----------
const MACROS_PADRAO = [
  ['C01', 'Casco', 'Pintura', 2], ['C02', 'Casco', 'Skin-coat', 3], ['C03', 'Casco', 'Preparação da infusão', 3], ['C04', 'Casco', 'Infusão', 2], ['C05', 'Casco', 'Retirada material infusão', 2],
  ['V01', 'Convés', 'Pintura', 2], ['V02', 'Convés', 'Skin Coat', 3], ['V03', 'Convés', 'Laminação média', 3], ['V04', 'Convés', 'Laminação PET/reforços', 3], ['V05', 'Convés', 'Laminação final', 3], ['V06', 'Convés', 'Desmolde', 2],
  ['S01', 'Sede', 'Pintura', 2], ['S02', 'Sede', 'Skin Coat', 3], ['S03', 'Sede', 'Laminação média', 3], ['S04', 'Sede', 'Laminação final', 3], ['S05', 'Sede', 'Desmolde', 2],
  ['L01', 'Contra-casco', 'Pintura', 2], ['L02', 'Contra-casco', 'Skin Coat', 3], ['L03', 'Contra-casco', 'Laminação média', 3], ['L04', 'Contra-casco', 'Laminação final', 3],
  ['P01', 'Painel', 'Pintura', 1], ['P02', 'Painel', 'Skin Coat', 2], ['P03', 'Painel', 'Laminação final', 2], ['P04', 'Painel', 'Desmolde', 2],
  ['B01', 'Banco', 'Pintura', 1], ['B02', 'Banco', 'Skin Coat', 2], ['B03', 'Banco', 'Laminação final', 2], ['B04', 'Banco', 'Desmolde', 2],
  // demais moldes da embarcação (mesmo padrão: peças grandes como a Sede, peças pequenas como o Painel)
  ['PF01', 'Plataformas', 'Pintura', 2], ['PF02', 'Plataformas', 'Skin Coat', 3], ['PF03', 'Plataformas', 'Laminação média', 3], ['PF04', 'Plataformas', 'Laminação final', 3], ['PF05', 'Plataformas', 'Desmolde', 2],
  ['TA01', 'Tampas', 'Pintura', 1], ['TA02', 'Tampas', 'Skin Coat', 2], ['TA03', 'Tampas', 'Laminação final', 2], ['TA04', 'Tampas', 'Desmolde', 2],
  ['EN01', 'Encostos', 'Pintura', 1], ['EN02', 'Encostos', 'Skin Coat', 2], ['EN03', 'Encostos', 'Laminação final', 2], ['EN04', 'Encostos', 'Desmolde', 2],
  ['AS01', 'Assentos', 'Pintura', 1], ['AS02', 'Assentos', 'Skin Coat', 2], ['AS03', 'Assentos', 'Laminação final', 2], ['AS04', 'Assentos', 'Desmolde', 2],
  ['ME01', 'Mesas', 'Pintura', 1], ['ME02', 'Mesas', 'Skin Coat', 2], ['ME03', 'Mesas', 'Laminação final', 2], ['ME04', 'Mesas', 'Desmolde', 2],
  ['DC01', 'Detalhe costado', 'Pintura', 1], ['DC02', 'Detalhe costado', 'Skin Coat', 2], ['DC03', 'Detalhe costado', 'Laminação final', 2], ['DC04', 'Detalhe costado', 'Desmolde', 2],
  ['TB01', 'Tampa banco Rivali', 'Pintura', 1], ['TB02', 'Tampa banco Rivali', 'Skin Coat', 2], ['TB03', 'Tampa banco Rivali', 'Laminação final', 2], ['TB04', 'Tampa banco Rivali', 'Desmolde', 2],
  ['IB01', 'Interno do banheiro', 'Pintura', 1], ['IB02', 'Interno do banheiro', 'Skin Coat', 2], ['IB03', 'Interno do banheiro', 'Laminação final', 2], ['IB04', 'Interno do banheiro', 'Desmolde', 2],
];
const novoMacro = ([codigo, molde, processo, efetivo]) => ({ id: uid(), codigo, molde, processo, efetivo });
function macros() {
  if (!S.macros) { S.macros = { data: hoje(), autor: S.config.assinatura || S.responsaveis[0] || '', versao: 2, itens: MACROS_PADRAO.map(novoMacro) }; if (!leitura()) salvar(); }
  if ((S.macros.versao || 1) < 2) { // completa com os moldes que faltavam, sem mexer no que já foi editado
    const tem = new Set(S.macros.itens.map(m => norm(m.codigo)));
    MACROS_PADRAO.filter(p => !tem.has(norm(p[0]))).forEach(p => S.macros.itens.push(novoMacro(p)));
    S.macros.versao = 2; salvar();
  }
  return S.macros.itens;
}
const macroPorId = id => macros().find(m => m.id === id);
// horas realizadas: soma do quadro de horário de quem foi lançado no macro-processo (opcional: só de um barco)
function horasMacro(barcoId) {
  const r = {};
  Object.entries(S.horarios).forEach(([d, hd]) => Object.entries(hd).forEach(([cid, h]) => {
    if (!h.macroId || h.falta || (barcoId && h.macroBarco !== barcoId)) return;
    const min = minutosTrab(h); if (!min) return;
    const x = r[h.macroId] = r[h.macroId] || { min: 0, dias: new Set(), pessoas: new Set(), barcos: new Set(), ini: d, fim: d };
    x.min += min; x.dias.add(d); x.pessoas.add(cid); if (h.macroBarco) x.barcos.add(h.macroBarco);
    if (d < x.ini) x.ini = d; if (d > x.fim) x.fim = d;
  }));
  return r;
}
// horas digitadas: "12", "12,5", "12h30", "12:30"
function lerHoras(v) {
  v = String(v || '').trim().toLowerCase(); if (!v) return null;
  const m = v.match(/^(\d+)\s*[h:]\s*(\d{1,2})?\s*(min)?$/); if (m) return +m[1] * 60 + (+m[2] || 0);
  const n = parseFloat(v.replace(',', '.')); return isNaN(n) ? null : Math.round(n * 60);
}
const STATUS_MACRO = ['Não iniciado', 'Em andamento', 'Concluído'];
// mapeamento geral (balanceamento da linha): valores digitados, independente do quadro de horário
function tabelaMapeamento() {
  const itens = macros();
  const todos = [...new Set(itens.map(m => m.molde))];
  const fm = window._macroMolde || '';
  const moldes = fm ? todos.filter(x => x === fm) : todos;
  const hh = m => (m.horas || 0) * (+m.efetivo || 0); // homem-hora
  const soma = (l, fn) => l.reduce((s, m) => s + (fn(m) || 0), 0);
  const h = min => min ? fmtHoras(Math.round(min)) : '';
  const inp = (m, k, val, w, alinhar = 'left') => `<input type="text" style="width:${w}px;text-align:${alinhar}" value="${esc(val)}" onchange="A.macroCampo('${m.id}','${k}',this.value)">`;
  const vis = itens.filter(m => moldes.includes(m.molde));
  return `<div class="linha" style="margin-bottom:8px"><select class="fixo" style="width:auto" onchange="window._macroMolde=this.value;render()"><option value="">Todos os moldes (${todos.length})</option>${todos.map(x => `<option ${x === fm ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <span class="muted">Arraste pelo ⠿ para mudar a ordem: o código é renumerado na nova ordem. Horas aceitam 12 · 12,5 · 12h30.</span></div>
    <div class="rolagem"><table class="tab mapa"><tr><th></th><th>Código</th><th>Molde</th><th>Processo</th><th class="num">Efetivo</th><th class="num">Horas</th><th class="num">Homem-hora</th><th></th></tr>
    ${moldes.map(mo => { const ms = itens.filter(m => m.molde === mo); return ms.map(m => `<tr data-mid="${m.id}">
        <td class="arrasta" title="Arraste para mudar a ordem" onpointerdown="arrastarMacro(event,'${m.id}')">⠿</td><td>${inp(m, 'codigo', m.codigo, 62)}</td><td>${inp(m, 'molde', m.molde, 110)}</td><td>${inp(m, 'processo', m.processo, 190)}</td>
        <td class="num">${inp(m, 'efetivo', m.efetivo ?? '', 54, 'right')}</td>
        <td class="num">${inp(m, 'horas', m.horas ? fmtHoras(m.horas) : '', 72, 'right')}</td>
        <td class="num">${h(hh(m))}</td>
        <td><button class="x" onclick="A.macroDel('${m.id}')">×</button></td></tr>`).join('')
      + `<tr><td></td><td></td><td colspan="3" class="muted">Subtotal ${esc(mo)}</td><td class="num"><b>${h(soma(ms, m => m.horas))}</b></td><td class="num"><b>${h(soma(ms, hh))}</b></td><td></td></tr>`; }).join('')}
    <tr><th colspan="5">Total${fm ? ' · ' + esc(fm) : ' da embarcação'}</th><th class="num">${h(soma(vis, m => m.horas)) || '0h'}</th><th class="num">${h(soma(vis, hh)) || '0h'}</th><th></th></tr></table></div>`;
}
// arrastar (mouse ou dedo) uma linha do mapeamento para outra posição
function arrastarMacro(ev, id, acao = 'macroMover') {
  ev.preventDefault();
  const linha = ev.target.closest('tr'); linha.classList.add('arrastando');
  let alvo = null, depois = false, rolar = 0;
  const limpar = () => document.querySelectorAll('tr.alvo-antes,tr.alvo-depois').forEach(r => r.classList.remove('alvo-antes', 'alvo-depois'));
  const mover = e => {
    rolar = e.clientY < 70 ? -12 : e.clientY > innerHeight - 70 ? 12 : 0;
    // linha mais próxima do dedo/mouse (vale também em cima do título ou do subtotal)
    let tr = null, dmin = Infinity; linha.closest('table').querySelectorAll('tr[data-mid]').forEach(x => { const b = x.getBoundingClientRect(); const dd = Math.abs(e.clientY - (b.top + b.height / 2)); if (dd < dmin) { dmin = dd; tr = x; } }); limpar();
    if (!tr || tr === linha) { alvo = null; return; }
    const r = tr.getBoundingClientRect(); depois = e.clientY > r.top + r.height / 2; alvo = tr.dataset.mid;
    tr.classList.add(depois ? 'alvo-depois' : 'alvo-antes');
  };
  const timer = setInterval(() => rolar && scrollBy(0, rolar), 30);
  const soltar = () => { clearInterval(timer); removeEventListener('pointermove', mover); removeEventListener('pointerup', soltar); removeEventListener('pointercancel', soltar);
    limpar(); linha.classList.remove('arrastando'); if (alvo) A[acao](id, alvo, depois); };
  addEventListener('pointermove', mover); addEventListener('pointerup', soltar); addEventListener('pointercancel', soltar);
}
// código segue a ordem dentro de cada molde: prefixo do molde (C, V, PF…) + 01, 02…
function renumerarMacros(moldes) {
  const its = macros();
  moldes.forEach(mo => {
    const ms = its.filter(m => m.molde === mo); if (!ms.length) return;
    const pref = {}; ms.forEach(m => { const p = (String(m.codigo || '').match(/^[A-Za-zÀ-ú]+/) || [''])[0].toUpperCase(); if (p) pref[p] = (pref[p] || 0) + 1; });
    const p = Object.keys(pref).sort((a, b) => pref[b] - pref[a])[0] || norm(mo).replace(/[^A-Z]/gi, '').slice(0, 1).toUpperCase() || 'M';
    ms.forEach((m, i) => { m.codigo = p + String(i + 1).padStart(2, '0'); });
  });
}
// ---------- mapeamento por posto de trabalho (layout da fábrica) + GBO ----------
// Os postos são fixos (layout da fábrica); as atividades de cada posto podem ser alteradas.
// Fluxo da ENTRADA (direita) para a SAÍDA (esquerda): moldes em paralelo, depois rebarba, acabamento, montagem e expedição.
const POSTOS = [
  { id: 'componentes', nome: 'Moldes componentes', curto: 'Componentes', molde: true, caixa: [1215, 19, 146, 112] },
  { id: 'casco', nome: 'Molde casco', curto: 'Casco', molde: true, caixa: [1072, 81, 112, 45] },
  { id: 'contracasco', nome: 'Molde contra-casco', curto: 'Contra-casco', molde: true, caixa: [946, 81, 112, 45] },
  { id: 'conves', nome: 'Molde convés', curto: 'Convés', molde: true, caixa: [1072, 26, 112, 48] },
  { id: 'sede', nome: 'Molde sede', curto: 'Sede', molde: true, caixa: [946, 26, 112, 46] },
  { id: 'rebarba', nome: 'Rebarba / junção', curto: 'Rebarba/junção', caixa: [744, 19, 144, 112] },
  { id: 'acabamento', nome: 'Acabamento', curto: 'Acabamento', caixa: [511, 19, 145, 112] },
  { id: 'montagem', nome: 'Montagem + mecânica', curto: 'Montagem', caixa: [286, 19, 145, 112] },
  { id: 'expedicao', nome: 'Expedição + testes', curto: 'Expedição', caixa: [60, 19, 145, 112] },
  { id: 'flutuante', nome: 'Processo do flutuante', curto: 'Flutuante', reservada: true, caixa: [161, 191, 1059, 109] },
];
// atividades iniciais em ordem cronológica (moldes: do mapeamento de macro-processos; componentes = um único bloco)
const ATIVIDADES_PADRAO = {
  componentes: [['Pintura', 2], ['Skin Coat', 3], ['Laminação média', 3], ['Laminação final', 3], ['Desmolde', 2]],
  casco: [['Pintura', 2], ['Skin-coat', 3], ['Preparação da infusão', 3], ['Infusão', 2], ['Retirada material infusão', 2]],
  contracasco: [['Pintura', 2], ['Skin Coat', 3], ['Laminação média', 3], ['Laminação final', 3]],
  conves: [['Pintura', 2], ['Skin Coat', 3], ['Laminação média', 3], ['Laminação PET/reforços', 3], ['Laminação final', 3], ['Desmolde', 2]],
  sede: [['Pintura', 2], ['Skin Coat', 3], ['Laminação média', 3], ['Laminação final', 3], ['Desmolde', 2]],
  rebarba: [['Rebarba das peças'], ['Junção casco + contra-casco'], ['Junção convés + sede'], ['Laminação das junções']],
  acabamento: [['Lixamento'], ['Correção com massa / gel'], ['Polimento'], ['Limpeza']],
  montagem: [['Instalação elétrica'], ['Instalação hidráulica'], ['Montagem de ferragens e acessórios'], ['Motorização / mecânica'], ['Estofados']],
  expedicao: [['Testes de estanqueidade'], ['Testes elétricos e de motor'], ['Inspeção final'], ['Limpeza e expedição']],
  flutuante: [],
};
// não grava ao criar: só quando algo for alterado (evita carimbar uma cópia vazia como mais nova)
function postos() {
  if (!S.postos) S.postos = { versao: 1, takt: 7, lead: 22, horasDia: 480, atividades: Object.fromEntries(POSTOS.map(p => [p.id, (ATIVIDADES_PADRAO[p.id] || []).map(([nome, efetivo]) => ({ id: uid(), nome, efetivo: efetivo ?? '', horas: null }))])) };
  if (S.postos.horasDia === 528 || S.postos.horasDia === 504) S.postos.horasDia = 480; // GBO: dia de 8h
  POSTOS.forEach(p => { S.postos.atividades[p.id] = S.postos.atividades[p.id] || []; });
  return S.postos;
}
const ativDe = pid => postos().atividades[pid];
const ativPorId = id => { for (const p of POSTOS) { const a = ativDe(p.id).find(x => x.id === id); if (a) return [p.id, a]; } return []; };
const minPosto = pid => ativDe(pid).reduce((s, a) => s + (a.horas || 0), 0);
const diasDe = min => min / (postos().horasDia || 480);
const numD = (n, c = 1) => n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
// lead time estimado: moldes trabalham em paralelo (vale o mais demorado) + postos em sequência
function leadEstimado() {
  const moldes = POSTOS.filter(p => p.molde).map(p => minPosto(p.id));
  const seq = POSTOS.filter(p => !p.molde && !p.reservada).reduce((s, p) => s + minPosto(p.id), 0);
  return diasDe(Math.max(0, ...moldes) + seq);
}
const CORES_GBO = ['#3a5a99', '#6b8fd1', '#1f3a5f', '#8fb0e6', '#2c6e8f', '#5aa0c0', '#45628f', '#9ab8d8'];
function svgLayout() {
  const cfg = postos();
  const caixa = p => { const [x, y, w, h] = p.caixa; const min = minPosto(p.id), d = diasDe(min);
    const cor = !min ? '#fff' : d > cfg.takt ? '#fde2df' : '#e3f1e7';
    const nome = p.reservada ? 'ÁREA RESERVADA PARA O PROCESSO DO FLUTUANTE' : p.nome.toUpperCase();
    const pequeno = h < 60;
    return `<g class="posto-area" onclick="irPosto('${p.id}')"><title>${esc(p.nome)}: ver atividades</title>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${cor}" stroke="#222" stroke-width="1.2"/>
      <text x="${x + w / 2}" y="${y + h / 2 - (pequeno ? 3 : 6)}" text-anchor="middle" font-size="${pequeno ? 11 : 13}" font-weight="600">${esc(nome)}</text>
      <text x="${x + w / 2}" y="${y + h / 2 + (pequeno ? 12 : 14)}" text-anchor="middle" font-size="${pequeno ? 11 : 12}" fill="#555">${min ? numD(d) + ' dias · ' + fmtHoras(min) : ativDe(p.id).length + ' atividades'}</text></g>`; };
  return `<svg class="layout-fabrica" viewBox="-6 -6 1392 352" xmlns="http://www.w3.org/2000/svg" font-family="Barlow, Segoe UI, sans-serif">
    <rect x="0" y="0" width="1380" height="318" fill="#fafbfc" stroke="#222" stroke-width="2"/>
    <rect x="61" y="143" width="1252" height="168" fill="none" stroke="#999" stroke-dasharray="4 3"/>
    ${POSTOS.map(caixa).join('')}
    <defs><marker id="seta" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#3a5a99"/></marker></defs>
    <line x1="1290" y1="160" x2="90" y2="160" stroke="#3a5a99" stroke-width="2" stroke-dasharray="8 5" marker-end="url(#seta)"/>
    <text x="1310" y="334" text-anchor="middle" font-size="12" font-weight="600">ENTRADA</text>
    <text x="111" y="334" text-anchor="middle" font-size="12" font-weight="600">SAÍDA</text>
  </svg>`;
}
function svgGBO() {
  const cfg = postos();
  const ps = POSTOS.filter(p => !p.reservada || ativDe(p.id).length);
  const dias = ps.map(p => diasDe(minPosto(p.id)));
  const topo = Math.max(cfg.takt * 1.4, ...dias.map(d => d * 1.1), 1);
  const W = 1000, H = 380, ml = 46, mb = 70, mt = 24, larg = (W - ml - 10) / ps.length, alt = H - mb - mt;
  const y = d => mt + alt - d / topo * alt;
  const passo = topo > 20 ? 5 : topo > 10 ? 2 : 1;
  const grade = []; for (let d = 0; d <= topo; d += passo) grade.push(`<line x1="${ml}" x2="${W - 10}" y1="${y(d)}" y2="${y(d)}" stroke="#e5e7eb"/><text x="${ml - 6}" y="${y(d) + 4}" text-anchor="end" font-size="11" fill="#6b7280">${d}</text>`);
  const barras = ps.map((p, i) => { const x = ml + i * larg + larg * 0.18, w = larg * 0.64; let acum = 0;
    const segs = ativDe(p.id).filter(a => a.horas).map((a, k) => { const d = diasDe(a.horas), y1 = y(acum + d), h = y(acum) - y1; acum += d;
      return `<rect x="${x}" y="${y1}" width="${w}" height="${Math.max(h, 0.5)}" fill="${CORES_GBO[k % CORES_GBO.length]}" stroke="#fff" stroke-width="0.8"><title>${esc(p.nome)} · ${esc(a.nome)}: ${fmtHoras(a.horas)} (${numD(d, 2)} dias)</title></rect>${h > 13 && w > 40 ? `<text x="${x + w / 2}" y="${y1 + h / 2 + 4}" text-anchor="middle" font-size="10" fill="#fff" pointer-events="none">${esc(a.nome.length > w / 6 ? a.nome.slice(0, Math.floor(w / 6) - 1) + '…' : a.nome)}</text>` : ''}`; }).join('');
    const d = dias[i], acima = d > cfg.takt;
    const rot = p.curto.split('/');
    return `<g class="posto-area" onclick="irPosto('${p.id}')">${segs}
      ${d ? `<text x="${x + w / 2}" y="${y(d) - 6}" text-anchor="middle" font-size="12" font-weight="700" fill="${acima ? '#b3261e' : '#1e7a3c'}">${numD(d)} d</text>` : `<text x="${x + w / 2}" y="${y(0) - 8}" text-anchor="middle" font-size="10" fill="#9ca3af">sem tempo</text>`}
      ${rot.map((r, k) => `<text x="${x + w / 2}" y="${H - mb + 18 + k * 13}" text-anchor="middle" font-size="12">${esc(r)}${k < rot.length - 1 ? '/' : ''}</text>`).join('')}
      ${d ? `<text x="${x + w / 2}" y="${H - mb + 18 + rot.length * 13 + 2}" text-anchor="middle" font-size="10" fill="#6b7280">${Math.round(d / cfg.takt * 100)}% do takt</text>` : ''}</g>`; }).join('');
  return `<svg class="gbo" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Barlow, Segoe UI, sans-serif">
    ${grade.join('')}<text x="12" y="${mt + alt / 2}" font-size="11" fill="#6b7280" transform="rotate(-90 12 ${mt + alt / 2})" text-anchor="middle">dias</text>
    <line x1="${ml}" x2="${W - 10}" y1="${y(0)}" y2="${y(0)}" stroke="#111"/>
    ${barras}
    <line x1="${ml}" x2="${W - 10}" y1="${y(cfg.takt)}" y2="${y(cfg.takt)}" stroke="#b3261e" stroke-width="2" stroke-dasharray="7 4"/>
    <text x="${W - 12}" y="${y(cfg.takt) - 6}" text-anchor="end" font-size="12" font-weight="700" fill="#b3261e">Takt time ${numD(cfg.takt, 0)} dias</text>
  </svg>`;
}
function tabelaPosto(p) {
  const its = ativDe(p.id);
  const hh = a => (a.horas || 0) * (+a.efetivo || 0);
  const soma = fn => its.reduce((s, a) => s + (fn(a) || 0), 0);
  const inp = (a, k, val, w, al = 'left', ph = '') => `<input type="text" style="width:${w}px;text-align:${al}" value="${esc(val)}" placeholder="${ph}" onchange="A.ativCampo('${a.id}','${k}',this.value)">`;
  const min = minPosto(p.id), d = diasDe(min), takt = postos().takt;
  return `<div class="secao posto" id="posto-${p.id}"><h2><span>${esc(p.nome)}${p.reservada ? ' <span class="muted" style="font-weight:400">(área reservada)</span>' : ''}</span>
      <span class="acoes"><button class="btn peq" onclick="irPosto('topo')">↑ Layout / GBO</button><button class="btn peq prim" onclick="A.ativNova('${p.id}')">+ Atividade</button></span></h2>
    ${its.length ? `<div class="rolagem"><table class="tab mapa"><tr><th></th><th>#</th><th>Atividade</th><th class="num">Efetivo</th><th class="num">Horas</th><th class="num">Dias</th><th class="num">Homem-hora</th><th></th></tr>
    ${its.map((a, i) => `<tr data-mid="${a.id}"><td class="arrasta" title="Arraste para mudar a ordem" onpointerdown="arrastarMacro(event,'${a.id}','ativMover')">⠿</td><td class="muted">${i + 1}</td>
      <td>${inp(a, 'nome', a.nome, 230)}</td><td class="num">${inp(a, 'efetivo', a.efetivo ?? '', 54, 'right')}</td>
      <td class="num">${inp(a, 'horas', a.horas ? fmtHoras(a.horas) : '', 72, 'right', 'a definir')}</td>
      <td class="num">${a.horas ? numD(diasDe(a.horas), 2) : ''}</td><td class="num">${hh(a) ? fmtHoras(Math.round(hh(a))) : ''}</td>
      <td><button class="x" onclick="A.ativDel('${a.id}')">×</button></td></tr>`).join('')}
    <tr><th colspan="4">Total do posto</th><th class="num">${min ? fmtHoras(min) : '—'}</th><th class="num" style="color:${!min ? 'inherit' : d > takt ? 'var(--vermelho)' : 'var(--verde)'}">${min ? numD(d, 2) : '—'}</th><th class="num">${soma(hh) ? fmtHoras(Math.round(soma(hh))) : '—'}</th><th></th></tr></table></div>
    ${min ? `<p class="muted" style="margin:6px 0 0">${d > takt ? `<span class="alerta">Acima do takt time em ${numD(d - takt)} dias</span>` : `Folga de ${numD(takt - d)} dias em relação ao takt time`} (${Math.round(d / takt * 100)}% do takt).</p>` : ''}`
    : '<p class="muted">Nenhuma atividade cadastrada neste posto. Clique em “+ Atividade”.</p>'}
  </div>`;
}
function irPosto(id) { const el = document.getElementById(id === 'topo' ? 'mapa-postos' : 'posto-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
function htmlPostos() {
  const cfg = postos(), lead = leadEstimado();
  const semTempo = POSTOS.filter(p => !p.reservada && !minPosto(p.id)).length;
  const num = (k, v, w = 60) => `<input type="text" style="width:${w}px;text-align:right" value="${esc(v)}" onchange="A.postoCfg('${k}',this.value)">`;
  return `<div class="secao" id="mapa-postos"><h2>Mapeamento por posto de trabalho</h2>
      <p class="muted" style="margin-top:0">Clique em uma área do layout para ir até as atividades dela. Os postos são fixos; as atividades, o efetivo e as horas de cada posto podem ser alterados. Horas aceitam 12 · 12,5 · 12h30.</p>
      <div class="rolagem">${svgLayout()}</div>
      <div class="linha legenda-layout"><span class="fixo"><i style="background:#e3f1e7"></i>dentro do takt</span><span class="fixo"><i style="background:#fde2df"></i>acima do takt</span><span class="fixo"><i style="background:#fff"></i>sem tempo lançado</span></div>
    </div>
    <div class="secao" id="gbo"><h2>GBO · Gráfico de Balanceamento Operacional</h2>
      <div class="linha" style="margin-bottom:6px">
        <label class="campo fixo"><span>Takt time (dias)</span>${num('takt', numD(cfg.takt, 0))}</label>
        <label class="campo fixo"><span>Lead time meta (dias)</span>${num('lead', numD(cfg.lead, 0))}</label>
        <label class="campo fixo"><span>Horas por dia</span>${num('horasDia', fmtHoras(cfg.horasDia), 70)}</label>
        <div class="kpi fixo"><span>Lead time estimado</span><b style="color:${!lead ? 'inherit' : lead > cfg.lead ? 'var(--vermelho)' : 'var(--verde)'}">${lead ? numD(lead) + ' dias' : '—'}</b></div>
      </div>
      <div class="rolagem">${svgGBO()}</div>
      <p class="muted" style="margin:6px 0 0">Cada barra é um posto, com as atividades empilhadas na ordem em que acontecem. A linha vermelha é o takt time (${numD(cfg.takt, 0)} dias). Lead time estimado = molde mais demorado (os moldes trabalham em paralelo) + rebarba/junção + acabamento + montagem + expedição, meta de ${numD(cfg.lead, 0)} dias.${semTempo ? ` Ainda falta lançar o tempo de ${semTempo} posto${semTempo > 1 ? 's' : ''}.` : ''} O gráfico se atualiza sozinho quando as horas mudam.</p>
    </div>
    ${POSTOS.map(tabelaPosto).join('')}`;
}
function tabelaMacros(barcoId) {
  const hm = horasMacro(barcoId);
  const itens = macros();
  const b = barcoId ? barco(barcoId) : null;
  const dados = m => (b ? ((b.macros = b.macros || {})[m.id] = b.macros[m.id] || {}) : {});
  const todos = [...new Set(itens.map(m => m.molde))];
  const fm = window._macroMolde || '';
  const molde = fm ? todos.filter(x => x === fm) : todos;
  // realizado: no barco vale o valor digitado; se vazio, o somado do quadro de horário
  const real = m => { const x = hm[m.id]; if (b) { const d = dados(m); return d.horas != null && d.horas !== '' ? d.horas : (x ? x.min : 0); } return x ? Math.round(x.min / Math.max(x.barcos.size, 1)) : 0; };
  const prev = m => b && dados(m).prev != null && dados(m).prev !== '' ? dados(m).prev : (m.prev ?? null);
  const efet = m => b && dados(m).efetivo != null && dados(m).efetivo !== '' ? dados(m).efetivo : m.efetivo;
  const soma = (lista, fn) => lista.reduce((s, m) => s + (fn(m) || 0), 0);
  const inp = (val, acao, w = 70, extra = '') => `<input type="text" style="width:${w}px;text-align:right" value="${esc(val)}" ${extra} onchange="${acao}">`;
  const h = min => min == null || min === '' ? '' : fmtHoras(min);
  const cols = b ? 10 : 9;
  return `<div class="linha" style="margin-bottom:8px"><select class="fixo" style="width:auto" onchange="window._macroMolde=this.value;render()"><option value="">Todos os moldes (${todos.length})</option>${todos.map(x => `<option ${x === fm ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <span class="muted">Todos os campos são editáveis. Horas aceitam 12 · 12,5 · 12h30.</span></div>
    <div class="rolagem"><table class="tab"><tr><th>Código</th><th>Molde</th><th>Processo</th><th class="num">Efetivo</th><th class="num">Horas previstas</th><th class="num">Horas realizadas${b ? '' : ' (média/barco)'}</th>${b ? '<th>Status</th>' : ''}<th class="num">Dias</th><th>Quem trabalhou</th><th></th></tr>
    ${molde.map(mo => { const ms = itens.filter(m => m.molde === mo); return ms.map(m => { const x = hm[m.id]; const d = dados(m);
      return `<tr>
        <td>${b ? `<b>${esc(m.codigo)}</b>` : `<input type="text" style="width:62px" value="${esc(m.codigo)}" onchange="A.macroCampo('${m.id}','codigo',this.value)">`}</td>
        <td>${b ? esc(m.molde) : `<input type="text" style="min-width:100px" value="${esc(m.molde)}" onchange="A.macroCampo('${m.id}','molde',this.value)">`}</td>
        <td>${b ? esc(m.processo) : `<input type="text" style="min-width:170px" value="${esc(m.processo)}" onchange="A.macroCampo('${m.id}','processo',this.value)">`}</td>
        <td class="num">${b ? inp(d.efetivo ?? '', `A.macroBarco('${barcoId}','${m.id}','efetivo',this.value)`, 54, `placeholder="${esc(m.efetivo ?? '')}"`) : inp(m.efetivo ?? '', `A.macroCampo('${m.id}','efetivo',this.value)`, 54)}</td>
        <td class="num">${b ? inp(d.prev != null && d.prev !== '' ? h(d.prev) : '', `A.macroBarco('${barcoId}','${m.id}','prev',this.value)`, 70, `placeholder="${h(m.prev)}"`) : inp(h(m.prev), `A.macroCampo('${m.id}','prev',this.value)`)}</td>
        <td class="num">${b ? inp(d.horas != null && d.horas !== '' ? h(d.horas) : '', `A.macroBarco('${barcoId}','${m.id}','horas',this.value)`, 70, `placeholder="${x ? fmtHoras(x.min) : ''}" title="Horas realizadas neste barco"`) : `<b>${real(m) ? fmtHoras(real(m)) : ''}</b>`}
          ${prev(m) && real(m) > prev(m) ? '<br><span class="alerta" style="font-size:11px">acima do previsto</span>' : ''}</td>
        ${b ? `<td><select onchange="A.macroBarco('${barcoId}','${m.id}','status',this.value)">${STATUS_MACRO.map(s => `<option ${s === (d.status || 'Não iniciado') ? 'selected' : ''}>${s}</option>`).join('')}</select></td>` : ''}
        <td class="num">${x ? x.dias.size : ''}</td>
        <td class="muted">${x ? [...x.pessoas].map(cid => colab(cid)?.nome).filter(Boolean).join(', ') : ''}</td>
        <td>${b ? '' : `<button class="x" onclick="A.macroDel('${m.id}')">×</button>`}</td></tr>`; }).join('')
      + `<tr><td></td><td colspan="3" class="muted">Subtotal ${esc(mo)}</td><td class="num muted">${h(soma(ms, prev)) || ''}</td><td class="num">${soma(ms, real) ? fmtHoras(soma(ms, real)) : ''}</td><td colspan="${cols - 6}"></td></tr>`; }).join('')}
    <tr><th colspan="4">Total${b ? ' do barco' : ''}${fm ? ' · ' + esc(fm) : ''}</th><th class="num">${fmtHoras(soma(itens.filter(m => molde.includes(m.molde)), prev))}</th><th class="num">${fmtHoras(soma(itens.filter(m => molde.includes(m.molde)), real))}</th><th colspan="${cols - 6}"></th></tr></table></div>`;
}
PAGINAS.controle = {
  titulo: 'Controle',
  render(id) {
    if (id) return this.detalhe(id);
    $('#app').innerHTML = `
    <div class="secao"><h2>Barcos em produção (demanda) <span class="acoes"><button class="btn prim peq" onclick="A.novoBarco()">+ Novo barco</button></span></h2>
      ${S.barcos.length ? S.barcos.map(b => { const p = progressoBarco(b); return `<a href="#controle/${b.id}" style="text-decoration:none;color:inherit"><div class="tarefa" style="grid-template-columns:1fr auto">
        <div class="t-titulo">${esc(b.inscricao || 's/ inscrição')} · ${esc(b.modelo)} ${b.cliente ? '<span class="muted">· ' + esc(b.cliente) + '</span>' : ''}</div>
        <div>${p == null ? '<span class="muted">sem cronograma</span>' : p + '%'}</div>
        <div class="t-desc" style="grid-column:1/3">${resumoCores(b) ? `<span class="muted">${esc(resumoCores(b))}</span> ` : ''}${(b.opcionais || []).map(o => `<span class="tag">${esc(o)}</span>`).join('')}</div>
        <div class="t-meta" style="grid-column:1/3"><span><span class="rot">Entrega prevista</span>${fmt(b.entrega)}</span><span><span class="rot">Peças</span>${pecasDoBarco(b).length}</span></div>
      </div></a>`; }).join('') : '<p class="muted">Nenhum barco cadastrado. Clique em “+ Novo barco”.</p>'}
    </div>
    ${htmlPostos()}
    <details class="secao"><summary>Material para 1 barco (planilha base)</summary>
      <div class="rolagem"><table class="tab"><tr><th>Material</th><th>Un.</th>${PECAS.map(p => `<th class="num">${p}</th>`).join('')}</tr>
      ${S.materiais.map(m => `<tr><td>${esc(m.nome)}</td><td>${m.unid}</td>${PECAS.map(p => `<td class="num">${m.porPeca[p] ? fmtN(m.porPeca[p]) : ''}</td>`).join('')}</tr>`).join('')}</table></div>
      <p class="muted">Fonte: “Quantidade estimada para produção.xlsx”. Peças que dependem de opcional: Banco Rivali e Tampa banco Rivali (opcional Banco Rivali), Mesas (opcional Mesa de proa).</p>
    </details>`;
  },
  detalhe(id) {
    const b = barco(id); if (!b) { location.hash = '#controle'; return; }
    $('#tituloPagina').textContent = 'Controle · ' + (b.inscricao || b.modelo);
    b.pecas = b.pecas || {};
    const pecas = pecasDoBarco(b);
    const dem = demandaBarco(b);
    const docsDe = p => S.docs.filter(dc => norm(dc.peca) === norm(p) || norm(p).startsWith(norm(dc.peca)));
    const statusPeca = p => { const t = S.tarefas.find(t => t.barcoId === id && t.tipo === 'macro' && t.peca === p); return t ? t.status : '—'; };
    const cs = colabsDoBarco(b);
    $('#app').innerHTML = `
    <div class="secao"><h2>Dados do barco</h2>
      <div class="linha">
        <label class="campo"><span>Nº de inscrição</span><input type="text" value="${esc(b.inscricao)}" onchange="A.barcoCampo('${id}','inscricao',this.value)"></label>
        <label class="campo"><span>Modelo</span><input type="text" list="modelos" value="${esc(b.modelo)}" onchange="A.barcoCampo('${id}','modelo',this.value)"></label>
        <label class="campo"><span>Cliente</span><input type="text" value="${esc(b.cliente || '')}" onchange="A.barcoCampo('${id}','cliente',this.value)"></label>
        <label class="campo"><span>Entrega prevista</span><input type="date" value="${b.entrega || ''}" onchange="A.barcoCampo('${id}','entrega',this.value)"></label>
      </div>
      <datalist id="modelos"><option value="Rivali 750"><option value="Euro Sette"></datalist>
      ${htmlCaracteristicas(b)}
    </div>

    <div class="secao"><h2>Peças · plano de laminação · resina · gel <span class="acoes"><button class="btn prim peq" onclick="A.gerarCronograma('${id}')">Gerar / atualizar cronograma</button></span></h2>
      <p class="muted">Preencha as datas previstas de produção de cada peça. O botão cria (ou atualiza) as macro atividades na aba Cronograma.</p>
      <div class="rolagem"><table class="tab"><tr><th>Peça</th><th>Plano (rev.)</th><th>Início</th><th>Entrega da peça</th><th>Resina</th><th>Gel</th><th>Status</th></tr>
      ${pecas.map(p => { const pc = b.pecas[p] || {}; const ds = docsDe(p); const ch = (k, t = 'text', extra = '') => `<input type="${t}" ${extra} value="${esc(pc[k] || '')}" onchange="A.peca('${id}','${p}','${k}',this.value)">`; return `<tr>
        <td><b>${p}</b></td>
        <td>${ds.length ? `<select onchange="A.peca('${id}','${p}','plano',this.value)"><option value="">—</option>${ds.map(dc => { const v = `${dc.peca} ${dc.revisao}`.trim(); return `<option ${pc.plano === v ? 'selected' : ''}>${esc(v)}</option>`; }).join('')}</select>` : ch('plano', 'text', 'placeholder="sem plano cadastrado"')}</td>
        <td>${ch('inicio', 'date')}</td><td>${ch('fim', 'date')}</td>
        <td>${ch('resina', 'text', 'list="resinas" placeholder="tipo / lote"')}</td><td>${ch('gel', 'text', 'placeholder="gel / lote"')}</td>
        <td>${statusPeca(p)}</td></tr>`; }).join('')}
      </table></div>
      <datalist id="resinas"><option value="Resina 52T-22"><option value="Resina AME6100"></datalist>
    </div>

    <div class="secao"><h2>Macro-processos deste barco · horas</h2>
      <p class="muted">Digite aqui o efetivo, as horas previstas, as horas realizadas e o status de cada processo deste barco.</p>
      ${tabelaMacros(id)}
    </div>

    <div class="secao"><h2>Colaboradores que trabalharam no barco</h2>
      <div class="chips">${S.colaboradores.map(c => `<span class="chip ${cs.includes(c) ? 'on' : ''}" onclick="A.colabBarco('${id}','${c.id}')">${esc(c.nome)}</span>`).join('')}</div>
      <p class="muted">Também entram automaticamente os colaboradores alocados, no quadro de horário, a atividades deste barco.</p>
    </div>

    <div class="secao"><h2>Intercorrências</h2>
      ${(b.intercorrencias || []).map((it, i) => `<div class="linha" style="margin-bottom:6px"><span class="fixo muted">${fmt(it.data)}</span><span>${esc(it.texto)}</span><button class="x fixo" onclick="A.delInter('${id}',${i})">×</button></div>`).join('') || '<p class="muted">Nenhuma registrada.</p>'}
      <div class="linha"><input type="date" id="interData" class="fixo" style="width:auto" value="${hoje()}"><input type="text" id="interTexto" placeholder="Descreva a intercorrência"><button class="btn fixo" onclick="A.addInter('${id}')">Adicionar</button></div>
    </div>

    <div class="secao"><h2>Demanda de material deste barco</h2>
      <div class="rolagem"><table class="tab"><tr><th>Material</th><th>Un.</th><th class="num">Quantidade</th></tr>
      ${S.materiais.filter(m => dem[m.nome]).map(m => `<tr><td>${esc(m.nome)}</td><td>${m.unid}</td><td class="num">${fmtN(dem[m.nome])}</td></tr>`).join('')}</table></div>
      <p class="muted">Opcionais como kit inox, capota e motores ainda não têm lista de material: dá para incluir na próxima etapa.</p>
    </div>
    <button class="btn verm" onclick="A.excluirBarco('${id}')">Excluir barco</button>`;
  }
};

// =========================================================
// AÇÕES
// =========================================================
const A = window.A = {
  // ---- RDO ----
  rdoCampo(d, k, v) { rdoAtual(d)[k] = v; if (k === 'responsavel') S.config.ultimoResponsavel = v; salvar(); },
  novoResponsavel(d) {
    abrirModal(`<h3>Novo responsável</h3><label class="campo"><span>Nome</span><input type="text" id="mNome"></label>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn prim" onclick="A._salvaResp('${d}')">Salvar</button></div>`);
    setTimeout(() => $('#mNome').focus(), 50);
  },
  _salvaResp(d) { const n = val('mNome'); if (!n) return; if (!S.responsaveis.includes(n)) S.responsaveis.push(n); rdoAtual(d).responsavel = n; salvar(); fecharModal(); render(); },
  rdoAddAtiv(d) { rdoAtual(d).atividades.push({ id: uid(), texto: '', inicio: d, fim: '', tarefaId: '' }); salvar(); render(); },
  rdoAtiv(d, id, k, v) {
    const a = rdoAtual(d).atividades.find(x => x.id === id); a[k] = v; salvar();
    const t = a.tarefaId && tarefa(a.tarefaId);
    if (k === 'fim' && t) { if (v) { t.status = 'Concluída'; t.concluidaEm = v; } else if (t.status === 'Concluída') { t.status = 'Em andamento'; delete t.concluidaEm; } salvar(); }
    if (k !== 'texto') render();
  },
  feriadoNovo() { const data = val('ferData'); if (!data) return toast('Escolha a data do feriado'); const l = S.config.feriados = S.config.feriados || []; if (l.some(x => x.data === data)) return toast('Essa data já está cadastrada');
    l.push({ data, nome: val('ferNome') }); window._ferAberto = true; salvar(); render(); },
  feriadoDel(data) { window._ferAberto = true; S.config.feriados = feriadosLocais().filter(x => x.data !== data); salvar(); render(); },
  rdoDelAtiv(d, id) { const r = rdoAtual(d); r.atividades = r.atividades.filter(a => a.id !== id); salvar(); render(); },
  rdoPuxar(d) {
    const r = rdoAtual(d), novo = novoRdo(d); let n = 0;
    novo.atividades.forEach(a => { if (!r.atividades.some(x => norm(x.texto) === norm(a.texto))) { r.atividades.push(a); n++; } });
    salvar(); render(); toast(n ? `${n} atividade(s) adicionada(s)` : 'Nada novo para puxar');
  },
  async rdoFotos(d, files) {
    const r = rdoAtual(d);
    for (const f of files) r.imagens.push(await reduzirImagem(f));
    salvar(); render(); if (r.imagens.length > 6) toast('Atenção: o modelo XLSX comporta 6 imagens; o PDF leva todas.');
  },
  rdoDelFoto(d, i) { rdoAtual(d).imagens.splice(i, 1); salvar(); render(); },
  rdoAddMat(d) { const r = rdoAtual(d); (r.materiais = r.materiais || []).push({ desc: '', qtd: '' }); salvar(); render(); },
  rdoMat(d, i, k, v) { rdoAtual(d).materiais[i][k] = v; salvar(); },
  rdoDelMat(d, i) { rdoAtual(d).materiais.splice(i, 1); salvar(); render(); },
  gerarPDF: d => gerarPDF(d).catch(e => { console.error(e); toast('Erro ao gerar PDF: ' + e.message); }),
  gerarXLSX: d => gerarXLSX(d).catch(e => { console.error(e); toast('Erro ao gerar XLSX: ' + e.message); }),

  // ---- cronograma ----
  concluir(id, on) { A.statusTarefa(id, on ? 'Concluída' : 'Em andamento'); },
  statusTarefa(id, v) {
    const t = tarefa(id); t.status = v;
    if (v === 'Concluída') t.concluidaEm = t.concluidaEm || hoje(); else delete t.concluidaEm;
    salvar(); render(); if (v !== 'Concluída') toast('Atividade reaberta');
  },
  tarefaCampo(id, k, v) {
    const t = tarefa(id); if (!t) return;
    if (k === 'status') return A.statusTarefa(id, v);
    t[k] = k === 'titulo' ? (v || 'Atividade') : v;
    if (k === 'inicio' && t.prazo && v && t.prazo < v) t.prazo = v; // fim nunca antes do início
    if (k === 'prazo' && t.inicio && v && v < t.inicio) t.inicio = v;
    salvar(); render();
  },
  tarefaColab(id, cid, on) {
    if (!cid) return; const t = tarefa(id); const l = t.colaboradores = t.colaboradores || [];
    if (on && !l.includes(cid)) l.push(cid); if (!on) t.colaboradores = l.filter(x => x !== cid);
    salvar(); render();
  },
  novaLinhaTarefa() {
    const g = window._ger || {};
    S.tarefas.push({ id: uid(), tipo: 'atividade', titulo: 'Nova atividade', descricao: '', barcoId: g.b || '', dono: g.r || donoAgenda(), inicio: hoje(), prazo: hoje(), status: 'Aberta', critico: false, colaboradores: [] });
    if (g.st && !['abertas', 'todas', 'Aberta'].includes(g.st)) g.st = 'abertas';
    salvar(); render(); toast('Atividade criada: edite na tabela');
  },
  critico(id) { const t = tarefa(id); t.critico = !t.critico; salvar(); render(); },
  excluirTarefa(id) { if (!confirm('Excluir esta atividade?')) return; S.tarefas = S.tarefas.filter(t => t.id !== id); salvar(); render(); },
  editarTarefa(id, barcoPadrao = '') {
    const t = id ? tarefa(id) : { titulo: '', descricao: '', barcoId: barcoPadrao, peca: '', dono: donoAgenda(), inicio: hoje(), prazo: hoje(), status: 'Aberta', critico: false, tipo: 'atividade' };
    const macros = S.tarefas.filter(x => x.tipo === 'macro');
    abrirModal(`<h3>${id ? 'Editar' : 'Nova'} atividade</h3>
      <label class="campo"><span>Título</span><input type="text" id="mTit" value="${esc(t.titulo)}"></label>
      <label class="campo"><span>Descrição (situação e solução)</span><textarea id="mDesc">${esc(t.descricao)}</textarea></label>
      <div class="linha">
        <label class="campo"><span>Barco</span><select id="mBarco"><option value="">—</option>${S.barcos.map(b => `<option value="${b.id}" ${b.id === t.barcoId ? 'selected' : ''}>${esc(nomeBarco(b))}</option>`).join('')}</select></label>
        <label class="campo"><span>Peça / macro</span><select id="mMacro"><option value="">—</option>${macros.map(m => `<option value="${m.id}" ${m.id === t.macroId ? 'selected' : ''}>${esc(m.titulo)}</option>`).join('')}</select></label>
      </div>
      <label class="campo"><span>Dono (responsável)</span><input type="text" id="mDono" list="donos" value="${esc(t.dono)}"></label>
      <datalist id="donos">${[...S.responsaveis, ...S.colaboradores.map(c => c.nome)].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <div class="linha"><label class="campo"><span>Início</span><input type="date" id="mIni" value="${t.inicio || ''}"></label><label class="campo"><span>Prazo de entrega</span><input type="date" id="mPrazo" value="${t.prazo || ''}"></label></div>
      <div class="linha"><label class="campo"><span>Status</span><select id="mStatus">${STATUS.map(s => `<option ${s === t.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <label class="campo"><span>Concluída em</span><input type="date" id="mConcl" value="${t.concluidaEm || ''}"></label></div>
      <label><input type="checkbox" id="mCrit" ${t.critico ? 'checked' : ''}> Crítico</label>
      <div class="rodape-acoes" style="margin-top:14px"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn prim" onclick="A._salvaTarefa('${id}')">Salvar</button></div>`);
  },
  _salvaTarefa(id) {
    const t = id ? tarefa(id) : { id: uid(), status: 'Aberta', tipo: 'atividade' };
    t.titulo = val('mTit') || 'Atividade'; t.descricao = val('mDesc'); t.barcoId = val('mBarco'); t.dono = val('mDono');
    t.inicio = val('mIni'); t.prazo = val('mPrazo') || t.inicio; t.critico = $('#mCrit').checked;
    t.status = val('mStatus') || t.status;
    if (t.status === 'Concluída') t.concluidaEm = val('mConcl') || t.concluidaEm || hoje(); else delete t.concluidaEm;
    if (t.tipo !== 'macro') { t.macroId = val('mMacro'); const m = tarefa(t.macroId); if (m) { t.peca = m.peca; t.barcoId = t.barcoId || m.barcoId; } }
    if (!id) S.tarefas.push(t);
    salvar(); fecharModal(); render();
  },

  // ---- horário ----
  hor(d, cid, k, v) { const hd = S.horarios[d] = S.horarios[d] || {}; (hd[cid] = hd[cid] || {})[k] = v; salvar(); render(); },
  falta(d, cid, on) {
    const hd = S.horarios[d] = S.horarios[d] || {}; const h = hd[cid] = hd[cid] || {};
    h.falta = on; if (on) { h.chegada = h.saidaAlmoco = h.retornoAlmoco = h.saida = ''; h.tarefaId = ''; } else delete h.motivo;
    salvar(); render();
  },
  horPadrao(d) {
    const hd = S.horarios[d] = S.horarios[d] || {};
    (window._pontoTodos ? S.colaboradores : colabsDoPonto(d)).forEach(c => { const h = hd[c.id] = hd[c.id] || {}; if (h.falta) return; h.chegada ||= '07:30'; h.saidaAlmoco ||= '12:30'; h.retornoAlmoco ||= '13:30'; h.saida ||= saidaPadrao(d); });
    salvar(); render(); toast('Horário padrão aplicado (apague a chegada de quem faltou)');
  },
  macroCampo(id, k, v) { const m = macroPorId(id);
    if (k === 'molde') { // troca de molde: vai para o fim do novo molde e os dois são renumerados
      const antigo = m.molde, its = macros(); m.molde = v; its.splice(its.indexOf(m), 1);
      const ult = its.map(x => x.molde).lastIndexOf(v); its.splice(ult >= 0 ? ult + 1 : its.length, 0, m);
      renumerarMacros([...new Set([antigo, v])]); salvar(); render(); return;
    } m[k] = k === 'efetivo' ? (v === '' ? '' : +String(v).replace(',', '.')) : (k === 'prev' || k === 'horas') ? lerHoras(v) : v; salvar(); render(); },
  // valores próprios de um barco (vazio = usa o padrão do mapeamento / soma do quadro)
  macroBarco(bid, mid, k, v) {
    const b = barco(bid); const d = ((b.macros = b.macros || {})[mid] = b.macros[mid] || {});
    if (k === 'status') d.status = v;
    else if (k === 'efetivo') d.efetivo = String(v).trim() === '' ? '' : +String(v).replace(',', '.');
    else { const min = lerHoras(v); d[k] = min == null ? '' : min; if (String(v).trim() && min == null) toast('Não entendi as horas: use 12, 12,5 ou 12h30'); }
    salvar(); render();
  },
  macroNovo() { const its = macros(); const ult = its[its.length - 1]; const mo = ult ? ult.molde : ''; its.push({ id: uid(), codigo: '', molde: mo, processo: '', efetivo: '' }); renumerarMacros([mo]); salvar(); render(); },
  macroMover(id, alvoId, depois) {
    const its = macros(); const i = its.findIndex(m => m.id === id); if (i < 0 || id === alvoId) return;
    const [m] = its.splice(i, 1); const antigo = m.molde;
    let j = its.findIndex(x => x.id === alvoId); if (j < 0) { its.splice(i, 0, m); return; }
    m.molde = its[j].molde; its.splice(depois ? j + 1 : j, 0, m);
    renumerarMacros([...new Set([antigo, m.molde])]); salvar(); render();
  },
  // atividades dos postos de trabalho (os postos são fixos)
  ativCampo(id, k, v) { const [, a] = ativPorId(id); if (!a) return;
    if (k === 'horas') { const min = lerHoras(v); if (String(v).trim() && min == null) { toast('Não entendi as horas: use 12, 12,5 ou 12h30'); render(); return; } a.horas = min; }
    else if (k === 'efetivo') a.efetivo = String(v).trim() === '' ? '' : +String(v).replace(',', '.') || '';
    else a.nome = String(v).trim() || a.nome;
    salvar(); render(); },
  ativNova(pid) { ativDe(pid).push({ id: uid(), nome: 'Nova atividade', efetivo: '', horas: null }); salvar(); render(); },
  ativDel(id) { const [pid, a] = ativPorId(id); if (!a || !confirm(`Remover a atividade “${a.nome}”?`)) return; S.postos.atividades[pid] = ativDe(pid).filter(x => x.id !== id); salvar(); render(); },
  ativMover(id, alvoId, depois) { const [pid] = ativPorId(id), [pa] = ativPorId(alvoId); if (!pid || pid !== pa || id === alvoId) return;
    const l = ativDe(pid), [a] = l.splice(l.findIndex(x => x.id === id), 1); const j = l.findIndex(x => x.id === alvoId); l.splice(depois ? j + 1 : j, 0, a); salvar(); render(); },
  postoCfg(k, v) { const c = postos();
    const n = k === 'horasDia' ? lerHoras(v) : parseFloat(String(v).replace(',', '.'));
    if (!n || n <= 0) { toast('Valor inválido'); render(); return; } c[k] = n; salvar(); render(); },
  macroDel(id) { if (!confirm('Remover este macro-processo do mapeamento?')) return; const mo = (macroPorId(id) || {}).molde; S.macros.itens = macros().filter(m => m.id !== id); renumerarMacros([mo]); salvar(); render(); },
  horMacro(d, cid, v) {
    const hd = S.horarios[d] = S.horarios[d] || {}; const h = hd[cid] = hd[cid] || {};
    const [b, m] = v.split('|'); h.macroBarco = b || ''; h.macroId = m || ''; salvar(); render();
  },
  // publica uma cópia do mapeamento (só código, molde, processo, efetivo e horas) no site, para abrir pelo link
  publicarMapa() {
    if (!MAPA_COMPARTILHADO) return;
    const c = nuvemCfg();
    if (!c) return toast('Configure a nuvem na tela inicial (Usar em vários computadores) para compartilhar o link.');
    const repo = c.repoSite || SITE_REPO_PADRAO;
    const link = `https://${c.dono.toLowerCase()}.github.io/${repo}/#mapa`;
    abrirModal(`<h3>Compartilhar mapeamento de processos</h3>
      <p class="muted">Publica uma cópia do mapeamento no site. <b>Qualquer pessoa com o link</b> vê a tabela (código, molde, processo, efetivo, horas e homem-hora), só para leitura. O resto do app continua bloqueado. Ao alterar o mapeamento, publique de novo para atualizar o link.</p>
      <label class="campo"><span>Repositório do site</span><input type="text" id="mRepoSite" value="${esc(repo)}"></label>
      <p class="muted">O token precisa ter permissão de escrita (Contents: Read and write) também nesse repositório.</p>
      <label class="campo"><span>Link</span><input type="text" id="mLinkMapa" value="${esc(link)}" readonly onclick="this.select()"></label>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Fechar</button><button class="btn" onclick="navigator.clipboard.writeText($('#mLinkMapa').value).then(()=>toast('Link copiado'))">Copiar link</button><button class="btn prim" onclick="A._publicarMapa()">Publicar / atualizar</button></div>`);
  },
  async _publicarMapa() {
    const c = { ...nuvemCfg() }; c.repoSite = val('mRepoSite') || SITE_REPO_PADRAO;
    localStorage.setItem('euronav-nuvem', JSON.stringify(c));
    const pub = { autor: S.macros?.autor || '', data: S.macros?.data || '', publicadoEm: new Date().toISOString(),
      itens: macros().map(({ codigo, molde, processo, efetivo, horas }) => ({ codigo, molde, processo, efetivo, horas: horas || 0 })) };
    const url = `https://api.github.com/repos/${c.dono}/${c.repoSite}/contents/mapeamento.json`;
    try {
      let sha = null; const g = await fetch(url + '?t=' + Date.now(), { headers: nuvemHdr(c), cache: 'no-store' });
      if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw new Error('GitHub ' + g.status);
      const r = await fetch(url, { method: 'PUT', headers: nuvemHdr(c), body: JSON.stringify({ message: 'Mapeamento de processos ' + new Date().toLocaleString('pt-BR'), content: base64Utf8(JSON.stringify(pub)), ...(sha ? { sha } : {}) }) });
      if (!r.ok) throw new Error(r.status === 403 || r.status === 404 ? 'o token não tem acesso de escrita ao repositório do site' : 'GitHub ' + r.status);
      toast('Mapeamento publicado. O link atualiza em cerca de 1 minuto.');
    } catch (e) { toast('Não publicou: ' + e.message); }
  },
  repetirMacros(d) {
    const ant = Object.keys(S.horarios).filter(k => k < d && Object.values(S.horarios[k]).some(h => h.macroId)).sort().pop();
    if (!ant) return toast('Nenhum dia anterior com macro-processo lançado');
    const hd = S.horarios[d] = S.horarios[d] || {}; let n = 0;
    Object.entries(S.horarios[ant]).forEach(([cid, h]) => { if (!h.macroId) return; const x = hd[cid] = hd[cid] || {}; if (x.macroId || x.falta) return; x.macroBarco = h.macroBarco; x.macroId = h.macroId; n++; });
    salvar(); render(); toast(`${n} processo(s) copiados de ${fmt(ant)}`);
  },
  async exportarHoras(mes) {
    const [y, m] = mes.split('-').map(Number);
    const rel = relatorioHoras(mes);
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet(`Horas ${MESES[m - 1]}`);
    ws.addRow([`RELATÓRIO DE HORAS TRABALHADAS · ${MESES[m - 1]} ${y}`]).font = { bold: true, size: 13 };
    ws.addRow([]);
    const dec = x => Math.round(x / 6) / 10;
    const cab = ws.addRow(['Funcionário', 'Função', 'Dias trabalhados', 'Faltas', '1ª quinzena (01-15)', '2ª quinzena (16-fim)', 'Horas no mês', 'Horas (decimal)']); cab.font = { bold: true };
    rel.forEach(r => ws.addRow([r.c.nome, r.c.funcao, r.dt, r.faltas, fmtHoras(r.q1), fmtHoras(r.q2), fmtHoras(r.min), dec(r.min)]));
    const tot = rel.reduce((s, r) => s + r.min, 0);
    ws.addRow(['TOTAL DA EQUIPE', '', '', '', fmtHoras(rel.reduce((s, r) => s + r.q1, 0)), fmtHoras(rel.reduce((s, r) => s + r.q2, 0)), fmtHoras(tot), dec(tot)]).font = { bold: true };
    ws.columns = [{ width: 22 }, { width: 14 }, { width: 17 }, { width: 9 }, { width: 19 }, { width: 20 }, { width: 14 }, { width: 15 }];
    baixar(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `HORAS-${MESES[m - 1]}-${y}.xlsx`);
  },
  gerenciarColab() {
    abrirModal(`<h3>Colaboradores</h3>
      <table class="tab">${S.colaboradores.map(c => `<tr><td><input type="text" value="${esc(c.nome)}" onchange="A._colab('${c.id}','nome',this.value)"></td>
        <td><select onchange="A._colab('${c.id}','funcao',this.value)">${FUNCOES.map(f => `<option ${f === c.funcao ? 'selected' : ''}>${f}</option>`).join('')}</select></td>
        <td><button class="x" onclick="A._delColab('${c.id}')">×</button></td></tr>`).join('')}</table>
      <div class="linha" style="margin-top:10px"><input type="text" id="mCNome" placeholder="Nome"><select id="mCFunc" class="fixo" style="width:auto">${FUNCOES.map(f => `<option>${f}</option>`).join('')}</select><button class="btn fixo" onclick="A._addColab()">Adicionar</button></div>
      <div class="rodape-acoes" style="margin-top:14px"><button class="btn prim" onclick="fecharModal();render()">Fechar</button></div>`);
  },
  _colab(id, k, v) { colab(id)[k] = k === 'nome' ? v.toUpperCase() : v; salvar(); },
  _addColab() { const n = val('mCNome'); if (!n) return; S.colaboradores.push({ id: uid(), nome: n.toUpperCase(), funcao: val('mCFunc') }); salvar(); A.gerenciarColab(); },
  _delColab(id) { if (!confirm('Remover colaborador?')) return; S.colaboradores = S.colaboradores.filter(c => c.id !== id); salvar(); A.gerenciarColab(); },

  // ---- estoque ----
  async importarEstoque(file) {
    if (!file) return;
    let linhas = [];
    if (/\.csv$/i.test(file.name)) {
      const txt = await file.text(); const sep = (txt.split('\n')[0].match(/;/g) || []).length >= 1 ? ';' : ',';
      linhas = txt.split(/\r?\n/).map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim()));
    } else {
      // lê todas as abas (DIVERSOS, QUÍMICOS, FERRAMENTAS…) e junta as que têm o mesmo cabeçalho
      const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
      let cab0 = null;
      wb.worksheets.forEach(ws => {
        const ls = [];
        ws.eachRow({ includeEmpty: false }, row => { const arr = []; row.eachCell({ includeEmpty: true }, (c, i) => arr[i - 1] = cellVal(c.value)); ls.push(Array.from(arr, v => v ?? '')); });
        const hi = ls.findIndex(l => l.some(c => /materia|descri|produto|item/i.test(c)));
        if (hi < 0) return;
        if (!cab0) { cab0 = ls[hi]; linhas.push(cab0); }
        ls.slice(hi + 1).forEach(l => { if (!String(l[2] ?? '').trim()) l[2] = ws.name; linhas.push(l); });
      });
    }
    linhas = linhas.filter(l => l.some(c => String(c).trim()));
    let hi = linhas.findIndex(l => l.some(c => /materia|descri|produto|item/i.test(c)) && l.some(c => /qtd|quant|saldo|estoque/i.test(c)));
    if (hi < 0) hi = 0;
    const cab = linhas[hi].map(String);
    const acha = re => cab.findIndex(c => re.test(c));
    let colNome = acha(/materia|descri|produto|item/i); if (colNome < 0) colNome = 0;
    let colQtd = acha(/atual|saldo/i); if (colQtd < 0) colQtd = acha(/estoque|qtd|quant/i); if (colQtd < 0) colQtd = 1;
    S.estoque = { arquivo: file.name, importadoEm: new Date().toISOString(), cabecalho: cab, linhas: linhas.slice(hi + 1).filter(l => String(l[colNome] ?? '').trim()), colNome, colQtd, colUnid: acha(/^(unid|und|un|um)\b/i) };
    salvar(); render(); toast('Planilha importada');
  },
  mapEst(k, v) { S.estoque[k] = +v; salvar(); render(); },
  analisarIA() {
    const prompt = promptIA();
    abrirModal(`<h3>Análise com IA</h3>
      <p class="muted">Rascunho: a conexão automática com a IA ainda não está ligada. Por enquanto o app monta o pedido com estoque e uso previsto. Copie e cole no Claude, ou ligamos a API na próxima etapa.</p>
      <textarea id="mPrompt" style="min-height:260px;font-family:monospace;font-size:12px">${esc(prompt)}</textarea>
      <div class="rodape-acoes" style="margin-top:12px"><button class="btn" onclick="fecharModal()">Fechar</button><button class="btn prim" onclick="navigator.clipboard.writeText($('#mPrompt').value).then(()=>toast('Copiado'))">Copiar</button></div>`);
  },

  // ---- engenharia ----
  abrirDoc(id) {
    const dc = S.docs.find(x => x.id === id);
    // na empresa abre o PDF da pasta; fora dela abre a cópia da nuvem (ou o link cadastrado)
    if (dc.arquivo && (servidorOk || (lamNuvem || []).includes(dc.arquivo))) return abrirPdfLam(dc.arquivo);
    if (dc.link) return window.open(dc.link, '_blank');
    if (dc.arquivo) return abrirPdfLam(dc.arquivo);
    A.editarDoc(id);
  },
  async enviarLam() {
    const c = nuvemCfg(); if (!c) return;
    const falta = arquivosLam.filter(a => !a.soNuvem && !lamNuvem.includes(a.caminho));
    let ok = 0;
    for (const a of falta) {
      toast(`Enviando ${ok + 1}/${falta.length}: ${a.nome}`);
      try {
        const buf = await (await fetch('lam/' + a.caminho.split('/').map(encodeURIComponent).join('/'))).arrayBuffer();
        const r = await fetch(urlNuvemArq(c, a.caminho), { method: 'PUT', headers: nuvemHdr(c), body: JSON.stringify({ message: 'Plano de laminação: ' + a.nome, content: base64Bytes(buf) }) });
        if (!r.ok) throw new Error('GitHub ' + r.status);
        lamNuvem.push(a.caminho); ok++;
      } catch (e) { toast(`Falhou em ${a.nome}: ${e.message}`); break; }
    }
    if (ok === falta.length) toast(`${ok} PDF(s) enviados: já abrem no site e no celular`);
    render();
  },
  // envia um plano de laminação (PDF) deste aparelho para a nuvem e liga na caixa da peça
  enviarPlano(id) {
    if (!nuvemCfg()) return toast('Para enviar PDFs, configure a nuvem na tela inicial (Usar em vários computadores).');
    if (leitura()) return toast('Acesso somente para visualização');
    const dc = id ? S.docs.find(x => x.id === id) : null;
    const pecas = [...new Set([...PECAS, ...S.docs.map(x => x.peca)])];
    abrirModal(`<h3>Enviar plano de laminação</h3>
      <label class="campo"><span>Peça</span><select id="mPpeca">${pecas.map(p => `<option ${dc && norm(dc.peca) === norm(p) ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label class="campo"><span>Arquivo PDF</span><input type="file" id="mParq" accept="application/pdf,.pdf"></label>
      <div class="linha"><label class="campo"><span>Revisão</span><input type="text" id="mPrev" placeholder="ex.: REV1"></label><label class="campo"><span>Autor</span><input type="text" id="mPautor" value="${esc(dc ? dc.autor : '')}"></label><label class="campo"><span>Data da revisão</span><input type="date" id="mPdata" value="${hoje()}"></label></div>
      <p class="muted">O PDF fica guardado na nuvem (repositório de dados privado) e passa a abrir no site, no celular e no computador da empresa. A caixa da peça passa a apontar para este arquivo.</p>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn prim" id="mPenviar" onclick="A._enviarPlano()">Enviar</button></div>`);
  },
  async _enviarPlano() {
    const c = nuvemCfg(), file = $('#mParq').files[0], peca = val('mPpeca');
    if (!file) return toast('Escolha o arquivo PDF');
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return toast('O arquivo precisa ser PDF');
    if (file.size > 40 * 1024 * 1024) return toast('PDF grande demais (máximo 40 MB)');
    const bt = $('#mPenviar'); bt.disabled = true; bt.textContent = 'Enviando…';
    const pasta = norm(peca).toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim() || 'OUTROS';
    const caminho = pasta + '/' + file.name.replace(/[\\/:*?"<>|#%]/g, '_');
    try {
      const url = urlNuvemArq(c, caminho);
      let sha; const g = await fetch(url + '?t=' + Date.now(), { headers: nuvemHdr(c), cache: 'no-store' }); if (g.ok) sha = (await g.json()).sha;
      const r = await fetch(url, { method: 'PUT', headers: nuvemHdr(c), body: JSON.stringify({ message: 'Plano de laminação: ' + file.name, content: base64Bytes(await file.arrayBuffer()), ...(sha ? { sha } : {}) }) });
      if (!r.ok) throw new Error('GitHub ' + r.status);
    } catch (e) { bt.disabled = false; bt.textContent = 'Enviar'; return toast('Não enviou: ' + e.message); }
    let dc = S.docs.find(x => norm(x.peca) === norm(peca));
    if (!dc) { dc = { id: uid(), peca, arquivo: '', autor: '', revisao: '', data: '' }; S.docs.push(dc); }
    Object.assign(dc, { arquivo: caminho, revisao: val('mPrev') || dc.revisao, autor: val('mPautor') || dc.autor, data: val('mPdata') || dc.data });
    arquivosLam = null; salvar(); fecharModal(); toast('Plano enviado: ' + file.name); render();
  },
  // remove da nuvem um PDF enviado errado e solta as caixas que apontavam para ele
  async removerPlano(caminho) {
    const c = nuvemCfg(); if (!c) return; if (leitura()) return toast('Acesso somente para visualização');
    const caixas = S.docs.filter(x => x.arquivo === caminho);
    if (!confirm(`Remover da nuvem o PDF "${caminho.split('/').pop()}"?${caixas.length ? `\nA caixa ${caixas.map(x => x.peca).join(', ')} fica sem plano até você enviar o correto.` : ''}\nO arquivo sai do site e do celular. A cópia da pasta do computador da empresa, se existir, não é apagada.`)) return;
    try {
      const url = urlNuvemArq(c, caminho);
      const g = await fetch(url + '?t=' + Date.now(), { headers: nuvemHdr(c), cache: 'no-store' }); if (!g.ok) throw new Error('GitHub ' + g.status);
      const r = await fetch(url, { method: 'DELETE', headers: nuvemHdr(c), body: JSON.stringify({ message: 'Plano de laminação removido: ' + caminho.split('/').pop(), sha: (await g.json()).sha }) });
      if (!r.ok) throw new Error('GitHub ' + r.status);
    } catch (e) { return toast('Não removeu: ' + e.message); }
    caixas.forEach(x => { x.arquivo = ''; x.revisao = ''; x.data = ''; });
    arquivosLam = null; if (caixas.length) salvar(); toast('PDF removido da nuvem'); render();
  },
  async editarDoc(id) {
    const dc = id ? S.docs.find(x => x.id === id) : { peca: '', arquivo: '', autor: '', revisao: '', data: '' };
    const arqs = await listarLam();
    abrirModal(`<h3>${id ? 'Editar' : 'Nova'} caixa · plano de laminação</h3>
      <label class="campo"><span>Peça</span><input type="text" id="mPeca" list="pecasL" value="${esc(dc.peca)}"></label>
      <datalist id="pecasL">${PECAS.map(p => `<option value="${p}">`).join('')}</datalist>
      <label class="campo"><span>Arquivo (pasta 4 - PLANO DE LAMINAÇÃO)</span>${arqs.length ? `<select id="mArq"><option value="">—</option>${arqs.map(a => `<option value="${esc(a.caminho)}" ${a.caminho === dc.arquivo ? 'selected' : ''}>${esc(a.caminho)}</option>`).join('')}</select>` : `<input type="text" id="mArq" value="${esc(dc.arquivo)}" placeholder="PASTA/arquivo.pdf">`}</label>
      <label class="campo"><span>Link para abrir fora da empresa (OneDrive, Google Drive…)</span><input type="text" id="mLink" value="${esc(dc.link || '')}" placeholder="https://"></label>
      <div class="linha"><label class="campo"><span>Autor</span><input type="text" id="mAutor" value="${esc(dc.autor)}"></label><label class="campo"><span>Revisão</span><input type="text" id="mRev" value="${esc(dc.revisao)}"></label><label class="campo"><span>Data da revisão</span><input type="date" id="mDataRev" value="${dc.data || ''}"></label></div>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Cancelar</button>${id ? `<button class="btn verm" onclick="A._delDoc('${id}')">Excluir</button>` : ''}<button class="btn prim" onclick="A._salvaDoc('${id}')">Salvar</button></div>`);
  },
  _salvaDoc(id) {
    const dc = id ? S.docs.find(x => x.id === id) : { id: uid() };
    Object.assign(dc, { peca: val('mPeca') || 'Peça', arquivo: val('mArq'), link: val('mLink'), autor: val('mAutor'), revisao: val('mRev'), data: val('mDataRev') });
    if (!id) S.docs.push(dc); salvar(); fecharModal(); render();
  },
  _delDoc(id) { if (!confirm('Excluir esta caixa?')) return; S.docs = S.docs.filter(x => x.id !== id); salvar(); fecharModal(); render(); },
  novoChamado() {
    abrirModal(`<h3>Abrir chamado</h3>
      <div class="linha"><label class="campo"><span>Tipo</span><select id="mTipo"><option>Possível erro</option><option>Sugestão</option><option>Correção</option></select></label>
      <label class="campo"><span>Plano</span><select id="mDoc">${S.docs.map(dc => `<option>${esc(dc.peca)} ${esc(dc.revisao)}</option>`).join('')}</select></label></div>
      <label class="campo"><span>Descrição</span><textarea id="mTxt"></textarea></label>
      <label class="campo"><span>Autor</span><input type="text" id="mAut" list="donos2"><datalist id="donos2">${[...S.responsaveis, ...S.colaboradores.map(c => c.nome)].map(n => `<option value="${esc(n)}">`).join('')}</datalist></label>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn prim" onclick="A._salvaChamado()">Abrir chamado</button></div>`);
  },
  _salvaChamado() { if (!val('mTxt')) return toast('Descreva o chamado'); S.chamados.push({ id: uid(), tipo: val('mTipo'), peca: val('mDoc'), texto: val('mTxt'), autor: val('mAut'), data: hoje(), status: 'Aberto' }); salvar(); fecharModal(); render(); },
  statusChamado(id, v) { S.chamados.find(c => c.id === id).status = v; salvar(); },

  // ---- controle ----
  novoBarco() {
    abrirModal(`<h3>Novo barco</h3>
      <div class="linha"><label class="campo"><span>Nº de inscrição</span><input type="text" id="mInsc"></label>
      <label class="campo"><span>Modelo</span><input type="text" id="mMod" list="modelosN" value="Rivali 750"><datalist id="modelosN"><option value="Rivali 750"><option value="Euro Sette"></datalist></label></div>
      <div class="linha"><label class="campo"><span>Cliente</span><input type="text" id="mCli"></label><label class="campo"><span>Entrega prevista</span><input type="date" id="mEnt"></label></div>
      <p class="muted">As cores, o motor e os opcionais escolhidos pelo cliente são preenchidos na página do barco, logo depois de criar.</p>
      <div class="rodape-acoes" style="margin-top:14px"><button class="btn" onclick="fecharModal()">Cancelar</button><button class="btn prim" onclick="A._salvaBarco()">Criar</button></div>`);
  },
  _salvaBarco() {
    const b = { id: uid(), inscricao: val('mInsc'), modelo: val('mMod'), cliente: val('mCli'), entrega: val('mEnt'), opcionais: [], config: {}, pecas: {}, colaboradores: [], intercorrencias: [] };
    S.barcos.push(b); salvar(); fecharModal(); location.hash = '#controle/' + b.id;
  },
  barcoCampo(id, k, v) { barco(id)[k] = v; salvar(); if (k === 'inscricao' || k === 'modelo') $('#tituloPagina').textContent = 'Controle · ' + (barco(id).inscricao || v); },
  barcoCfg(id, k, v) { const b = barco(id); b.config = b.config || {}; if (v) b.config[k] = v; else delete b.config[k]; salvar(); render(); },
  opcional(id, o) { const b = barco(id); b.opcionais = b.opcionais || []; b.opcionais = b.opcionais.includes(o) ? b.opcionais.filter(x => x !== o) : [...b.opcionais, o]; salvar(); render(); },
  peca(id, p, k, v) { const b = barco(id); b.pecas = b.pecas || {}; (b.pecas[p] = b.pecas[p] || {})[k] = v; salvar(); },
  gerarCronograma(id) {
    const b = barco(id); let novos = 0, atual = 0, sem = 0;
    pecasDoBarco(b).forEach(p => {
      const pc = (b.pecas || {})[p] || {};
      if (!pc.inicio && !pc.fim) { sem++; return; }
      let t = S.tarefas.find(t => t.barcoId === id && t.tipo === 'macro' && t.peca === p);
      if (!t) { t = { id: uid(), tipo: 'macro', barcoId: id, peca: p, status: 'Aberta', critico: false, dono: '', descricao: `Produção da peça ${p}` }; S.tarefas.push(t); novos++; } else atual++;
      t.dono = t.dono || donoAgenda();
      t.titulo = `Produção ${p}`; t.inicio = pc.inicio || pc.fim; t.prazo = pc.fim || pc.inicio;
    });
    salvar(); render();
    toast(`${novos} macro atividade(s) criada(s), ${atual} atualizada(s)${sem ? `, ${sem} peça(s) sem data` : ''}`);
  },
  colabBarco(id, cid) { const b = barco(id); b.colaboradores = b.colaboradores || []; b.colaboradores = b.colaboradores.includes(cid) ? b.colaboradores.filter(x => x !== cid) : [...b.colaboradores, cid]; salvar(); render(); },
  addInter(id) { const t = val('interTexto'); if (!t) return; const b = barco(id); (b.intercorrencias = b.intercorrencias || []).push({ data: val('interData') || hoje(), texto: t }); salvar(); render(); },
  delInter(id, i) { barco(id).intercorrencias.splice(i, 1); salvar(); render(); },
  excluirBarco(id) { if (!confirm('Excluir o barco e as atividades dele no cronograma?')) return; S.barcos = S.barcos.filter(b => b.id !== id); S.tarefas = S.tarefas.filter(t => t.barcoId !== id); salvar(); location.hash = '#controle'; },

  // ---- nuvem ----
  configNuvem() {
    const atual = nuvemCfg(), c = { dono: (atual && atual.dono) || donoDoSite(), repo: (atual && atual.repo) || REPO_DADOS_PADRAO, token: (atual && atual.token) || '' };
    abrirModal(`<h3>Chave de acesso</h3>
      <p class="muted">Cole a chave que o responsável passou. O site identifica sozinho o perfil: <b>acesso completo</b> se a chave pode editar, ou <b>somente visualização</b> se ela só lê. A chave fica guardada só neste aparelho.</p>
      ${atual ? `<p class="muted">Perfil deste aparelho agora: <b>${atual.leitura ? 'Somente visualização' : 'Acesso completo'}</b>.</p>` : ''}
      <label class="campo"><span>Chave de acesso</span><input type="password" id="nTok" value="${esc(c.token)}" autocomplete="off" placeholder="github_pat_…"></label>
      <details ${c.dono ? '' : 'open'}><summary class="muted">Repositório de dados</summary>
        <div class="linha"><label class="campo"><span>Usuário GitHub</span><input type="text" id="nDono" value="${esc(c.dono)}"></label>
        <label class="campo"><span>Repositório de dados</span><input type="text" id="nRepo" value="${esc(c.repo)}"></label></div>
        <p class="muted">Para o responsável gerar uma chave: no GitHub, Settings › Developer settings › Fine-grained tokens, só para o repositório de dados, com <b>Contents: Read and write</b> (editar) ou <b>Contents: Read-only</b> (só ver). Uma chave para cada pessoa; para tirar o acesso, apague a chave dela.</p>
      </details>
      <div class="rodape-acoes"><button class="btn" onclick="fecharModal()">Cancelar</button>${nuvemCfg() ? '<button class="btn verm" onclick="A._semNuvem()">Desligar</button>' : ''}<button class="btn prim" onclick="A._salvaNuvem()">Testar e salvar</button></div>`);
  },
  async _salvaNuvem() {
    const c = { dono: val('nDono') || donoDoSite(), repo: val('nRepo') || REPO_DADOS_PADRAO, token: val('nTok') };
    if (!c.token) return toast('Cole a chave de acesso');
    if (!c.dono) return toast('Informe o usuário GitHub em "Repositório de dados"');
    try {
      const r = await fetch(`https://api.github.com/repos/${c.dono}/${c.repo}`, { headers: nuvemHdr(c) });
      if (!r.ok) throw new Error(r.status === 404 || r.status === 401 ? 'chave inválida ou sem acesso ao repositório de dados' : 'GitHub ' + r.status);
      const info = await r.json();
      if (!info.private && !confirm('Atenção: esse repositório é PÚBLICO e qualquer pessoa veria os dados. Continuar mesmo assim?')) return;
      if (!(await chavePodeGravar(c))) c.leitura = true; // perfil sai da própria chave: só leitura → somente visualização
      localStorage.setItem('euronav-nuvem', JSON.stringify(c));
      nuvemSha = await nuvemSha_(c);
      const n = await nuvemLer(c);
      if (c.leitura && !servidorOk) { if (!n.versao) throw new Error('a nuvem ainda não tem dados'); if (volume(S) > 0) try { localStorage.setItem('euronav-db-conflito', JSON.stringify(S)); } catch { } /* dados que já estavam neste aparelho ficam guardados */ S = n; baseLeitura = JSON.stringify(n); salvarLocal(); nuvemOk = true; arquivosLam = null; fecharModal(); marcarSync(); render(); toast('Chave só de leitura: acesso de visualização liberado neste aparelho'); return; }
      if (n.versao && !vazia(n, S) && (vazia(S, n) || n.atualizadoEm > (S.atualizadoEm || ''))) { S = n; nuvemVisto = n.atualizadoEm; salvarLocal(); toast('Acesso completo: dados da nuvem carregados'); }
      else { S.atualizadoEm = new Date().toISOString(); salvarLocal(); enviarServidor(); await nuvemGravar(c); toast('Dados deste aparelho enviados para a nuvem'); } // carimbo novo: passa a ser a cópia mais recente nos outros aparelhos
      nuvemOk = true; arquivosLam = null; fecharModal(); marcarSync(); render();
    } catch (e) { toast('Não conectou: ' + e.message); }
  },
  _semNuvem() { if (!confirm('Desligar a nuvem neste aparelho? Os dados continuam aqui e no GitHub.')) return; localStorage.removeItem('euronav-nuvem'); nuvemOk = null; arquivosLam = null; fecharModal(); marcarSync(); render(); },

  // ---- exemplo ----
  exemplo() {
    const d = hoje(), s = segunda(d);
    const b = { id: uid(), inscricao: 'EN-EXEMPLO-01', modelo: 'Rivali 750', cliente: 'Exemplo', entrega: addDias(s, 40), opcionais: ['Flutuante amarelo', 'Kit inox premium', 'Banco Rivali', '1 motor'], pecas: {}, colaboradores: [], intercorrencias: [] };
    const plano = [['Casco', 0, 6], ['Convés', 2, 10], ['Contra-casco', 7, 11], ['Sede', 9, 13], ['Painel', 4, 8], ['Banco Rivali', 14, 17], ['Tampas', 11, 15]];
    plano.forEach(([p, a, z]) => b.pecas[p] = { inicio: addDias(s, a), fim: addDias(s, z) });
    b.pecas.Casco.plano = 'Casco REV1'; b.pecas.Casco.resina = 'Resina AME6100'; b.pecas.Casco.gel = 'Gelcoat branco NGA 2000';
    S.barcos.push(b); A.gerarCronograma(b.id);
    const casco = S.tarefas.find(t => t.barcoId === b.id && t.peca === 'Casco');
    S.tarefas.push(
      { id: uid(), tipo: 'atividade', barcoId: b.id, macroId: casco.id, peca: 'Casco', titulo: 'Preparação para infusão do casco', descricao: 'Aplicar desmoldante e posicionar tecidos', dono: donoAgenda(), inicio: d, prazo: d, status: 'Em andamento', critico: true },
      { id: uid(), tipo: 'atividade', barcoId: b.id, macroId: casco.id, peca: 'Casco', titulo: 'Infusão do casco', descricao: '', dono: donoAgenda(), inicio: addDias(d, 1), prazo: addDias(d, 1), status: 'Aberta', critico: false });
    salvar(); location.hash = '#cronograma';
  },
};
window.fecharModal = fecharModal; window.render = render; window.toast = toast; window.$ = $;

// =========================================================
// IA (stub)
// =========================================================
function promptIA() {
  const an = analiseEstoque();
  const linhas = an.map(a => `- ${a.m.nome} (${a.m.unid}): estoque ${a.est == null ? 'não encontrado' : fmtN(a.est)}, uso semana ${fmtN(a.u1)}, próxima semana ${fmtN(a.u2)}`).join('\n');
  const barcos = S.barcos.map(b => `- ${nomeBarco(b)} | opcionais: ${(b.opcionais || []).join(', ') || '—'} | entrega ${fmt(b.entrega)}`).join('\n');
  return `Você é o planejador de compras de uma fábrica de barcos em fibra (laminação). Data de hoje: ${fmt(hoje())}.
Barcos em produção:
${barcos || '- nenhum'}

Estoque atual × uso previsto (calculado pela planilha de material por peça e pelas datas de produção):
${linhas}

Analise: 1) quais materiais faltam nesta semana e na próxima; 2) quantidade sugerida de compra com margem de segurança; 3) prioridade e prazo de pedido; 4) inconsistências nos dados.`;
}

// =========================================================
// IMAGENS
// =========================================================
function reduzirImagem(file, max = 1280) {
  return new Promise((ok, erro) => {
    const fr = new FileReader();
    fr.onload = () => { const img = new Image(); img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.72));
    }; img.onerror = erro; img.src = fr.result; };
    fr.onerror = erro; fr.readAsDataURL(file);
  });
}
async function urlParaDataURL(url) { const b = await (await fetch(url)).blob(); return new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(b); }); }
const tamanhoImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok({ w: i.width, h: i.height }); i.src = src; });

// =========================================================
// EXPORTAÇÃO DO RDO
// =========================================================
function linhasTexto(t, n) { const l = String(t || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean); return l; }
function dadosRDO(d) {
  const r = rdoAtual(d);
  const atividades = r.atividades.filter(a => a.texto).map(a => ({
    texto: a.texto + (a.parada ? ' (parada)' : ''), inicio: a.inicio, fim: a.fim, parada: !!a.parada,
    dec: diasTotais(a, d), eftv: diasEfetivos(a, d),
  }));
  return { r, codigo: codigoRDO(d), atividades, ocorr: [...linhasTexto(r.ocorrencias), ...(faltasDoDia(d).length ? ['Falta: ' + faltasDoDia(d).join('; ')] : [])], desc: linhasTexto(r.descricao), equipe: equipeDoDia(d), mats: (r.materiais || []).filter(m => m.desc) };
}
async function guardarCopia(nome, blob) { if (!servidorOk) return; try { await fetch('api/exportar?nome=' + encodeURIComponent(nome), { method: 'POST', body: blob }); } catch { } }
function baixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

// Preenche o MODELO_RDO.xlsx editando o XML da planilha direto (mantém logo, estilos, mesclagens e rodapé do modelo)
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const colNum = L => L.split('').reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const serialExcel = s => { const [y, m, dd] = s.split('-').map(Number); return (Date.UTC(y, m - 1, dd) - Date.UTC(1899, 11, 30)) / 864e5; };
async function gerarXLSX(d, soBuffer = false) {
  if (!window.JSZip) throw new Error('biblioteca JSZip não carregou (precisa de internet na 1ª vez)');
  const D = dadosRDO(d);
  const zip = await JSZip.loadAsync(window.MODELO_RDO_B64, { base64: true }); // modelo embutido em assets.js
  const caminhoPlan = 'xl/worksheets/sheet1.xml';
  const xml = new DOMParser().parseFromString(await zip.file(caminhoPlan).async('string'), 'application/xml');
  const sheetData = xml.getElementsByTagNameNS(NS, 'sheetData')[0];
  const el = (tag) => xml.createElementNS(NS, tag);
  function celula(ref) {
    const [, L, R] = ref.match(/^([A-Z]+)(\d+)$/); const rn = +R;
    let row = [...sheetData.children].find(r => +r.getAttribute('r') === rn);
    if (!row) { row = el('row'); row.setAttribute('r', rn); const dep = [...sheetData.children].find(r => +r.getAttribute('r') > rn); sheetData.insertBefore(row, dep || null); }
    let c = [...row.children].find(x => x.getAttribute('r') === ref);
    if (!c) { c = el('c'); c.setAttribute('r', ref); const dep = [...row.children].find(x => colNum(x.getAttribute('r').replace(/\d+/g, '')) > colNum(L)); row.insertBefore(c, dep || null); }
    return c;
  }
  function set(ref, v, formula) {
    const c = celula(ref);
    // se a célula é a "mestra" de uma fórmula compartilhada, desfaz o compartilhamento nas dependentes
    const fv = c.getElementsByTagNameNS(NS, 'f')[0];
    if (fv && fv.getAttribute('t') === 'shared' && fv.hasAttribute('ref')) {
      const si = fv.getAttribute('si');
      [...xml.getElementsByTagNameNS(NS, 'f')].filter(f => f !== fv && f.getAttribute('t') === 'shared' && f.getAttribute('si') === si).forEach(f => f.parentNode.removeChild(f));
    }
    while (c.firstChild) c.removeChild(c.firstChild);
    c.removeAttribute('t'); c.removeAttribute('vm'); c.removeAttribute('cm');
    if (formula) { const f = el('f'); f.textContent = formula; c.appendChild(f); }
    if (v === null || v === undefined || v === '') return;
    if (typeof v === 'number') { const x = el('v'); x.textContent = String(v); c.appendChild(x); }
    else if (formula) { c.setAttribute('t', 'str'); const x = el('v'); x.textContent = String(v); c.appendChild(x); }
    else { c.setAttribute('t', 'inlineStr'); const is = el('is'), t = el('t'); t.setAttribute('xml:space', 'preserve'); t.textContent = String(v); is.appendChild(t); c.appendChild(is); }
  }
  const dt = serialExcel;
  set('K3', D.codigo); set('K5', dt(d)); set('F4', S.config.projeto); set('E7', D.r.responsavel);
  for (let i = 0; i < 11; i++) {
    const a = D.atividades[i], row = 14 + i;
    set('C' + row, a ? a.texto : null); set('I' + row, a && a.inicio ? dt(a.inicio) : (a ? '-' : null));
    set('J' + row, a ? (a.fim ? dt(a.fim) : '-') : null); set('K' + row, a ? a.dec : null); set('L' + row, a ? a.eftv : null);
  }
  for (let i = 0; i < 5; i++) { set('C' + (26 + i), D.ocorr[i] || null); set('C' + (33 + i), D.desc[i] || null); }
  if (D.ocorr.length > 5) set('C30', D.ocorr.slice(4).join(' / '));
  if (D.desc.length > 5) set('C37', D.desc.slice(4).join(' / '));
  for (let i = 0; i < 11; i++) { const m = D.mats[i]; set('C' + (41 + i), m ? m.desc : null); set('G' + (41 + i), m ? (num(m.qtd) || m.qtd) : null); }
  D.equipe.forEach((e, i) => {
    set('H' + (40 + i), e.funcao); set('K' + (40 + i), e.efetivo); set('L' + (40 + i), e.real);
    set('H' + (46 + i), e.funcao); set('J' + (46 + i), e.nomes.join('; ') || null);
  });
  set('K51', D.equipe.reduce((s, e) => s + e.efetivo, 0), 'SUM(K40:K44)');
  set('L51', D.equipe.reduce((s, e) => s + e.real, 0), 'SUM(L40:L44)');
  set('B54', S.config.assinatura);
  set('K61', D.codigo, 'K3'); set('K63', dt(d), 'K5');

  // fotos do anexo (até 6), mantendo proporção dentro de cada quadro
  const imgs = D.r.imagens.slice(0, 6);
  if (imgs.length) {
    const colW = {}; [...xml.getElementsByTagNameNS(NS, 'col')].forEach(c => { for (let i = +c.getAttribute('min'); i <= +c.getAttribute('max'); i++) colW[i] = +c.getAttribute('width'); });
    const rowH = {}; [...sheetData.children].forEach(r => { if (r.getAttribute('ht')) rowH[+r.getAttribute('r')] = +r.getAttribute('ht'); });
    const larg = c => Math.trunc(((colW[c + 1] || 8.43) * 7 + 5));   // px (c = índice 0)
    const alt = r => (rowH[r + 1] || 15) * 96 / 72;                    // px (r = índice 0)
    const quadros = [[1, 72, 7, 83], [7, 72, 12, 83], [1, 84, 7, 95], [7, 84, 12, 95], [1, 96, 7, 107], [7, 96, 12, 107]];
    const pDraw = 'xl/drawings/drawing1.xml', pRels = 'xl/drawings/_rels/drawing1.xml.rels';
    let draw = await zip.file(pDraw).async('string'), rels = await zip.file(pRels).async('string');
    const EMU = 9525; let anchors = '';
    for (let i = 0; i < imgs.length; i++) {
      const [c0, r0, c1, r1] = quadros[i];
      let W = 0, H = 0; for (let c = c0; c < c1; c++) W += larg(c); for (let r = r0; r < r1; r++) H += alt(r);
      const { w, h } = await tamanhoImg(imgs[i]); const k = Math.min((W - 12) / w, (H - 12) / h);
      const pw = w * k, ph = h * k, offX = (W - pw) / 2, offY = (H - ph) / 2;
      const rid = 'rIdFoto' + (i + 1), nome = `foto_rdo_${i + 1}.jpeg`;
      zip.file('xl/media/' + nome, imgs[i].split(',')[1], { base64: true });
      rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${nome}"/></Relationships>`);
      anchors += `<xdr:oneCellAnchor><xdr:from><xdr:col>${c0}</xdr:col><xdr:colOff>${Math.round(offX * EMU)}</xdr:colOff><xdr:row>${r0}</xdr:row><xdr:rowOff>${Math.round(offY * EMU)}</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(pw * EMU)}" cy="${Math.round(ph * EMU)}"/>`
        + `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${100 + i}" name="Imagem RDO ${i + 1}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>`
        + `<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>`
        + `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(pw * EMU)}" cy="${Math.round(ph * EMU)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
    }
    zip.file(pDraw, draw.replace('</xdr:wsDr>', anchors + '</xdr:wsDr>'));
    zip.file(pRels, rels);
    let ct = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="jpeg"/i.test(ct)) ct = ct.replace('<Default ', '<Default Extension="jpeg" ContentType="image/jpeg"/><Default ');
    zip.file('[Content_Types].xml', ct);
  }

  zip.file(caminhoPlan, new XMLSerializer().serializeToString(xml));
  // remove a cadeia de cálculo (as fórmulas mudaram) e pede recálculo ao abrir
  zip.remove('xl/calcChain.xml');
  let wbRels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  zip.file('xl/_rels/workbook.xml.rels', wbRels.replace(/<Relationship [^>]*calcChain[^>]*\/>/, ''));
  let ct2 = await zip.file('[Content_Types].xml').async('string');
  zip.file('[Content_Types].xml', ct2.replace(/<Override [^>]*calcChain[^>]*\/>/, ''));
  let wbx = await zip.file('xl/workbook.xml').async('string');
  zip.file('xl/workbook.xml', /<calcPr[^>]*fullCalcOnLoad/.test(wbx) ? wbx : wbx.replace(/<calcPr/, '<calcPr fullCalcOnLoad="1"'));
  const buf = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  if (soBuffer) return buf;
  baixar(blob, D.codigo + '.xlsx'); guardarCopia(D.codigo + '.xlsx', blob);
  toast('XLSX gerado: ' + D.codigo + '.xlsx');
}

// PDF idêntico ao modelo: o servidor abre o XLSX preenchido no Excel e exporta em PDF.
// Sem servidor/Excel, cai na versão desenhada pelo próprio app (parecida, não idêntica).
async function gerarPDF(d) {
  const codigo = codigoRDO(d);
  try {
    toast('Gerando PDF pelo Excel…');
    const buf = await gerarXLSX(d, true);
    const r = await fetch('api/pdf', { method: 'POST', body: new Blob([buf]), signal: AbortSignal.timeout(90000) });
    if (!r.ok) throw new Error('servidor ' + r.status);
    const blob = await r.blob();
    if (blob.type !== 'application/pdf') throw new Error('resposta inválida');
    baixar(blob, codigo + '.pdf'); guardarCopia(codigo + '.pdf', blob);
    toast('PDF gerado: ' + codigo + '.pdf');
  } catch (e) {
    console.warn('PDF pelo Excel indisponível:', e);
    await gerarPDFSimples(d);
    toast('PDF gerado no formato do modelo');
  }
}
// PDF sem Excel (site/celular): a página do modelo vira fundo (imagem) e cada campo é escrito na posição
// exata da célula do MODELO_RDO.xlsx (mapa em assets.js, medido no PDF gerado pelo próprio Excel)
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dataCurta = s => s ? `${s.slice(8, 10)}/${MESES_CURTOS[+s.slice(5, 7) - 1]}` : '';
const numBR = v => (Math.round(v * 100) / 100).toString().replace('.', ',');
const diasTxt = v => v === '' || v == null ? '' : typeof v === 'number' ? v.toFixed(2).replace('.', ',') + ' DIAS' : String(v);
async function gerarPDFSimples(d) {
  if (!window.jspdf) throw new Error('biblioteca jsPDF não carregou (precisa de internet na 1ª vez)');
  const L = window.RDO_LAYOUT; if (!L || !window.RDO_FUNDO1) throw new Error('modelo do PDF não carregou (recarregue a página)');
  const D = dadosRDO(d);
  const { jsPDF } = window.jspdf;
  const [PW, PH] = L.pagina;
  const doc = new jsPDF({ unit: 'pt', format: [PW, PH] });
  const escreve = (ref, pag, v) => {
    const e = L.campos[ref + '@' + pag]; if (!e || v === null || v === undefined || v === '') return;
    let [x, y, fs, al, larg, neg] = e; let txt = String(v); let tam = fs * 0.97;
    doc.setFont('helvetica', neg ? 'bold' : 'normal'); doc.setTextColor(0);
    const max = larg - 4; doc.setFontSize(tam);
    while (doc.getTextWidth(txt) > max && tam > fs * 0.62) { tam -= 0.25; doc.setFontSize(tam); }
    if (doc.getTextWidth(txt) > max) { while (txt.length > 1 && doc.getTextWidth(txt + '…') > max) txt = txt.slice(0, -1); txt += '…'; }
    // célula alinhada à esquerda/centro: o texto começa/centra onde o Excel o colocou
    doc.text(txt, x, y, { align: al === 'c' ? 'center' : al === 'r' ? 'right' : 'left', baseline: 'alphabetic' });
  };
  // página 1
  doc.addImage(window.RDO_FUNDO1, 'JPEG', 0, 0, PW, PH);
  escreve('K3', 1, D.codigo); escreve('K5', 1, fmt(d)); escreve('F4', 1, S.config.projeto); escreve('E7', 1, D.r.responsavel);
  for (let i = 0; i < 11; i++) {
    const a = D.atividades[i], row = 14 + i; if (!a) continue;
    escreve('C' + row, 1, a.texto); escreve('I' + row, 1, a.inicio ? dataCurta(a.inicio) : '-');
    escreve('J' + row, 1, a.fim ? dataCurta(a.fim) : '-'); escreve('K' + row, 1, diasTxt(a.dec)); escreve('L' + row, 1, diasTxt(a.eftv));
  }
  const ocorr = D.ocorr.length > 5 ? [...D.ocorr.slice(0, 4), D.ocorr.slice(4).join(' / ')] : D.ocorr;
  const desc = D.desc.length > 5 ? [...D.desc.slice(0, 4), D.desc.slice(4).join(' / ')] : D.desc;
  for (let i = 0; i < 5; i++) { escreve('C' + (26 + i), 1, ocorr[i]); escreve('C' + (33 + i), 1, desc[i]); }
  for (let i = 0; i < 11; i++) { const m = D.mats[i]; if (!m) continue; escreve('C' + (41 + i), 1, m.desc); escreve('G' + (41 + i), 1, m.qtd); }
  D.equipe.forEach((e, i) => {
    escreve('H' + (40 + i), 1, e.funcao); escreve('K' + (40 + i), 1, numBR(e.efetivo)); escreve('L' + (40 + i), 1, numBR(e.real));
    escreve('J' + (46 + i), 1, e.nomes.join('; '));
  });
  escreve('K51', 1, numBR(D.equipe.reduce((s, e) => s + e.efetivo, 0))); escreve('L51', 1, numBR(D.equipe.reduce((s, e) => s + e.real, 0)));
  escreve('B54', 1, S.config.assinatura);
  // página 2 (anexo)
  doc.addPage([PW, PH]); doc.addImage(window.RDO_FUNDO2, 'JPEG', 0, 0, PW, PH);
  escreve('K61', 2, D.codigo); escreve('K63', 2, fmt(d)); escreve('F4', 2, S.config.projeto); escreve('E7', 2, D.r.responsavel);
  const imgs = D.r.imagens.slice(0, 6);
  for (let i = 0; i < imgs.length; i++) {
    const [bx, by, bw, bh] = L.fotos[i]; const { w, h } = await tamanhoImg(imgs[i]); const s = Math.min((bw - 8) / w, (bh - 8) / h);
    doc.addImage(imgs[i], 'JPEG', bx + (bw - w * s) / 2, by + (bh - h * s) / 2, w * s, h * s);
  }
  const blob = doc.output('blob');
  baixar(blob, D.codigo + '.pdf'); guardarCopia(D.codigo + '.pdf', blob);
  toast('PDF gerado: ' + D.codigo + '.pdf');
}window.gerarXLSX = gerarXLSX;

// =========================================================
// início
// =========================================================
$('#btnVoltar').onclick = () => { location.hash = '#home'; };
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') fecharModal(); });
window.addEventListener('hashchange', rota);
carregar().then(rota);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });
