// Aba "Pós-inventário": processamento do inventário 100%, preenchimento dos Termos de Referência (TR 02 SUGF:
// Formulário II do POA, Quadros "a" a "h", quadro de toras por UT, anexo de resíduos) e o pacote numerado de
// arquivos para o protocolo no SIMLAM/e-SAC. O app não assina nem protocola: a RT confere, assina (.p7s) e protocola.

const PI_ = { fonte: 'app', importado: null, carregado: false, upa: null, resultado: null };

// ---------- dados do POA (Formulário II), guardados em S.projeto.poa ----------
const POA_CAMPOS = [
  ['Identificação do POA', [
    ['numPoa', 'Plano Operacional Anual nº', '1º'], ['anoPoa', 'Ano do POA', ''], ['equacao', 'Apresentou dados para ajuste da equação volumétrica?', 'NÃO (fator de forma)'],
    ['protocoloLf', 'Nº do processo/protocolo da Licença Florestal (Fase 1)', ''],
  ]],
  ['Imóvel rural', [
    ['imovel', 'Nome do imóvel', P => P.imovel], ['comprovacao', 'Comprovação da propriedade ou posse', 'Matrícula nº [[PREENCHER]]'],
    ['car', 'Número do CAR / LF / LAU', P => P.car], ['municipio', 'Município/UF', P => P.municipio ? `${P.municipio}-MT` : ''],
    ['coordenada', 'Coordenada geográfica (GMS) da sede/acesso', ''], ['acesso', 'Descrição do acesso', '', 'texto'], ['croqui', 'Croqui de acesso em anexo?', 'SIM'],
  ]],
  ['Proprietário do imóvel', [['propNome', 'Nome', ''], ['propCpf', 'CPF/CNPJ', ''], ['propRg', 'RG/Inscrição estadual', ''], ['propEnd', 'Endereço', ''], ['propCep', 'CEP', ''], ['propTel', 'Telefone/celular', ''], ['propEmail', 'E-mail', '']]],
  ['Detentor do POA', [['detNome', 'Nome', ''], ['detCpf', 'CPF/CNPJ', ''], ['detRg', 'RG/Inscrição estadual', ''], ['detEnd', 'Endereço', ''], ['detCep', 'CEP', ''], ['detTel', 'Telefone/celular', ''], ['detEmail', 'E-mail', ''], ['detCcSema', 'CC-SEMA do detentor', '']]],
  ['Elaborador/executor (responsável técnico)', [
    ['rtNome', 'Nome', P => P.rt], ['rtArt', 'ART nº', ''], ['rtCrea', 'Registro nacional CREA', ''], ['rtCpf', 'CPF', ''], ['rtRg', 'RG', ''],
    ['rtCadastro', 'Cadastro Técnico Estadual nº', ''], ['rtEnd', 'Endereço', ''], ['rtCep', 'CEP', ''], ['rtTel', 'Telefone/celular', ''], ['rtEmail', 'E-mail', ''],
  ]],
  ['Representante legal (se houver)', [['repNome', 'Nome', ''], ['repCpf', 'CPF/CNPJ', ''], ['repRg', 'RG', ''], ['repEnd', 'Endereço', ''], ['repTel', 'Telefone/celular', ''], ['repProcuracao', 'Procuração em anexo?', 'NÃO SE APLICA']]],
  ['Considerações sobre o POA', [
    ['objetivos', 'Objetivos', 'Implantar o Manejo Florestal Sustentável na UPA {upa} do imóvel {imovel}, com {area} ha, explorando de forma planejada e de baixo impacto as espécies comerciais inventariadas no censo florestal (inventário 100%), garantindo a manutenção do estoque remanescente para o próximo ciclo de corte de {ciclo} anos.', 'texto'],
    ['justificativas', 'Justificativas técnicas, econômicas e sociais', 'O manejo florestal sustentável permite o uso econômico da floresta nativa mantendo sua cobertura e capacidade de regeneração, gera emprego e renda na região e reduz a pressão por desmatamento, seguindo a Resolução CONAMA 406/2009, o Decreto Estadual 1.313/2022 e a IN SEMA 06/2023.', 'texto'],
    ['observacoes', 'Observações e justificativas diversas', '', 'texto'],
    ['custo', 'Custo (R$ ou %)', '[[PREENCHER]]'], ['receita', 'Receita (R$ ou %)', '[[PREENCHER]]'], ['lucro', 'Lucro (R$ ou %)', '[[PREENCHER]]'], ['cronograma', 'Cronograma de atividades (anexo)', 'Anexo 5'],
  ]],
  ['Fase pré-exploratória', [
    ['placaPmfs', 'Placa de identificação do POA/PMFS', 'SIM'], ['placasProibitivas', 'Placas proibitivas (caça e pesca)', 'SIM'], ['plaquetas', 'Plaquetas de identificação das árvores', 'SIM (modelos em anexo)'],
    ['placasUpaUt', 'Placas de delimitação de UPA/UT', 'SIM (modelos em anexo)'], ['placasFaixa', 'Placas de início e fim de faixa', 'SIM'],
    ['parcelasQtd', 'Parcelas permanentes (quantidade)', P => String(Math.max(1, Math.ceil((+P.areaPlano || 0) / (+P.haPorParcela || 200))))],
    ['casca', 'Desconto de casca', '10%'],
    ['formulaCC', 'Fórmula de cubagem com casca', 'VCC = AB × H × FF, com AB = π × DAP² / 40.000 e FF = {ff}'], ['formulaSC', 'Fórmula de cubagem sem casca', 'VSC = VCC × 0,90 (desconto de casca de 10%)'],
  ]],
  ['Fase exploratória', [
    ['estExistLarg', 'Estrada existente: largura (m)', ''], ['estExistExt', 'Estrada existente: extensão (m)', ''],
    ['estPrimLarg', 'Estrada primária: largura (m)', '6,00'], ['estPrimExt', 'Estrada primária: extensão (m)', ''],
    ['estSecLarg', 'Estrada secundária: largura (m)', '4,00'], ['estSecExt', 'Estrada secundária: extensão (m)', ''],
    ['esplanadasQtd', 'Esplanadas 20 × 25 m: quantidade', ''], ['esplanadaPrincipal', 'Esplanada principal', 'Dentro da UPA (máx. 50 × 50 m)'],
    ['esplanadaPrincipalQtd', 'Esplanada principal: quantidade', '0'],
    ['alojamento', 'Alojamentos e refeitórios', 'SIM, madeira, [[PREENCHER]] m²'], ['corteCipo', 'Corte de cipó', 'NÃO'],
    ['cadeiaCustodia', 'Descrição da cadeia de custódia', 'Cada árvore abatida mantém a plaqueta do inventário no toco e recebe o mesmo número em cada tora (seções A, B, C…). Na esplanada as toras são romaneadas (número da árvore, seção, comprimento, diâmetros e volume), lançadas no SISFLORA 2.0 e transportadas com GF e Nota Fiscal até o pátio da indústria, onde o saldo físico é conferido com o saldo do sistema.', 'texto'],
    ['equipe', 'Equipe de exploração da UPA', 'Anexo 2'], ['maquinas', 'Equipamentos/maquinários', 'Anexo 2'], ['epi', 'Equipamentos de proteção individual', 'Anexo 3'],
    ['abate', 'Abate das árvores', 'Antes do corte verifica-se o teste de oco, a direção natural de queda, a presença de cipós e as rotas de fuga. A derrubada é direcionada para facilitar o arraste e proteger as remanescentes e porta-sementes, com motosserristas treinados e EPI completo.', 'texto'],
    ['app', 'Manutenção das árvores nas APPs', 'As árvores nas Áreas de Preservação Permanente ficam imunes ao corte e não há arraste nem abertura de estradas nessas áreas, salvo travessias autorizadas.', 'texto'],
    ['protecaoEspecies', 'Proteção das espécies proibidas, remanescentes e porta-sementes', 'Ficam proibidas de corte as espécies protegidas pela legislação (Portaria MMA 148/2022, castanheira e seringueira) e as árvores marcadas como remanescentes e porta-sementes, identificadas com plaqueta própria e indicadas no mapa exploratório.', 'texto'],
  ]],
  ['Fase pós-exploratória', [
    ['silvicultura', 'Tratamento silvicultural pós-corte', 'Monitoramento da regeneração natural nas clareiras e nas parcelas permanentes; corte de cipós sobre árvores remanescentes de valor comercial quando necessário.', 'texto'],
    ['protecaoFlorestal', 'Medidas de proteção florestal', 'SIM. Aceiros e vigilância contra fogo e invasões, controle de acesso, placas proibitivas e brigada treinada no período de seca.', 'texto'],
  ]],
];

