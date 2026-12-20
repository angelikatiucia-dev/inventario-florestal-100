// Exportação para o protocolo na SEMA-MT, no mesmo modelo das pastas dos PMFS Vale do Verde XX e XXII:
//   1ª FASE/E-SAC (Licença Florestal), 2ª FASE/PROTOCOLO numerado + SIMLAM + MAPA DIGITAL + INFRAESTRUTURA,
//   e PENDENCIA/PROTOCOLO para responder às notificações (NP).
// Os itens que mais voltaram em pendência (NP 165133, 165146, 165771 e 165782) estão nas listas abaixo.
// O app gera os .docx e os arquivos digitais; a RT revisa, salva em PDF, assina (.p7s) e protocola.

// [nº, nome do arquivo, o que é, gerador (R => Blob) ou null, de onde vem / norma]
function checklistFase2(R) {
  const uts = R.quadros.uts;
  const l = [
    ['01', 'REQUERIMENTO PADRÃO', 'Requerimento padrão do POA (emitir no SIMLAM) assinado', null, 'TR 02'],
    ['02', 'ART', 'ART de elaboração e ART de EXECUÇÃO do PMFS, cobrindo todo o ciclo de corte', null, 'TR 01; NP 165771 e 165782, item 1-2'],
    ['03', 'ANEXO III in 05 - FORMULARIO II POA', 'Roteiro básico do POA (Formulário II)', docFormularioII, 'TR 02'],
    ['04', 'Quadros de A a H', 'Quadros de A a H e quadro de indivíduos das espécies comerciais', docQuadros, 'TR 02; NP 165771 item 13'],
    ['05', 'Quadros de volume de toras por UT', 'Volume de toras por espécie em cada UT', docToras, 'TR 02'],
    ['06', 'ANEXO II residuo florestal', 'Quantificação de resíduos (0,5 st por m³)', docResiduos, 'TR 08; IN SEMA 06/2023'],
    ['07', 'ANEXOS', 'Custos, equipe e máquinas, EPI, parcelas permanentes, cronograma e placas', null, 'TR 02'],
    ['08', 'DECLARACAO EVENTOS NATURAIS E EXPLORACAO INCIDENTE', 'Situações de eventos naturais e exploração incidente na UPA', docDeclaracaoEventos, 'Decreto 1.313/2022; NP 165771 e 165782'],
    ['09', 'CONTRATO E OFICIO DAS PARTES', 'Contrato com o detentor (firma reconhecida, 2 testemunhas) e ofício explicando a função de quem assina o POA', null, 'TR 02; NP 165771 item 1'],
    ['10', 'PARCELAS PERMANENTES', 'Relatório e mapa das parcelas permanentes (1 a cada 200 ha)', null, 'TR 02'],
    ['11', 'MapaTematico', 'Mapa temático do inventário gerado no SIMLAM', null, 'NP 165771 e 165782'],
    ['12', 'CARTA IMAGEM', 'Carta-imagem da UPA', null, 'TR 02'],
    ['13', 'MAPA_INFRA', 'Mapa de infraestrutura (estradas, esplanadas, faixas)', null, 'TR 02'],
    ['14', 'MAPA_VERTICES', 'Mapa de vértices da UPA', null, 'Protocolos Vale do Verde'],
    ['15', 'RelatorioDoPmfs', 'Relatório do Projeto de Manejo gerado no SIMLAM', null, 'NP 165771 e 165782'],
    ['16', 'ArquivoMapaExploratorioInventario', 'Mapa exploratório do inventário gerado no SIMLAM', null, 'Pendências Vale do Verde'],
    ['17', 'INVENTARIO_TOTAL', 'Mapa do inventário da UPA inteira', null, 'TR 02'],
  ];
  uts.forEach((u, i) => l.push([String(18 + i), `INVENTARIO${u}`, `Mapa do inventário da UT ${u}`, null, 'TR 02']));
  return l;
}

