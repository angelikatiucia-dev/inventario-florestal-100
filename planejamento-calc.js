// Cálculos do módulo de Planejamento pré-inventário (sem tela). Usa GEO (geodados.js).
// Cada função recebe dados já na grade de análise e devolve números, máscaras e feições em UTM.

const PLAN = (() => {
  const G = typeof GEO !== 'undefined' ? GEO : require('./geodados.js');

  // Parâmetros. Os legais trazem a norma; os técnicos são ajustáveis pela RT.
  const PARAMETROS = () => ({
    // dinâmica
    hansenCoberturaMin: 30,      // % de copa em 2000 para contar como floresta (técnico, Hansen et al. 2013)
    ndviFloresta: 0.75,          // NDVI atual acima disto = vegetação recuperada (técnico)
    areaMinDesmateHa: 0.5,       // unidade mínima de mapeamento (técnico)
    areaMinDegradHa: 0.1,
    areaSeletivaMaxHa: 1,        // perda pequena que se recuperou = sugestão de exploração seletiva (técnico)
    marcoLegal: '2008-07-22',    // Lei 12.651/2012, art. 3º, IV (área rural consolidada)
    // relevo e água
    appDeclividadeGraus: 45,     // Lei 12.651/2012, art. 4º, V
    usoRestritoGraus: 25,        // Lei 12.651/2012, art. 11
    areaDrenagemHa: 30,          // área de contribuição para considerar um canal (técnico)
    appCanalProvavelM: 30,       // Lei 12.651/2012, art. 4º, I, a (curso d'água < 10 m)
    raioNascenteM: 50,           // Lei 12.651/2012, art. 4º, IV
    toleranciaCanalCarM: 60,     // distância para considerar o canal do relevo já mapeado no CAR (técnico)
    // logística (TR 02 e IN SEMA 06/2023 para larguras e esplanadas; espaçamentos são técnicos)
    larguraPrincipalM: 6, larguraSecundariaM: 4,
    espacoSecundariasM: 400, espacoEsplanadasM: 400,
    esplanadaLarguraM: 20, esplanadaComprimentoM: 25,
    larguraFaixaM: 50, azimuteFaixas: 0,
    declMaxEstradaPct: 20, pesoDeclividade: 1, custoTravessiaApp: 30,
    infraMaxPct: 2,              // TR 02: infraestrutura ≤ 2% da UPA
  });

  const NORMAS = {
    appDeclividadeGraus: 'Lei 12.651/2012, art. 4º, V', usoRestritoGraus: 'Lei 12.651/2012, art. 11', appCanalProvavelM: 'Lei 12.651/2012, art. 4º, I, a',
    raioNascenteM: 'Lei 12.651/2012, art. 4º, IV', marcoLegal: 'Lei 12.651/2012, art. 3º, IV', larguraPrincipalM: 'IN SEMA 06/2023 (Anexo, estradas primárias até 6 m)',
    larguraSecundariaM: 'IN SEMA 06/2023 (Anexo, secundárias até 4 m)', esplanadaLarguraM: 'TR 02 SUGF (esplanadas 20 × 25 m)', esplanadaComprimentoM: 'TR 02 SUGF (esplanadas 20 × 25 m)',
    infraMaxPct: 'TR 02 SUGF (infraestrutura ≤ 2% da UPA)',
    duplaSeletiva: 'orientação da RT; VALIDAR a norma',
    seletivaFogo: 'orientação da RT; VALIDAR no TR',
  };

  // ---------------- CAR ----------------
  // camadas do zip do SIMCAR/SICAR -> objeto organizado, em UTM
  const NOMES_CAR = {
    imovel: /^(AIR|AREA_IMOVEL|ATP)$/i, app: /^(APP|APPS|APP_TOTAL)$/i, arl: /^(ARL|RESERVA_LEGAL)$/i, consolidada: /^(AREA_CONSOLIDADA|AREA_ANTROPIZADA)$/i,
    vegetacao: /^(AVN|VEGETACAO_NATIVA|REMANESCENTE_VEGETACAO_NATIVA)$/i, usoRestrito: /^(AREA_USO_RESTRITO|USO_RESTRITO)$/i, declividade: /^AREA_DECLIVIDADE$/i,
    nascentes: /^(NASCENTE|NASCENTE_OLHO_DAGUA)$/i, rioLinha: /^(RIO_LINHA|HIDROGRAFIA|CURSO_DAGUA)$/i, rios: /^RIO_(ATE_10|10_A_50|50_A_200|200_A_600|ACIMA_600)$/i,
    lagoas: /^(LAGOA_NATURAL|RESERVATORIO_ARTIFICIAL|LAGO)$/i, umidas: /^(AREA_UMIDA|VEREDA)$/i, tipologia: /^TIPOLOGIA_VEGETAL$/i,
    servidao: /^(SERVIDAO_ADMINISTRATIVA|UTILIDADE_PUBLICA|INTERESSE_SOCIAL)$/i,
  };
  function organizarCar(camadas) {
    const imov = camadas.find(c => NOMES_CAR.imovel.test(c.nome) && c.feicoes.length) || camadas.find(c => c.tipo === 'poligono' && c.feicoes.length);
    if (!imov) throw new Error('Não achei o polígono do imóvel (AIR / AREA_IMOVEL) no arquivo do CAR.');
    const pts = imov.feicoes[0].partes[0], cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const zona = imov.crs?.geo ? G.zonaDe(cx) : (imov.crs?.zona || 21);
    const car = { zona, camadas: {}, atributos: {}, extras: [] };
    for (const c of camadas) {
      if (!c.feicoes.length) continue;
      const u = G.paraUtm(c, zona), chave = Object.keys(NOMES_CAR).find(k => NOMES_CAR[k].test(c.nome));
      const item = { nome: c.nome, tipo: c.tipo, feicoes: u.feicoes.map(f => ({ atrib: f.atrib, partes: f.partes })) };
      if (chave === 'rios') (car.camadas.rios = car.camadas.rios || []).push(item);
      else if (chave && !car.camadas[chave]) car.camadas[chave] = item;
      else car.extras.push(item);
    }
    if (!car.camadas.imovel) car.camadas.imovel = { nome: imov.nome, tipo: 'poligono', feicoes: G.paraUtm(imov, zona).feicoes };
    const at = car.camadas.imovel.feicoes[0].atrib || {};
    car.atributos = { codigo: at.COD_IMOVEL || at.CODIGO || at.IDENTIFIC || at.ID || '', municipio: at.MUNICIPIO || at.NOM_MUNICI || '', areaDeclarada: at.AREA_HA || at.NUM_AREA || null };
    car.areaHa = car.camadas.imovel.feicoes.reduce((s, f) => s + G.areaFeicao(f), 0) / 10000;
    const somaHa = k => (car.camadas[k]?.feicoes || []).reduce((s, f) => s + G.areaFeicao(f), 0) / 10000;
    car.quadro = { imovel: car.areaHa, app: somaHa('app'), arl: somaHa('arl'), consolidada: somaHa('consolidada'), vegetacao: somaHa('vegetacao'), usoRestrito: somaHa('usoRestrito') };
    return car;
  }
  // máscaras básicas da grade a partir do CAR
  function mascarasCar(g, car, p = PARAMETROS()) {
    const R = (k, alvo) => car.camadas[k] ? G.rasterizarPoligonos(g, car.camadas[k].feicoes, alvo) : alvo || new Uint8Array(g.nx * g.ny);
    const imovel = R('imovel'), app = R('app'), arl = R('arl'), consolidada = R('consolidada');
    const agua = new Uint8Array(g.nx * g.ny);
    for (const r of car.camadas.rios || []) G.rasterizarPoligonos(g, r.feicoes, agua);
    if (car.camadas.lagoas) G.rasterizarPoligonos(g, car.camadas.lagoas.feicoes, agua);
    if (car.camadas.umidas) G.rasterizarPoligonos(g, car.camadas.umidas.feicoes, agua);
    if (car.camadas.rioLinha) G.rasterizarLinhas(g, car.camadas.rioLinha.feicoes, agua, 1, 3);
    const nasc = new Uint8Array(g.nx * g.ny); if (car.camadas.nascentes) G.rasterizarLinhas(g, car.camadas.nascentes.feicoes, nasc, 1, 0);
    const appNasc = G.buffer(g, nasc, p.raioNascenteM);
    for (let k = 0; k < app.length; k++) if (appNasc[k] || agua[k]) app[k] = 1;
    return { imovel, app, arl, consolidada, agua, nascentes: nasc };
  }

  // ---------------- dinâmica de desmatamento ----------------
  // entradas: perda (ano 1..25 = 2001..2025), cobertura2000 (%), ndvi atual (opcional), alertas [{classe:'desmate'|'seletiva'|'fogo', ano, data, origem, feicoes}]
  function dinamica(g, m, { perda, cobertura2000, ndvi, alertas = [] }, p = PARAMETROS()) {
    const n = g.nx * g.ny, ha = g.cel * g.cel / 10000;
    const classe = new Uint8Array(n), ano = new Uint16Array(n), origem = new Uint8Array(n); // classe: 1 desmate, 2 seletiva, 3 fogo, 4 perda com regeneração (sugestão)
    const ORIG = ['', 'HANSEN GFC (LANDSAT)', 'PRODES', 'DETER', 'IMPORTADO'];
    // 1) Hansen
    if (perda) for (let k = 0; k < n; k++) {
      if (!m.imovel[k] || !(perda[k] > 0) || !(cobertura2000[k] >= p.hansenCoberturaMin)) continue;
      ano[k] = 2000 + perda[k]; origem[k] = 1;
      classe[k] = ndvi && ndvi[k] >= p.ndviFloresta ? 4 : 1;
    }
    // 2) manchas que já se recuperaram: pequenas = sugestão de exploração seletiva; as demais ficam como desmate.
    //    A causa (corte raso, seletiva ou fogo) não sai só do satélite: os alertas do DETER e as camadas da RT corrigem abaixo.
    // histórico por pixel, independente da classe final: anos de seletiva (1º e se houve outro ano) e fogo
    const sel1 = new Uint16Array(n), sel2 = new Uint8Array(n), fogo = new Uint16Array(n);
    const marcar = (k, c, a) => {
      if (c === 'fogo') { fogo[k] = fogo[k] || a || 1; return; }
      if (c !== 'seletiva') return;
      if (!sel1[k]) sel1[k] = a || 1; else if (a && a !== sel1[k]) sel2[k] = 1;
    };
    const regen = new Uint8Array(n); for (let k = 0; k < n; k++) if (classe[k] === 4) regen[k] = 1;
    const regenerou = new Uint8Array(n);
    for (const f of G.vetorizar(g, regen)) { const c = f.areaHa <= p.areaSeletivaMaxHa ? 2 : 1; const mk = G.rasterizarPoligonos(g, [f]); for (let k = 0; k < n; k++) if (mk[k] && classe[k] === 4) { classe[k] = c; regenerou[k] = 1; if (c === 2) marcar(k, 'seletiva', ano[k]); } }
    // 3) alertas oficiais e camadas importadas têm prioridade sobre a sugestão
    const COD = { desmate: 1, seletiva: 2, fogo: 3 };
    const datas = {};
    for (const a of alertas) {
      const mk = a.feicoes[0]?.partes[0]?.length === 1 ? G.rasterizarLinhas(g, a.feicoes, null, 1, 30) : G.rasterizarPoligonos(g, a.feicoes);
      const o = a.origem === 'PRODES' ? 2 : a.origem === 'DETER' ? 3 : 4;
      for (let k = 0; k < n; k++) if (mk[k] && m.imovel[k]) { classe[k] = COD[a.classe]; ano[k] = a.ano; origem[k] = o; marcar(k, a.classe, a.ano); }
      datas[a.classe + a.ano + o] = datas[a.classe + a.ano + o] || a.data;
    }
    // 4) tabela por ano e feições por classe/ano
    const tabela = {}, feicoes = { desmate: [], seletiva: [], fogo: [] }, nomes = { 1: 'desmate', 2: 'seletiva', 3: 'fogo' };
    for (let k = 0; k < n; k++) if (classe[k] && classe[k] < 4) { const a = ano[k], c = nomes[classe[k]]; tabela[a] = tabela[a] || { desmate: 0, seletiva: 0, fogo: 0 }; tabela[a][c] += ha; }
    for (const c of [1, 2, 3]) {
      const anos = new Set(); for (let k = 0; k < n; k++) if (classe[k] === c) anos.add(ano[k] * 10 + origem[k]);
      for (const ao of [...anos].sort()) {
        const a = Math.floor(ao / 10), o = ao % 10, mk = new Uint8Array(n); for (let k = 0; k < n; k++) if (classe[k] === c && ano[k] === a && origem[k] === o) mk[k] = 1;
        for (const f of G.vetorizar(g, mk, c === 1 ? p.areaMinDesmateHa : p.areaMinDegradHa)) {
          const mf = G.rasterizarPoligonos(g, [f]); let rg = 0, tot = 0; for (let k = 0; k < n; k++) if (mf[k] && mk[k]) { tot++; if (regenerou[k]) rg++; }
          feicoes[nomes[c]].push({ ...f, ano: a, origem: ORIG[o], data: datas[nomes[c] + a + o] || '', regenerando: tot > 0 && rg / tot > 0.5 });
        }
      }
    }
    // 5) cruzamentos: após o marco legal, dentro de APP e de reserva legal
    const marco = +p.marcoLegal.slice(0, 4), alertasLegais = [];
    let aposMarco = 0, emApp = 0, emArl = 0;
    for (let k = 0; k < n; k++) if (classe[k] === 1 && ano[k] > marco) { aposMarco += ha; if (m.app[k]) emApp += ha; if (m.arl[k]) emArl += ha; }
    if (aposMarco > 0) alertasLegais.push(`${aposMarco.toFixed(2)} ha de desmate após ${p.marcoLegal.split('-').reverse().join('/')} (${NORMAS.marcoLegal}): não é área consolidada; confira se há autorização (AD) ou embargo.`);
    if (emApp > 0) alertasLegais.push(`${emApp.toFixed(2)} ha de desmate em APP.`);
    if (emArl > 0) alertasLegais.push(`${emArl.toFixed(2)} ha de desmate em reserva legal.`);
    let flor2000 = 0; if (cobertura2000) for (let k = 0; k < n; k++) if (m.imovel[k] && cobertura2000[k] >= p.hansenCoberturaMin) flor2000 += ha;
    const regenHa = [...feicoes.desmate, ...feicoes.seletiva].filter(f => f.regenerando).reduce((s, f) => s + f.areaHa, 0);
    if (regenHa > 0) alertasLegais.push(`${regenHa.toFixed(2)} ha de perda de floresta que hoje já está com vegetação (NDVI alto): confira na imagem se foi corte raso, exploração seletiva ou fogo.`);
    // 6) histórico que restringe o manejo: duas seletivas na mesma área (não pode manejar) e seletiva + fogo (relatório de fogo)
    const mDupla = new Uint8Array(n), mSelFogo = new Uint8Array(n);
    let selHa = 0, fogoHa = 0;
    for (let k = 0; k < n; k++) { if (!m.imovel[k]) continue; if (sel1[k]) selHa += ha; if (fogo[k]) fogoHa += ha; if (sel2[k]) mDupla[k] = 1; else if (sel1[k] && fogo[k]) mSelFogo[k] = 1; }
    const fe = mk => G.vetorizar(g, mk, p.areaMinDegradHa), soma = fs => fs.reduce((t, f) => t + f.areaHa, 0);
    const duplaF = fe(mDupla), selFogoF = fe(mSelFogo);
    const restricoes = { seletivaHa: selHa, fogoHa, duplaSeletiva: { ha: soma(duplaF), feicoes: duplaF }, seletivaFogo: { ha: soma(selFogoF), feicoes: selFogoF } };
    if (restricoes.duplaSeletiva.ha > 0) alertasLegais.push(`${restricoes.duplaSeletiva.ha.toFixed(2)} ha com duas explorações seletivas em anos diferentes na mesma área: essa área não pode entrar no manejo. Tire da AMF/UPA (${NORMAS.duplaSeletiva}).`);
    if (restricoes.seletivaFogo.ha > 0) alertasLegais.push(`${restricoes.seletivaFogo.ha.toFixed(2)} ha com exploração seletiva e fogo na mesma área: apresente o relatório técnico de fogo na 1ª fase (${NORMAS.seletivaFogo}).`);
    return { classe, ano, tabela, feicoes, alertasLegais, floresta2000Ha: flor2000, restricoes };
  }
  // arquivos no formato usado na SEMA-MT: DESMATE, EXP_SELETIVA, EXP_EVENTUAL
  function arquivosDinamica(din, zona) {
    const data = d => (d || '').replace(/\D/g, '').slice(0, 8);
    let i = 0;
    const des = din.feicoes.desmate.map(f => ({ partes: f.partes, atrib: { COD_DESMAT: String(++i), ANO: f.ano, AD: '', ORIGEM_IMG: f.origem, DATA_IMG: data(f.data) } })); i = 0;
    const sel = din.feicoes.seletiva.map(f => ({ partes: f.partes, atrib: { COD_EXP: String(++i), ANO: f.ano, ORIGEM_IMG: f.origem, DATA_IMG: data(f.data), AUTEX: '' } })); i = 0;
    const fogo = din.feicoes.fogo.map(f => ({ partes: f.partes, atrib: { COD_EXP: String(++i), ANO: f.ano, CAUSA: 'FOGO', ORIGEM_IMG: f.origem, DATA_IMG: data(f.data) } }));
    const C = (nome, tam) => ({ nome, tipo: 'C', tam }), N = (nome, tam, dec = 0) => ({ nome, tipo: 'N', tam, dec }), D = nome => ({ nome, tipo: 'D', tam: 8 });
    return [
      ...G.arquivosShapefile('DESMATE', 'poligono', [C('COD_DESMAT', 10), N('ANO', 5), C('AD', 50), C('ORIGEM_IMG', 50), D('DATA_IMG')], des, zona),
      ...G.arquivosShapefile('EXP_SELETIVA', 'poligono', [C('COD_EXP', 10), N('ANO', 4), C('ORIGEM_IMG', 50), D('DATA_IMG'), C('AUTEX', 50)], sel, zona),
      ...G.arquivosShapefile('EXP_EVENTUAL', 'poligono', [C('COD_EXP', 10), N('ANO', 4), C('CAUSA', 10), C('ORIGEM_IMG', 50), D('DATA_IMG')], fogo, zona),
      ...arquivosRestricoes(din, zona),
    ];
  }
  // áreas que o histórico tira do manejo (duas seletivas) ou que pedem relatório de fogo (seletiva + fogo); camada de apoio da RT
  function arquivosRestricoes(din, zona) {
    const r = din.restricoes; if (!r) return [];
    let i = 0;
    const fs = [...r.duplaSeletiva.feicoes.map(f => ({ partes: f.partes, atrib: { ID: String(++i), TIPO: 'DUAS SELETIVAS', SITUACAO: 'FORA DO MANEJO', AREA_HA: +f.areaHa.toFixed(4) } })),
      ...r.seletivaFogo.feicoes.map(f => ({ partes: f.partes, atrib: { ID: String(++i), TIPO: 'SELETIVA E FOGO', SITUACAO: 'RELATORIO DE FOGO', AREA_HA: +f.areaHa.toFixed(4) } }))];
    if (!fs.length) return [];
    return G.arquivosShapefile('RESTRICAO_HISTORICO', 'poligono', [{ nome: 'ID', tipo: 'C', tam: 10 }, { nome: 'TIPO', tipo: 'C', tam: 20 }, { nome: 'SITUACAO', tipo: 'C', tam: 20 }, { nome: 'AREA_HA', tipo: 'N', tam: 12, dec: 4 }], fs, zona);
  }
  // feições de WFS (PRODES/DETER) -> alertas classificados
  function classificarAlerta(at) {
    const txt = Object.values(at).join(' ').toUpperCase();
    const cls = String(at.classname || at.class_name || at.main_class || at.classe || '').toUpperCase();
    let classe = /QUEIMADA|FOGO|FIRE|BURN/.test(cls) ? 'fogo' : /CS_|SELETIV|DEGRAD|CORTE_SELETIVO/.test(cls) ? 'seletiva' : /DESMAT|DEFOREST|MINERA|CR\b|^D\d{4}/.test(cls) || cls === '' ? 'desmate' : 'desmate';
    if (/NUVEM|CLOUD|HIDROGRAFIA|NAO_FLORESTA|NÃO FLORESTA|RESIDUO/.test(cls)) classe = null;
    const data = String(at.view_date || at.image_date || at.date || at.data || '').slice(0, 10);
    let ano = +(at.year || at.ano || 0) || +(/(\d{4})/.exec(cls) || [])[1] || +(data.slice(0, 4)) || 0;
    if (ano && ano < 100) ano += 2000;
    void txt;
    return classe && ano ? { classe, ano, data } : null;
  }

  // ---------------- relevo, hidrografia e índices ----------------
  function relevo(g, m, dem, p = PARAMETROS()) {
    // suaviza 3x3 (o SRTM mede o topo da copa e exagera a declividade na floresta)
    const { nx, ny } = g, sm = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const v = dem[b * nx + a]; if (!isNaN(v)) { s += v; c++; } } sm[j * nx + i] = c ? s / c : NaN; }
    const decl = G.declividade(g, sm), ha = g.cel * g.cel / 10000;
    const CLASSES = [['Plano', 0, 3], ['Suave ondulado', 3, 8], ['Ondulado', 8, 20], ['Forte ondulado', 20, 45], ['Montanhoso', 45, 75], ['Escarpado', 75, 1e9]]; // Embrapa (1979)
    const classes = CLASSES.map(([nome, a, b]) => ({ nome, de: a, ate: b, ha: 0 }));
    const pctApp = Math.tan(p.appDeclividadeGraus * Math.PI / 180) * 100, pctRestr = Math.tan(p.usoRestritoGraus * Math.PI / 180) * 100;
    let app = 0, restrito = 0, acimaEstrada = 0, zmin = Infinity, zmax = -Infinity;
    for (let k = 0; k < decl.length; k++) {
      if (!m.imovel[k]) continue; const s = decl[k];
      for (const c of classes) if (s >= c.de && s < c.ate) c.ha += ha;
      if (s > pctApp) app += ha; else if (s >= pctRestr) restrito += ha;
      if (s > p.declMaxEstradaPct) acimaEstrada += ha;
      if (sm[k] < zmin) zmin = sm[k]; if (sm[k] > zmax) zmax = sm[k];
    }
    return { dem: sm, declividade: decl, classes, appDeclividadeHa: app, usoRestritoHa: restrito, acimaLimiteEstradaHa: acimaEstrada, altitude: [zmin, zmax] };
  }
  function hidrografia(g, m, dem, p = PARAMETROS()) {
    const d = G.drenagem(g, dem), n = g.nx * g.ny, canal = new Uint8Array(n);
    for (let k = 0; k < n; k++) if (d.acc[k] >= p.areaDrenagemHa) canal[k] = 1;
    // cruzamento com a hidrografia do CAR
    const dAgua = G.distancia(g, m.agua), fora = new Uint8Array(n), ha = g.cel * g.cel / 10000;
    let kmCanal = 0, kmFora = 0;
    for (let k = 0; k < n; k++) if (canal[k] && m.imovel[k]) { kmCanal += g.cel / 1000; if (dAgua[k] > p.toleranciaCanalCarM) { fora[k] = 1; kmFora += g.cel / 1000; } }
    const appProvavel = G.buffer(g, fora, p.appCanalProvavelM); let haApp = 0; for (let k = 0; k < n; k++) if (appProvavel[k] && m.imovel[k] && !m.app[k]) haApp += ha;
    const linhas = G.vetorizar(g, fora, 0.05);
    return { acc: d.acc, canal, foraDoCar: fora, appProvavel, kmCanal, kmForaDoCar: kmFora, appProvavelHa: haApp, trechosForaDoCar: linhas.length };
  }
  // bandas Sentinel-2 L2A (reflectância ×10000). SCL: 3 sombra, 8/9/10 nuvem
  function indices(g, m, b, p = PARAMETROS()) {
    const n = g.nx * g.ny, ndvi = new Float32Array(n).fill(NaN), ndwi = new Float32Array(n).fill(NaN), nbr = new Float32Array(n).fill(NaN), ha = g.cel * g.cel / 10000;
    const r = { validoHa: 0, nuvemHa: 0, aguaHa: 0, aguaForaCarHa: 0, florestaDensaHa: 0, abertoHa: 0, abertoEmArlHa: 0, abertoEmAppHa: 0, ndviMedio: 0 };
    let soma = 0;
    for (let k = 0; k < n; k++) {
      const sc = b.SCL ? b.SCL[k] : 4; if (!(b.B04[k] > 0) || !(b.B08[k] > 0)) continue;
      const nuvem = sc === 3 || sc === 8 || sc === 9 || sc === 10;
      if (m.imovel[k] && nuvem) { r.nuvemHa += ha; continue; } if (nuvem) continue;
      const red = b.B04[k], nir = b.B08[k], gr = b.B03[k], sw = b.B12 ? b.B12[k] : NaN;
      ndvi[k] = (nir - red) / (nir + red); ndwi[k] = (gr - nir) / (gr + nir); if (!isNaN(sw)) nbr[k] = (nir - sw) / (nir + sw);
      if (!m.imovel[k]) continue;
      r.validoHa += ha; soma += ndvi[k];
      if (ndwi[k] > 0 || sc === 6) { r.aguaHa += ha; if (!m.agua[k] && !m.app[k]) r.aguaForaCarHa += ha; }
      else if (ndvi[k] >= p.ndviFloresta) r.florestaDensaHa += ha;
      else if (ndvi[k] < 0.5) { r.abertoHa += ha; if (m.arl[k]) r.abertoEmArlHa += ha; if (m.app[k]) r.abertoEmAppHa += ha; }
    }
    r.ndviMedio = r.validoHa ? soma / (r.validoHa / ha) : null;
    return { ndvi, ndwi, nbr, resumo: r };
  }

  // ---------------- logística ----------------
  // upa: máscara da área a explorar; proibido: máscara (APP, água, APP provável) — estradas só a atravessam (com custo alto e
  // registro de cada travessia, que precisa de bueiro/ponte e autorização); esplanadas nunca ficam nela. decl: % ; existentes: linhas UTM
  function logistica(g, upa, proibido, decl, existentes, p = PARAMETROS(), acessoManual) {
    const { nx, ny, cel } = g, n = nx * ny, ha = cel * cel / 10000;
    let areaUpa = 0, sx = 0, sy = 0; const cels = [];
    for (let k = 0; k < n; k++) if (upa[k]) { areaUpa += ha; const [x, y] = G.centro(g, k % nx, (k / nx) | 0); sx += x; sy += y; cels.push(k); }
    if (!cels.length) throw new Error('A UPA está vazia na grade.');
    const cx = sx / cels.length, cy = sy / cels.length;
    // direção das secundárias = azimute das faixas; principal perpendicular
    const azF = p.azimuteFaixas * Math.PI / 180, u = [Math.sin(azF), Math.cos(azF)], v = [Math.cos(azF), -Math.sin(azF)]; // u: ao longo das secundárias/faixas; v: ao longo da principal
    // custo: 1 + peso × declividade/limite; proibido = infinito; fora da UPA = caro (mas permitido até chegar à estrada existente)
    const custo = new Float32Array(n);
    for (let k = 0; k < n; k++) { const s = decl ? decl[k] || 0 : 0; custo[k] = (1 + p.pesoDeclividade * Math.max(0, s) / p.declMaxEstradaPct) * (upa[k] ? 1 : 3) * (s > p.declMaxEstradaPct ? 5 : 1) * (proibido[k] ? p.custoTravessiaApp : 1); }
    const mEx = existentes?.length ? G.rasterizarLinhas(g, existentes, null, 1, cel) : null;
    if (mEx) for (let k = 0; k < n; k++) if (mEx[k]) custo[k] = Math.min(custo[k], 0.3);
    // extremos da UPA ao longo de v (eixo da principal)
    const proj = k => { const [x, y] = G.centro(g, k % nx, (k / nx) | 0); return [(x - cx) * v[0] + (y - cy) * v[1], (x - cx) * u[0] + (y - cy) * u[1]]; };
    let vmin = Infinity, vmax = -Infinity, wmin = Infinity, wmax = -Infinity; for (const k of cels) { const [a, b] = proj(k); vmin = Math.min(vmin, a); vmax = Math.max(vmax, a); wmin = Math.min(wmin, b); wmax = Math.max(wmax, b); }
    const livre = k => upa[k] && !proibido[k];
    const perto = (a, b, raio) => { let best = -1, bd = Infinity; for (const k of cels) { if (!livre(k)) continue; const [pa, pb] = proj(k), d = Math.hypot(pa - a, pb - b); if (d < bd && d <= raio) { bd = d; best = k; } } return best; };
    // acesso: ponto manual, ou ponto da estrada existente mais próximo da UPA, ou a ponta da UPA
    let origem = -1, acessoTipo = 'ponta da UPA';
    if (acessoManual) { const [i, j] = G.celula(g, acessoManual[0], acessoManual[1]); origem = j * nx + i; acessoTipo = 'ponto informado'; }
    else if (mEx) { const dU = G.distancia(g, upa); let bd = Infinity; for (let k = 0; k < n; k++) if (mEx[k] && isFinite(custo[k]) && dU[k] < bd) { bd = dU[k]; origem = k; } if (origem >= 0) acessoTipo = 'estrada existente'; }
    if (origem < 0) origem = perto(vmin, 0, Infinity);
    // a principal atravessa a UPA de ponta a ponta; se o acesso cai no meio, sai em dois ramos
    const [ov] = proj(origem), margem = p.espacoSecundariasM / 2, ramos = [];
    const pontaMin = perto(vmin + cel, 0, Infinity), pontaMax = perto(vmax - cel, 0, Infinity);
    const alvos = ov - vmin > margem && vmax - ov > margem ? [pontaMin, pontaMax] : [Math.abs(ov - vmin) < Math.abs(ov - vmax) ? pontaMax : pontaMin];
    for (const d of alvos) { const c = G.caminhoMenorCusto(g, custo, origem, [d]); if (c) ramos.push(c); }
    if (!ramos.length) throw new Error('Não achei passagem para a estrada principal (APP ou declividade fecham a área). Informe o ponto de acesso ou revise as áreas proibidas.');
    const caminho = ramos.flat();
    const principal = ramos.map(r => G.celulasParaLinha(g, r, cel * 3));
    // secundárias: perpendiculares à principal, a cada espacoSecundariasM, saindo da principal para os dois lados
    const secundarias = [], esplanadas = [];
    const passo = cel / 2, maxPassos = Math.ceil((wmax - wmin + 2 * cel) / passo);
    const caminhoProj = caminho.filter(k => upa[k]).map(k => ({ k, pv: proj(k)[0] })); let ingreme = 0;
    const vIni = Math.min(...caminhoProj.map(c => c.pv)), vFim = Math.max(...caminhoProj.map(c => c.pv));
    for (let a = vIni + p.espacoSecundariasM / 4; a <= vFim; a += p.espacoSecundariasM) {
      const base = caminhoProj.reduce((m2, c) => Math.abs(c.pv - a) < Math.abs(m2.pv - a) ? c : m2); const [bx, by] = G.centro(g, base.k % nx, (base.k / nx) | 0);
      for (const sentido of [1, -1]) {
        const pts = [[bx, by]]; let L = 0;
        for (let s = 1; s <= maxPassos; s++) {
          const x = bx + sentido * u[0] * s * passo, y = by + sentido * u[1] * s * passo, [i, j] = G.celula(g, x, y);
          if (i < 0 || j < 0 || i >= nx || j >= ny) break; const k = j * nx + i;
          if (!upa[k]) break;
          L = s * passo; pts[1] = [x, y]; if (decl && decl[k] > p.declMaxEstradaPct) ingreme += passo;
        }
        if (L < p.espacoEsplanadasM / 2) continue;
        secundarias.push({ partes: [pts], comp: L });
        // esplanadas ao longo da secundária, centradas no eixo (20 × 25 m: 20 m transversal, 25 m ao longo da estrada)
        for (let d = p.espacoEsplanadasM / 2; d <= L - p.esplanadaComprimentoM / 2; d += p.espacoEsplanadasM) {
          const ex = bx + sentido * u[0] * d, ey = by + sentido * u[1] * d, hw = p.esplanadaLarguraM / 2, hl = p.esplanadaComprimentoM / 2;
          const canto = (a1, b1) => [ex + u[0] * a1 + v[0] * b1, ey + u[1] * a1 + v[1] * b1];
          const anel = [canto(-hl, -hw), canto(hl, -hw), canto(hl, hw), canto(-hl, hw)]; anel.push(anel[0]);
          if (G.areaAnel(anel) < 0) anel.reverse();
          const ok = anel.slice(0, 4).every(([x, y]) => { const [i, j] = G.celula(g, x, y); const k = j * nx + i; return i >= 0 && j >= 0 && i < nx && j < ny && upa[k] && !proibido[k]; });
          if (ok) esplanadas.push({ partes: [anel] });
        }
      }
    }
    // faixas do inventário: paralelas às secundárias, a cada larguraFaixaM, recortadas na UPA (cobrem toda a UPA, inclusive APP)
    const faixas = [];
    for (let a = vmin + p.larguraFaixaM / 2; a <= vmax; a += p.larguraFaixaM) {
      let seg = null; const segs = [];
      for (let b = wmin - cel; b <= wmax + cel; b += passo) {
        const x = cx + v[0] * a + u[0] * b, y = cy + v[1] * a + u[1] * b, [i, j] = G.celula(g, x, y), k = j * nx + i, d = i >= 0 && j >= 0 && i < nx && j < ny && upa[k];
        if (d) { if (!seg) seg = [[x, y], [x, y]]; else seg[1] = [x, y]; } else if (seg) { segs.push(seg); seg = null; }
      }
      if (seg) segs.push(seg);
      for (const s of segs) if (Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) >= 20) faixas.push({ partes: [s] });
    }
    // ordena faixas de oeste para leste (ou de norte para sul) e numera
    faixas.forEach(f => { f.c = (f.partes[0][0][0] + f.partes[0][1][0]) / 2 * v[0] + (f.partes[0][0][1] + f.partes[0][1][1]) / 2 * v[1]; });
    faixas.sort((a, b) => a.c - b.c).forEach((f, i) => { f.numero = i + 1; });
    // travessias de APP/água: cada trecho contínuo de estrada dentro da área proibida
    const travessias = [];
    const linhasEstrada = [...principal.map(l => ({ tipo: 'principal', l })), ...secundarias.map(x => ({ tipo: 'secundária', l: x.partes[0] }))];
    for (const { tipo, l } of linhasEstrada) for (let q = 1; q < l.length; q++) {
      const [x0, y0] = l[q - 1], [x1, y1] = l[q], L = Math.hypot(x1 - x0, y1 - y0), ns = Math.max(1, Math.ceil(L / (cel / 2))); let dentroApp = false, ini = null;
      for (let t = 0; t <= ns; t++) { const x = x0 + (x1 - x0) * t / ns, y = y0 + (y1 - y0) * t / ns, [i, j] = G.celula(g, x, y), k = j * nx + i, d = i >= 0 && j >= 0 && i < nx && j < ny && proibido[k];
        if (d && !dentroApp) { dentroApp = true; ini = [x, y]; } else if (!d && dentroApp) { dentroApp = false; travessias.push({ tipo, x: (ini[0] + x) / 2, y: (ini[1] + y) / 2, comprimento: Math.hypot(x - ini[0], y - ini[1]) }); } }
    }
    // quadro de infraestrutura
    const compP = principal.reduce((t, l) => t + G.comprimento(l), 0), compS = secundarias.reduce((s, x) => s + x.comp, 0);
    const quadro = [
      { tipo: 'Estrada principal', qtd: 1, largura: p.larguraPrincipalM, comprimento: compP, areaHa: compP * p.larguraPrincipalM / 10000 },
      { tipo: 'Estradas secundárias', qtd: secundarias.length, largura: p.larguraSecundariaM, comprimento: compS, areaHa: compS * p.larguraSecundariaM / 10000 },
      { tipo: 'Esplanadas', qtd: esplanadas.length, largura: p.esplanadaLarguraM, comprimento: p.esplanadaComprimentoM, areaHa: esplanadas.length * p.esplanadaLarguraM * p.esplanadaComprimentoM / 10000 },
    ];
    const infraHa = quadro.reduce((s, q) => s + q.areaHa, 0), infraPct = 100 * infraHa / areaUpa;
    // distância máxima de arraste (de qualquer ponto da UPA até a esplanada mais próxima)
    const mEsp = G.rasterizarPoligonos(g, esplanadas), dEsp = G.distancia(g, mEsp); let arrMax = 0, arrSoma = 0, arrN = 0;
    for (const k of cels) if (!proibido[k]) { arrMax = Math.max(arrMax, dEsp[k]); arrSoma += dEsp[k]; arrN++; }
    return { principal: { partes: principal }, secundarias, esplanadas, faixas, quadro, infraHa, infraPct, areaUpaHa: areaUpa, acessoTipo,
      arrasteMedioM: arrN ? arrSoma / arrN : 0, arrasteMaxM: arrMax, secundariaIngremeM: ingreme, travessias,
      alertas: [...(infraPct > p.infraMaxPct ? [`Infraestrutura com ${infraPct.toFixed(2)}% da UPA, acima de ${p.infraMaxPct}% (${NORMAS.infraMaxPct}).`] : []),
        ...(travessias.length ? [`${travessias.length} travessia(s) de APP ou curso d'água pelas estradas (bueiro ou ponte; precisa constar no projeto e ter autorização).`] : []),
        ...(ingreme > 0 ? [`${(ingreme / 1000).toFixed(2)} km de estradas secundárias passam por declividade acima de ${p.declMaxEstradaPct}% (pelo relevo SRTM): confira em campo.`] : [])] };
  }
  function arquivosLogistica(lg, existentes, zona) {
    const C = (nome, tam) => ({ nome, tipo: 'C', tam }), N = (nome, tam, dec = 0) => ({ nome, tipo: 'N', tam, dec });
    const comp = f => f.partes.reduce((t, l) => t + G.comprimento(l), 0);
    return [
      ...G.arquivosShapefile('ESTRADA_PRIMARIA', 'linha', [N('Id', 6), N('LARGURA', 6, 1), N('COMP_M', 12, 2)], [{ partes: lg.principal.partes, atrib: { Id: 1, LARGURA: lg.larguraP || 6, COMP_M: comp(lg.principal) } }], zona),
      ...G.arquivosShapefile('ESTRADA_SECUNDARIA', 'linha', [N('Id', 6), N('LARGURA', 6, 1), N('COMP_M', 12, 2)], lg.secundarias.map((s, i) => ({ partes: s.partes, atrib: { Id: i + 1, LARGURA: lg.larguraS || 4, COMP_M: comp(s) } })), zona),
      ...G.arquivosShapefile('ESPLANADA', 'poligono', [N('Id', 6), N('AREA_M2', 10, 1)], lg.esplanadas.map((e, i) => ({ partes: e.partes, atrib: { Id: i + 1, AREA_M2: G.areaFeicao(e) } })), zona),
      ...G.arquivosShapefile('FAIXAS', 'linha', [N('FAIXA', 6), C('NOME', 20), N('LARGURA', 6, 1), N('COMP_M', 12, 2)], lg.faixas.map(f => ({ partes: f.partes, atrib: { FAIXA: f.numero, NOME: 'Faixa ' + f.numero, LARGURA: lg.larguraF || 50, COMP_M: comp(f) } })), zona),
      ...(existentes?.length ? G.arquivosShapefile('ESTRADA_EXISTENTE', 'linha', [N('Id', 6), N('COMP_M', 12, 2)], existentes.map((e, i) => ({ partes: e.partes, atrib: { Id: i + 1, COMP_M: e.partes.reduce((s, p) => s + G.comprimento(p), 0) } })), zona) : []),
    ];
  }

  // ---------------- matrícula ----------------
  const TEMAS = [
    { id: 'manejo', nome: 'Manejo florestal averbado', re: /TERMO\s+DE\s+(RESPONSABILIDADE\s+)?(DE\s+)?(EXECU[CÇ][AÃ]O\s+E\s+)?MANUTEN[CÇ][AÃ]O\s+DE\s+FLORESTA|FLORESTA[\s-]+(EM\s+)?MANEJ|TERMO\s+DE\s+MANEJO|MANEJO\s+FLORESTAL|PLANO\s+DE\s+MANEJO|\bPMFS\b|\bTRMFM\b|\bTCMFMAF\b|UTILIZA[CÇ][AÃ]O\s+LIMITADA/i, peso: 'importante' },
    { id: 'reserva', nome: 'Reserva legal', re: /RESERVA\s+LEGAL|\bARL\b|TERMO\s+DE\s+(AVERBA[CÇ][AÃ]O|COMPROMISSO)\s+DE\s+RESERVA/i, peso: 'importante' },
    { id: 'servidao', nome: 'Servidão ambiental / florestal', re: /SERVID[AÃ]O\s+(AMBIENTAL|FLORESTAL)|COTA\s+DE\s+RESERVA\s+AMBIENTAL|\bCRA\b/i, peso: 'importante' },
    { id: 'onus', nome: 'Ônus (hipoteca, penhora, alienação, indisponibilidade)', re: /HIPOTECA|PENHORA|ALIENA[CÇ][AÃ]O\s+FIDUCI|INDISPONIBILIDADE|ARRESTO|SEQUESTRO|C[EÉ]DULA\s+(RURAL|DE\s+CR[EÉ]DITO)|PENHOR/i, peso: 'atenção' },
    { id: 'embargo', nome: 'Embargo ou ação ambiental', re: /EMBARG|A[CÇ][AÃ]O\s+CIVIL\s+P[UÚ]BLICA|IBAMA.{0,40}AUTO|AUTO\s+DE\s+INFRA/i, peso: 'atenção' },
    { id: 'arrendamento', nome: 'Arrendamento / comodato', re: /ARRENDAMENTO|COMODATO|PARCERIA\s+RURAL/i, peso: 'info' },
    { id: 'geo', nome: 'Georreferenciamento / CCIR / CAR', re: /GEORREFERENC|\bSIGEF\b|\bCCIR\b|\bINCRA\b|CADASTRO\s+AMBIENTAL\s+RURAL|\bCAR\b/i, peso: 'info' },
    { id: 'transmissao', nome: 'Compra, venda, partilha ou doação', re: /COMPRA\s+E\s+VENDA|TRANSMISS[AÃ]O|PARTILHA|DOA[CÇ][AÃ]O|ADJUDICA[CÇ][AÃ]O|PERMUTA/i, peso: 'info' },
    { id: 'cancelamento', nome: 'Cancelamento / baixa', re: /CANCELAMENTO|CANCELAD|BAIXA\s+D/i, peso: 'info' },
  ];
  function lerMatricula(texto) {
    const t = texto.replace(/\r/g, '').replace(/[ \t]+/g, ' ');
    const contagem = {}; for (const x of t.matchAll(/\/\s*M[\s.\-]*([\d.]{2,9})/g)) { const v = x[1].replace(/\./g, ''); contagem[v] = (contagem[v] || 0) + 1; }
    const maisCitada = Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0];
    const numero = maisCitada || ((/[MLI]?ATR[IÍ]CULA\s*(N[º°o.]*)?\s*:?\s*([\d.]{2,9})/i.exec(t) || [])[2] || '');
    const cnm = (/CNM\s*:?\s*([\d.\-]{10,})/i.exec(t) || [])[1] || '';
    const area = (/[AÁ]REA\s+(TOTAL\s+)?(DE\s+|COM\s+)?([\d.]+,\d+|[\d.]{3,})\s*(HECTARES|HA\b|HAS\b)/i.exec(t) || [])[3] || '';
    const municipio = (/MUNIC[IÍ]PIO\s+(E\s+COMARCA\s+)?DE\s+([A-ZÀ-Ú][\wÀ-ú' ]{2,40}?)[,.\-]/i.exec(t) || [])[2] || '';
    // separa os atos (R-1, AV-01/M-1893, AV.3 ...)
    // o OCR troca 0 por O/U/D e 1 por I/l: aceita essas letras no número do ato
    // só conta os atos desta matrícula (os de matrícula anterior aparecem citados no texto, como "AV-06/M-8.854")
    const reAto = /(^|[^A-Za-zÀ-ú])(R|AV)[\s.\-]*([0-9OUDQNIl|SZB]{1,3})\s*[\/\-]\s*M[\s.\-]*([\d.]+)/g, marcas = [];
    const numAto = s => +s.replace(/[OUDQN]/g, '0').replace(/[Il|]/g, '1').replace(/S/g, '5').replace(/Z/g, '2').replace(/B/g, '8');
    let m; while ((m = reAto.exec(t))) { if (numero && m[4].replace(/\./g, '') !== numero) continue; const nA = numAto(m[3]); if (isNaN(nA)) continue; marcas.push({ i: m.index + m[1].length, rotulo: `${m[2].toUpperCase()}-${String(nA).padStart(2, '0')}` }); }
    const atos = [];
    marcas.forEach((mk, k) => { const fim = k + 1 < marcas.length ? marcas[k + 1].i : t.length, corpo = t.slice(mk.i, fim); if (corpo.length > 40) atos.push({ rotulo: mk.rotulo, texto: corpo.trim() }); });
    if (!atos.length) atos.push({ rotulo: 'Texto', texto: t });
    const achados = TEMAS.map(tm => ({ ...tm, re: undefined, atos: atos.filter(a => tm.re.test(a.texto)).map(a => {
      const mm = tm.re.exec(a.texto), ini = Math.max(0, mm.index - 160), trecho = a.texto.slice(ini, mm.index + 320).replace(/\s+/g, ' ');
      const areas = [...a.texto.matchAll(/([\d.]+,\d{2})\s*(HECTARES|HAS?\b)/gi)].map(x => x[1]);
      return { rotulo: a.rotulo, trecho, areas, cancelado: /CANCELAD|CANCELAMENTO/i.test(a.texto) };
    }) }));
    const manejo = achados.find(a => a.id === 'manejo');
    const resumo = manejo.atos.length ? `Há manejo averbado: ${manejo.atos.map(a => a.rotulo + (a.areas.length ? ` (${a.areas.join(', ')} ha)` : '')).join('; ')}. Confira se o termo continua vigente e se a área coincide com a AMF.`
      : 'Não encontrei averbação de manejo florestal no texto lido. Se a matrícula for escaneada, confira a leitura e as páginas.';
    return { numero, cnm, area, municipio, atos: atos.map(a => a.rotulo), achados, resumo, caracteres: t.length };
  }

  return { PARAMETROS, NORMAS, organizarCar, mascarasCar, dinamica, arquivosDinamica, arquivosRestricoes, classificarAlerta, relevo, hidrografia, indices, logistica, arquivosLogistica, lerMatricula };
})();
if (typeof module !== 'undefined') module.exports = PLAN;