function poaValor(k) {
  const P = S.projeto, d = P.poa || {};
  if (d[k] != null) return d[k];
  for (const [, campos] of POA_CAMPOS) for (const [key, , def] of campos) if (key === k) return typeof def === 'function' ? (def(P) || '') : def;
  return '';
}
function poaTexto(k, ctx) { return String(poaValor(k)).replace(/\{(\w+)\}/g, (_, n) => ctx[n] ?? ''); }

// ---------- fonte de dados ----------
async function piCarregar() {
  if (PI_.carregado) return;
  PI_.carregado = true;
  PI_.plan = window.florestDesktop ? await DB.obterConfig('planejamento') : null;
  const imp = await DB.obterConfig('posInventarioImportado');
  if (imp) { PI_.importado = imp; PI_.fonte = 'csv'; }
}

function piEspecieCache() {
  const m = new Map();
  return cod => { const k = String(cod); if (!m.has(k)) m.set(k, especie(k)); return m.get(k); };
}

// Lista normalizada para o POS.processar, da UPA escolhida.
function piLista(nUpa) {
  const esp = piEspecieCache(), P = S.projeto, z = +P.zonaUtm;
  if (PI_.fonte === 'csv' && PI_.importado) {
    return PI_.importado.linhas.filter(r => +r.upa === +nUpa).map(r => {
      const e = esp(r.codEsp) || {}, st = statusEspecie(e), lon = POS.gmsParaDec(r.lonGms), lat = POS.gmsParaDec(r.latGms);
      const utm = lat != null && lon != null ? CALC.geoParaUtm(lat, lon, z) : null;
      const dap = r.dap ?? (r.cap ? CALC.dap(r.cap) : null);
      return { ...r, dap, nome: e.nome || String(r.codEsp), cientifico: e.cientifico || '', dmc: +e.dmc || 50, proibida: st.proibida, vulneravel: st.vulneravel, ameaca: st.ameaca,
        E: utm?.E ?? null, N: utm?.N ?? null, lat, lon, codSema: e.codSema || r.codEsp };
    });
  }
  return S.arvores.filter(a => +a.upa === +nUpa).map(a => {
    const r = calcular(a), e = esp(a.codEsp) || {}, st = statusEspecie(e);
    return { upa: a.upa, ut: a.ut, faixa: a.faixa, plaqueta: a.plaqueta, categoria: a.categoria, codEsp: a.codEsp, codSema: e.codSema || a.codEsp, nome: e.nome || String(a.codEsp), cientifico: e.cientifico || '',
      cap: a.cap, dap: r.dap, altura: a.altura, vcc: r.vcc, vsc: r.vsc, ab: r.ab, sf: a.sf, qf: a.qf, finalidade: a.finalidade, dmc: +e.dmc || 50,
      proibida: st.proibida, vulneravel: st.vulneravel, ameaca: st.ameaca, E: r.calc?.E ?? null, N: r.calc?.N ?? null, lat: r.geo?.lat ?? null, lon: r.geo?.lon ?? null, pendente: !!a.pendenteId || CAMPO.aVincular(a) };
  });
}

function piUpas() {
  const fonte = PI_.fonte === 'csv' && PI_.importado ? PI_.importado.linhas : S.arvores;
  return [...new Set(fonte.map(a => +a.upa).filter(n => !isNaN(n)))].sort((a, b) => a - b);
}

function piParams() {
  const P = S.projeto, c = P.posParams || {};
  return { ...POS.PARAMS(), ...c };
}
const piArea = n => +(upa(n)?.areaHa) || 0;
const piAreasUt = n => (S.projeto.posAreasUt || {})[n] || {};
const piFf = n => +(upa(n)?.ff) || 0.7;

function piInfra(nUpa) {
  const v = k => num(poaValor(k)) || 0, qtd = Math.round(v('esplanadasQtd'));
  return POS.infraestrutura([
    { tipo: 'Estrada existente', qtd: 1, largura: v('estExistLarg'), comprimento: v('estExistExt') },
    { tipo: 'Estrada primária', qtd: 1, largura: v('estPrimLarg'), comprimento: v('estPrimExt') },
    { tipo: 'Estradas secundárias', qtd: 1, largura: v('estSecLarg'), comprimento: v('estSecExt') },
    { tipo: 'Esplanadas (20 × 25 m)', qtd, largura: 20, comprimento: 25 },
  ], piArea(nUpa), piParams());
}

function piProcessar() {
  const n = PI_.upa, lista = piLista(n);
  const R = POS.processar(lista, piArea(n), piAreasUt(n), piParams());
  R.lista = lista; R.upa = n; R.infra = piInfra(n);
  if (R.infra.pct != null) R.verificacoes.push({ nivel: R.infra.ok ? 'ok' : 'erro', regra: 'Infraestrutura', detalhe: `${POS.fmt(R.infra.totalHa, 4)} ha = ${POS.fmt(R.infra.pct, 2)}% da UPA (máximo ${R.p.infraMaxPct}%).`, norma: 'TR 02 SUGF' });
  R.verificacoes.push(...piVerificarGeo(lista));
  const pend = lista.filter(a => a.pendente).length;
  if (pend) R.verificacoes.unshift({ nivel: 'erro', regra: 'Espécies a confirmar', detalhe: `${pend} árvore(s) com espécie a confirmar (aba Identificar).`, norma: 'TR 02' });
  if (!R.infra.linhas.some(l => l.areaHa > 0)) R.verificacoes.push({ nivel: 'alerta', regra: 'Infraestrutura', detalhe: 'Informe as estradas e esplanadas (ou importe do Planejamento) para calcular o % da UPA.', norma: 'TR 02 SUGF' });
  PI_.resultado = R;
  return R;
}

// Camadas para conferência espacial: pacote do mapa (aba Mapa) ou Planejamento (computador).
function piCamadas() {
  const m = S.mapa, d = PI_.plan;
  const de = (id) => m?.camadas?.find(c => c.id === id)?.feicoes;
  const c = { zona: m?.zona || d?.car?.zona, upa: de('upa'), app: de('app'), esplanadas: de('esplanadas') };
  if (d?.car) {
    if (!c.app) c.app = d.car.camadas?.app?.feicoes;
    if (!c.esplanadas) c.esplanadas = d.logistica?.esplanadas;
    if (!c.upa && d.upaFonte === 'importada') c.upa = d.upaFeicoes;
    if (!m) c.zona = d.car.zona;
  }
  return c;
}
function piDentro(p, feicoes) {
  for (const f of feicoes || []) {
    // Regra par-ímpar: serve para polígono com várias partes (shape multiparte) e para furos.
    if ((f.partes || []).filter(r => GEO.dentro(p, r)).length % 2 === 1) return true;
  }
  return false;
}
// Pendências espaciais que a SEMA já apontou: árvore em APP (NP 165782, item 3), fora da UPA/área vegetada,
// porta-sementes e remanescentes dentro das esplanadas (NP 165771, item 5).
function piVerificarGeo(lista) {
  const c = piCamadas(), v = [];
  if (!c.zona || !(c.upa || c.app || c.esplanadas)) return [{ nivel: 'alerta', regra: 'Conferência no mapa', detalhe: 'Carregue o mapa do projeto (aba Projeto) ou faça o Planejamento para conferir árvores em APP, fora da UPA e dentro das esplanadas.', norma: 'NP 165771 e 165782' }];
  const pts = lista.filter(a => a.lat != null && a.lon != null).map(a => { const u = CALC.geoParaUtm(a.lat, a.lon, +c.zona); return { a, p: [u.E, u.N] }; });
  const ex = l => l.slice(0, 8).map(x => x.a.plaqueta).join(', ');
  if (c.upa) { const fora = pts.filter(x => !piDentro(x.p, c.upa));
    v.push({ nivel: fora.length ? 'erro' : 'ok', regra: 'Árvores fora da UPA', detalhe: fora.length ? `${fora.length} árvore(s) fora do polígono da UPA (ex.: nº ${ex(fora)}).` : 'Todas as árvores dentro da UPA.', norma: 'NP 165771/165782 (indivíduos fora da área)' }); }
  if (c.app) { const emApp = pts.filter(x => piDentro(x.p, c.app)), corte = emApp.filter(x => x.a.categoria === 'Corte');
    v.push({ nivel: corte.length ? 'erro' : emApp.length ? 'alerta' : 'ok', regra: 'Árvores em APP', detalhe: emApp.length ? `${emApp.length} árvore(s) em APP${corte.length ? `, ${corte.length} de corte` : ''} (ex.: nº ${ex(corte.length ? corte : emApp)}). Corte em APP é proibido; as demais precisam de esclarecimento.` : 'Nenhuma árvore em APP.', norma: 'Lei 12.651/2012; NP 165782, item 3' }); }
  if (c.esplanadas) { const prot = pts.filter(x => x.a.categoria !== 'Corte' && x.a.categoria !== 'Toco' && piDentro(x.p, c.esplanadas));
    v.push({ nivel: prot.length ? 'erro' : 'ok', regra: 'Esplanadas', detalhe: prot.length ? `${prot.length} porta-semente/remanescente/proibida dentro de esplanadas (ex.: nº ${ex(prot)}). Mude a esplanada de lugar.` : 'Nenhuma árvore protegida dentro das esplanadas.', norma: 'NP 165771, item 5' }); }
  return v;
}