const CHECKLIST_FASE1 = [
  ['01', 'REQUERIMENTO PADRÃO', 'Requerimento padrão da Licença Florestal (SIMLAM), em nome do proprietário atual', null, 'TR 02; NP 165146 item 1'],
  ['02', 'Ofício', 'Ofício de apresentação, com as partes e a relação jurídica entre empreendedor e proprietário', () => docOficioFase1(), 'NP 165133 item 2; NP 165146 item 3'],
  ['03', 'ANEXO II', 'Formulário I do TR 02', null, 'TR 02'],
  ['04', 'cronograma', 'Cronograma físico', null, 'TR 02'],
  ['05', 'ART', 'ART do projeto com o contratante correto', null, 'TR 01; NP 165146 item 2'],
  ['06', 'Contrato', 'Contrato de comodato/arrendamento (firma reconhecida, 2 testemunhas, validade > 2 anos)', null, 'TR 02'],
  ['07', 'DOCUMENTOS PESSOAIS', 'RG/CNH, contrato social, CNPJ e procuração do proprietário, detentor e representante', null, 'TR 01'],
  ['08', 'COMPROVANTE DE ENDEREÇO', 'Comprovante de endereço atualizado do proprietário e da RT', null, 'TR 01; NP 165133 item 3; NP 165146 item 4'],
  ['09', 'CTF IBAMA PROPRIETARIO', 'Cadastro Técnico Federal do proprietário/interessado com data de validade', null, 'Portaria 298/2021/SEMA; NP 165133 item 4'],
  ['10', 'DOCUMENTAÇÃO ENG', 'Documentos da RT', null, 'TR 01'],
  ['11', 'Certificado Responsavel Tecnico', 'Cadastro Técnico Estadual da RT', null, 'TR 01'],
  ['12', 'CTF RT', 'CTF/AIDA da RT', null, 'TR 01'],
  ['13', 'CAR - Demonstrativo', 'Demonstrativo do CAR', null, 'LC 523/2013'],
  ['14', 'MATRICULA', 'Certidão de inteiro teor da matrícula (até 90 dias)', null, 'TR 01'],
  ['15', 'RelatorioUpload', 'Relatório de upload do projeto digital (SIMLAM)', null, 'SIMLAM'],
  ['16', 'MAPA DO IMOVEL', 'Mapa do imóvel', null, 'TR 02'],
  ['17', 'MANEJO', 'Mapa da AMF', null, 'TR 02'],
  ['18', 'MAPA TEMATICO', 'Mapa temático', null, 'TR 02'],
  ['19', 'CROQUI DE LOCALIZAÇÃO', 'Croqui de acesso com o caminhamento em coordenadas até o centro urbano mais próximo', null, 'NP 165133 item 5; NP 165146 item 6'],
  ['20', 'PUBLICAÇÃO DOE E JORNAL', 'Página inteira da publicação no Diário Oficial e no jornal', () => docPublicacao(), 'LC 232/2005; NP 165133 item 1'],
  ['21', 'TAXA E COMPROVANTE', 'Taxa de análise e comprovante de pagamento', null, 'Pendência de taxa (Vale do Verde XX e XXII)'],
];

// Histórico da dinâmica (aba Planejamento): seletiva + fogo na mesma área pede o relatório técnico de fogo.
function historicoDinamica() { return (typeof PI_ !== 'undefined' && PI_.plan?.dinamica?.restricoes) || null; }
function checklistFase1() {
  const r = historicoDinamica(), l = [...CHECKLIST_FASE1];
  if (r?.seletivaFogo.ha > 0) l.push(['22', 'RELATORIO TECNICO DE FOGO', `Relatório técnico de fogo: ${POS.fmt(r.seletivaFogo.ha, 2)} ha com exploração seletiva e fogo na mesma área`, () => docRelatorioFogo(), 'Dinâmica do imóvel (orientação da RT; VALIDAR no TR)']);
  return l;
}
function htmlChecklist(fase, R) {
  const c = S.projeto.posChecklist || {}, lista = fase === 2 ? checklistFase2(R) : checklistFase1();
  return `<table class="lista"><tbody>${lista.map(([n, nomeArq, txt, ger, norma]) => { const k = `f${fase}_${n}`;
    return `<tr><td>${n}</td><td>${esc(txt)} <small>(${esc(norma)})</small></td>
    <td>${ger ? '<span class="bom">gerado</span>' : `<label class="confirma" style="margin:0"><input type="checkbox" data-chk="${k}" ${c[k] ? 'checked' : ''}>tenho</label>`}</td></tr>`; }).join('')}</tbody></table>`;
}

// ---------- documentos novos ----------
function cabecalhoOficio(assunto) {
  const P = S.projeto, cidade = (poaValor('rtEnd').match(/,\s*([^,/]+)\/?MT/i) || [])[1] || '[[PREENCHER: cidade]]';
  return [
    { p: `${cidade}-MT, ${new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}.`, centro: false },
    { p: 'À Secretaria de Estado de Meio Ambiente de Mato Grosso (SEMA-MT)\nCoordenadoria de Recursos Florestais (CRF) / Superintendência de Gestão Florestal (SUGF)\nCuiabá-MT' },
    { p: `Assunto: ${assunto}`, negrito: true },
    { p: `Imóvel: ${fp(poaValor('imovel') || P.imovel)} · Município: ${fp(poaValor('municipio'))} · CAR: ${fp(poaValor('car'))}` },
  ];
}
function assinaturas(comDetentor = true) {
  const b = [];
  if (comDetentor) b.push({ p: `\n\n______________________________________\n${fp(poaValor('detNome') || poaValor('propNome'))}\nCPF/CNPJ ${fp(poaValor('detCpf') || poaValor('propCpf'))}`, centro: true });
  b.push({ p: `\n\n______________________________________\n${fp(poaValor('rtNome'))}\nEngenheira(o) Florestal · CREA ${fp(poaValor('rtCrea'))}`, centro: true });
  return b;
}

