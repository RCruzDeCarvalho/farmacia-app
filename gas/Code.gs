/**
 * Farmácia de Casa — medicamentos da família, validades e lista de compras.
 * App web sobre Google Sheets, publicada automaticamente pelo GitHub Actions (pasta gas/ do repositório farmacia-app).
 *
 * Na primeira vez, correr a função configurar() no editor do Apps Script para dar as autorizações
 * e criar a folha "Farmácia de Casa" no Drive. A app pede depois para escolher o código da casa.
 */

const NOME_APP = 'Farmácia de Casa';
const COR = '#2f6f5e';
const PASTA_APPS_ID = '1wdgMJjSIzWr6DU_dIVQS-k2Qc2QPKIGE'; // O meu disco › Apps. A pasta da farmácia fica lá dentro.

const MED_COLS = [
  ['id', 'ID'], ['name', 'Nome'], ['active', 'Substância activa'], ['dose', 'Dosagem'], ['form', 'Forma'],
  ['cat', 'Categoria'], ['who', 'Para quem'], ['qty', 'Quantidade'], ['unit', 'Unidade'], ['min', 'Mínimo'],
  ['exp', 'Validade'], ['opened', 'Aberto em'], ['afterOpen', 'Dias após abrir'], ['loc', 'Local'],
  ['leaflet', 'Folheto'], ['notes', 'Notas'], ['photo', 'Foto'], ['status', 'Estado'],
  ['updatedAt', 'Actualizado em'], ['updatedBy', 'Actualizado por']
];
const MED_EDITAVEIS = ['name', 'active', 'dose', 'form', 'cat', 'who', 'qty', 'unit', 'min', 'exp', 'opened',
  'afterOpen', 'loc', 'leaflet', 'notes', 'status'];

const COMPRA_COLS = [
  ['id', 'ID'], ['name', 'Artigo'], ['qty', 'Quantidade'], ['who', 'Para quem'], ['notes', 'Notas'],
  ['med', 'Medicamento'], ['by', 'Pedido por'], ['at', 'Pedido em'], ['done', 'Comprado em']
];

const DOC_COLS = [
  ['id', 'ID'], ['who', 'Pessoa'], ['type', 'Tipo'], ['title', 'Título'], ['date', 'Data'], ['until', 'Válida até'],
  ['notes', 'Notas'], ['files', 'Ficheiros'], ['updatedAt', 'Actualizado em'], ['updatedBy', 'Actualizado por'],
  ['rxNum', 'N.º da receita'], ['rxAccess', 'Código de acesso'], ['rxOption', 'Código de opção'],
  ['lines', 'Linhas da receita'], ['resDate', 'Data do resultado'], ['resText', 'Resultado']
];
// "Linhas da receita" guarda em JSON um medicamento por linha: nome, descrição, posologia, quantidade, validade e encargos.
const DOC_EDITAVEIS = ['who', 'type', 'title', 'date', 'until', 'notes', 'rxNum', 'rxAccess', 'rxOption', 'lines', 'resDate', 'resText'];
const CONS_COLS = [
  ['id', 'ID'], ['who', 'Pessoa'], ['date', 'Data'], ['time', 'Hora'], ['what', 'Especialidade ou médico'], ['place', 'Local'],
  ['notes', 'Notas'], ['status', 'Estado'], ['updatedAt', 'Actualizado em'], ['updatedBy', 'Actualizado por'],
  ['kind', 'Tipo de evento']
];
const CONS_EDITAVEIS = ['who', 'date', 'time', 'what', 'place', 'notes', 'status', 'kind'];
// Vacinas: Administrada (dia em que foi dada), Marcada (dia e hora) ou Futura (janela "de… até…", como no boletim do SNS).
const VAC_COLS = [
  ['id', 'ID'], ['who', 'Pessoa'], ['name', 'Vacina'], ['status', 'Estado'], ['date', 'Data'], ['until', 'Até'], ['time', 'Hora'],
  ['place', 'Local'], ['lot', 'Lote'], ['notes', 'Notas'], ['updatedAt', 'Actualizado em'], ['updatedBy', 'Actualizado por']
];
const VAC_EDITAVEIS = ['who', 'name', 'status', 'date', 'until', 'time', 'place', 'lot', 'notes'];

const DEF_INICIAIS = {
  pessoas: 'Ricardo, Leonor, Maria Inês, Santiago, Maria Clara, Maria Carmen, Xavier',
  categorias: 'Dor e febre, Constipação, tosse e alergias, Estômago e intestinos, Pele, feridas e primeiros socorros, ' +
    'Olhos, ouvidos e boca, Vitaminas e suplementos, Medicação habitual, Material (termómetro, seringas…), Outros',
  locais: 'Armário da farmácia, Frigorífico, Mala de viagem, Carro',
  formas: 'Comprimidos, Cápsulas, Xarope, Gotas, Saquetas, Pomada ou creme, Spray, Supositórios, Ampolas, Material, Outra',
  tiposDoc: 'Receita, Exame, Análises, Relatório, Declaração, Outro',
  unidades: 'caixas, comprimidos, cápsulas, saquetas, frascos, embalagens, ampolas, tubos, unidades',
  diasAviso: '60',
  emails: ''
};
// Nas listas das Definições os itens separam-se por vírgulas, mas alguns nomes de categoria têm vírgulas.
// Por isso guardam-se separados por " | " e só a lista inicial acima usa a divisão especial.
const CATEGORIAS_INICIAIS = ['Dor e febre', 'Constipação, tosse e alergias', 'Estômago e intestinos',
  'Pele, feridas e primeiros socorros', 'Olhos, ouvidos e boca', 'Vitaminas e suplementos', 'Medicação habitual',
  'Material (termómetro, seringas…)', 'Outros'];