// Traz estradas e esplanadas do Planejamento (programa de computador), se houver.
async function piImportarPlanejamento() {
  const d = await DB.obterConfig('planejamento'), lg = d?.logistica;
  if (!lg?.quadro) return avisar('O Planejamento ainda não tem a logística projetada.', 'erro');
  const P = S.projeto; P.poa ||= {};
  for (const q of lg.quadro) {
    if (/principal/i.test(q.tipo)) { P.poa.estPrimLarg = br(q.largura, 2); P.poa.estPrimExt = br(q.comprimento, 2); }
    else if (/secund/i.test(q.tipo)) { P.poa.estSecLarg = br(q.largura, 2); P.poa.estSecExt = br(q.comprimento, 2); }
    else if (/esplanada/i.test(q.tipo)) P.poa.esplanadasQtd = String(q.qtd);
  }
  await salvarProjeto(); avisar('Estradas e esplanadas trazidas do Planejamento.'); telaPosInventario();
}

// ---------- tela ----------
async function telaPosInventario() {
  await piCarregar();
  const el = $('#aba-posinventario'), P = S.projeto;
  const upas = piUpas();
  if (PI_.upa == null || !upas.includes(PI_.upa)) PI_.upa = upas[0] ?? 1;
  const R = upas.length ? piProcessar() : null, f = POS.fmt;
  const nErros = R ? R.verificacoes.filter(v => v.nivel === 'erro').length : 0;
  const ic = { erro: '✕', alerta: '!', ok: '✓' }, cls = { erro: 'erro', alerta: 'alerta', ok: 'aviso' };
  const areasUt = piAreasUt(PI_.upa);
  const campoPoa = ([k, rot, , tipo]) => tipo === 'texto'
    ? `<label>${rot}<textarea data-poa="${k}" rows="3">${esc(poaValor(k))}</textarea></label>`
    : `<label>${rot}<input data-poa="${k}" value="${esc(poaValor(k))}"></label>`;

  el.innerHTML = `
    <h2>Pós-inventário</h2>
    <p class="dica">Processa o inventário 100% (TR 02 SUGF, CONAMA 406/2009, IN SEMA 06/2023), preenche os termos de referência em Word para a RT revisar e organiza os arquivos para o protocolo no SIMLAM. O app não assina nem protocola.</p>

    <h3>1. Dados do inventário</h3>
    <div class="botoes">
      <button data-fonte="app" class="${PI_.fonte === 'app' ? 'sel' : ''}">Árvores coletadas no app (${S.arvores.length})</button>
      <button data-fonte="csv" class="${PI_.fonte === 'csv' ? 'sel' : ''}">ArquivoInventario.csv importado${PI_.importado ? ` (${PI_.importado.linhas.length})` : ''}</button>
    </div>
    ${PI_.fonte === 'csv' ? `<p class="dica">${PI_.importado ? `Arquivo: ${esc(PI_.importado.nome)}, importado em ${new Date(PI_.importado.em).toLocaleString('pt-BR')}.` : 'Importe o ArquivoInventario.csv (modelo do importador do SIMLAM) feito em outro programa.'}</p>
      <input type="file" id="pi-csv" accept=".csv,.txt">` : ''}
    ${upas.length ? `<label>UPA<select id="pi-upa">${upas.map(n => `<option value="${n}" ${n === PI_.upa ? 'selected' : ''}>UPA ${n}</option>`).join('')}</select></label>` : '<div class="alerta">Nenhuma árvore para processar.</div>'}
    ${R ? `
    <div class="linha3">
      <label>Área líquida da UPA (ha)<input id="pi-area" type="number" step="0.0001" value="${piArea(PI_.upa) || ''}"></label>
      <label>Ciclo de corte (anos)<input data-pp="ciclo" type="number" value="${R.p.ciclo}"></label>
      <label>Fator de forma<input value="${br(piFf(PI_.upa))}" disabled></label>
      <label>UPAs no PMFS<input data-pp="upasPmfs" type="number" min="1" value="${R.p.upasPmfs}"></label>
      <label>Tipologia (ipê, cumaru e cedro)<select id="pi-tipologia"><option value="aberta" ${R.p.tipologia !== 'densa' ? 'selected' : ''}>Aberta, estacional, savana ou campinarana</option><option value="densa" ${R.p.tipologia === 'densa' ? 'selected' : ''}>Ombrófila densa</option></select></label>
    </div>
    ${R.quadros.uts.length > 1 ? `<div class="rotulo">Área de efetiva exploração por UT (ha), para conferir a intensidade em cada UT</div>
      <div class="linha3">${R.quadros.uts.map(u => `<label>UT ${u}<input data-ut="${u}" type="number" step="0.0001" value="${areasUt[u] ?? ''}"></label>`).join('')}</div>` : ''}

    <h3>2. Conferência antes do protocolo</h3>
    ${nErros ? `<div class="erro">${nErros} pendência(s) bloqueiam o protocolo. Corrija antes de gerar os documentos finais.</div>` : '<div class="aviso">Nenhuma pendência bloqueante.</div>'}
    ${R.verificacoes.map(v => `<div class="${cls[v.nivel]}"><b>${ic[v.nivel]} ${esc(v.regra)}</b>: ${esc(v.detalhe)} <small>(${esc(v.norma)})</small></div>`).join('')}

    <h3>3. Resultado (Formulário II do TR 02)</h3>
    <table class="lista"><tbody>
      <tr><td>Árvores / espécies</td><td>${R.ind.nArvores} / ${R.ind.nEspecies}</td></tr>
      ${R.quadros.catsTodas.map(c => `<tr><td>Nº de árvores: ${esc(c)}</td><td>${R.ind.n[c]}</td></tr>`).join('')}
      <tr><td>CAP de corte</td><td>≥ ${R.ind.capCorteMin ?? '—'} cm</td></tr>
      <tr><td>CAP porta-semente</td><td>≥ ${R.ind.capPsMin ?? '—'} cm</td></tr>
      ${R.quadros.cats.map(c => `<tr><td>Área basal: ${esc(c)}</td><td>${f(R.ind.ab[c], 4)} m²</td></tr>`).join('')}
      <tr><td>Intensidade de corte em área basal</td><td>${f(R.ind.intensAbPct, 2)} %</td></tr>
      <tr><td>Volume de corte com casca</td><td>${f(R.ind.corteVcc, 4)} m³ (${f(R.ind.corteVccHa, 4)} m³/ha)</td></tr>
      <tr><td>Volume de corte sem casca</td><td><b>${f(R.ind.corteVsc, 4)} m³ (${f(R.ind.corteVscHa, 4)} m³/ha)</b></td></tr>
      <tr><td>Estoque futuro (rem. ${f(R.ind.remVscHa, 4)} + ${R.p.ciclo} × ${br(R.p.ima)})</td><td>${f(R.ind.estoqueFuturoHa, 4)} m³/ha · ${f(R.ind.estoqueFuturoTotal, 4)} m³</td></tr>
      <tr><td>Resíduo sem vistoria (0,5 st × VCC de corte)</td><td>${f(R.ind.residuoSt, 4)} st (${f(R.ind.residuoStHa, 4)} st/ha)</td></tr>
      <tr><td>Infraestrutura</td><td>${R.infra.pct == null ? '—' : `${f(R.infra.totalHa, 4)} ha (${f(R.infra.pct, 2)}% da UPA)`}</td></tr>
    </tbody></table>

    <h3>4. Termo de referência: dados do POA</h3>
    <p class="dica">Os números do inventário entram sozinhos. Preencha o que o app não sabe. O que ficar como PREENCHER sai em amarelo no Word.</p>
    ${window.florestDesktop ? '<button id="pi-plan">Trazer estradas e esplanadas do Planejamento</button>' : ''}
    ${POA_CAMPOS.map(([titulo, campos]) => `<details><summary>${esc(titulo)}</summary>${campos.map(campoPoa).join('')}</details>`).join('')}

    <h3>5. Exportar para o protocolo</h3>
    <p class="dica">As pastas seguem o modelo das fazendas Vale do Verde XX e XXII: <b>E-SAC</b> (1ª fase), <b>PROTOCOLO</b> numerado, <b>SIMLAM</b>, <b>MAPA DIGITAL</b> e <b>INFRAESTRUTURA</b> (2ª fase). O que o app gera já vem com o número; o que vem de fora fica marcado como FALTA.</p>
    <button class="grande" id="pi-fase2"><b>⬇ 2ª fase: POA / AUTEX (.zip)</b></button>
    <p class="dica">A 1ª fase (Licença Florestal / E-SAC) agora fica na aba <b>1ª fase</b>, porque pode ser protocolada antes do inventário 100%.</p>
    <details><summary>Documentos avulsos</summary>
    <button class="grande" id="pi-form2">Formulário II: roteiro do POA (Anexo III) (.docx)</button>
    <button class="grande" id="pi-quadros">Quadros de A a H (.docx)</button>
    <button class="grande" id="pi-quadrosx">Quadros de A a H (.xlsx)</button>
    <button class="grande" id="pi-toras">Quadros de volume de toras por UT (.docx)</button>
    <button class="grande" id="pi-residuo">Anexo II: resíduo florestal (.docx)</button>
    <button class="grande" id="pi-exsic">Relação de exsicatas para herbário (.docx)</button>
    <button class="grande" id="pi-eventos">Declaração de eventos naturais e exploração incidente na UPA (.docx)</button>
    <button class="grande" id="pi-csvout">SIMLAM: ArquivoInventario.csv (importador)</button>
    </details>

    <h3>6. Resposta a notificação de pendências (NP)</h3>
    <p class="dica">Cole os itens da notificação (um por linha). O app gera o ofício de resposta e a pasta PENDENCIA/PROTOCOLO com os documentos refeitos. Nos itens que ele consegue conferir (porta-sementes, DAP, altura, quadro de espécies comerciais…), a resposta já vem sugerida.</p>
    <div class="linha3"><label>NP nº<input data-np="numero" value="${esc(P.posPendencia?.numero || '')}"></label>
      <label>Processo nº<input data-np="processo" value="${esc(P.posPendencia?.processo || '')}"></label>
      <label>Fase<select data-np="fase"><option value="2" ${P.posPendencia?.fase !== '1' ? 'selected' : ''}>2ª fase (POA)</option><option value="1" ${P.posPendencia?.fase === '1' ? 'selected' : ''}>1ª fase (LF)</option></select></label></div>
    <label>Itens da notificação<textarea data-np="itens" rows="6" placeholder="1. Solicita-se...">${esc(P.posPendencia?.itens || '')}</textarea></label>
    <button class="grande" id="pi-pend"><b>⬇ Resposta à pendência (.zip com ofício e documentos)</b></button>

    <h3>Checklist da 2ª fase</h3>
    ${htmlChecklist(2, R)}
` : ''}`;

  el.querySelectorAll('[data-fonte]').forEach(b => b.onclick = () => { PI_.fonte = b.dataset.fonte; telaPosInventario(); });
  if ($('#pi-csv')) $('#pi-csv').onchange = async e => {
    try {
      const arq = e.target.files[0], buf = await arq.arrayBuffer();
      let txt = new TextDecoder('utf-8', { fatal: false }).decode(buf);
      if (txt.includes('\uFFFD')) txt = new TextDecoder('windows-1252').decode(buf); // arquivos do SIMLAM/Excel vêm em Latin-1
      const linhas = POS.lerArquivoInventario(txt);
      PI_.importado = { nome: arq.name, em: new Date().toISOString(), linhas };
      await DB.salvarConfig('posInventarioImportado', PI_.importado);
      avisar(`${linhas.length} árvores importadas.`); PI_.upa = null; telaPosInventario();
    } catch (err) { avisar(err.message, 'erro'); }
  };
  if (!R) return;
  $('#pi-upa').onchange = e => { PI_.upa = +e.target.value; telaPosInventario(); };
  $('#pi-area').onchange = async e => {
    let u = upa(PI_.upa); if (!u) { u = { num: PI_.upa, ano: new Date().getFullYear(), areaHa: 0, ff: 0.7 }; P.upas.push(u); }
    u.areaHa = num(e.target.value) || 0; await salvarProjeto(); telaPosInventario();
  };
  $('#pi-tipologia').onchange = async e => { P.posParams = { ...(P.posParams || {}), tipologia: e.target.value }; await salvarProjeto(); telaPosInventario(); };
  el.querySelectorAll('[data-pp]').forEach(i => i.onchange = async () => { P.posParams = { ...(P.posParams || {}), [i.dataset.pp]: num(i.value) }; await salvarProjeto(); telaPosInventario(); });
  el.querySelectorAll('[data-ut]').forEach(i => i.onchange = async () => {
    P.posAreasUt = P.posAreasUt || {}; P.posAreasUt[PI_.upa] = { ...(P.posAreasUt[PI_.upa] || {}), [i.dataset.ut]: num(i.value) };
    await salvarProjeto(); telaPosInventario();
  });
  el.querySelectorAll('[data-poa]').forEach(i => i.onchange = async () => {
    P.poa = P.poa || {}; P.poa[i.dataset.poa] = i.value; await salvarProjeto(); avisar('Salvo.');
    if (/^est|esplanadasQtd/.test(i.dataset.poa)) { const open = [...el.querySelectorAll('details')].map(d => d.open); await telaPosInventario(); el.querySelectorAll('details').forEach((d, k) => d.open = open[k]); }
  });
  el.querySelectorAll('[data-chk]').forEach(i => i.onchange = async () => { P.posChecklist = { ...(P.posChecklist || {}), [i.dataset.chk]: i.checked }; await salvarProjeto(); });
  if ($('#pi-plan')) $('#pi-plan').onclick = piImportarPlanejamento;
  const nome = b => `${b}_UPA${PI_.upa}_${(P.imovel || 'projeto').replace(/[^\w-]+/g, '_')}`;
  $('#pi-form2').onclick = () => baixar(nome('ANEXO_III_FORMULARIO_II_POA') + '.docx', docFormularioII(R), 'application/octet-stream');
  $('#pi-residuo').onclick = () => baixar(nome('ANEXO_II_RESIDUO_FLORESTAL') + '.docx', docResiduos(R), 'application/octet-stream');
  $('#pi-quadros').onclick = () => baixar(nome('QUADROS_DE_A_A_H') + '.docx', docQuadros(R), 'application/octet-stream');
  $('#pi-quadrosx').onclick = () => baixar(nome('QUADROS_DE_A_A_H') + '.xlsx', xlsxQuadros(R));
  $('#pi-toras').onclick = () => baixar(nome('QUADROS_VOLUME_TORAS_UT') + '.docx', docToras(R), 'application/octet-stream');
  $('#pi-eventos').onclick = () => baixar(nome('DECLARACAO_EVENTOS_NATURAIS') + '.docx', docDeclaracaoEventos(R), 'application/octet-stream');
  $('#pi-exsic').onclick = () => baixar(nome('EXSICATAS') + '.docx', docExsicatas(R), 'application/octet-stream');
  $('#pi-csvout').onclick = () => baixar('ArquivoInventario.csv', csvSimlam(R.lista));
  const gerar = async (fn, base) => {
    try { const b = await fn(R); baixar(nome(base) + '.zip', b, 'application/zip'); avisar('Pacote gerado. Revise os .docx, salve em PDF, assine e protocole.'); }
    catch (err) { console.error(err); avisar('Erro ao gerar o pacote: ' + err.message, 'erro'); }
  };
  $('#pi-fase2').onclick = () => gerar(pacoteFase2, '2a_FASE_POA');
  $('#pi-pend').onclick = () => gerar(pacotePendencia, 'PENDENCIA_NP' + (P.posPendencia?.numero || '').replace(/\D+/g, ''));
  el.querySelectorAll('[data-np]').forEach(i => i.onchange = async () => { P.posPendencia = { ...(P.posPendencia || {}), [i.dataset.np]: i.value }; await salvarProjeto(); });
}