// Ofício da 1ª fase: quem são as partes e qual a relação jurídica (pendência que voltou nas duas Vale do Verde).
function docOficioFase1(R) {
  const area = R?.ind?.area || +S.projeto.areaPlano || null;
  const mesmo = !poaValor('detNome') || poaValor('detNome') === poaValor('propNome');
  return DOCX.documento([
    ...cabecalhoOficio('Requerimento de Licença Florestal (Fase 1) do Plano de Manejo Florestal Sustentável (PMFS)'),
    { p: 'Prezados,', depois: 200 },
    { p: `Encaminhamos o requerimento da Licença Florestal do PMFS do imóvel ${fp(poaValor('imovel') || S.projeto.imovel)}, no município de ${fp(poaValor('municipio'))}, com Área de Manejo Florestal (AMF) de ${area ? POS.fmt(area, 4) : '[[PREENCHER]]'} ha, conforme o TR 02/CRF/SUGF/SEMA-MT.`, justificar: true },
    { p: 'Partes que participam do processo e relação jurídica entre elas:', negrito: true },
    { tabela: [['Parte', 'Nome', 'CPF/CNPJ', 'Função no processo'],
      ['Proprietário', fp(poaValor('propNome')), fp(poaValor('propCpf')), 'Proprietário do imóvel (matrícula em anexo)'],
      ['Detentor / empreendedor', mesmo ? 'o próprio proprietário' : fp(poaValor('detNome')), mesmo ? '—' : fp(poaValor('detCpf')), mesmo ? 'Executa o PMFS' : 'Detentor do PMFS e executor da exploração'],
      ['Representante legal', poaValor('repNome') || '—', poaValor('repCpf') || '—', poaValor('repNome') ? 'Representa o interessado (procuração em anexo)' : '—'],
      ['Responsável técnico', fp(poaValor('rtNome')), fp(poaValor('rtCpf')), 'Elaboração e execução do PMFS (ART em anexo)']], largura: [2000, 2800, 1800, 3000] },
    { p: mesmo ? 'O proprietário do imóvel é o próprio detentor do PMFS.'
      : `A relação entre o proprietário e o detentor é regida por [[PREENCHER: contrato de comodato / arrendamento / parceria]] firmado em [[PREENCHER: data]], com firma reconhecida e duas testemunhas, válido até [[PREENCHER: data]], que autoriza o detentor a executar o manejo florestal no imóvel. O contrato segue em anexo.`, justificar: true },
    { p: 'Colocamo-nos à disposição para os esclarecimentos necessários.' },
    { p: 'Atenciosamente,' },
    ...assinaturas(true),
  ]);
}

// Texto da súmula para publicação no DOE e no jornal.
function docPublicacao(R) {
  const area = R?.ind?.area || +S.projeto.areaPlano || null, quem = poaValor('detNome') || poaValor('propNome');
  return DOCX.documento([
    { p: 'SÚMULA DE PEDIDO DE LICENÇA', negrito: true, centro: true },
    { p: `${fp(quem)}, CPF/CNPJ ${fp(poaValor('detCpf') || poaValor('propCpf'))}, torna público que requereu à Secretaria de Estado de Meio Ambiente de Mato Grosso (SEMA-MT) a Licença Florestal (LF) para o Plano de Manejo Florestal Sustentável (PMFS) no imóvel ${fp(poaValor('imovel') || S.projeto.imovel)}, município de ${fp(poaValor('municipio'))}, com Área de Manejo Florestal de ${area ? POS.fmt(area, 4) : '[[PREENCHER]]'} ha. Não foi determinado Estudo de Impacto Ambiental.`, justificar: true },
    { p: 'Publicar no Diário Oficial do Estado e em jornal de circulação regional. Anexar ao processo a PÁGINA INTEIRA das duas publicações (NP 165133, item 1).', tam: 9 },
  ]);
}

function alertasHistorico() {
  const r = historicoDinamica(), a = [];
  if (r?.duplaSeletiva.ha > 0) a.push(`ATENÇÃO: ${POS.fmt(r.duplaSeletiva.ha, 2)} ha com duas explorações seletivas na mesma área. Essa área não pode ser manejada: tire da AMF/UPA antes de protocolar (camada RESTRICAO_HISTORICO).`);
  if (r?.seletivaFogo.ha > 0) a.push(`ATENÇÃO: ${POS.fmt(r.seletivaFogo.ha, 2)} ha com exploração seletiva e fogo. O relatório técnico de fogo foi incluído para a RT completar.`);
  return a;
}

// Relatório técnico de fogo: área com exploração seletiva e fogo (dinâmica do Planejamento). Modelo para a RT completar.
function docRelatorioFogo() {
  const d = PI_.plan?.dinamica, r = d?.restricoes, fogo = d?.feicoes?.fogo || [], sel = d?.feicoes?.seletiva || [];
  const linhas = (fs, tipo) => fs.map(f => [tipo, String(f.ano || ''), POS.fmt(f.areaHa, 4), f.origem || '', f.data ? String(f.data).slice(0, 10).split('-').reverse().join('/') : '']);
  return DOCX.documento([
    { p: 'RELATÓRIO TÉCNICO DE ÁREA COM EXPLORAÇÃO SELETIVA E FOGO', negrito: true, centro: true },
    { p: `${fp(poaValor('imovel') || S.projeto.imovel)} · ${fp(poaValor('municipio'))} · CAR ${fp(poaValor('car'))}`, centro: true },
    { h: '1. Objetivo', nivel: 2 },
    { p: 'Apresentar o histórico de exploração seletiva e de fogo na Área de Manejo Florestal (AMF), a avaliação da floresta atingida e a conclusão técnica sobre a inclusão da área no PMFS.', justificar: true },
    { h: '2. Histórico pela dinâmica de desmatamento (2000 até hoje)', nivel: 2 },
    { p: `Exploração seletiva: ${POS.fmt(r?.seletivaHa || 0, 2)} ha. Fogo: ${POS.fmt(r?.fogoHa || 0, 2)} ha. Seletiva e fogo na mesma área: ${POS.fmt(r?.seletivaFogo.ha || 0, 2)} ha. Duas seletivas na mesma área: ${POS.fmt(r?.duplaSeletiva.ha || 0, 2)} ha (fora do manejo).` },
    { tabela: [['Evento', 'Ano', 'Área (ha)', 'Origem da imagem', 'Data'], ...linhas(sel, 'Exploração seletiva'), ...linhas(fogo, 'Fogo')], largura: [2400, 900, 1400, 3000, 1600], fonte: 9 },
    { p: `Fontes: ${(d?.fontes || []).join('; ') || '[[PREENCHER]]'}. Shapefiles: EXP_SELETIVA, EXP_EVENTUAL e RESTRICAO_HISTORICO (mapa digital).`, tam: 9 },
    { h: '3. Avaliação de campo da área atingida', nivel: 2 },
    { p: '[[PREENCHER: data da vistoria, intensidade do fogo (rasteiro ou de copa), estado do sub-bosque e da regeneração natural, árvores comerciais mortas ou danificadas, estoque remanescente estimado.]]', justificar: true },
    { h: '4. Medidas de proteção e recuperação', nivel: 2 },
    { p: '[[PREENCHER: aceiros, brigada, vigilância no período de seca, condução da regeneração.]]', justificar: true },
    { h: '5. Conclusão', nivel: 2 },
    { p: '[[PREENCHER: a área pode ou não ser incluída na AMF/UPA, com a justificativa técnica.]]', justificar: true },
    { p: 'Modelo gerado pelo app a partir da dinâmica do Planejamento. Confira os itens exigidos no Termo de Referência vigente da CRF/SUGF.', tam: 8 },
    ...assinaturas(false),
  ]);
}