/* ================= INSTALAÇÃO ================= */

/** Correr UMA vez no editor: dá as autorizações e cria a folha e as pastas no Drive. */
function configurar() {
  const ss = folha_();
  pastaFilha_('Fotografias'); pastaFilha_('Folhetos');
  // O próprio projecto do Apps Script também vai para Apps › Farmácia de Casa
  try { DriveApp.getFileById(ScriptApp.getScriptId()).moveTo(pastaBase_()); } catch (e) { Logger.log('Não consegui mover o script: ' + e.message); }
  Logger.log('Pronto. Folha: ' + ss.getUrl());
  Logger.log('Abre agora a app e escolhe o código da casa.');
}

function props_() { return PropertiesService.getScriptProperties(); }

function pastaBase_() {
  const p = props_(), id = p.getProperty('pastaBase');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  let pai;
  try { pai = DriveApp.getFolderById(PASTA_APPS_ID); } catch (e) { pai = DriveApp.getRootFolder(); }
  const it = pai.getFoldersByName(NOME_APP);
  const f = it.hasNext() ? it.next() : pai.createFolder(NOME_APP);
  p.setProperty('pastaBase', f.getId());
  return f;
}

function pastaFilha_(nome) {
  const p = props_(), chave = 'pasta:' + nome, id = p.getProperty(chave);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { } }
  const base = pastaBase_(), it = base.getFoldersByName(nome);
  const f = it.hasNext() ? it.next() : base.createFolder(nome);
  p.setProperty(chave, f.getId());
  return f;
}

function cabecalho_(sh, nomes) {
  sh.getRange(1, 1, 1, nomes.length).setValues([nomes]).setFontWeight('bold').setBackground(COR).setFontColor('#ffffff');
  sh.getRange(1, 1, 500, nomes.length).setNumberFormat('@');
  sh.setFrozenRows(1);
}

/** Junta ao fim do cabeçalho as colunas que versões novas da app acrescentaram. */
function garantirColunas_(sh, cols) {
  const n = Math.max(1, sh.getLastColumn());
  const head = sh.getRange(1, 1, 1, n).getValues()[0].map(String);
  const faltam = cols.map(c => c[1]).filter(h => head.indexOf(h) < 0);
  if (!faltam.length) return;
  const c0 = head.filter(String).length + 1;
  sh.getRange(1, c0, 1, faltam.length).setValues([faltam]).setFontWeight('bold').setBackground(COR).setFontColor('#ffffff');
  sh.getRange(2, c0, 499, faltam.length).setNumberFormat('@');
}

function folha_() {
  const p = props_();
  let ss = null;
  const id = p.getProperty('folhaId');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    const lock = LockService.getScriptLock(); lock.waitLock(30000);
    try {
      const id2 = p.getProperty('folhaId');
      if (id2) { try { ss = SpreadsheetApp.openById(id2); } catch (e) { ss = null; } }
      if (!ss) {
        ss = SpreadsheetApp.create(NOME_APP);
        DriveApp.getFileById(ss.getId()).moveTo(pastaBase_());
        p.setProperty('folhaId', ss.getId());
      }
    } finally { lock.releaseLock(); }
  }
  if (!ss.getSheetByName('Medicamentos')) {
    const sh = ss.getSheets()[0].getName() === 'Sheet1' || ss.getSheets()[0].getName() === 'Folha1'
      ? ss.getSheets()[0].setName('Medicamentos') : ss.insertSheet('Medicamentos');
    cabecalho_(sh, MED_COLS.map(c => c[1]));
    sh.setFrozenColumns(2);
  }
  if (!ss.getSheetByName('Compras')) cabecalho_(ss.insertSheet('Compras'), COMPRA_COLS.map(c => c[1]));
  if (!ss.getSheetByName('Historico')) cabecalho_(ss.insertSheet('Historico'), ['Data', 'ID', 'Alteração', 'Quem']);
  if (!ss.getSheetByName('Documentos')) cabecalho_(ss.insertSheet('Documentos'), DOC_COLS.map(c => c[1]));
  garantirColunas_(ss.getSheetByName('Documentos'), DOC_COLS);
  if (!ss.getSheetByName('Consultas')) cabecalho_(ss.insertSheet('Consultas'), CONS_COLS.map(c => c[1]));
  garantirColunas_(ss.getSheetByName('Consultas'), CONS_COLS);
  if (!ss.getSheetByName('Vacinas')) cabecalho_(ss.insertSheet('Vacinas'), VAC_COLS.map(c => c[1]));
  garantirColunas_(ss.getSheetByName('Vacinas'), VAC_COLS);
  if (!ss.getSheetByName('Definicoes')) {
    const sh = ss.insertSheet('Definicoes');
    cabecalho_(sh, ['Chave', 'Valor']);
    const linhas = Object.keys(DEF_INICIAIS).map(k => [k, k === 'categorias' ? CATEGORIAS_INICIAIS.join(' | ') : DEF_INICIAIS[k]]);
    sh.getRange(2, 1, linhas.length, 2).setValues(linhas);
  }
  return ss;
}

/* ================= ACESSO ================= */

function hash_(s) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'farmacia:' + String(s).trim(), Utilities.Charset.UTF_8);
  return b.map(x => ('0' + (x & 255).toString(16)).slice(-2)).join('');
}

/** Sem código: diz só se a app já tem código escolhido. */
function estado() {
  return { configurado: !!props_().getProperty('codigoHash'), nome: NOME_APP };
}