// ---------- documentos ----------
const n4 = v => v == null || !isFinite(v) ? '—' : +v.toFixed(4);
const t4 = v => POS.fmt(v, 4);
const fp = v => v == null || v === '' ? '[[PREENCHER]]' : v; // vazio vira marca amarela

function ctxPoa(R) {
  const P = S.projeto;
  return { upa: R.upa, imovel: poaValor('imovel') || P.imovel || '', area: POS.fmt(R.ind.area, 4), ciclo: R.p.ciclo, ff: br(piFf(R.upa)) };
}

function docFormularioII(R) {
  const I = R.ind, ctx = ctxPoa(R), v = k => fp(poaTexto(k, ctx)), q = R.quadros;
  const linhasTab = pares => pares.map(([a, b]) => [a, b]);
  const blocoPessoa = pref => linhasTab([['Nome', v(pref + 'Nome')], ['CPF/CNPJ', v(pref + 'Cpf')], ['RG/Insc. estadual', v(pref + 'Rg')], ['Endereço', v(pref + 'End')], ['CEP', v(pref + 'Cep')], ['Telefone/celular', v(pref + 'Tel')], ['E-mail', v(pref + 'Email')]]);
  const infra = R.infra, decl = ['Lei Federal 12.651/2012', 'Resolução CONAMA 406/2009', 'Lei Complementar Estadual 233/2005', 'Lei Complementar Estadual 523/2013', 'Decreto Estadual 1.313/2022', 'Instrução Normativa SEMA 06/2023'];
  const detentor = poaValor('detNome') || '[[PREENCHER: detentor]]', cpfDet = poaValor('detCpf') || '[[PREENCHER: CPF/CNPJ]]';
  const blocos = [
    { p: 'ROTEIRO BÁSICO DO PLANO OPERACIONAL ANUAL (POA)', negrito: true, centro: true },
    { p: 'Formulário II do TR 02/CRF/SUGF/SEMA-MT', centro: true },
    { h: 'Identificação do POA', nivel: 2 },
    { tabela: [['Plano Operacional Anual', v('numPoa')], ['Ano', v('anoPoa')], ['UPA', String(R.upa)], ['Apresentou dados para ajuste da equação volumétrica?', v('equacao')], ['Processo da Licença Florestal', v('protocoloLf')]], cab: 0, largura: [4800, 4800] },
    { h: 'Identificação e localização do imóvel rural', nivel: 2 },
    { tabela: [['Nome do imóvel', v('imovel')], ['Comprovação da propriedade ou posse', v('comprovacao')], ['Número do CAR / LF / LAU', v('car')], ['Município/UF', v('municipio')], ['Coordenada geográfica', v('coordenada')], ['Descrição do acesso', v('acesso')], ['Croqui de acesso em anexo', v('croqui')]], cab: 0, largura: [3600, 6000] },
    { h: 'Proprietário do imóvel', nivel: 2 }, { tabela: blocoPessoa('prop'), cab: 0, largura: [3600, 6000] },
    { h: 'Detentor do POA', nivel: 2 }, { tabela: [...blocoPessoa('det'), ['CC-SEMA', v('detCcSema')]], cab: 0, largura: [3600, 6000] },
    { h: 'Elaborador/executor', nivel: 2 },
    { tabela: [['Nome', v('rtNome')], ['ART nº', v('rtArt')], ['Registro nacional CREA', v('rtCrea')], ['CPF', v('rtCpf')], ['RG', v('rtRg')], ['Cadastro Técnico Estadual nº', v('rtCadastro')], ['Endereço', v('rtEnd')], ['CEP', v('rtCep')], ['Telefone/celular', v('rtTel')], ['E-mail', v('rtEmail')]], cab: 0, largura: [3600, 6000] },
    { h: 'Representante legal', nivel: 2 },
    { tabela: [['Nome', poaValor('repNome') || '—'], ['CPF/CNPJ', poaValor('repCpf') || '—'], ['RG', poaValor('repRg') || '—'], ['Endereço', poaValor('repEnd') || '—'], ['Telefone/celular', poaValor('repTel') || '—'], ['Procuração em anexo', poaValor('repProcuracao') || '—']], cab: 0, largura: [3600, 6000] },
    { h: 'Considerações sobre o POA', nivel: 2 },
    { tabela: [['Objetivos', v('objetivos')], ['Justificativas técnicas, econômicas e sociais', v('justificativas')], ['Observações e justificativas diversas', poaTexto('observacoes', ctx) || `A UPA ${R.upa} possui ${POS.fmt(I.area, 4)} ha de área líquida, com ${I.nArvores} árvores inventariadas de ${I.nEspecies} espécies no inventário florestal 100%.`],
      ['Custo (R$ ou %)', v('custo')], ['Receita (R$ ou %)', v('receita')], ['Lucro (R$ ou %)', v('lucro')], ['Cronograma de atividades do POA', v('cronograma')]], cab: 0, largura: [3600, 6000] },
    { h: 'Fase pré-exploratória', nivel: 2 },
    { tabela: [['Placa de identificação do POA/PMFS', v('placaPmfs')], ['Placas proibitivas (caça e pesca predatória)', v('placasProibitivas')], ['Plaquetas de identificação das árvores', v('plaquetas')],
      ['Placas de delimitação de UPA/UT', v('placasUpaUt')], ['Placas de início e fim de faixa', v('placasFaixa')], ['Parcelas permanentes (1/200 ha)', `Quantidade: ${v('parcelasQtd')}`],
      ['CAP remanescente (cm)', I.capCorteMin != null ? `≤ ${I.capCorteMin - 1} cm (abaixo do CAP de corte) e remanescentes de corte por critério técnico` : '—'],
      ['CAP de corte (cm)', I.capCorteMin != null ? `≥ ${I.capCorteMin} cm` : '—'], ['CAP porta-semente (cm)', I.capPsMin != null ? `≥ ${I.capPsMin} cm` : '—'],
      ...q.catsTodas.map(c => [`Número de árvores: ${c}`, `${I.n[c]} árvores`]),
      ...q.cats.map(c => [`Área basal: ${c} (m²)`, `${t4(I.ab[c])} m²`]),
      ['Intensidade de corte de área basal (%)', `${POS.fmt(I.intensAbPct, 2)} %`], ['Desconto de casca (%)', v('casca')],
      ['Fórmula de cubagem da árvore com casca', v('formulaCC')], ['Fórmula de cubagem da árvore sem casca', v('formulaSC')],
      ['Volumetria de corte sem casca (m³/ha)', `${t4(I.corteVscHa)} m³/ha`], ['Volumetria total de corte sem casca (m³)', `${t4(I.corteVsc)} m³`],
      ['Ciclo de corte (anos)', `${R.p.ciclo} anos`],
      ['Resultado da projeção do estoque futuro (m³/ha)', `${t4(I.estoqueFuturoHa)} m³/ha (remanescente ${t4(I.remVscHa)} m³/ha + ${R.p.ciclo} anos × ${br(R.p.ima)} m³/ha/ano)`],
      ['Resultado da projeção do estoque futuro total (m³)', `${t4(I.estoqueFuturoTotal)} m³`],
      ['Relatórios do inventário florestal 100% (meio digital)', 'Seguem em anexo: ficha de campo do inventário 100% (via importador SIMLAM); quadro geral das espécies; quadros de volume e de área basal por categoria (remanescente, porta-semente, corte e total) na UPA e por hectare; número de indivíduos por categoria; número de indivíduos de corte por classe de diâmetro e espécie.']], cab: 0, largura: [4200, 5400] },
    { h: 'Fase exploratória', nivel: 2 },
    { tabela: [['Mapa exploratório', 'Segue em anexo o mapa exploratório com árvores de corte, remanescentes e porta-sementes, estradas, esplanadas, APP, parcelas permanentes e limites da UPA/UT.'],
      ['Estrada existente', `Largura: ${v('estExistLarg')} m · Extensão: ${v('estExistExt')} m`], ['Estrada primária', `Largura: ${v('estPrimLarg')} m · Extensão: ${v('estPrimExt')} m`],
      ['Estrada secundária', `Largura: ${v('estSecLarg')} m · Extensão: ${v('estSecExt')} m`], ['Esplanadas (20 × 25 m)', `Quantidade: ${v('esplanadasQtd')}`],
      ['Esplanada principal', `${v('esplanadaPrincipal')} · Quantidade: ${v('esplanadaPrincipalQtd')}`], ['Alojamentos e refeitórios', v('alojamento')],
      ['Infraestrutura na UPA', infra.pct == null ? '[[PREENCHER]]' : `${POS.fmt(infra.totalHa, 4)} ha = ${POS.fmt(infra.pct, 2)} % da UPA`],
      ['Corte de cipó', v('corteCipo')], ['Descrição da cadeia de custódia', v('cadeiaCustodia')], ['Equipe de exploração da UPA', v('equipe')],
      ['Equipamentos/maquinários para exploração', v('maquinas')], ['Equipamentos de proteção individual', v('epi')], ['Abate das árvores', v('abate')],
      ['Manutenção das árvores existentes nas APPs', v('app')], ['Proteção das espécies proibidas, remanescentes e porta-sementes', v('protecaoEspecies')]], cab: 0, largura: [3600, 6000] },
    { h: 'Fase pós-exploratória', nivel: 2 },
    { tabela: [['Tratamento silvicultural pós-corte', v('silvicultura')], ['Medidas de proteção florestal', v('protecaoFlorestal')]], cab: 0, largura: [3600, 6000] },
    { h: 'Concordância com as normas vigentes', nivel: 2 },
    { tabela: decl.map(d => [d, `Eu, ${detentor}, CPF/CNPJ ${cpfDet}, declaro que o POA foi elaborado e será executado conforme esta norma.`]), cab: 0, largura: [3600, 6000] },
    { p: '\n\n______________________________________\n' + detentor + '\nDetentor', centro: true },
    { p: '\n\n______________________________________\n' + (poaValor('rtNome') || '[[PREENCHER: RT]]') + '\nResponsável técnico · CREA ' + (poaValor('rtCrea') || '[[PREENCHER]]') + ' · ART ' + (poaValor('rtArt') || '[[PREENCHER]]'), centro: true },
    { p: `Documento gerado pelo Florest Inventário em ${new Date().toLocaleDateString('pt-BR')} para revisão da RT. Conferir com o TR 02 vigente antes de converter em PDF e assinar.`, tam: 8 },
  ];
  return DOCX.documento(blocos);
}