// Declaração exigida nas NP 165771 e 165782 (Decreto 1.313/2022): eventos naturais e exploração incidente na UPA.
function docDeclaracaoEventos(R) {
  const tocos = R.ind.n.Toco || 0;
  return DOCX.documento([
    ...cabecalhoOficio(`Declaração de eventos naturais e de exploração incidente na UPA ${R.upa}`),
    { p: `Para atender ao Decreto Estadual nº 1.313/2022, declaramos a situação da UPA ${R.upa}, com ${POS.fmt(R.ind.area, 4)} ha de área líquida, quanto a eventos naturais (fogo, vendaval, queda natural de árvores) e exploração incidente:`, justificar: true },
    { tabela: [['Situação', 'Ocorreu?', 'Descrição / localização'],
      ['Incêndio florestal', '[[SIM / NÃO]]', '[[PREENCHER]]'], ['Vendaval ou queda natural de árvores', '[[SIM / NÃO]]', '[[PREENCHER]]'],
      ['Exploração seletiva anterior (tocos)', tocos ? `SIM (${tocos} tocos no IF 100%)` : '[[SIM / NÃO]]', tocos ? 'Tocos registrados no inventário 100%, categoria "Toco".' : '[[PREENCHER]]'],
      ['Exploração eventual / desmate', '[[SIM / NÃO]]', '[[PREENCHER: conferir a dinâmica de desmate do Planejamento]]'],
      ['Áreas sem cobertura vegetal dentro da UPA', '[[SIM / NÃO]]', '[[PREENCHER]]']], largura: [3600, 1600, 4400] },
    { p: 'Não havendo ocorrência, constata-se de forma conclusiva e explícita que não houve intervenção na UPA deste licenciamento além das indicadas acima.', justificar: true },
    ...assinaturas(true),
  ]);
}

// ---------- planilhas e shapes de apoio ----------
function xlsxInfra(R) {
  const linhas = [['Tipo', 'Quantidade', 'Largura (m)', 'Comprimento (m)', 'Área (ha)'],
    ...R.infra.linhas.map(l => [l.tipo, l.qtd ?? 1, +l.largura || 0, +l.comprimento || 0, +l.areaHa.toFixed(4)]),
    ['Total', '', '', '', +R.infra.totalHa.toFixed(4)], ['Área da UPA (ha)', '', '', '', R.ind.area], ['% da UPA', '', '', '', R.infra.pct == null ? '' : +R.infra.pct.toFixed(2)]];
  return xlsx([{ nome: 'INFRAESTRUTURA', linhas }]);
}

function shapeParcelas() {
  const ps = S.parcelas.filter(p => p.ini || p.fim); if (!ps.length) return null;
  const z = +S.projeto.zonaUtm, pontos = [];
  for (const p of ps) for (const [k, c] of [['INICIO', p.ini], ['FIM', p.fim]]) if (c) { const u = CALC.geoParaUtm(c.lat, c.lon, z); pontos.push({ x: u.E, y: u.N, atrib: [p.numero, k] }); }
  const s = shapefilePontos(pontos, [{ nome: 'PARCELA', tipo: 'N', tam: 10 }, { nome: 'PONTO', tipo: 'C', tam: 10 }], prjSirgasUtm(z));
  return [{ nome: 'PARCELA_PERMANENTE.shp', dados: s.shp }, { nome: 'PARCELA_PERMANENTE.shx', dados: s.shx }, { nome: 'PARCELA_PERMANENTE.dbf', dados: s.dbf }, { nome: 'PARCELA_PERMANENTE.prj', dados: s.prj }, { nome: 'PARCELA_PERMANENTE.cpg', dados: s.cpg }];
}