/** Primeira entrada: escolher o código da casa. Só funciona enquanto não houver código. */
function definirCodigo(codigo, quem) {
  codigo = String(codigo || '').trim();
  if (codigo.length < 4) throw new Error('O código tem de ter pelo menos 4 caracteres.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (props_().getProperty('codigoHash')) throw new Error('JA_CONFIGURADO');
    props_().setProperty('codigoHash', hash_(codigo));
    registar_('—', 'Código da casa escolhido', quem);
  } finally { lock.releaseLock(); }
  return getData(codigo);
}

function verificar_(pin) {
  const h = props_().getProperty('codigoHash');
  if (!h || hash_(pin) !== h) throw new Error('CODIGO_ERRADO');
}

/** Mudar o código (nas Definições). */
function mudarCodigo(pin, novo, quem) {
  verificar_(pin);
  novo = String(novo || '').trim();
  if (novo.length < 4) throw new Error('O código novo tem de ter pelo menos 4 caracteres.');
  props_().setProperty('codigoHash', hash_(novo));
  registar_('—', 'Código da casa mudado', quem);
  return true;
}

/* ================= APP WEB ================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(NOME_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function texto_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Europe/Lisbon', 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v);
}
function agora_() { return Utilities.formatDate(new Date(), 'Europe/Lisbon', 'dd/MM/yyyy HH:mm'); }
function num_(v) { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; }

function ler_(sh, cols) {
  if (!sh || sh.getLastRow() < 2) return [];
  const vals = sh.getDataRange().getValues();
  const head = vals[0].map(String);
  const idx = cols.map(c => head.indexOf(c[1]));
  const out = [];
  for (let i = 1; i < vals.length; i++) {
    const row = vals[i];
    if (idx[0] < 0 || !row[idx[0]]) continue;
    const o = {};
    cols.forEach((c, j) => { o[c[0]] = idx[j] >= 0 ? texto_(row[idx[j]]) : ''; });
    out.push(o);
  }
  return out;
}

function lerDefinicoes_(ss) {
  const sh = ss.getSheetByName('Definicoes');
  const d = Object.assign({}, DEF_INICIAIS, { categorias: CATEGORIAS_INICIAIS.join(' | ') });
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(r => { if (r[0]) d[String(r[0])] = String(r[1]); });
  const lista = (s, sep) => String(s || '').split(sep).map(x => x.trim()).filter(Boolean);
  return {
    pessoas: lista(d.pessoas, /\s*,\s*/),
    categorias: lista(d.categorias, /\s*\|\s*/),
    locais: lista(d.locais, /\s*,\s*/),
    formas: lista(d.formas, /\s*,\s*/),
    unidades: lista(d.unidades, /\s*,\s*/),
    tiposDoc: lista(d.tiposDoc, /\s*,\s*/),
    diasAviso: num_(d.diasAviso) || 60,
    emails: d.emails || '',
    emailSemanal: ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'avisoSemanal')
  };
}

function lerTudo_() {
  const ss = folha_();
  const meds = ler_(ss.getSheetByName('Medicamentos'), MED_COLS).map(m => {
    m.qty = num_(m.qty); m.min = num_(m.min); m.afterOpen = num_(m.afterOpen);
    return m;
  });
  const compras = ler_(ss.getSheetByName('Compras'), COMPRA_COLS).filter(c => !c.done);
  const h = ss.getSheetByName('Historico');
  const hv = h.getLastRow() > 1 ? h.getRange(Math.max(2, h.getLastRow() - 299), 1, Math.min(300, h.getLastRow() - 1), 4).getValues() : [];
  const hist = hv.reverse().map(x => ({ at: x[0] instanceof Date ? x[0].getTime() : Date.parse(x[0]) || 0, id: String(x[1]), txt: String(x[2]), by: String(x[3]) }));
  const docs = ler_(ss.getSheetByName('Documentos'), DOC_COLS);
  const consultas = ler_(ss.getSheetByName('Consultas'), CONS_COLS);
  const vacinas = ler_(ss.getSheetByName('Vacinas'), VAC_COLS);
  return { meds, compras, docs, consultas, vacinas, hist, defs: lerDefinicoes_(ss), folha: ss.getUrl(), pasta: pastaBase_().getUrl() };
}

function getData(pin) {
  verificar_(pin);
  try { importarPendentes_(); } catch (e) { Logger.log('Importação: ' + e.message); }
  return lerTudo_();
}

/**
 * Importação única: um ficheiro JSON "Importar consultas…" ou "Importar vacinas…" posto na pasta da app
 * ({consultas:[…]} ou {vacinas:[…]}) é lido, o que ainda não existe entra na folha, e o ficheiro vai para o lixo.
 * Assim os dados de saúde nunca passam pelo repositório.
 */
const IMPORTAR_ = [
  { prefixo: 'Importar consultas', chaveJson: 'consultas', folha: 'Consultas', cols: CONS_COLS, id: 'CST', estado: 'Feita', nome: 'consultas',
    chave: c => [c.who, c.date, c.time || '', c.kind || '', c.what || ''].join('|') },
  { prefixo: 'Importar vacinas', chaveJson: 'vacinas', folha: 'Vacinas', cols: VAC_COLS, id: 'VAC', estado: 'Administrada', nome: 'vacinas',
    chave: c => [c.who, c.name, c.status || 'Administrada', c.date || '', c.until || ''].join('|') }
];
function importarPendentes_() {
  IMPORTAR_.forEach(cfg => {
    const it = pastaBase_().searchFiles('title contains "' + cfg.prefixo + '" and trashed = false');
    while (it.hasNext()) {
      const f = it.next();
      let dados;
      try { dados = JSON.parse(f.getBlob().getDataAsString('UTF-8')); } catch (e) { continue; }
      const lista = (dados && dados[cfg.chaveJson]) || [];
      const lock = LockService.getScriptLock(); lock.waitLock(30000);
      try {
        const sh = folha_().getSheetByName(cfg.folha);
        const ja = {};
        ler_(sh, cfg.cols).forEach(c => { ja[cfg.chave(c)] = 1; });
        const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
        let n = 0, max = 0;
        if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(x => { const k = parseInt(String(x[0]).replace(/^\D+-/, ''), 10); if (k > max) max = k; });
        const linhas = [];
        lista.forEach(c => {
          const o = Object.assign({ status: cfg.estado }, c);
          const k = cfg.chave(o);
          if (ja[k]) return; ja[k] = 1;
          Object.assign(o, { id: cfg.id + '-' + ('00' + (++max)).slice(-3), updatedAt: agora_(), updatedBy: 'Importação SNS 24' });
          linhas.push(head.map(h => { const col = cfg.cols.find(x => x[1] === h); return col ? String(o[col[0]] == null ? '' : o[col[0]]) : ''; }));
          n++;
        });
        if (linhas.length) sh.getRange(sh.getLastRow() + 1, 1, linhas.length, head.length).setNumberFormat('@').setValues(linhas);
        registar_('—', 'Importadas ' + n + ' ' + cfg.nome + ' (' + (dados.origem || f.getName()) + ')', 'Importação');
      } finally { lock.releaseLock(); }
      f.setTrashed(true);
    }
  });
}