// Pedido de aproveitamento de resíduo florestal: vai sempre na 2ª fase e nas respostas de NP (IN SEMA 06/2023; TR 08 SUGF).
function docResiduos(R) {
  const I = R.ind, base = I.residuoBase === 'vsc' ? 'VSC' : 'VCC', vsc = I.corteVsc || 0, vcc = I.corteVcc || 0, casca = Math.max(0, vcc - vsc);
  const quem = poaValor('detNome') || poaValor('propNome'), f = v => v || '[[PREENCHER]]';
  return DOCX.documento([
    { p: 'ANEXO II · PEDIDO DE APROVEITAMENTO DE RESÍDUO DA EXPLORAÇÃO FLORESTAL', negrito: true, centro: true },
    { p: `${poaValor('imovel') || S.projeto.imovel || ''} · UPA ${R.upa} · ${POS.fmt(I.area, 4)} ha`, centro: true },
    { h: '1. Pedido', nivel: 2 },
    { p: `${f(quem)}, detentor do PMFS do imóvel ${f(poaValor('imovel') || S.projeto.imovel)}, Licença Florestal/processo ${f(poaValor('protocoloLf'))}, solicita à SEMA-MT a autorização para o aproveitamento de ${POS.fmt(I.residuoSt, 4)} st de resíduo florestal (galhada, sapopemas e pontas) gerado pela exploração da UPA ${R.upa}, junto com a AUTEX do POA, conforme a IN SEMA 06/2023 e o TR 08 SUGF.`, justificar: true },
    { h: '2. Quantificação do volume', nivel: 2 },
    { p: `Sem estudo de cubagem e sem vistoria é permitido o aproveitamento de até ${br(R.p.residuoStPorM3)} st de resíduo por m³ de tora autorizada, mais a casca (10%) prevista na norma (IN SEMA 06/2023). Esse volume não entra na intensidade de corte. O cálculo usa o volume de corte com casca (${base}), como nos Anexos II aprovados.`, justificar: true },
    { p: 'Quadro 01: volume de resíduo solicitado', negrito: true },
    { tabela: [['Tora sem casca (VSC, m³)', 'Casca 10% (m³)', `Base do cálculo (${base}, m³)`, `Resíduo (${br(R.p.residuoStPorM3)} st/m³)`, 'st por ha'],
      [n4(vsc), n4(casca), n4(I.residuoBaseVol), n4(I.residuoSt), n4(I.residuoStHa)]], largura: [2000, 1700, 2100, 2100, 1700] },
    { p: 'Acima desse volume é exigido laudo técnico com estudo de cubagem e vistoria (TR 08 SUGF).', tam: 9 },
    { h: '3. Metodologia de extração', nivel: 2 },
    { p: 'Após o corte e o arraste das toras em cada faixa, a equipe de resíduos traça a galhada e as sapopemas com motosserra em peças de até 1,20 m, levadas até as trilhas de arraste e daí à esplanada. Na esplanada o material é carregado com pá carregadeira e transportado com GF2 emitida no SISFLORA 2.0, em estéreo (st).', justificar: true },
    { h: '4. Destino', nivel: 2 },
    { p: '[[PREENCHER: destinatário (CC-SEMA) e uso do resíduo: lenha, carvão, energia.]]', justificar: true },
    { p: `\n${new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}.` },
    ...assinaturas(true),
  ]);
}