// ---------- montagem dos pacotes ----------
function novoPacote() {
  const arqs = [];
  const bytes = async b => new Uint8Array(await b.arrayBuffer());
  const add = async (nome, dados) => { if (dados == null) return; arqs.push({ nome, dados: dados instanceof Blob ? await bytes(dados) : dados }); };
  return { arqs, add, bytes };
}
const nomePasta = () => `Manejo ${(poaValor('imovel') || S.projeto.imovel || 'IMOVEL').toUpperCase().replace(/[\\/:*?"<>|]+/g, ' ')}`;

async function adicionarItens(pk, pasta, lista, R, fase) {
  const c = S.projeto.posChecklist || {}, linhas = [];
  for (const [n, nomeArq, txt, ger, norma] of lista) {
    if (ger) { await pk.add(`${pasta}/${n}. ${nomeArq}.docx`, ger(R)); linhas.push(`[gerado] ${n}. ${nomeArq}.docx: ${txt} (${norma}). Revise, salve em PDF e assine.`); }
    else {
      const tem = c[`f${fase}_${n}`];
      if (!tem) await pk.add(`${pasta}/${n}. ${nomeArq} - FALTA.txt`, `${n}. ${txt}\r\nOrigem/norma: ${norma}\r\nColoque aqui o PDF assinado com este número e apague este aviso.\r\n`);
      linhas.push(`[${tem ? 'tenho' : 'FALTA'}] ${n}. ${nomeArq}: ${txt} (${norma})`);
    }
  }
  return linhas;
}

function leiaMe(titulo, passos, checklist, R) {
  const pend = R ? R.verificacoes.filter(v => v.nivel !== 'ok') : [];
  return '\uFEFF' + [titulo, `Gerado pelo Florest Inventário em ${new Date().toLocaleString('pt-BR')}.`, '',
    'O app monta os arquivos. A RT revisa os .docx (trechos em amarelo = PREENCHER), salva cada um em PDF com o número na frente, assina (.p7s) e protocola.', '',
    'COMO USAR', ...passos, '', 'CHECKLIST', ...checklist, '',
    ...(R ? ['CONFERÊNCIA DO INVENTÁRIO (o que costuma virar pendência)', ...(pend.length ? pend.map(v => `${v.nivel === 'erro' ? 'PENDÊNCIA' : 'ATENÇÃO'}: ${v.regra}: ${v.detalhe} (${v.norma})`) : ['Nenhuma pendência encontrada.'])] : [])].join('\r\n');
}

async function arquivosDigitais(pk, raiz, R) {
  await pk.add(`${raiz}/SIMLAM/ArquivoInventario.csv`, csvSimlam(R.lista));
  await pk.add(`${raiz}/SIMLAM/Quadros de A a H.xlsx`, xlsxQuadros(R));
  if (PI_.fonte === 'app') {
    await pk.add(`${raiz}/SIMLAM/DIAGNÓSTICO FLORESTAL-ut total.xlsx`, exportarDiagnostico(true));
    await pk.add(`${raiz}/SIMLAM/PLANILHA_PRIMITIVA.xlsx`, exportarPrimitiva(true));
    if (S.parcelas.length) await pk.add(`${raiz}/SIMLAM/PARCELAS_PERMANENTES.xlsx`, exportarParcelasSimlam(true));
  }
  const shp = shapeSimlam(R.lista);
  if (shp) await pk.add(`${raiz}/MAPA DIGITAL/ArquivoInventarioFlorestalInventario.zip`, await pk.bytes(zipar(shp)));
  const pp = PI_.fonte === 'app' ? shapeParcelas() : null;
  if (pp) await pk.add(`${raiz}/MAPA DIGITAL/PARCELA_PERMANENTE.zip`, await pk.bytes(zipar(pp)));
  if (R.infra.linhas.some(l => l.areaHa > 0)) await pk.add(`${raiz}/INFRAESTRUTURA/CÁLCULO DA INFRA-ESTRUTURA.xlsx`, xlsxInfra(R));
  const plan = PI_.plan;
  if (plan?.logistica && plan.car?.zona && typeof PLAN !== 'undefined') {
    try { await pk.add(`${raiz}/INFRAESTRUTURA/INFRAESTRUTURA.zip`, GEO.gravarZip(PLAN.arquivosLogistica(plan.logistica, plan.existentes, plan.car.zona))); } catch (e) { console.warn(e); }
  }
}

async function pacoteFase2(R) {
  const pk = novoPacote(), raiz = `${nomePasta()}/2ª FASE`;
  const lista = checklistFase2(R);
  const linhas = await adicionarItens(pk, `${raiz}/PROTOCOLO`, lista, R, 2);
  await arquivosDigitais(pk, raiz, R);
  if (listaExsicatas(R).length) await pk.add(`${raiz}/EXSICATAS/Relação de material botânico para herbário.docx`, docExsicatas(R));
  await pk.add(`${raiz}/00_LEIA-ME_CHECKLIST.txt`, leiaMe(`2ª FASE (POA / AUTEX) · ${poaValor('imovel') || S.projeto.imovel || ''} · UPA ${R.upa}`, [
    '1. Importe SIMLAM/ArquivoInventario.csv no projeto digital do SIMLAM e baixe o Inventario_Processado. Confira com SIMLAM/Quadros de A a H.xlsx (aba RESUMO).',
    '2. No SIMLAM, gere o Mapa Temático, o Relatório do PMFS e o Mapa Exploratório do Inventário (itens 11, 15 e 16: a SEMA cobrou os três).',
    '3. Revise os .docx da pasta PROTOCOLO, salve em PDF com o mesmo número e assine.',
    '4. Substitua cada "FALTA.txt" pelo PDF assinado.',
    '5. O 06. ANEXO II é o pedido de aproveitamento de resíduo florestal (IN SEMA 06/2023, TR 08): vai sempre junto com o POA.',
    '6. Se houver a pasta EXSICATAS, colete o material botânico das árvores indicadas e envie ao herbário antes do protocolo.',
  ], linhas, R));
  return zipar(pk.arqs);
}