function registar_(id, txt, quem) {
  folha_().getSheetByName('Historico').appendRow([new Date(), id, txt, quem || 'Alguém de casa']);
}

function linhaDe_(sh, id) {
  if (sh.getLastRow() < 2) return -1;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function escrever_(sh, cols, row, k, v) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const c = cols.find(x => x[0] === k);
  const col = c ? head.indexOf(c[1]) + 1 : 0;
  if (col > 0) sh.getRange(row, col).setNumberFormat('@').setValue(String(v === null || v === undefined ? '' : v).slice(0, 2000));
}

function proximoId_(sh, prefixo) {
  let m = 0;
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(x => {
    const n = parseInt(String(x[0]).replace(/^\D+-/, ''), 10); if (n > m) m = n;
  });
  return prefixo + '-' + ('00' + (m + 1)).slice(-3);
}

function linhaNova_(sh, cols, o) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const line = head.map(hd => { const c = cols.find(x => x[1] === hd); return c ? String(o[c[0]] === undefined || o[c[0]] === null ? '' : o[c[0]]).slice(0, 2000) : ''; });
  sh.getRange(sh.getLastRow() + 1, 1, 1, line.length).setNumberFormat('@').setValues([line]);
}

/* ================= MEDICAMENTOS ================= */

function novoMedicamento(pin, doc, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let id;
  try {
    const sh = folha_().getSheetByName('Medicamentos');
    id = proximoId_(sh, 'MED');
    const o = { status: 'Em casa' };
    MED_EDITAVEIS.forEach(k => { if (doc && doc[k] !== undefined) o[k] = doc[k]; });
    Object.assign(o, { id, updatedAt: agora_(), updatedBy: quem || '' });
    linhaNova_(sh, MED_COLS, o);
    registar_(id, 'Novo: ' + (o.name || '') + (o.qty !== undefined && o.qty !== '' ? ' (' + o.qty + ' ' + (o.unit || '') + ')' : ''), quem);
  } finally { lock.releaseLock(); }
  return { id, data: lerTudo_() };
}