function linhasVulneraveis(R) {
  return [['Espécie', 'Nome científico', 'Ameaça', 'Corte', 'Porta Sementes', 'Remanescente', 'PS exigidos', 'Situação'],
    ...R.quadros.vulneraveis.map(x => [x.nome, x.cientifico, x.ameaca, x.corte, x.ps, x.rem, x.proibida ? 'proibida de corte' : x.exigidos ?? '—', x.ok ? 'ok' : 'PENDENTE'])];
}

// Material botânico (exsicatas) para o herbário: espécies que a SEMA costuma questionar ou que exigem identificação segura.
function listaExsicatas(R) {
  const motivos = new Map(), add = (nome, cient, m) => { const k = nome; if (!motivos.has(k)) motivos.set(k, { nome, cientifico: cient, motivos: new Set(), arv: [] }); motivos.get(k).motivos.add(m); };
  for (const a of R.lista) {
    if (a.vulneravel || a.ameaca) add(a.nome, a.cientifico, `ameaçada ${a.ameaca || 'VU'} (Portaria MMA 148/2022)`);
    if (POS.OCORRENCIA_QUESTIONADA.some(n => String(a.cientifico || '').toLowerCase().startsWith(n.toLowerCase()))) add(a.nome, a.cientifico, 'ocorrência questionada pela SEMA (REFLORA)');
    if (POS.cientificoIncompleto(a.cientifico)) add(a.nome, a.cientifico, 'nome científico incompleto');
    if (a.pendente) add(a.nome, a.cientifico, 'identificação pendente no app');
  }
  for (const x of motivos.values()) x.arv = R.lista.filter(a => a.nome === x.nome).sort((a, b) => (b.categoria === 'Corte') - (a.categoria === 'Corte')).slice(0, 3);
  // CITES (IN Ibama 28/2024, art. 12): 3% das árvores de corte, no mínimo 4 por UT, espalhadas na UT
  const cites = [];
  for (const u of POS.exsicatasCites(R.lista, R.p.upasPmfs).uts) {
    const passo = u.arvores.length / u.n, escolhidas = Array.from({ length: u.n }, (_, i) => u.arvores[Math.floor(i * passo)]);
    const porEsp = {}; for (const a of escolhidas) (porEsp[a.cientifico || a.nome] ||= []).push(a);
    for (const L of Object.values(porEsp)) cites.push({ nome: `${L[0].nome} · UT ${u.ut}`, cientifico: L[0].cientifico, motivos: new Set([`CITES: amostra obrigatória (${L.length} árv.; IN Ibama 28/2024, art. 12)`]), arv: L });
  }
  return [...cites, ...motivos.values()];
}
function docExsicatas(R) {
  const L = listaExsicatas(R), gms = v => v == null ? '' : CALC.gms(v);
  return DOCX.documento([
    { p: 'RELAÇÃO DE MATERIAL BOTÂNICO (EXSICATAS) PARA HERBÁRIO', negrito: true, centro: true },
    { p: `${poaValor('imovel') || S.projeto.imovel || ''} · UPA ${R.upa}`, centro: true },
    { p: 'Espécies CITES (ipê, cumaru e cedro): coletar material botânico de 3% das árvores selecionadas para corte (1% se o PMFS tiver mais de 3 UPAs), no mínimo 2 por UT, distribuídas na UPA, e depositar em herbário da Rede Brasileira de Herbários. O relatório de identificação traz o método, o grau de confiança, a espécie, a coordenada decimal e o nº da árvore no IF 100% (IN Ibama 28/2024 com a IN Ibama 5/2025, art. 12).', justificar: true },
    { p: 'Coletar ramos férteis (flor ou fruto) ou, na falta, ramos estéreis com folhas e casca de cada espécie abaixo, das árvores indicadas, prensar e enviar ao herbário para confirmar a identificação. O número do tombo vai na resposta à SEMA.', justificar: true },
    L.length ? { tabela: [['Espécie', 'Nome científico', 'Motivo', 'Árvores para coleta (nº, categoria, coordenada)', 'Nº do tombo'],
      ...L.map(x => [x.nome, x.cientifico || '[[PREENCHER]]', [...x.motivos].join('; '), x.arv.map(a => `nº ${a.plaqueta} (${a.categoria}${a.lat != null ? `, ${gms(a.lat)} ${gms(a.lon)}` : ''})`).join('\n'), '[[PREENCHER]]'])],
      largura: [1800, 2200, 2400, 3600, 1200], fonte: 8 } : { p: 'Nenhuma espécie precisa de coleta nesta UPA.' },
    { p: 'Herbário de destino: [[PREENCHER]]. Coletor: [[PREENCHER]]. Data: [[PREENCHER]].' },
  ], { paisagem: true });
}