async function pacoteFase1(R) {
  const pk = novoPacote(), raiz = `${nomePasta()}/1ª FASE`;
  const linhas = await adicionarItens(pk, `${raiz}/E-SAC`, checklistFase1(), R, 1);
  await pk.add(`${raiz}/WORD MANEJO/publicação jornal.docx`, docPublicacao(R));
  const plan = PI_.plan;
  if (plan?.dinamica && plan.car?.zona && typeof PLAN !== 'undefined') {
    try { await pk.add(`${raiz}/mapa digital/DINAMICA.zip`, GEO.gravarZip(PLAN.arquivosDinamica(plan.dinamica, plan.car.zona))); } catch (e) { console.warn(e); }
    if (plan.dinamica.restricoes?.seletivaFogo.ha > 0) await pk.add(`${raiz}/WORD MANEJO/relatório técnico de fogo.docx`, docRelatorioFogo());
  }
  if (plan?.logistica && plan.car?.zona && typeof PLAN !== 'undefined') {
    try { await pk.add(`${raiz}/INFRAESTRUTURA/INFRAESTRUTURA.zip`, GEO.gravarZip(PLAN.arquivosLogistica(plan.logistica, plan.existentes, plan.car.zona))); } catch (e) { console.warn(e); }
  }
  await pk.add(`${raiz}/00_LEIA-ME_CHECKLIST.txt`, leiaMe(`1ª FASE (Licença Florestal) · ${poaValor('imovel') || S.projeto.imovel || ''}`, [
    '1. Confira se o requerimento, a ART e o ofício estão em nome do proprietário ATUAL (NP 165146).',
    '2. Junte o comprovante de endereço atualizado, o CTF do proprietário com validade e o croqui de acesso com coordenadas (pendências das duas Vale do Verde).',
    '3. Publique a súmula (WORD MANEJO/publicação jornal.docx) no DOE e no jornal e junte a página inteira.',
    '4. Revise os .docx da pasta E-SAC, salve em PDF com o mesmo número, assine e substitua cada "FALTA.txt".',
    ...alertasHistorico().map(a => '5. ' + a),
  ], linhas, null));
  return zipar(pk.arqs);
}

// ---------- resposta a notificação de pendências ----------
const semAcento = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function itensNotificacao(texto) {
  const linhas = String(texto || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean), itens = [];
  for (const l of linhas) {
    if (/^\d+[.)-]\s*/.test(l) || !itens.length) itens.push(l.replace(/^\d+[.)-]\s*/, ''));
    else itens[itens.length - 1] += ' ' + l; // continuação do item anterior (a), b), coordenadas...)
  }
  return itens;
}