function guardarMedicamento(pin, id, patch, txt, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Medicamentos');
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    Object.keys(patch || {}).forEach(k => { if (MED_EDITAVEIS.indexOf(k) >= 0) escrever_(sh, MED_COLS, row, k, patch[k]); });
    escrever_(sh, MED_COLS, row, 'updatedAt', agora_());
    escrever_(sh, MED_COLS, row, 'updatedBy', quem || '');
    registar_(id, txt || 'Ficha alterada', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/** Tomar ou repor: soma delta à quantidade. Se chegar a 0 passa a "Acabou". */
function ajustarQuantidade(pin, id, delta, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Medicamentos');
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const qcol = head.indexOf('Quantidade') + 1, scol = head.indexOf('Estado') + 1;
    const atual = num_(sh.getRange(row, qcol).getValue()) || 0;
    const novo = Math.max(0, Math.round((atual + Number(delta || 0)) * 100) / 100);
    escrever_(sh, MED_COLS, row, 'qty', novo);
    const est = String(sh.getRange(row, scol).getValue());
    if (novo === 0 && est !== 'Deitado fora') escrever_(sh, MED_COLS, row, 'status', 'Acabou');
    if (novo > 0 && est === 'Acabou') escrever_(sh, MED_COLS, row, 'status', 'Em casa');
    escrever_(sh, MED_COLS, row, 'updatedAt', agora_());
    escrever_(sh, MED_COLS, row, 'updatedBy', quem || '');
    registar_(id, (delta < 0 ? 'Retirado ' + (-delta) : 'Reposto ' + delta) + ' (fica ' + novo + ')', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/* ================= LISTA DE COMPRAS ================= */

function juntarCompra(pin, doc, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Compras');
    const id = proximoId_(sh, 'CMP');
    linhaNova_(sh, COMPRA_COLS, {
      id, name: doc.name || '', qty: doc.qty || '', who: doc.who || '', notes: doc.notes || '', med: doc.med || '',
      by: quem || '', at: agora_(), done: ''
    });
    registar_(id, 'Na lista de compras: ' + (doc.name || ''), quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

function guardarCompra(pin, id, patch, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Compras');
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    ['name', 'qty', 'who', 'notes'].forEach(k => { if (patch && patch[k] !== undefined) escrever_(sh, COMPRA_COLS, row, k, patch[k]); });
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/** Comprado: sai da lista. Se estiver ligado a um medicamento, soma a quantidade comprada ao stock. */
function marcarComprado(pin, id, qtdComprada, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let med = '', nome = '';
  try {
    const ss = folha_(), sh = ss.getSheetByName('Compras');
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    const o = ler_(sh, COMPRA_COLS).find(c => c.id === id) || {};
    med = o.med; nome = o.name;
    escrever_(sh, COMPRA_COLS, row, 'done', agora_());
    registar_(id, 'Comprado: ' + nome, quem);
  } finally { lock.releaseLock(); }
  const q = num_(qtdComprada);
  if (med && q) return ajustarQuantidade(pin, med, q, quem);
  return lerTudo_();
}

function tirarCompra(pin, id, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Compras');
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    const nome = String(sh.getRange(row, 2).getValue());
    sh.deleteRow(row);
    registar_(id, 'Tirado da lista de compras: ' + nome, quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/* ================= FOTOGRAFIAS (privadas) ================= */
// Na coluna Foto ficam pares "idGrande:idMiniatura" separados por vírgulas.
// Os ficheiros não são partilhados. A app pede-os ao script, que os devolve em base64.

function blob_(dataUrl, nome) {
  const m = String(dataUrl || '').match(/^data:([\w/.+-]+);base64,(.*)$/);
  if (!m || m[2].length > 20000000) throw new Error('Ficheiro inválido ou demasiado grande.');
  return Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], nome);
}

function pares_(v) {
  return String(v || '').split(',').map(x => x.trim()).filter(x => /^[\w-]{20,}:[\w-]{20,}$/.test(x));
}

function adicionarFoto(pin, id, grande, mini, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Medicamentos');
  if (linhaDe_(sh, id) < 0) throw new Error('Não encontrei ' + id);
  const pasta = pastaFilha_('Fotografias');
  const carimbo = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH.mm.ss');
  const g = pasta.createFile(blob_(grande, id + ' ' + carimbo + '.jpg'));
  const p = pasta.createFile(blob_(mini, id + ' ' + carimbo + ' (miniatura).jpg'));
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let lista;
  try {
    const row = linhaDe_(sh, id);
    lista = pares_(lerCelula_(sh, row, 'photo')).concat(g.getId() + ':' + p.getId());
    escrever_(sh, MED_COLS, row, 'photo', lista.join(','));
    registar_(id, 'Fotografia adicionada', quem);
  } finally { lock.releaseLock(); }
  return { id, photo: lista.join(',') };
}

function lerCelula_(sh, row, k) {
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const col = head.indexOf(MED_COLS.find(c => c[0] === k)[1]) + 1;
  return col > 0 ? String(sh.getRange(row, col).getValue()) : '';
}

function removerFoto(pin, id, par, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Medicamentos');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let lista;
  try {
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    lista = pares_(lerCelula_(sh, row, 'photo')).filter(x => x !== par);
    escrever_(sh, MED_COLS, row, 'photo', lista.join(','));
    registar_(id, 'Fotografia removida', quem);
  } finally { lock.releaseLock(); }
  const pasta = pastaFilha_('Fotografias').getId();
  String(par).split(':').forEach(fid => {
    try { const f = DriveApp.getFileById(fid), ps = f.getParents(); while (ps.hasNext()) if (ps.next().getId() === pasta) { f.setTrashed(true); break; } } catch (e) { }
  });
  return { id, photo: lista.join(',') };
}

/** Recorte ou rotação: troca um par de fotografias por outro, no mesmo lugar da lista, e manda o antigo para o lixo. */
function substituirFoto(pin, id, antigo, grande, mini, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Medicamentos');
  if (linhaDe_(sh, id) < 0) throw new Error('Não encontrei ' + id);
  const pasta = pastaFilha_('Fotografias');
  const carimbo = Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH.mm.ss');
  const g = pasta.createFile(blob_(grande, id + ' ' + carimbo + ' (recorte).jpg'));
  const p = pasta.createFile(blob_(mini, id + ' ' + carimbo + ' (recorte, miniatura).jpg'));
  const novo = g.getId() + ':' + p.getId();
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let lista;
  try {
    const row = linhaDe_(sh, id);
    lista = pares_(lerCelula_(sh, row, 'photo'));
    const i = lista.indexOf(antigo);
    if (i >= 0) lista[i] = novo; else lista.unshift(novo);
    escrever_(sh, MED_COLS, row, 'photo', lista.join(','));
    registar_(id, 'Fotografia recortada', quem);
  } finally { lock.releaseLock(); }
  const pid = pasta.getId();
  String(antigo).split(':').forEach(fid => {
    try { const f = DriveApp.getFileById(fid), ps = f.getParents(); while (ps.hasNext()) if (ps.next().getId() === pid) { f.setTrashed(true); break; } } catch (e) { }
  });
  return { id, photo: lista.join(','), novo };
}

/** Ficheiro privado da app: na pasta das fotografias, na pasta Saúde ou numa subpasta de Saúde. */
function ficheiroPrivado_(fid) {
  const fotos = pastaFilha_('Fotografias').getId(), saude = pastaFilha_('Saúde').getId();
  const f = DriveApp.getFileById(fid), ps = f.getParents();
  while (ps.hasNext()) {
    const p = ps.next(), id = p.getId();
    if (id === fotos || id === saude) return f;
    const avos = p.getParents(); while (avos.hasNext()) if (avos.next().getId() === saude) return f;
  }
  return null;
}

/** Devolve os ficheiros pedidos (imagens ou PDF, só os da app) em data URL. */
function verFotos(pin, ids) {
  verificar_(pin);
  const out = {};
  (ids || []).slice(0, 40).forEach(fid => {
    try {
      const f = ficheiroPrivado_(fid);
      if (f) out[fid] = 'data:' + f.getMimeType() + ';base64,' + Utilities.base64Encode(f.getBlob().getBytes());
    } catch (e) { }
  });
  return out;
}

/* ================= FOLHETOS ================= */
// Os folhetos são documentos públicos (Infarmed), por isso ficam com link de leitura para quem o tiver,
// e assim abrem no telemóvel de qualquer pessoa da casa.

function carregarFolheto(pin, id, dataUrl, nomeOriginal, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Medicamentos');
  const row0 = linhaDe_(sh, id);
  if (row0 < 0) throw new Error('Não encontrei ' + id);
  const nomeMed = lerCelula_(sh, row0, 'name');
  const nome = ('Folheto ' + nomeMed + ' (' + id + ').pdf').replace(/[\\/:*?"<>|]+/g, ' ');
  const f = pastaFilha_('Folhetos').createFile(blob_(dataUrl, nome));
  try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { }
  return guardarMedicamento(pin, id, { leaflet: f.getUrl() }, 'Folheto carregado' + (nomeOriginal ? ': ' + nomeOriginal : ''), quem);
}

/* ================= SAÚDE: DOCUMENTOS E CONSULTAS ================= */
// Ficheiros em Apps › Farmácia de Casa › Saúde › <pessoa>, sem partilha.
// Na coluna Ficheiros: "i:idGrande:idMiniatura" para imagens e "p:id" para PDF, separados por vírgulas.

function pastaSaude_(pessoa) {
  const base = pastaFilha_('Saúde');
  const nome = String(pessoa || 'Sem pessoa').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Sem pessoa';
  const it = base.getFoldersByName(nome);
  return it.hasNext() ? it.next() : base.createFolder(nome);
}

function entradas_(v) { return String(v || '').split(',').map(x => x.trim()).filter(x => /^(r?i:[\w-]{20,}:[\w-]{20,}|r?p:[\w-]{20,})$/.test(x)); }

function lixoEntrada_(e) {
  String(e).split(':').slice(1).forEach(fid => { try { const f = ficheiroPrivado_(fid); if (f) f.setTrashed(true); } catch (x) { } });
}

function novoDocumento(pin, doc, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let id;
  try {
    const sh = folha_().getSheetByName('Documentos');
    id = proximoId_(sh, 'DOC');
    const o = { id, updatedAt: agora_(), updatedBy: quem || '' };
    DOC_EDITAVEIS.forEach(k => { if (doc && doc[k] !== undefined) o[k] = doc[k]; });
    linhaNova_(sh, DOC_COLS, o);
    registar_(id, 'Novo documento: ' + (o.type || '') + ' ' + (o.title || '') + ' (' + (o.who || '') + ')', quem);
  } finally { lock.releaseLock(); }
  return { id, data: lerTudo_() };
}

function guardarDocumento(pin, id, patch, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Documentos'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    Object.keys(patch || {}).forEach(k => { if (DOC_EDITAVEIS.indexOf(k) >= 0) escrever_(sh, DOC_COLS, row, k, patch[k]); });
    escrever_(sh, DOC_COLS, row, 'updatedAt', agora_()); escrever_(sh, DOC_COLS, row, 'updatedBy', quem || '');
    registar_(id, 'Documento alterado', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

function apagarDocumento(pin, id, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Documentos'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    const o = ler_(sh, DOC_COLS).find(d => d.id === id) || {};
    entradas_(o.files).forEach(lixoEntrada_);
    sh.deleteRow(row);
    registar_(id, 'Documento apagado: ' + (o.type || '') + ' ' + (o.title || ''), quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/** f = {grande, mini} para imagens ou {pdf, nome} para PDF. Com f.res, o ficheiro é um resultado do exame. */
function juntarFicheiroDoc(pin, id, f, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Documentos');
  const o = ler_(sh, DOC_COLS).find(d => d.id === id);
  if (!o) throw new Error('Não encontrei ' + id);
  const pasta = pastaSaude_(o.who);
  const base = (id + (f && f.res ? ' Resultado' : '') + ' ' + (o.type || '') + ' ' + (o.title || '') + ' ' + Utilities.formatDate(new Date(), 'Europe/Lisbon', 'yyyy-MM-dd HH.mm.ss')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  let entrada;
  if (f && f.pdf) {
    const p = pasta.createFile(blob_(f.pdf, base + '.pdf'));
    entrada = (f.res ? 'rp:' : 'p:') + p.getId();
  } else {
    const g = pasta.createFile(blob_(f.grande, base + '.jpg'));
    const m = pasta.createFile(blob_(f.mini, base + ' (miniatura).jpg'));
    entrada = (f.res ? 'ri:' : 'i:') + g.getId() + ':' + m.getId();
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let lista;
  try {
    const row = linhaDe_(sh, id);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const col = head.indexOf('Ficheiros') + 1;
    lista = entradas_(sh.getRange(row, col).getValue()).concat(entrada);
    escrever_(sh, DOC_COLS, row, 'files', lista.join(','));
    registar_(id, (f && f.pdf ? 'PDF' : 'Imagem') + (f && f.res ? ' de resultado' : '') + ' junta ao documento', quem);
  } finally { lock.releaseLock(); }
  return { id, files: lista.join(','), entrada };
}

function removerFicheiroDoc(pin, id, entrada, quem) {
  verificar_(pin);
  const sh = folha_().getSheetByName('Documentos');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let lista;
  try {
    const row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    lista = entradas_(sh.getRange(row, head.indexOf('Ficheiros') + 1).getValue()).filter(x => x !== entrada);
    escrever_(sh, DOC_COLS, row, 'files', lista.join(','));
    registar_(id, 'Ficheiro removido do documento', quem);
  } finally { lock.releaseLock(); }
  lixoEntrada_(entrada);
  return { id, files: lista.join(',') };
}

function novaConsulta(pin, doc, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let id;
  try {
    const sh = folha_().getSheetByName('Consultas');
    id = proximoId_(sh, 'CST');
    const o = { id, status: 'Marcada', updatedAt: agora_(), updatedBy: quem || '' };
    CONS_EDITAVEIS.forEach(k => { if (doc && doc[k] !== undefined && doc[k] !== '') o[k] = doc[k]; });
    linhaNova_(sh, CONS_COLS, o);
    registar_(id, 'Consulta marcada: ' + (o.what || '') + ' (' + (o.who || '') + ', ' + (o.date || '') + ')', quem);
  } finally { lock.releaseLock(); }
  return { id, data: lerTudo_() };
}

function guardarConsulta(pin, id, patch, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Consultas'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    Object.keys(patch || {}).forEach(k => { if (CONS_EDITAVEIS.indexOf(k) >= 0) escrever_(sh, CONS_COLS, row, k, patch[k]); });
    escrever_(sh, CONS_COLS, row, 'updatedAt', agora_()); escrever_(sh, CONS_COLS, row, 'updatedBy', quem || '');
    registar_(id, 'Consulta alterada' + (patch && patch.status ? ': ' + patch.status : ''), quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

function apagarConsulta(pin, id, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Consultas'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    sh.deleteRow(row);
    registar_(id, 'Consulta apagada', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/* ================= VACINAS ================= */

function descVacina_(o) {
  return (o.name || 'Vacina') + ' (' + (o.who || '') + (o.date ? ', ' + o.date : '') + ')';
}
function novaVacina(pin, doc, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let id;
  try {
    const sh = folha_().getSheetByName('Vacinas');
    id = proximoId_(sh, 'VAC');
    const o = { id, status: 'Administrada', updatedAt: agora_(), updatedBy: quem || '' };
    VAC_EDITAVEIS.forEach(k => { if (doc && doc[k] !== undefined && doc[k] !== '') o[k] = doc[k]; });
    linhaNova_(sh, VAC_COLS, o);
    registar_(id, 'Vacina ' + (o.status === 'Administrada' ? 'registada' : o.status === 'Marcada' ? 'marcada' : 'por tomar') + ': ' + descVacina_(o), quem);
  } finally { lock.releaseLock(); }
  return { id, data: lerTudo_() };
}
function guardarVacina(pin, id, patch, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Vacinas'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    Object.keys(patch || {}).forEach(k => { if (VAC_EDITAVEIS.indexOf(k) >= 0) escrever_(sh, VAC_COLS, row, k, patch[k]); });
    escrever_(sh, VAC_COLS, row, 'updatedAt', agora_()); escrever_(sh, VAC_COLS, row, 'updatedBy', quem || '');
    registar_(id, 'Vacina alterada' + (patch && patch.status ? ': ' + patch.status : ''), quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}
function apagarVacina(pin, id, quem) {
  verificar_(pin);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = folha_().getSheetByName('Vacinas'), row = linhaDe_(sh, id);
    if (row < 0) throw new Error('Não encontrei ' + id);
    sh.deleteRow(row);
    registar_(id, 'Vacina apagada', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/* ================= DEFINIÇÕES ================= */

function guardarDefinicoes(pin, d, quem) {
  verificar_(pin);
  const ss = folha_(), sh = ss.getSheetByName('Definicoes');
  const lim = a => (a || []).map(x => String(x).trim()).filter(Boolean);
  const vals = {
    pessoas: lim(d.pessoas).join(', '),
    categorias: lim(d.categorias).join(' | '),
    locais: lim(d.locais).join(', '),
    formas: lim(d.formas).join(', '),
    unidades: lim(d.unidades).join(', '),
    tiposDoc: lim(d.tiposDoc).join(', '),
    diasAviso: String(Math.max(1, Math.min(365, parseInt(d.diasAviso, 10) || 60))),
    emails: String(d.emails || '').split(/[\s,;]+/).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)).join(', ')
  };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 2).clearContent();
    const linhas = Object.keys(vals).map(k => [k, vals[k]]);
    sh.getRange(2, 1, linhas.length, 2).setNumberFormat('@').setValues(linhas);
    registar_('DEF', 'Definições alteradas', quem);
  } finally { lock.releaseLock(); }
  return lerTudo_();
}

/** Liga ou desliga o email semanal (segunda-feira de manhã). */
function emailSemanal(pin, ligar, quem) {
  verificar_(pin);
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'avisoSemanal').forEach(t => ScriptApp.deleteTrigger(t));
  if (ligar) ScriptApp.newTrigger('avisoSemanal').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).inTimezone('Europe/Lisbon').create();
  registar_('DEF', ligar ? 'Email semanal ligado' : 'Email semanal desligado', quem);
  return lerTudo_();
}

/** Manda já o email, para experimentar. */
function emailTeste(pin, quem) {
  verificar_(pin);
  const r = avisoSemanal(true);
  registar_('DEF', 'Email de teste enviado', quem);
  return r;
}

/* ================= AVISOS ================= */

function fimDoMes_(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (!m) return null;
  if (m[3]) return new Date(+m[1], +m[2] - 1, +m[3]);
  return new Date(+m[1], +m[2], 0);
}

/** Data em que o medicamento deixa de servir: a validade da caixa ou a data de abertura mais os dias após abrir. */
function validadeEfectiva_(m) {
  let v = fimDoMes_(m.exp);
  const ab = fimDoMes_(m.opened), dias = num_(m.afterOpen);
  if (ab && dias) {
    const d = new Date(ab.getTime() + dias * 86400000);
    if (!v || d < v) v = d;
  }
  return v;
}

function resumoAvisos_() {
  const d = lerTudo_();
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const lim = new Date(hoje.getTime() + d.defs.diasAviso * 86400000);
  const activos = d.meds.filter(m => m.status !== 'Deitado fora');
  const fmt = x => Utilities.formatDate(x, 'Europe/Lisbon', 'dd/MM/yyyy');
  const nome = m => m.name + (m.dose ? ' ' + m.dose : '') + (m.who ? ' — ' + m.who : '');
  const expirados = [], aExpirar = [], emFalta = [];
  activos.forEach(m => {
    const v = validadeEfectiva_(m);
    if (m.status !== 'Acabou' && v && v < hoje) expirados.push(nome(m) + ' (' + fmt(v) + ')');
    else if (m.status !== 'Acabou' && v && v <= lim) aExpirar.push(nome(m) + ' (' + fmt(v) + ')');
    if (m.status === 'Acabou' || (m.min !== null && m.qty !== null && m.qty <= m.min)) emFalta.push(nome(m));
  });
  const fmt2 = s => { const x = fimDoMes_(s); return x ? fmt(x) : s; };
  const consultas = d.consultas.filter(c => c.status === 'Marcada' && fimDoMes_(c.date) && fimDoMes_(c.date) >= hoje && fimDoMes_(c.date) <= new Date(hoje.getTime() + 8 * 86400000))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map(c => fmt2(c.date) + (c.time ? ' ' + c.time : '') + ' — ' + (c.what || 'Consulta') + ' (' + (c.who || '') + ')' + (c.place ? ', ' + c.place : ''));
  const vacinas = [];
  (d.vacinas || []).forEach(v => {
    const ini = fimDoMes_(v.date), fim = fimDoMes_(v.until);
    if (v.status === 'Marcada' && ini && ini >= hoje && ini <= new Date(hoje.getTime() + 8 * 86400000))
      vacinas.push(fmt2(v.date) + (v.time ? ' ' + v.time : '') + ' — ' + (v.name || 'Vacina') + ' (' + (v.who || '') + ')' + (v.place ? ', ' + v.place : ''));
    else if (v.status === 'Futura' && fim && fim < hoje)
      vacinas.push((v.name || 'Vacina') + ' (' + (v.who || '') + ') em atraso desde ' + fmt2(v.until));
    else if (v.status === 'Futura' && ini && ini <= new Date(hoje.getTime() + 30 * 86400000))
      vacinas.push((v.name || 'Vacina') + ' (' + (v.who || '') + ') pode ser tomada ' + (ini > hoje ? 'a partir de ' : 'desde ') + fmt2(v.date) + (v.until ? ' até ' + fmt2(v.until) : ''));
  });
  const lim15 = new Date(hoje.getTime() + 15 * 86400000), receitas = [];
  d.docs.forEach(x => {
    let ln = []; try { ln = JSON.parse(x.lines || '[]'); } catch (e) { }
    ln = ln.filter(l => fimDoMes_(l.val));
    if (ln.length) {
      ln.filter(l => fimDoMes_(l.val) >= hoje && fimDoMes_(l.val) <= lim15)
        .forEach(l => receitas.push(l.n + ' — ' + (x.type || 'Documento') + ' de ' + (x.who || '') + ', até ' + fmt2(l.val)));
    } else if (x.until && fimDoMes_(x.until) && fimDoMes_(x.until) >= hoje && fimDoMes_(x.until) <= lim15) {
      receitas.push((x.title || x.type) + ' (' + (x.who || '') + ') até ' + fmt2(x.until));
    }
  });
  return { consultas, vacinas, receitas, expirados, aExpirar, emFalta, compras: d.compras.map(c => c.name + (c.qty ? ' (' + c.qty + ')' : '')), dias: d.defs.diasAviso, emails: d.defs.emails, folha: d.folha };
}

/** Corre às segundas de manhã (activador). Também pode ser chamada pela app para um teste. */
function avisoSemanal(forcar) {
  const r = resumoAvisos_();
  const para = r.emails || Session.getEffectiveUser().getEmail();
  const total = r.consultas.length + r.vacinas.length + r.receitas.length + r.expirados.length + r.aExpirar.length + r.emFalta.length + r.compras.length;
  if (!total && forcar !== true) return { enviado: false, para };
  const sec = (t, a, cor) => a.length ? '<h3 style="margin:18px 0 6px;color:' + cor + '">' + t + ' (' + a.length + ')</h3><ul style="margin:0;padding-left:20px">' +
    a.map(x => '<li>' + String(x).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) + '</li>').join('') + '</ul>' : '';
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;color:#1d2a26">' +
    '<h2 style="color:' + COR + ';margin:0 0 6px">' + NOME_APP + '</h2>' +
    (total ? '' : '<p>Está tudo em dia. Nada fora de prazo, nada a acabar.</p>') +
    sec('Consultas nos próximos dias', r.consultas, COR) +
    sec('Vacinas', r.vacinas, COR) +
    sec('Documentos que caducam em breve', r.receitas, '#a15c00') +
    sec('Fora de prazo', r.expirados, '#b3261e') +
    sec('Expiram nos próximos ' + r.dias + ' dias', r.aExpirar, '#a15c00') +
    sec('Em falta ou a acabar', r.emFalta, COR) +
    sec('Na lista de compras', r.compras, COR) +
    '<p style="margin-top:22px;color:#5b6b66;font-size:13px">Os medicamentos fora de prazo vão para o contentor Valormed de qualquer farmácia.</p></div>';
  const assunto = NOME_APP + ': ' + (r.expirados.length ? r.expirados.length + ' fora de prazo, ' : '') + r.aExpirar.length + ' a expirar, ' + r.emFalta.length + ' em falta';
  MailApp.sendEmail({ to: para, subject: assunto, htmlBody: html, name: NOME_APP });
  return { enviado: true, para };
}