function linhasQuadro(cab, linhas, total, div) {
  const f = row => row.map((c, i) => i === 0 ? c : n4(div ? c / div : c));
  return [cab, ...linhas.map(f), f(total)];
}

function docQuadros(R) {
  const q = R.quadros, a = R.ind.area, cabCat = ['Espécie', ...q.cats, 'Total Geral'];
  const larg = n => [2600, ...Array(n - 1).fill(Math.floor(11200 / (n - 1)))];
  const B = [
    { p: `QUADROS DO INVENTÁRIO FLORESTAL 100% · UPA ${R.upa} · ${POS.fmt(a, 4)} ha`, negrito: true, centro: true },
    { p: 'Itens "a" a "h" do Formulário II do TR 02 SUGF. Volumes sem casca (VSC, m³); área basal em m².', centro: true, tam: 9 },
    { h: 'a) Ficha de campo do inventário florestal 100%', nivel: 2 },
    { p: 'Apresentada em meio digital no formato do importador do SIMLAM (ArquivoInventario.csv), com todas as árvores, categorias, CAP, DAP, altura, VCC, VSC, AB e coordenadas.' },
    { h: 'b) Quadro geral das espécies botânicas', nivel: 2 },
    { tabela: [['Nome popular', 'Nome científico'], ...q.especies], largura: [5000, 8800] },
    { h: 'c) Volume por categoria na área total (m³)', nivel: 2 },
    { tabela: linhasQuadro(cabCat, q.volume, q.volumeTotal), largura: larg(cabCat.length), negritoUltima: true },
    { h: 'd) Volume por categoria por hectare (m³/ha)', nivel: 2 },
    { tabela: a > 0 ? linhasQuadro(cabCat, q.volume, q.volumeTotal, a) : [['Informe a área da UPA.']], largura: larg(cabCat.length), negritoUltima: true },
  ];
  if (q.porUt.length > 1) B.push({ p: 'Volume por UT (m³ e m³/ha)', negrito: true },
    { tabela: [['UT', 'Área (ha)', ...q.cats.flatMap(c => [`${c} (m³)`, `${c} (m³/ha)`])], ...q.porUt.map(u => [String(u.ut), u.area ? n4(u.area) : '—', ...q.cats.flatMap(c => [n4(u.cat[c].vsc), u.area ? n4(u.cat[c].vsc / u.area) : '—'])])], largura: larg(2 + q.cats.length * 2), fonte: 8 });
  B.push(
    { h: 'e) Área basal por categoria na área total (m²)', nivel: 2 },
    { tabela: linhasQuadro(cabCat, q.abasal, q.abasalTotal), largura: larg(cabCat.length), negritoUltima: true },
    { h: 'f) Área basal por categoria por hectare (m²/ha)', nivel: 2 },
    { tabela: a > 0 ? linhasQuadro(cabCat, q.abasal, q.abasalTotal, a) : [['Informe a área da UPA.']], largura: larg(cabCat.length), negritoUltima: true },
    { h: 'g) Número de indivíduos por categoria', nivel: 2 },
    { tabela: [['Espécie', ...q.catsTodas, 'Total Geral'], ...q.individuos, q.individuosTotal], largura: larg(q.catsTodas.length + 2), negritoUltima: true },
  );
  B.push({ p: 'Número de indivíduos das espécies de interesse comercial (com árvores de corte) por categoria', negrito: true },
    { tabela: [['Espécie', 'Corte', 'Porta Sementes', 'Remanescente', 'Total'], ...q.comerciais, ['Total Geral', ...[1, 2, 3, 4].map(i => q.comerciais.reduce((s, l) => s + l[i], 0))]], largura: larg(5), negritoUltima: true });
  B.push({ p: 'Espécies ameaçadas (Portaria MMA 148/2022) e porta-sementes exigidos', negrito: true },
    q.vulneraveis.length ? { tabela: linhasVulneraveis(R), largura: [2400, 2600, 900, 1000, 1100, 1300, 1300, 1300] } : { p: 'Nenhuma espécie ameaçada no inventário desta UPA.' },
    { p: `VU: corte permitido mantendo ${R.p.psPctVU}% das árvores aptas e ao menos ${R.p.psPor100haVU} árv./100 ha como porta-sementes (IN SEMA 06/2023, art. 11-A, §1º, IV, incluído pela IN SEMA 01/2025), em cada UT. CR e EN: proibidas de corte.`, tam: 8 });
  if (q.porUt.length > 1) B.push({ p: 'Número de indivíduos por UT', negrito: true },
    { tabela: [['UT', ...q.catsTodas, 'Total'], ...q.porUt.map(u => [String(u.ut), ...q.catsTodas.map(c => u.cat[c].n), q.catsTodas.reduce((s, c) => s + u.cat[c].n, 0)])], largura: larg(q.catsTodas.length + 2) });
  B.push(
    { h: `h) Número de indivíduos de corte por classe de diâmetro (${R.p.classe} cm) e espécie`, nivel: 2 },
    { tabela: [['Espécie', ...q.classes.map(String), 'Total Geral'], ...q.classesCorte, q.classesTotal], largura: larg(q.classes.length + 2), fonte: 7, negritoUltima: true },
  );
  return DOCX.documento(B, { paisagem: true });
}