// Sugere a resposta a partir do que o app sabe. Devolve { texto, docs: [nº do checklist ou nome] }.
function respostaSugerida(item, R) {
  const t = semAcento(item), v = regra => R?.verificacoes.find(x => x.regra === regra);
  const arv = n => R?.lista.find(a => String(a.plaqueta) === String(n));
  const ok = x => x && x.nivel === 'ok';
  if (/porta.?sement.*(dap|50 cm)|art\. ?37/.test(t)) { const x = v('DAP dos porta-sementes');
    return { texto: ok(x) ? `Inventário corrigido: todos os ${R?.ind.n['Porta Sementes'] || 0} porta-sementes têm DAP igual ou superior a 50 cm (Decreto 1.313/2022, art. 37, II). Seguem o ArquivoInventario e os quadros refeitos.` : `[[AINDA HÁ PENDÊNCIA: ${x?.detalhe || ''}]]`, docs: ['04', '03', 'SIMLAM'] }; }
  // números de árvore citados no item (3 ou mais dígitos que não sejam medidas em cm/m)
  const nums = [...new Set([...t.matchAll(/(?<!\d|\d[.,])(\d{3,})(?!\d|[.,]\d)(?!\s*(?:cm|m\b|ha\b|m3|m³))/g)].map(m => m[1]))].slice(0, 20);
  if (/(dap|altura|diametro)/.test(t) && !nums.length) {
    const xs = ['DAP muito baixo', 'Altura'].map(v).filter(Boolean), pend = xs.filter(x => !ok(x));
    return { texto: pend.length ? `[[AINDA HÁ PENDÊNCIA: ${pend.map(x => x.detalhe).join(' ')}]]` : `Os dados de DAP e altura foram conferidos em campo e corrigidos no IF 100%: ${xs.map(x => x.detalhe.replace(/\.$/, '')).join('; ')}. Seguem o ArquivoInventario e os quadros refeitos.`, docs: ['04', 'SIMLAM'] };
  }
  if (nums.length && /(dap|altura|diametro)/.test(t)) {
    const d = nums.map(n => { const a = arv(n); return a ? `árvore nº ${n} (${a.categoria}): CAP ${POS.fmt(a.cap, 0)} cm, DAP ${POS.fmt(a.dap, 2)} cm, altura ${POS.fmt(a.altura, 1)} m` : `árvore nº ${n}: [[não está mais no inventário: explicar]]`; });
    return { texto: `Os dados foram conferidos em campo e corrigidos no IF 100%: ${d.join('; ')}. [[PREENCHER: motivo do erro de digitação/medição]].`, docs: ['04', 'SIMLAM'] };
  }
  if (/quadro.*comercia|comercia.*categoria/.test(t)) return { texto: 'Segue o quadro do número de indivíduos das espécies de interesse comercial por categoria (corte, porta-sementes e remanescentes), no documento "Quadros de A a H".', docs: ['04'] };
  if (/mapa tematico/.test(t)) return { texto: 'Segue o mapa temático do inventário florestal gerado no SIMLAM.', docs: ['11'] };
  if (/relatorio do (projeto|pmfs)/.test(t)) return { texto: 'Segue o Relatório do Projeto de Manejo Florestal Sustentável gerado no SIMLAM.', docs: ['15'] };
  if (/residuo|lenha|galhada/.test(t)) return { texto: `Segue o pedido de aproveitamento de resíduo florestal (Anexo II), com ${R ? POS.fmt(R.ind.residuoSt, 4) + ' st' : '[[PREENCHER]] st'} calculados em ${R?.p.residuoStPorM3 ?? 0.5} st por m³ de tora autorizada, mais a casca, conforme a IN SEMA 06/2023 e o TR 08 SUGF.`, docs: ['06'] };
  if (/fogo|queimad|incendio/.test(t)) { const r = historicoDinamica();
    return { texto: r?.seletivaFogo.ha > 0 ? `Segue o relatório técnico de fogo da área com exploração seletiva e fogo (${POS.fmt(r.seletivaFogo.ha, 2)} ha), com o histórico da dinâmica e a avaliação de campo.` : '[[PREENCHER: esclarecimento sobre o fogo na área, com a dinâmica e imagens]]', docs: ['22'] }; }
  if (/art de execucao/.test(t)) return { texto: `Segue a ART de execução do PMFS, abrangendo todo o ciclo de corte de ${R?.p.ciclo || S.projeto.posParams?.ciclo || 25} anos.`, docs: ['02'] };
  if (/eventos naturais|exploracao incidente/.test(t)) return { texto: 'Segue a declaração das situações de eventos naturais e exploração incidente na UPA, conforme o Decreto 1.313/2022.', docs: ['08'] };
  if (/nomes? cientific|reflora|plantminer/.test(t)) { const x = v('Ocorrência das espécies');
    return { texto: x ? `[[PREENCHER: manifestação técnica com a ocorrência no domínio Floresta em MT, ou troca da identificação]] (${x.detalhe})` : 'As espécies questionadas foram revistas e não constam mais do IF 100% com essa identificação. Seguem o ArquivoInventario e os quadros refeitos.', docs: ['04', 'SIMLAM'] }; }
  if (/esplanada/.test(t)) { const x = v('Esplanadas'); return { texto: ok(x) ? 'As esplanadas foram reposicionadas: nenhuma árvore porta-semente, remanescente ou proibida de corte fica dentro delas. Segue o mapa de infraestrutura atualizado.' : `[[${x ? 'AINDA HÁ PENDÊNCIA: ' + x.detalhe : 'Carregue o mapa com as esplanadas para conferir'}]]`, docs: ['13'] }; }
  if (/preservacao permanente|\bapp\b/.test(t)) { const x = v('Árvores em APP'); return { texto: ok(x) ? 'Conferido: nenhuma árvore do inventário está dentro de APP. [[PREENCHER: explicar o ponto indicado]]' : `[[${x ? x.detalhe : 'Carregue o mapa com a APP para conferir'}]]`, docs: ['17'] }; }
  if (/fora da area vegetada|sem cobertura vegetal/.test(t)) { const x = v('Árvores fora da UPA'); return { texto: `[[PREENCHER: esclarecimento com imagem de satélite]]${x ? ` (${x.detalhe})` : ''}`, docs: ['12'] }; }
  if (/hectares?.*sem individuos|sem individuos indicados para corte/.test(t)) { const x = v('UT sem corte'); return { texto: `[[PREENCHER: justificar a área sem corte (APP, baixa densidade comercial, área de proteção)]]${x ? ` (${x.detalhe})` : ''}`, docs: [] }; }
  if (/relacao juridica|partes que participam|esclarecimento sobre a participacao|pessoa fisica que assina/.test(t)) return { texto: 'Segue ofício identificando as partes do processo e a relação jurídica entre elas, com o contrato.', docs: ['oficio1'] };
  if (/publicacao/.test(t)) return { texto: 'Segue a página inteira das publicações no Diário Oficial e no jornal.', docs: ['pub'] };
  if (/croqui/.test(t)) return { texto: 'Segue o croqui de acesso com o caminhamento em coordenadas geográficas até o centro urbano mais próximo.', docs: ['croqui'] };
  if (/comprovante de endereco/.test(t)) return { texto: 'Segue o comprovante de endereço atualizado.', docs: ['end'] };
  if (/cadastro tecnico federal|\bctf\b/.test(t)) return { texto: 'Segue o Cadastro Técnico Federal do IBAMA com data de validade.', docs: ['ctf'] };
  if (/requerimento padrao/.test(t)) return { texto: 'Segue o requerimento padrão retificado.', docs: ['01'] };
  if (/\bart\b/.test(t)) return { texto: 'Segue a ART retificada.', docs: ['02'] };
  return { texto: '[[PREENCHER]]', docs: [] };
}

function docOficioPendencia(R, np, itens, anexos) {
  return DOCX.documento([
    ...cabecalhoOficio(`Atendimento à Notificação nº ${fp(np.numero)} / CRF / SUGF · Processo nº ${fp(np.processo)}`),
    { p: 'Prezada analista,', depois: 200 },
    { p: `Em atendimento à notificação de pendências do processo nº ${fp(np.processo)}, referente ao PMFS do imóvel ${fp(poaValor('imovel') || S.projeto.imovel)}, apresentamos as respostas e os documentos abaixo.`, justificar: true },
    { tabela: [['Item', 'Pendência', 'Atendimento'], ...itens.map((it, i) => [String(i + 1), it.pendencia, it.resposta])], largura: [700, 4300, 4600], fonte: 9 },
    { p: 'Documentos anexados:', negrito: true },
    { p: anexos.map((a, i) => `${String(i + 2).padStart(2, '0')}. ${a}`).join('\n') || '[[PREENCHER]]' },
    { p: 'Atenciosamente,' },
    ...assinaturas(true),
  ]);
}

async function pacotePendencia(R, npDado) {
  const P = S.projeto, np = npDado || P.posPendencia || {}, fase = np.fase === '1' ? 1 : 2;
  if (fase === 2 && !R) throw new Error('A resposta da 2ª fase precisa do inventário processado.');
  const itensTxt = itensNotificacao(np.itens);
  if (!itensTxt.length) throw new Error('Cole os itens da notificação.');
  const sugest = itensTxt.map(p => ({ pendencia: p, ...respostaSugerida(p, R) }));
  const lista = fase === 2 ? checklistFase2(R) : checklistFase1();
  const extras = { oficio1: ['Ofício das partes e relação jurídica', () => docOficioFase1(R)], pub: ['Publicação DOE e jornal (página inteira)', null], croqui: ['Croqui de localização', null],
    end: ['Comprovante de endereço', null], ctf: ['CTF IBAMA', null], SIMLAM: ['ArquivoInventario.csv (SIMLAM)', null] };
  const docs = [...new Set([...sugest.flatMap(s => s.docs), ...(fase === 2 ? ['06'] : [])])]; // o pedido de resíduo vai sempre na 2ª fase
  const pk = novoPacote(), raiz = `${nomePasta()}/${fase}ª FASE/PENDENCIA NP ${np.numero || ''}`.trim(), anexos = [];
  let n = 2;
  for (const d of docs) {
    const item = lista.find(x => x[0] === d) || CHECKLIST_FASE1.find(x => x[0] === d);
    const ex = extras[d];
    const num = String(n).padStart(2, '0');
    if (d === 'SIMLAM') continue;
    if (item) { const [, nomeArq, txt, ger] = item;
      if (ger) await pk.add(`${raiz}/PROTOCOLO/${num}. ${nomeArq}.docx`, ger(R)); else await pk.add(`${raiz}/PROTOCOLO/${num}. ${nomeArq} - FALTA.txt`, `${txt}\r\n`);
      anexos.push(nomeArq); n++; }
    else if (ex) { if (ex[1]) await pk.add(`${raiz}/PROTOCOLO/${num}. ${ex[0]}.docx`, ex[1]()); else await pk.add(`${raiz}/PROTOCOLO/${num}. ${ex[0]} - FALTA.txt`, `${ex[0]}\r\n`);
      anexos.push(ex[0]); n++; }
  }
  await pk.add(`${raiz}/PROTOCOLO/01. Ofício.docx`, docOficioPendencia(R, np, sugest.map(s => ({ pendencia: s.pendencia, resposta: s.texto })), anexos));
  if (fase === 2) { await pk.add(`${raiz}/ArquivoInventario.csv`, csvSimlam(R.lista)); const shp = shapeSimlam(R.lista); if (shp) await pk.add(`${raiz}/ArquivoInventarioFlorestalInventario.zip`, await pk.bytes(zipar(shp))); await pk.add(`${raiz}/Quadros de A a H.xlsx`, xlsxQuadros(R)); }
  await pk.add(`${raiz}/00_LEIA-ME.txt`, leiaMe(`RESPOSTA À NOTIFICAÇÃO ${np.numero || ''} · processo ${np.processo || ''}`, [
    '1. Revise o 01. Ofício.docx: as respostas sugeridas usam o inventário atual; os trechos em amarelo precisam da RT.',
    ...(fase === 2 ? ['2. Reimporte o ArquivoInventario.csv no SIMLAM se o inventário mudou e gere de novo o mapa temático e o relatório do PMFS.'] : []),
    '3. Salve cada .docx em PDF com o mesmo número, assine e substitua os "FALTA.txt".',
  ], sugest.map((s, i) => `${i + 1}. ${s.pendencia.slice(0, 120)}${s.pendencia.length > 120 ? '…' : ''}\r\n   → ${s.texto.replace(/\[\[|\]\]/g, '')}`), R));
  return zipar(pk.arqs);
}