function docToras(R) {
  const q = R.quadros, B = [];
  q.toras.forEach((u, i) => {
    if (i) B.push({ quebra: true });
    const area = u.area || (q.toras.length === 1 ? R.ind.area : null);
    const tot = u.linhas.reduce((s, l) => s + l.vsc, 0);
    B.push({ p: `QUADRO DE VOLUME DE TORAS · UPA ${R.upa} · UT ${u.ut}${area ? ` · ${POS.fmt(area, 4)} ha` : ''}`, negrito: true, centro: true },
      { tabela: [['Nº', 'Nome científico', 'Nome popular', 'Nº árvores', 'VSC (m³/ha)', 'VSC área total (m³)'],
        ...u.linhas.sort((a, b) => a.cientifico.localeCompare(b.cientifico)).map((l, k) => [String(k + 1).padStart(2, '0'), l.cientifico, l.nome, l.n, area ? n4(l.vsc / area) : '—', n4(l.vsc)]),
        ['', 'Total', '', u.linhas.reduce((s, l) => s + l.n, 0), area ? n4(tot / area) : '—', n4(tot)]], largura: [700, 3300, 2200, 1100, 1100, 1200], fonte: 9, negritoUltima: true });
    if (!area) B.push({ p: '[[Informe a área de efetiva exploração desta UT na aba Pós-inventário para o volume por hectare.]]', tam: 9 });
  });
  return DOCX.documento(B);
}

function xlsxQuadros(R) {
  const q = R.quadros, a = R.ind.area, cabCat = ['Espécie', ...q.cats, 'Total Geral'];
  const ind = R.ind;
  const resumo = [['Indicador', 'Valor'], ['UPA', R.upa], ['Área (ha)', a], ['Árvores', ind.nArvores], ['Espécies', ind.nEspecies],
    ...q.catsTodas.map(c => [`Nº ${c}`, ind.n[c]]), ...q.cats.map(c => [`AB ${c} (m²)`, n4(ind.ab[c])]), ['Intensidade AB (%)', n4(ind.intensAbPct)],
    ['VCC corte (m³)', n4(ind.corteVcc)], ['VSC corte (m³)', n4(ind.corteVsc)], ['VSC corte (m³/ha)', n4(ind.corteVscHa)], ['VSC remanescente (m³/ha)', n4(ind.remVscHa)],
    ['Ciclo (anos)', R.p.ciclo], ['Estoque futuro (m³/ha)', n4(ind.estoqueFuturoHa)], ['Estoque futuro total (m³)', n4(ind.estoqueFuturoTotal)], ['Resíduo sem vistoria (st)', n4(ind.residuoSt)]];
  const num_ = l => l.map(r => r.map(v => v === '—' ? '' : v));
  return xlsx([
    { nome: 'RESUMO', linhas: num_(resumo) },
    { nome: 'b ESPECIES', linhas: [['Nome popular', 'Nome científico'], ...q.especies] },
    { nome: 'c VOLUME', linhas: num_(linhasQuadro(cabCat, q.volume, q.volumeTotal)) },
    { nome: 'd VOLUME HA', linhas: a > 0 ? num_(linhasQuadro(cabCat, q.volume, q.volumeTotal, a)) : [['Informe a área da UPA']] },
    { nome: 'e AREA BASAL', linhas: num_(linhasQuadro(cabCat, q.abasal, q.abasalTotal)) },
    { nome: 'f AREA BASAL HA', linhas: a > 0 ? num_(linhasQuadro(cabCat, q.abasal, q.abasalTotal, a)) : [['Informe a área da UPA']] },
    { nome: 'g INDIVIDUOS', linhas: [['Espécie', ...q.catsTodas, 'Total Geral'], ...q.individuos, q.individuosTotal] },
    { nome: 'g COMERCIAIS', linhas: [['Espécie', 'Corte', 'Porta Sementes', 'Remanescente', 'Total'], ...q.comerciais] },
    { nome: 'AMEACADAS', linhas: linhasVulneraveis(R) },
    { nome: 'h CLASSES DAP', linhas: [['Espécie', ...q.classes, 'Total Geral'], ...q.classesCorte, q.classesTotal] },
    { nome: 'POR UT', linhas: num_([['UT', 'Área (ha)', ...q.catsTodas.flatMap(c => [`${c} N`, `${c} VSC`, `${c} AB`])], ...q.porUt.map(u => [u.ut, u.area || '', ...q.catsTodas.flatMap(c => [u.cat[c].n, n4(u.cat[c].vsc), n4(u.cat[c].ab)])])]) },
    { nome: 'TORAS POR UT', linhas: num_([['UT', 'Nome científico', 'Nome popular', 'Nº árvores', 'VSC (m³)'], ...q.toras.flatMap(u => u.linhas.map(l => [u.ut, l.cientifico, l.nome, l.n, n4(l.vsc)]))]) },
  ]);
}

// ArquivoInventario.csv no modelo do importador do SIMLAM (mesmo cabeçalho do ModeloInventarioFlorestal.csv).
function csvSimlam(lista) {
  const cab = ['COD_INVENT', 'COD_UPA', 'COD_UT', 'FAIXA', 'NUM_ARVORE', 'CATEGORIA', 'COD_ESSEN', 'CAP', 'DAP', 'ALTURA', 'VCC', 'VSC', 'AB', 'SF', 'QF', 'FINALIDADE', 'LONGITUDE(GMS)', 'LATITUDE(GMS)'];
  const ord = [...lista].sort((a, b) => (+a.plaqueta || 0) - (+b.plaqueta || 0));
  const linhas = ord.map((a, i) => [a.codInvent || i + 1, a.upa, a.ut, a.faixa ?? '', a.plaqueta, a.categoria, a.codSema || a.codEsp, a.cap, br(a.dap), br(a.altura), br(a.vcc), br(a.vsc), br(a.ab),
    a.sf ?? '', a.qf ?? '', a.finalidade || '', a.lonGms || (a.lon != null ? CALC.gms(a.lon) : ''), a.latGms || (a.lat != null ? CALC.gms(a.lat) : '')]);
  return linhasCsv(cab, linhas);
}

function shapeSimlam(lista) {
  const z = +S.projeto.zonaUtm;
  const campos = [['ID', 'N', 35], ['COD_INVENT', 'N', 35], ['COD_APRT', 'N', 10], ['COD_UPA', 'N', 10], ['COD_UT', 'N', 10], ['FAIXA', 'N', 10], ['NUM_ARVORE', 'N', 10],
    ['CATEGORIA', 'C', 20], ['COD_ESSEN', 'N', 10], ['QF', 'C', 10], ['CAP', 'F', 18, 12], ['ALTURA', 'F', 18, 12], ['DAP', 'F', 18, 12], ['VCC', 'F', 18, 12], ['AB', 'F', 18, 12],
    ['FINALIDADE', 'C', 20], ['NM_CIENTIF', 'C', 200], ['NM_POPULAR', 'C', 200], ['VSC', 'F', 18, 12], ['SF', 'C', 10], ['LONGITUDE', 'C', 13], ['LATITUDE', 'C', 13],
    ['TIPO', 'N', 2], ['COD_AEP', 'N', 10], ['PROJETO_DI', 'N', 10]].map(([nome, tipo, tam, dec]) => ({ nome, tipo, tam, dec }));
  const tipo = { 'Corte': 1, 'Proibida de corte': 2, 'Porta Sementes': 3, 'Remanescente': 6 };
  const pontos = [...lista].sort((a, b) => (+a.plaqueta || 0) - (+b.plaqueta || 0)).filter(a => a.E != null).map((a, i) => ({ x: a.E, y: a.N, atrib: [i + 1, +a.codInvent || i + 1, null, a.upa, a.ut, a.faixa, +a.plaqueta || null, a.categoria,
    +a.codSema || null, String(a.qf ?? ''), a.cap, a.altura, a.dap, a.vcc, a.ab, a.finalidade || '', a.cientifico || '', a.nome || '', a.vsc, String(a.sf ?? ''),
    a.lonGms || (a.lon != null ? CALC.gms(a.lon) : ''), a.latGms || (a.lat != null ? CALC.gms(a.lat) : ''), tipo[a.categoria] ?? null, null, null] }));
  if (!pontos.length) return null;
  const s = shapefilePontos(pontos, campos, prjSirgasUtm(z));
  return [{ nome: 'INVENTARIO.shp', dados: s.shp }, { nome: 'INVENTARIO.shx', dados: s.shx }, { nome: 'INVENTARIO.dbf', dados: s.dbf }, { nome: 'INVENTARIO.prj', dados: s.prj }, { nome: 'INVENTARIO.cpg', dados: s.cpg }];
}
