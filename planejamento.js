// Aba Planejamento (só no programa de computador, Windows e Mac): fase anterior ao inventário 100%.
// 1) CAR do imóvel  2) Dinâmica de desmate 2000 até hoje  3) Matrícula  4) Relevo, água e vegetação  5) Logística  6) Relatório
// Os cálculos ficam em planejamento-calc.js (PLAN) e geodados.js (GEO). Os dados públicos são baixados pelo programa (florestDesktop).

const PL = { d: null, g: null, m: null, r: {}, vista: null, ocultas: { ndvi: true, decl: true, canais: false, faixas: false }, modo: null, cache: {}, ocupado: false };
const PL_CORES = { imovel: '#ffd400', upa: '#ff3b30', app: '#2f8cff', arl: '#7bd88f', consolidada: '#ffffff', existentes: '#c77b30', principal: '#ffcc00', secundarias: '#ff9500', esplanadas: '#d63cff', faixas: 'rgba(255,255,255,.55)', travessias: '#00e5ff' };

// ---------- utilidades ----------
const plHa = v => v == null || isNaN(v) ? '–' : br(v, 2);
async function plBaixar(url, a, b) { const r = await window.florestDesktop.baixar(url, a, b); return r.dados; }
async function plFluxo(bytes, formato) { const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream(formato)); return new Uint8Array(await new Response(s).arrayBuffer()); }
const plInflar = b => plFluxo(b, 'deflate'), plInflarRaw = b => plFluxo(b, 'deflate-raw');
async function plLerArquivos(input) { // -> { 'nome.ext': Uint8Array }, abrindo .zip/.kmz
  const saida = {};
  for (const f of input.files) {
    const b = new Uint8Array(await f.arrayBuffer());
    if (/\.(zip|kmz)$/i.test(f.name)) Object.assign(saida, await GEO.lerZip(b, plInflarRaw)); else saida[f.name] = b;
  }
  return saida;
}
function plCamadasDe(arqs) {
  const camadas = GEO.lerShapefiles(arqs);
  for (const [nome, b] of Object.entries(arqs)) if (/\.kml$/i.test(nome)) { const c = GEO.lerKml(new TextDecoder().decode(b)); c.nome = nome.replace(/\.kml$/i, '').split('/').pop(); camadas.push(c); }
  return camadas;
}
function plProgresso(txt) { const el = $('#pl-prog'); if (el) { el.textContent = txt || ''; el.hidden = !txt; } }
async function plTarefa(nome, fn) {
  if (PL.ocupado) return avisar('Aguarde a tarefa em andamento.', 'erro');
  PL.ocupado = true; plProgresso(nome + '…');
  try { await fn(); await plSalvar(); telaPlanejamento(); }
  catch (e) { console.error(e); avisar(nome + ': ' + (e.message || e), 'erro'); plProgresso(''); }
  finally { PL.ocupado = false; plProgresso(''); }
}
async function plSalvar() { await DB.salvarConfig('planejamento', PL.d); }
const plNomeArq = base => base + '_' + (PL.d?.nome || 'imovel').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '_').slice(0, 40);

// ---------- grade e máscaras ----------
function plGarantirGrade() {
  if (PL.g || !PL.d?.car) return;
  const car = PL.d.car;
  PL.g = GEO.novaGrade(GEO.limites(car.camadas.imovel.feicoes), car.zona, 10);
  PL.m = PLAN.mascarasCar(PL.g, car, PL.d.params);
  plAtualizarUpa();
}
function plAtualizarUpa() {
  const d = PL.d, g = PL.g, m = PL.m; if (!g) return;
  let upa;
  if (d.upaFonte === 'importada' && d.upaFeicoes?.length) upa = GEO.rasterizarPoligonos(g, d.upaFeicoes);
  else if (d.upaFonte === 'arl' && d.car.camadas.arl) upa = GEO.rasterizarPoligonos(g, d.car.camadas.arl.feicoes);
  else if (d.upaFonte === 'vegetacao' && d.car.camadas.vegetacao) upa = GEO.rasterizarPoligonos(g, d.car.camadas.vegetacao.feicoes);
  else { upa = Uint8Array.from(m.imovel); for (let k = 0; k < upa.length; k++) if (m.consolidada[k]) upa[k] = 0; }
  for (let k = 0; k < upa.length; k++) if (!m.imovel[k] && d.upaFonte !== 'importada') upa[k] = 0;
  m.upa = upa; d.upaHa = GEO.contar(upa) * g.cel * g.cel / 10000;
}

// ---------- 1) CAR ----------
async function plImportarCar(input) {
  await plTarefa('Lendo o CAR', async () => {
    const camadas = plCamadasDe(await plLerArquivos(input));
    if (!camadas.length) throw new Error('Nenhum shapefile encontrado. Use o .zip do CAR (SIMCAR/SICAR) ou selecione os arquivos .shp, .dbf e .prj juntos.');
    const car = PLAN.organizarCar(camadas);
    PL.d = { nome: PL.d?.nome || S.projeto.imovel || '', criadoEm: new Date().toISOString(), params: PL.d?.params || PLAN.PARAMETROS(), car,
      upaFonte: car.camadas.vegetacao ? 'vegetacao' : 'imovel', importados: [] };
    PL.g = null; PL.r = {}; PL.vista = null; PL.cache = {}; PL.semaImg = null;
    plGarantirGrade();
    avisar(`CAR carregado: ${br(car.areaHa, 2)} ha, ${Object.keys(car.camadas).length} temas.`);
  });
}
async function plImportarUpa(input) {
  await plTarefa('Lendo a AMF/UPA', async () => {
    const c = plCamadasDe(await plLerArquivos(input)).find(x => x.tipo === 'poligono' && x.feicoes.length);
    if (!c) throw new Error('Não achei polígono no arquivo.');
    PL.d.upaFeicoes = GEO.paraUtm(c, PL.d.car.zona).feicoes.map(f => ({ atrib: f.atrib, partes: f.partes })); PL.d.upaFonte = 'importada'; PL.d.upaNome = c.nome;
    plAtualizarUpa();
  });
}

// ---------- 1b) base da SEMA-MT (geoportal) ----------
// Baixa só a região do imóvel e guarda em PL.d.sema (banco local): depois funciona sem internet.
const PL_SEMA_OCULTAS = ['car_atp', 'car_analise', 'car_app', 'car_arl', 'sfb_drenagem', 'sfb_massa', 'uso_restrito', 'assent_incra', 'uc_amort', 'ti_amort', 'desembargo_sema'];
const plSemaOculta = id => PL.ocultas['s_' + id] ?? PL_SEMA_OCULTAS.includes(id);
async function plChaveSema() {
  if (PL.chaveSema) return PL.chaveSema;
  const chave = SEMA.chaveDoCatalogo(new TextDecoder().decode(await plBaixar(SEMA.CATALOGO)));
  if (!chave) throw new Error('O catálogo do geoportal da SEMA mudou: não achei a chave de acesso pública.');
  return (PL.chaveSema = chave);
}
async function plBuscarSema() {
  await plTarefa('Base da SEMA-MT', async () => {
    plGarantirGrade();
    plProgresso('Consultando o catálogo do geoportal da SEMA…');
    const chave = await plChaveSema(), zona = PL.d.car.zona, bbox = SEMA.bboxGeo(GEO.limites(PL.d.car.camadas.imovel.feicoes), zona, PL.d.params.margemSemaM ?? 2000);
    const dados = {}, falhas = [];
    let feitas = 0; const fila = [...SEMA.CAMADAS];
    const trabalhador = async () => { for (let c; (c = fila.shift());) {
      try {
        const txt = new TextDecoder().decode(await plBaixar(SEMA.urlWfs(c.camada, bbox, chave)));
        if (!/^\s*\{/.test(txt)) throw new Error(txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120));
        const r = SEMA.feicoesDeGeoJson(JSON.parse(txt), zona, bbox); r.tipo = r.tipo || 'poligono'; dados[c.id] = r;
      } catch (e) { console.warn(c.camada, e); falhas.push(c.nome); }
      plProgresso(`Baixando da SEMA-MT: ${++feitas} de ${SEMA.CAMADAS.length} camadas…`);
    } };
    plProgresso(`Baixando da SEMA-MT: 0 de ${SEMA.CAMADAS.length} camadas…`);
    await Promise.all([1, 2, 3, 4].map(trabalhador));
    if (!Object.keys(dados).length) throw new Error('O geoportal da SEMA não respondeu (sem internet?).');
    plProgresso('Cruzando com o imóvel…'); await new Promise(ok => setTimeout(ok, 30));
    const an = SEMA.analisar(PL.g, PL.m, dados);
    PL.d.sema = { em: new Date().toISOString(), bbox, dados, falhas, quadro: an.quadro, alertas: an.alertas, avisos: an.avisos, autorizacoes: an.autorizacoes };
    avisar(`Base da SEMA-MT salva no computador: ${an.quadro.filter(q => q.naRegiao).length} camadas com dados na região${falhas.length ? `, ${falhas.length} sem resposta` : ''}.`);
  });
}
async function plImagemSema(idx) {
  const im = SEMA.IMAGENS[idx]; if (!im) { PL.semaImg = null; plDesenhar(); return; }
  if (PL.ocupado) return avisar('Aguarde a tarefa em andamento.', 'erro');
  PL.ocupado = true; plProgresso(`Baixando a imagem ${im.nome} da SEMA-MT…`);
  try {
    const g = PL.g, ext = [g.x0, g.y0 - g.ny * g.cel, g.x0 + g.nx * g.cel, g.y0], f = Math.min(1, 2048 / Math.max(g.nx, g.ny));
    const w = Math.max(64, Math.round(g.nx * f)), h = Math.max(64, Math.round(g.ny * f));
    const b = await plBaixar(SEMA.urlWms(im.camada, ext, g.zona, w, h, await plChaveSema()));
    const bmp = await createImageBitmap(new Blob([b], { type: 'image/jpeg' }));
    PL.semaImg = { bmp, ext, nome: im.nome, idx }; PL.d.semaImgIdx = idx; PL.ocultas.semaImg = false; await plSalvar();
  } catch (e) { console.error(e); avisar('Imagem da SEMA: ' + (e.message || e), 'erro'); }
  finally { PL.ocupado = false; plProgresso(''); telaPlanejamento(); }
}
function plSemaHtml(d) {
  const s = d.sema, fmt = q => q.unidade === 'ha' ? plHa(q.medida) + ' ha' : q.unidade === 'km' ? br(q.medida, 2) + ' km' : q.medida;
  if (!s) return '';
  const linhas = s.quadro.filter(q => q.naRegiao).map(q => `<tr><td>${esc(q.nome)}${q.incompleto ? ' <span title="A SEMA limitou a resposta: há mais feições na região.">*</span>' : ''}</td><td>${q.naRegiao}</td><td>${q.noImovel ? fmt(q) : '–'}</td></tr>`).join('');
  return `<table class="lista"><tr><th>Camada da SEMA</th><th>Na região</th><th>No imóvel</th></tr>${linhas || '<tr><td colspan="3">Nada na região.</td></tr>'}</table>
    ${s.alertas.map(a => `<div class="alerta">${esc(a)}</div>`).join('')}${s.avisos.map(a => `<div class="aviso">${esc(a)}</div>`).join('')}
    ${s.autorizacoes.length ? `<p><b>Autorizações sobre o imóvel</b></p>${s.autorizacoes.map(a => `<p class="dica">${esc(a.texto)}: ${plHa(a.ha)} ha${/^https:\/\//.test(a.pdf) ? ` · <a href="${esc(a.pdf)}" target="_blank" rel="noopener">PDF</a>` : ''}</p>`).join('')}` : ''}
    <p class="dica">Baixado em ${new Date(s.em).toLocaleString('pt-BR')}${s.falhas.length ? ` · sem resposta: ${esc(s.falhas.join(', '))}` : ''}. Fonte: Geoportal SEMA-MT.</p>`;
}

// ---------- 2) dinâmica ----------
function plTilesHansen(g, zona) {
  const nomes = new Set();
  for (const [i, j] of [[0, 0], [g.nx, 0], [0, g.ny], [g.nx, g.ny]]) {
    const [lo, la] = GEO.utmParaGeo(g.x0 + i * g.cel, g.y0 - j * g.cel, zona);
    const top = Math.ceil(la / 10) * 10, esq = Math.floor(lo / 10) * 10;
    nomes.add(`${String(Math.abs(top)).padStart(2, '0')}${top < 0 ? 'S' : 'N'}_${String(Math.abs(esq)).padStart(3, '0')}${esq < 0 ? 'W' : 'E'}`);
  }
  return [...nomes];
}
async function plBuscarHansen() {
  const g = PL.g, zona = PL.d.car.zona, paraGeo = (x, y) => GEO.utmParaGeo(x, y, zona);
  const versoes = [['GFC-2025-v1.13', 2025], ['GFC-2024-v1.12', 2024], ['GFC-2023-v1.11', 2023]];
  for (const [v, anoFim] of versoes) {
    try {
      let perda = null, cob = null;
      for (const t of plTilesHansen(g, zona)) {
        plProgresso(`Baixando Hansen ${v} (${t})…`);
        const abre = nome => GEO.abrirTiff((a, b) => plBaixar(`https://storage.googleapis.com/earthenginepartners-hansen/${v}/Hansen_${v}_${nome}_${t}.tif`, a, b), plInflar);
        const [p] = await GEO.amostrarNaGrade(await abre('lossyear'), g, paraGeo, 1), [c] = await GEO.amostrarNaGrade(await abre('treecover2000'), g, paraGeo, 1);
        if (!perda) { perda = p; cob = c; } else for (let k = 0; k < p.length; k++) if (isNaN(perda[k])) { perda[k] = p[k]; cob[k] = c[k]; }
      }
      PL.r.perda = perda; PL.r.cobertura = cob; return { versao: v, anoFim };
    } catch (e) { console.warn('Hansen', v, e); }
  }
  throw new Error('Não consegui baixar o Hansen/GFC (sem internet?).');
}
async function plBuscarInpe() {
  const g = PL.g, zona = PL.d.car.zona, cantos = [[0, 0], [g.nx, g.ny]].map(([i, j]) => GEO.utmParaGeo(g.x0 + i * g.cel, g.y0 - j * g.cel, zona));
  const bbox = [cantos[0][0], cantos[1][1], cantos[1][0], cantos[0][1]].map(v => v.toFixed(6)).join(',');
  const base = 'https://terrabrasilis.dpi.inpe.br/geoserver/ows';
  plProgresso('Consultando INPE (PRODES e DETER)…');
  const cap = new TextDecoder().decode(await plBaixar(`${base}?service=WFS&version=1.0.0&request=GetCapabilities`));
  const camadas = [...cap.matchAll(/<Name>([^<]+)<\/Name>/g)].map(x => x[1])
    .filter(n => /^prodes-(legal-amz|amazon-nb|cerrado-nb|pantanal-nb):yearly_deforestation(_biome)?$/.test(n) || /^deter-(amz|cerrado-nb):deter_(amz|cerrado)$/.test(n));
  const alertas = [], usados = [];
  for (const t of camadas) {
    try {
      plProgresso(`Baixando ${t}…`);
      const js = JSON.parse(new TextDecoder().decode(await plBaixar(`${base}?service=WFS&version=1.0.0&request=GetFeature&typeName=${encodeURIComponent(t)}&outputFormat=application/json&srsName=EPSG:4674&maxFeatures=5000&bbox=${bbox},EPSG:4674`)));
      let n = 0;
      for (const f of js.features || []) {
        const cl = PLAN.classificarAlerta(f.properties || {}); if (!cl || !f.geometry) continue;
        const polis = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
        const feicoes = polis.map(p => ({ atrib: {}, partes: p.map(anel => anel.map(([lo, la]) => GEO.geoParaUtm(la, lo, zona))) }));
        if (feicoes.length) { alertas.push({ ...cl, origem: /^deter/.test(t) ? 'DETER' : 'PRODES', feicoes }); n++; }
      }
      usados.push(`${t} (${n})`);
    } catch (e) { console.warn(t, e); usados.push(`${t} (falhou)`); }
  }
  return { alertas, usados };
}
async function plImportarDinamica(input) {
  const classe = $('#pl-imp-classe').value, anoFixo = num($('#pl-imp-ano').value);
  await plTarefa('Importando camada', async () => {
    const cams = plCamadasDe(await plLerArquivos(input)).filter(c => c.tipo === 'poligono' && c.feicoes.length);
    if (!cams.length) throw new Error('Nenhum polígono no arquivo.');
    let n = 0;
    for (const c of cams) for (const f of GEO.paraUtm(c, PL.d.car.zona).feicoes) {
      const at = f.atrib || {}, ano = anoFixo || +(at.ANO || at.ano || at.YEAR || at.year || 0) || +(/(19|20)\d{2}/.exec(Object.values(at).join(' ')) || [])[0];
      if (!ano) continue;
      const data = String(at.DATA_IMG || at.data || at.DATA || '').replace(/\D/g, '').slice(0, 8);
      PL.d.importados.push({ classe, ano, data: data.length === 8 ? `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6)}` : '', origem: 'IMPORTADO', nome: c.nome, feicoes: [{ atrib: {}, partes: f.partes }] }); n++;
    }
    if (!n) throw new Error('Nenhum polígono com ano. Informe o ano no campo ao lado.');
    avisar(`${n} polígonos importados como ${classe}. Clique em "Gerar dinâmica" de novo.`);
  });
}
async function plGerarDinamica() {
  await plTarefa('Dinâmica de desmatamento', async () => {
    plGarantirGrade();
    const fontes = [];
    const h = await plBuscarHansen(); fontes.push(`Hansen/UMD Global Forest Change ${h.versao} (Landsat, perda anual 2001–${h.anoFim})`);
    let inpe = { alertas: [], usados: [] };
    try { inpe = await plBuscarInpe(); fontes.push('INPE TerraBrasilis: ' + (inpe.usados.join(', ') || 'nenhuma camada encontrada')); }
    catch (e) { fontes.push('INPE TerraBrasilis: sem resposta (' + e.message + ')'); }
    if (!PL.r.ndvi) { try { await plBuscarSentinel(); } catch (e) { console.warn(e); } }
    if (PL.r.ndvi) fontes.push(`NDVI atual: Sentinel-2 ${PL.d.cena?.data || ''}`);
    const semaDin = PL.d.sema ? SEMA.analisar(PL.g, PL.m, PL.d.sema.dados).dinamica : [];
    if (PL.d.sema) fontes.push(`SEMA-MT: desmatamento 2012–2018 (${semaDin.length} polígonos no imóvel)`);
    if (PL.d.importados.length) fontes.push(`${PL.d.importados.length} polígonos importados pela RT`);
    plProgresso('Classificando e gerando os polígonos…'); await new Promise(ok => setTimeout(ok, 30));
    const din = PLAN.dinamica(PL.g, PL.m, { perda: PL.r.perda, cobertura2000: PL.r.cobertura, ndvi: PL.r.ndvi, alertas: [...semaDin, ...inpe.alertas, ...PL.d.importados] }, PL.d.params);
    PL.r.dinClasse = din.classe; PL.cache.dinamica = null;
    PL.d.dinamica = { tabela: din.tabela, feicoes: din.feicoes, alertasLegais: din.alertasLegais, floresta2000Ha: din.floresta2000Ha, restricoes: din.restricoes, fontes, em: new Date().toISOString() };
  });
}
// Regra da RT: duas seletivas na mesma área = fora do manejo; uma seletiva + fogo = relatório técnico de fogo na 1ª fase.
function plHistoricoManejo(din) {
  const r = din.restricoes; if (!r) return '<p class="dica">Gere a dinâmica de novo para ver o histórico de seletiva e fogo por área.</p>';
  return `<table class="lista"><tr><th>Histórico para o manejo</th><th>Área (ha)</th><th>O que fazer</th></tr>
    <tr><td>Exploração seletiva (qualquer ano)</td><td>${plHa(r.seletivaHa)}</td><td>${r.seletivaHa > 0 ? 'Informar na 1ª fase (exploração seletiva anterior)' : '—'}</td></tr>
    <tr><td>Fogo (qualquer ano)</td><td>${plHa(r.fogoHa)}</td><td>${r.fogoHa > 0 ? 'Informar na 1ª fase' : '—'}</td></tr>
    <tr><td><b>Duas seletivas na mesma área</b></td><td>${plHa(r.duplaSeletiva.ha)}</td><td>${r.duplaSeletiva.ha > 0 ? '<b>Não pode manejar: tirar da AMF/UPA</b>' : 'ok'}</td></tr>
    <tr><td><b>Seletiva + fogo na mesma área</b></td><td>${plHa(r.seletivaFogo.ha)}</td><td>${r.seletivaFogo.ha > 0 ? '<b>Apresentar o relatório técnico de fogo</b>' : 'ok'}</td></tr></table>`;
}
function plExportarDinamica() {
  const din = PL.d.dinamica; if (!din) return;
  baixar(plNomeArq('DINAMICA') + '.zip', GEO.gravarZip(PLAN.arquivosDinamica(din, PL.d.car.zona)), 'application/zip');
}

// ---------- 3) matrícula ----------
async function plCarregarPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'vendor/pdfjs/pdf.min.js'; s.onload = ok; s.onerror = () => erro(new Error('Leitor de PDF não encontrado.')); document.head.appendChild(s); });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js';
  return window.pdfjsLib;
}
async function plLerMatricula(input) {
  const f = input.files[0]; if (!f) return;
  await plTarefa('Lendo a matrícula', async () => {
    const bytes = new Uint8Array(await f.arrayBuffer()), imagens = []; let texto = '';
    if (/\.pdf$/i.test(f.name)) {
      const pdfjs = await plCarregarPdfJs(), doc = await pdfjs.getDocument({ data: bytes }).promise;
      for (let p = 1; p <= doc.numPages; p++) {
        const pg = await doc.getPage(p), tc = await pg.getTextContent(), t = tc.items.map(i => i.str).join(' ');
        if (t.replace(/\s/g, '').length > 300 && !/Valide este documento/.test(t.slice(0, 200)) || t.replace(/\s/g, '').length > 1200) { texto += `\n--- página ${p} ---\n` + t; continue; }
        plProgresso(`Preparando a página ${p} de ${doc.numPages} para leitura…`);
        const vp = pg.getViewport({ scale: 2.6 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        imagens.push({ p, png: new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/png'))).arrayBuffer()) });
      }
    } else imagens.push({ p: 1, png: bytes });
    if (imagens.length) {
      window.florestDesktop.aoProgressoOcr(x => plProgresso(`Lendo a matrícula escaneada (OCR): página ${x.pagina} de ${x.total}, ${Math.round(x.progresso * 100)}%`));
      const res = await window.florestDesktop.ocr(imagens.map(i => i.png));
      res.forEach((r, i) => { texto += `\n--- página ${imagens[i].p} (OCR, confiança ${Math.round(r.confianca)}%) ---\n` + r.texto; });
    }
    PL.d.matriculaArquivo = f.name; PL.d.matriculaTexto = texto; PL.d.matricula = PLAN.lerMatricula(texto);
  });
}

// ---------- 4) relevo, água e vegetação ----------
async function plTileTerrario(z, x, y) {
  try {
    const b = await plBaixar(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`);
    const bmp = await createImageBitmap(new Blob([b], { type: 'image/png' })), c = new OffscreenCanvas(256, 256), cx = c.getContext('2d');
    cx.drawImage(bmp, 0, 0); return cx.getImageData(0, 0, 256, 256).data;
  } catch (e) { console.warn('relevo', z, x, y, e); return null; }
}
async function plBuscarSentinel() {
  const g = PL.g, zona = PL.d.car.zona, [lo, la] = GEO.utmParaGeo(g.x0 + g.nx * g.cel / 2, g.y0 - g.ny * g.cel / 2, zona);
  const B = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/', tiles = GEO.tilesMgrs(la, lo), hoje = new Date();
  // estação seca mais recente (junho a setembro), que tem menos nuvem em MT
  const anos = hoje.getMonth() >= 6 ? [hoje.getFullYear(), hoje.getFullYear() - 1] : [hoje.getFullYear() - 1, hoje.getFullYear() - 2];
  // pontos de amostra do imóvel (lon, lat) para saber quais cenas cobrem a área
  const amostra = []; for (let j = 0; j < g.ny; j += 8) for (let i = 0; i < g.nx; i += 8) if (PL.m.imovel[j * g.nx + i]) { const [lo2, la2] = GEO.utmParaGeo(g.x0 + (i + 0.5) * g.cel, g.y0 - (j + 0.5) * g.cel, zona); amostra.push([lo2, la2]); }
  const cobre = (c, pt) => c.aneis.some(a => GEO.dentro(pt, a));
  const cobertura = cs => amostra.length ? amostra.filter(pt => cs.some(c => cobre(c, pt))).length / amostra.length : 0;
  let melhor = null;
  // mês a mês (agosto e julho primeiro), até achar uma data sem nuvem que cubra o imóvel todo
  busca: for (const ano of anos) for (const mes of [8, 7, 9, 6]) {
    const porData = {};
    for (const t of tiles) {
      plProgresso(`Procurando imagens Sentinel-2 ${t.id} ${mes}/${ano}…`);
      const xml = new TextDecoder().decode(await plBaixar(`${B}?list-type=2&prefix=sentinel-s2-l2a-cogs/${t.zona}/${t.banda}/${t.quad}/${ano}/${mes}/&delimiter=/`));
      for (const m of xml.matchAll(/<Prefix>([^<]+_L2A\/)<\/Prefix>/g)) {
        const nome = m[1].split('/').slice(-2)[0], dt = /_(\d{8})_/.exec(nome)[1], c = { prefixo: m[1], nome, tile: t.id, data: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6)}` };
        try { const j = JSON.parse(new TextDecoder().decode(await plBaixar(B + c.prefixo + c.nome + '.json'))); c.nuvem = j.properties['eo:cloud_cover']; c.epsg = j.properties['proj:epsg'];
          const geo = j.geometry; c.aneis = geo?.type === 'Polygon' ? [geo.coordinates[0]] : geo?.type === 'MultiPolygon' ? geo.coordinates.map(p => p[0]) : []; } catch { continue; }
        if (amostra.some(pt => cobre(c, pt))) (porData[c.data] = porData[c.data] || []).push(c);
      }
    }
    for (const [d, cs] of Object.entries(porData)) {
      const x = { d, cs, nuvem: Math.max(...cs.map(c => c.nuvem)), cob: cobertura(cs) };
      if (!melhor || (x.cob >= 0.98) > (melhor.cob >= 0.98) || ((x.cob >= 0.98) === (melhor.cob >= 0.98) && (x.nuvem < melhor.nuvem || (x.nuvem === melhor.nuvem && x.cob > melhor.cob)))) melhor = x;
    }
    if (melhor && melhor.cob >= 0.98 && melhor.nuvem < 5) break busca;
  }
  if (!melhor) throw new Error('Nenhuma imagem Sentinel-2 cobre o imóvel.');
  const datas = [melhor];
  const escolha = datas[0], bandas = {};
  for (const c of escolha.cs.sort((a, b) => a.nuvem - b.nuvem)) {
    const zt = (c.epsg || 32700 + zona) % 100, transf = (x, y) => { const [lo2, la2] = GEO.utmParaGeo(x, y, zona); return GEO.geoParaUtm(la2, lo2, zt); };
    for (const b of ['B03', 'B04', 'B08', 'B12', 'SCL', 'TCI']) {
      plProgresso(`Baixando Sentinel-2 ${c.tile} ${c.data}: ${b}…`);
      try {
        const tif = await GEO.abrirTiff((a, z) => plBaixar(B + c.prefixo + b + '.tif', a, z), plInflar);
        const arr = await GEO.amostrarNaGrade(tif, PL.g, transf, b === 'SCL' || b === 'B12' ? 20 : 10);
        if (b === 'TCI') { if (!bandas.TCI) bandas.TCI = arr; else arr.forEach((a, s) => { for (let k = 0; k < a.length; k++) if (isNaN(bandas.TCI[s][k]) || bandas.TCI[s][k] === 0) bandas.TCI[s][k] = a[k]; }); continue; }
        if (!bandas[b]) bandas[b] = arr[0]; else for (let k = 0; k < arr[0].length; k++) if (isNaN(bandas[b][k])) bandas[b][k] = arr[0][k];
      } catch (e) { console.warn(b, e); }
    }
  }
  if (!bandas.B04 || !bandas.B08) throw new Error('Falha ao ler as bandas do Sentinel-2.');
  const ind = PLAN.indices(PL.g, PL.m, bandas, PL.d.params);
  PL.r.ndvi = ind.ndvi; PL.r.ndwi = ind.ndwi; PL.r.nbr = ind.nbr; PL.r.tci = bandas.TCI; PL.cache = {};
  PL.d.cena = { data: escolha.d, tiles: escolha.cs.map(c => c.tile).join(' + '), nuvemCena: escolha.nuvem, cobertura: escolha.cob };
  PL.d.indices = ind.resumo;
}
async function plGerarRelevo() {
  await plTarefa('Relevo, água e vegetação', async () => {
    plGarantirGrade();
    const g = PL.g; let z = 13;
    const [lo, la] = GEO.utmParaGeo(g.x0, g.y0, g.zona), [lo2, la2] = GEO.utmParaGeo(g.x0 + g.nx * g.cel, g.y0 - g.ny * g.cel, g.zona);
    while (z > 10 && (Math.abs(GEO.lonParaTile(lo2, z) - GEO.lonParaTile(lo, z)) + 1) * (Math.abs(GEO.latParaTile(la2, z) - GEO.latParaTile(la, z)) + 1) > 150) z--;
    let n = 0; const dem = await GEO.demTerrario(g, (zz, x, y) => { plProgresso(`Baixando relevo (SRTM), parte ${++n}…`); return plTileTerrario(zz, x, y); }, z);
    plProgresso('Calculando declividade e drenagem…'); await new Promise(ok => setTimeout(ok, 30));
    const rel = PLAN.relevo(g, PL.m, dem, PL.d.params), hid = PLAN.hidrografia(g, PL.m, rel.dem, PL.d.params);
    PL.r.dem = rel.dem; PL.r.decl = rel.declividade; PL.r.canais = hid.foraDoCar; PL.r.canalTodo = hid.canal; PL.r.appProvavel = hid.appProvavel; PL.cache = {};
    PL.d.relevo = { classes: rel.classes, appDeclividadeHa: rel.appDeclividadeHa, usoRestritoHa: rel.usoRestritoHa, acimaLimiteEstradaHa: rel.acimaLimiteEstradaHa, altitude: rel.altitude, zoom: z };
    PL.d.hidro = { kmCanal: hid.kmCanal, kmForaDoCar: hid.kmForaDoCar, appProvavelHa: hid.appProvavelHa, trechos: hid.trechosForaDoCar };
    PL.d.canaisForaCar = GEO.vetorizar(g, hid.foraDoCar, 0.02).map(f => ({ atrib: { AREA_HA: f.areaHa }, partes: f.partes }));
    try { await plBuscarSentinel(); } catch (e) { avisar('Índices: ' + e.message, 'erro'); }
  });
}
function plExportarRelevo() {
  const z = PL.d.car.zona, arqs = [];
  if (PL.d.canaisForaCar?.length) arqs.push(...GEO.arquivosShapefile('CANAIS_RELEVO_FORA_CAR', 'poligono', [{ nome: 'AREA_HA', tipo: 'N', tam: 12, dec: 4 }], PL.d.canaisForaCar, z));
  if (PL.r.decl) { // declividade em classes, como polígonos
    const g = PL.g, cl = PL.d.relevo.classes, feicoes = [];
    cl.forEach((c, i) => { const mk = new Uint8Array(g.nx * g.ny); for (let k = 0; k < mk.length; k++) if (PL.m.imovel[k] && PL.r.decl[k] >= c.de && PL.r.decl[k] < c.ate) mk[k] = 1;
      for (const f of GEO.vetorizar(g, mk, 0.1)) feicoes.push({ partes: f.partes, atrib: { CLASSE: c.nome, DE_PCT: c.de, ATE_PCT: c.ate < 1e8 ? c.ate : 999, AREA_HA: f.areaHa } }); void i; });
    arqs.push(...GEO.arquivosShapefile('DECLIVIDADE', 'poligono', [{ nome: 'CLASSE', tipo: 'C', tam: 20 }, { nome: 'DE_PCT', tipo: 'N', tam: 5 }, { nome: 'ATE_PCT', tipo: 'N', tam: 5 }, { nome: 'AREA_HA', tipo: 'N', tam: 12, dec: 4 }], feicoes, z));
  }
  if (!arqs.length) return avisar('Calcule o relevo primeiro.', 'erro');
  baixar(plNomeArq('RELEVO_HIDRO') + '.zip', GEO.gravarZip(arqs), 'application/zip');
}

// ---------- 5) logística ----------
async function plImportarExistentes(input) {
  await plTarefa('Lendo estradas existentes', async () => {
    const cams = plCamadasDe(await plLerArquivos(input)).filter(c => c.tipo === 'linha' && c.feicoes.length);
    if (!cams.length) throw new Error('Nenhuma linha no arquivo.');
    PL.d.existentes = [...(PL.d.existentes || []), ...cams.flatMap(c => GEO.paraUtm(c, PL.d.car.zona).feicoes.map(f => ({ atrib: { ORIGEM: c.nome }, partes: f.partes })))];
  });
}
async function plBuscarOsm() {
  await plTarefa('Estradas do OpenStreetMap', async () => {
    const g = PL.g, z = PL.d.car.zona, m = 3000, a = GEO.utmParaGeo(g.x0 - m, g.y0 - g.ny * g.cel - m, z), b = GEO.utmParaGeo(g.x0 + g.nx * g.cel + m, g.y0 + m, z);
    const q = `[out:json][timeout:60];way["highway"](${a[1].toFixed(5)},${a[0].toFixed(5)},${b[1].toFixed(5)},${b[0].toFixed(5)});out geom;`;
    const js = JSON.parse(new TextDecoder().decode(await plBaixar('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q))));
    const novas = (js.elements || []).filter(e => e.geometry?.length > 1).map(e => ({ atrib: { ORIGEM: 'OSM ' + (e.tags?.highway || '') }, partes: [e.geometry.map(p => GEO.geoParaUtm(p.lat, p.lon, z))] }));
    PL.d.existentes = [...(PL.d.existentes || []).filter(e => !/^OSM/.test(e.atrib.ORIGEM)), ...novas];
    avisar(novas.length ? `${novas.length} estradas do OpenStreetMap na região.` : 'O OpenStreetMap não tem estradas mapeadas nessa região.');
  });
}
async function plProjetarLogistica() {
  await plTarefa('Projetando a logística', async () => {
    plGarantirGrade();
    const g = PL.g, m = PL.m, n = g.nx * g.ny, proib = new Uint8Array(n), p = PL.d.params;
    const pctApp = Math.tan(p.appDeclividadeGraus * Math.PI / 180) * 100;
    for (let k = 0; k < n; k++) proib[k] = m.app[k] || m.agua[k] || (PL.d.usarCanais && PL.r.appProvavel?.[k]) || (PL.r.decl && PL.r.decl[k] > pctApp) ? 1 : 0;
    const lg = PLAN.logistica(g, m.upa, proib, PL.r.decl, PL.d.existentes || [], p, PL.d.acesso);
    lg.larguraP = p.larguraPrincipalM; lg.larguraS = p.larguraSecundariaM; lg.larguraF = p.larguraFaixaM;
    PL.d.logistica = lg; PL.ocultas.faixas = false;
    if (!PL.r.decl) avisar('Projetado sem relevo: calcule o passo 4 para a estrada desviar das áreas íngremes.', 'erro');
  });
}
function plExportarLogistica() {
  const lg = PL.d.logistica; if (!lg) return;
  baixar(plNomeArq('INFRAESTRUTURA') + '.zip', GEO.gravarZip(PLAN.arquivosLogistica(lg, PL.d.existentes, PL.d.car.zona)), 'application/zip');
}
function plPacoteMapa() {
  const d = PL.d, lg = d.logistica, g = PL.g, z = d.car.zona;
  const cam = (id, nome, tipo, cor, feicoes) => feicoes?.length ? { id, nome, tipo, cor, feicoes: feicoes.map(f => ({ atrib: f.atrib || {}, partes: f.partes })) } : null;
  const upaF = d.upaFonte === 'importada' ? d.upaFeicoes : GEO.vetorizar(g, PL.m.upa, 1);
  const pacote = { tipo: 'pacote-mapa', versao: 1, nome: d.nome || 'Imóvel', zona: z, sul: true, origem: 'planejamento', camadas: [
    cam('imovel', 'Limite do imóvel', 'poligono', '#ffd400', d.car.camadas.imovel.feicoes), cam('upa', 'UPA', 'poligono', '#ff3b30', upaF),
    cam('app', 'APP', 'poligono', '#007aff', d.car.camadas.app?.feicoes), cam('faixas', 'Faixas (picadas)', 'linha', '#ffffff', lg?.faixas),
    cam('esplanadas', 'Esplanadas', 'poligono', '#af52de', lg?.esplanadas),
    cam('estradas', 'Estradas', 'linha', '#8e5a2b', lg ? [lg.principal, ...lg.secundarias, ...(d.existentes || [])] : d.existentes),
  ].filter(Boolean) };
  if (PL.r.tci) { // imagem Sentinel-2 da grade como fundo do mapa de campo
    const c = document.createElement('canvas'); c.width = g.nx; c.height = g.ny; const cx = c.getContext('2d'), im = cx.createImageData(g.nx, g.ny);
    for (let k = 0; k < g.nx * g.ny; k++) { im.data[k * 4] = plRealce(PL.r.tci[0][k]); im.data[k * 4 + 1] = plRealce(PL.r.tci[1][k]); im.data[k * 4 + 2] = plRealce(PL.r.tci[2][k]); im.data[k * 4 + 3] = 255; }
    cx.putImageData(im, 0, 0); pacote.imagem = { src: c.toDataURL('image/jpeg', 0.85), x0: g.x0, y0: g.y0, px: g.cel, w: g.nx, h: g.ny, fonte: 'Sentinel-2 ' + (d.cena?.data || '') };
  }
  return pacote;
}
async function plEnviarCampo() {
  if (!PL.d.logistica) return avisar('Projete a logística primeiro.', 'erro');
  const pacote = plPacoteMapa();
  S.mapa = pacote; await DB.salvarConfig('mapa', pacote); MAPA.vista = null;
  S.projeto.zonaUtm = pacote.zona; if (!S.projeto.imovel) S.projeto.imovel = pacote.nome;
  S.projeto.faixas = numerarFaixas(pacote, {}); await salvarProjeto();
  baixar(plNomeArq('Mapa') + '.json', JSON.stringify(pacote), 'application/json');
  avisar(`Mapa de campo pronto: ${S.projeto.faixas.length} faixas. O arquivo .json também foi salvo para levar aos celulares.`);
}

// ---------- 6) relatório ----------
function plRelatorio() {
  const d = PL.d, car = d.car, q = car.quadro, din = d.dinamica, rel = d.relevo, hid = d.hidro, ind = d.indices, mat = d.matricula, lg = d.logistica;
  const linha = (a, b) => `<tr><td>${esc(a)}</td><td>${b}</td></tr>`;
  const anos = din ? Object.keys(din.tabela).sort() : [];
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Planejamento ${esc(d.nome)}</title>
<style>body{font:14px/1.45 system-ui,sans-serif;max-width:900px;margin:24px auto;color:#1b1b1b}h1{color:#1f5130}h2{color:#1f5130;border-bottom:2px solid #1f5130;padding-bottom:3px;margin-top:28px}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #ccc;padding:4px 6px;text-align:left}th{background:#eef3ec}.alerta{background:#fff4d6;padding:6px 8px;border-radius:6px;margin:4px 0}.dica{color:#666;font-size:12px}</style></head><body>
<h1>Planejamento pré-inventário — ${esc(d.nome || 'Imóvel')}</h1>
<p class="dica">Gerado pelo Florest Inventário em ${new Date().toLocaleString('pt-BR')}. Documento de apoio à responsável técnica; os resultados automáticos precisam ser conferidos na imagem e em campo.</p>
<h2>1. Imóvel (CAR)</h2><table>${linha('Código / identificação', esc(car.atributos.codigo))}${linha('Área do imóvel (ha)', plHa(q.imovel))}${linha('APP (ha)', plHa(q.app))}${linha('Reserva legal (ha)', plHa(q.arl))}${linha('Vegetação nativa (ha)', plHa(q.vegetacao))}${linha('Área consolidada (ha)', plHa(q.consolidada))}${linha('Área considerada para manejo (ha)', plHa(d.upaHa))}${linha('Fuso UTM', car.zona + 'S (SIRGAS 2000)')}</table>
${d.sema ? `<h2>1b. Base da SEMA-MT (geoportal)</h2>${plSemaHtml(d)}` : ''}
<h2>2. Dinâmica de desmatamento (2000 até hoje)</h2>${din ? `<p>Floresta em 2000 dentro do imóvel: <b>${plHa(din.floresta2000Ha)} ha</b>.</p>
<table><tr><th>Ano</th><th>Desmate (ha)</th><th>Exploração seletiva (ha)</th><th>Fogo (ha)</th></tr>${anos.map(a => `<tr><td>${a}</td><td>${plHa(din.tabela[a].desmate)}</td><td>${plHa(din.tabela[a].seletiva)}</td><td>${plHa(din.tabela[a].fogo)}</td></tr>`).join('')}</table>
${plHistoricoManejo(din)}${din.alertasLegais.map(a => `<div class="alerta">${esc(a)}</div>`).join('')}<p class="dica">Fontes: ${din.fontes.map(esc).join('; ')}. Arquivos: DESMATE, EXP_SELETIVA e EXP_EVENTUAL.</p>` : '<p>Não gerada.</p>'}
<h2>3. Matrícula</h2>${mat ? `<table>${linha('Matrícula', esc(mat.numero))}${linha('CNM', esc(mat.cnm))}${linha('Área na matrícula', esc(mat.area) + (mat.area ? ' ha' : ''))}${linha('Município', esc(mat.municipio))}${linha('Atos encontrados', esc(mat.atos.join(', ')))}</table>
<div class="alerta">${esc(mat.resumo)}</div>${mat.achados.filter(a => a.atos.length).map(a => `<h3>${esc(a.nome)}</h3>${a.atos.map(x => `<p><b>${esc(x.rotulo)}</b>${x.areas.length ? ` (${esc(x.areas.join(', '))} ha)` : ''}: …${esc(x.trecho)}…</p>`).join('')}`).join('')}` : '<p>Não lida.</p>'}
<h2>4. Relevo, hidrografia e índices</h2>${rel ? `<table><tr><th>Classe de declividade (Embrapa)</th><th>Área (ha)</th></tr>${rel.classes.map(c => `<tr><td>${esc(c.nome)} (${c.de}–${c.ate < 1e8 ? c.ate : '∞'}%)</td><td>${plHa(c.ha)}</td></tr>`).join('')}</table>
<p>Altitude de ${br(rel.altitude[0], 0)} a ${br(rel.altitude[1], 0)} m. APP por declividade &gt; 45°: ${plHa(rel.appDeclividadeHa)} ha. Uso restrito 25–45°: ${plHa(rel.usoRestritoHa)} ha.</p>` : '<p>Não calculado.</p>'}
${hid ? `<p>Canais de drenagem pelo relevo: ${br(hid.kmCanal, 1)} km, dos quais <b>${br(hid.kmForaDoCar, 1)} km não aparecem na hidrografia do CAR</b> (${hid.trechos} trechos; APP provável de ${plHa(hid.appProvavelHa)} ha). Conferir em campo antes do inventário.</p>` : ''}
${ind ? `<p>Sentinel-2 de ${esc(d.cena?.data || '')} (${esc(d.cena?.tiles || '')}): NDVI médio ${br(ind.ndviMedio, 2)}; floresta densa ${plHa(ind.florestaDensaHa)} ha; área aberta ${plHa(ind.abertoHa)} ha (${plHa(ind.abertoEmArlHa)} ha na reserva legal, ${plHa(ind.abertoEmAppHa)} ha em APP); água ${plHa(ind.aguaHa)} ha (${plHa(ind.aguaForaCarHa)} ha fora da hidrografia do CAR); nuvem ${plHa(ind.nuvemHa)} ha.</p>` : ''}
<p class="dica">Relevo: SRTM 30 m (Terrarium/Mapzen na AWS), que mede o topo da copa na floresta. Índices: NDVI = (B8−B4)/(B8+B4); NDWI = (B3−B8)/(B3+B8); NBR = (B8−B12)/(B8+B12).</p>
<h2>5. Logística</h2>${lg ? `<p>Área da UPA: ${plHa(lg.areaUpaHa)} ha. Acesso: ${esc(lg.acessoTipo)}.</p><table><tr><th>Infraestrutura</th><th>Qtd.</th><th>Largura (m)</th><th>Comprimento (m)</th><th>Área (ha)</th></tr>
${lg.quadro.map(x => `<tr><td>${esc(x.tipo)}</td><td>${x.qtd}</td><td>${br(x.largura, 1)}</td><td>${br(x.comprimento, 0)}</td><td>${plHa(x.areaHa)}</td></tr>`).join('')}<tr><th>Total</th><td></td><td></td><td></td><th>${plHa(lg.infraHa)} (${br(lg.infraPct, 2)}% da UPA)</th></tr></table>
<p>Faixas do inventário: ${lg.faixas.length}, de ${br(d.params.larguraFaixaM, 0)} m. Distância de arraste até a esplanada: média ${br(lg.arrasteMedioM, 0)} m, máxima ${br(lg.arrasteMaxM, 0)} m.</p>
${lg.travessias.length ? `<table><tr><th>Travessia</th><th>Estrada</th><th>E</th><th>N</th><th>Extensão (m)</th></tr>${lg.travessias.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.tipo)}</td><td>${br(t.x, 0)}</td><td>${br(t.y, 0)}</td><td>${br(t.comprimento, 0)}</td></tr>`).join('')}</table>` : ''}
${lg.alertas.map(a => `<div class="alerta">${esc(a)}</div>`).join('')}` : '<p>Não projetada.</p>'}
<h2>Parâmetros usados</h2><table>${Object.entries(d.params).map(([k, v]) => linha(k, esc(v) + (PLAN.NORMAS[k] ? ` <span class="dica">(${esc(PLAN.NORMAS[k])})</span>` : ' <span class="dica">(técnico)</span>'))).join('')}</table>
</body></html>`;
  baixar(plNomeArq('Relatorio_Planejamento') + '.html', html, 'text/html;charset=utf-8');
}

// ---------- mapa ----------
const plRealce = v => isNaN(v) ? 0 : Math.min(255, Math.round(Math.pow(v / 255, 0.6) * 255 * 1.25)); // a floresta fica escura no TCI
const PL_ZOOM_MIN = 0.2, PL_ZOOM_MAX = 500; // metros por pixel
function plVistaInicial(c) {
  const [x0, y0, x1, y1] = GEO.limites(PL.d.car.camadas.imovel.feicoes);
  return { E: (x0 + x1) / 2, N: (y0 + y1) / 2, mpp: Math.max((x1 - x0) / c.clientWidth, (y1 - y0) / c.clientHeight) * 1.08 };
}
function plRasterCanvas(chave, cor) { // cor(k) -> [r,g,b,a] | null
  if (PL.cache[chave]) return PL.cache[chave];
  const g = PL.g, c = document.createElement('canvas'); c.width = g.nx; c.height = g.ny;
  const cx = c.getContext('2d'), im = cx.createImageData(g.nx, g.ny);
  for (let k = 0; k < g.nx * g.ny; k++) { const v = cor(k); if (!v) continue; im.data[k * 4] = v[0]; im.data[k * 4 + 1] = v[1]; im.data[k * 4 + 2] = v[2]; im.data[k * 4 + 3] = v[3] ?? 255; }
  cx.putImageData(im, 0, 0); return (PL.cache[chave] = c);
}
function plCamadasRaster() {
  const r = PL.r, m = PL.m, L = [];
  if (r.tci) L.push(['tci', 'Imagem Sentinel-2', k => isNaN(r.tci[0][k]) ? null : [plRealce(r.tci[0][k]), plRealce(r.tci[1][k]), plRealce(r.tci[2][k]), 255]]);
  if (r.ndvi) L.push(['ndvi', 'NDVI (vegetação)', k => { const v = r.ndvi[k]; if (isNaN(v) || !m.imovel[k]) return null; const t = Math.max(0, Math.min(1, (v - 0.2) / 0.7)); return [Math.round(220 * (1 - t)), Math.round(80 + 140 * t), 40, 200]; }]);
  if (r.ndwi) L.push(['agua', 'Água (NDWI > 0)', k => r.ndwi[k] > 0 && m.imovel[k] ? [0, 200, 255, 230] : null]);
  if (r.decl) L.push(['decl', 'Declividade', k => { if (!m.imovel[k]) return null; const s = r.decl[k]; return s < 3 ? [26, 152, 80, 150] : s < 8 ? [145, 207, 96, 150] : s < 20 ? [254, 224, 139, 160] : s < 45 ? [252, 141, 89, 180] : [215, 48, 39, 200]; }]);
  if (r.canais) L.push(['canais', 'Canais do relevo fora do CAR', k => r.canais[k] ? [255, 40, 40, 255] : r.canalTodo?.[k] ? [120, 200, 255, 160] : null]);
  if (r.dinClasse) L.push(['dinamica', 'Dinâmica (desmate, seletiva, fogo)', k => ({ 1: [255, 59, 48, 220], 2: [255, 149, 0, 220], 3: [175, 82, 222, 220] })[r.dinClasse[k]] || null]);
  return L;
}
function plDesenhar() {
  const c = $('#pl-canvas'); if (!c || !PL.d?.car) return;
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
  if (!W || !H) return; // ainda sem tamanho na tela
  if (!PL.vista || !isFinite(PL.vista.mpp) || !isFinite(PL.vista.E) || !isFinite(PL.vista.N) || PL.vista.mpp <= 0) PL.vista = plVistaInicial(c);
  const g2 = c.getContext('2d'), v = PL.vista, tx = E => (E - v.E) / v.mpp + W / 2, ty = N => (v.N - N) / v.mpp + H / 2;
  g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.fillStyle = '#1d2a1c'; g2.fillRect(0, 0, W, H);
  if (PL.semaImg && !PL.ocultas.semaImg) { const [a0, b0, a1, b1] = PL.semaImg.ext; g2.imageSmoothingEnabled = true; g2.drawImage(PL.semaImg.bmp, tx(a0), ty(b1), (a1 - a0) / v.mpp, (b1 - b0) / v.mpp); }
  if (PL.g) { g2.imageSmoothingEnabled = false; for (const [id, , cor] of plCamadasRaster()) if (!PL.ocultas[id]) g2.drawImage(plRasterCanvas(id, cor), tx(PL.g.x0), ty(PL.g.y0), PL.g.nx * PL.g.cel / v.mpp, PL.g.ny * PL.g.cel / v.mpp); }
  const linha = (pts, fechar) => { g2.beginPath(); pts.forEach(([x, y], i) => i ? g2.lineTo(tx(x), ty(y)) : g2.moveTo(tx(x), ty(y))); if (fechar) g2.closePath(); };
  const vet = (id, feicoes, tipo, larg = 2, preencher) => { if (PL.ocultas[id] || !feicoes?.length) return; g2.strokeStyle = PL_CORES[id]; g2.lineWidth = larg; g2.fillStyle = preencher || PL_CORES[id];
    for (const f of feicoes) { g2.beginPath(); for (const p of f.partes) { p.forEach(([x, y], i) => i ? g2.lineTo(tx(x), ty(y)) : g2.moveTo(tx(x), ty(y))); if (tipo === 'poligono') g2.closePath(); } if (preencher) g2.fill('evenodd'); g2.stroke(); } };
  const d = PL.d, cm = d.car.camadas, lg = d.logistica;
  vet('app', cm.app?.feicoes, 'poligono', 1, 'rgba(47,140,255,.35)'); vet('arl', cm.arl?.feicoes, 'poligono', 1.2); vet('consolidada', cm.consolidada?.feicoes, 'poligono', 1.2, 'rgba(255,255,255,.25)');
  if (d.sema) for (const c of SEMA.CAMADAS) { const sd = d.sema.dados[c.id]; if (!sd?.feicoes.length || plSemaOculta(c.id)) continue;
    g2.strokeStyle = c.cor; g2.fillStyle = c.cor; g2.lineWidth = sd.tipo === 'linha' ? 1.5 : 2; g2.setLineDash(c.grupo === 'car' ? [6, 4] : []);
    for (const f of sd.feicoes) { if (sd.tipo === 'ponto') { for (const p of f.partes) for (const [x, y] of p) { g2.beginPath(); g2.arc(tx(x), ty(y), 4, 0, 7); g2.fill(); } continue; }
      g2.beginPath(); for (const p of f.partes) { p.forEach(([x, y], i) => i ? g2.lineTo(tx(x), ty(y)) : g2.moveTo(tx(x), ty(y))); if (sd.tipo === 'poligono') g2.closePath(); }
      if (sd.tipo === 'poligono' && ['fiscalizacao', 'dinamica', 'restricao'].includes(c.grupo)) { g2.globalAlpha = 0.25; g2.fill('evenodd'); g2.globalAlpha = 1; } g2.stroke(); }
    g2.setLineDash([]); }
  vet('imovel', cm.imovel.feicoes, 'poligono', 3);
  if (d.upaFonte === 'importada') vet('upa', d.upaFeicoes, 'poligono', 2.5);
  vet('existentes', d.existentes, 'linha', 3);
  if (lg) { vet('faixas', lg.faixas, 'linha', 1); vet('secundarias', lg.secundarias, 'linha', 2.5); vet('principal', [lg.principal], 'linha', 4); vet('esplanadas', lg.esplanadas, 'poligono', 1, PL_CORES.esplanadas);
    if (!PL.ocultas.travessias) for (const t of lg.travessias) { g2.fillStyle = PL_CORES.travessias; g2.strokeStyle = '#000'; g2.lineWidth = 1.5; g2.beginPath(); g2.arc(tx(t.x), ty(t.y), 6, 0, 7); g2.fill(); g2.stroke(); } }
  if (d.acesso) { const [x, y] = d.acesso; g2.fillStyle = '#fff'; g2.strokeStyle = '#000'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(tx(x), ty(y) - 14); g2.lineTo(tx(x) - 7, ty(y)); g2.lineTo(tx(x) + 7, ty(y)); g2.closePath(); g2.fill(); g2.stroke(); }
  void linha;
  const alvo = 120 * v.mpp, passo = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find(s => s >= alvo / 2) || 10000;
  g2.fillStyle = 'rgba(0,0,0,.55)'; g2.fillRect(8, H - 28, passo / v.mpp + 16, 22); g2.strokeStyle = '#fff'; g2.lineWidth = 2; g2.beginPath(); g2.moveTo(16, H - 12); g2.lineTo(16 + passo / v.mpp, H - 12); g2.stroke();
  g2.fillStyle = '#fff'; g2.font = '11px system-ui'; g2.fillText(passo >= 1000 ? passo / 1000 + ' km' : passo + ' m', 18, H - 16);
}
function plLigarMapa() {
  const c = $('#pl-canvas'); if (!c) return; let arr = null, moveu = false;
  const paraUtm = e => { const r = c.getBoundingClientRect(), v = PL.vista; return [v.E + (e.clientX - r.left - r.width / 2) * v.mpp, v.N - (e.clientY - r.top - r.height / 2) * v.mpp]; };
  c.onpointerdown = e => { arr = [e.clientX, e.clientY]; moveu = false; c.setPointerCapture(e.pointerId); };
  c.onpointermove = e => { const v = PL.vista; if (v && arr) { const dx = e.clientX - arr[0], dy = e.clientY - arr[1]; if (Math.abs(dx) + Math.abs(dy) > 2) moveu = true; v.E -= dx * v.mpp; v.N += dy * v.mpp; arr = [e.clientX, e.clientY]; plDesenhar(); }
    const [x, y] = paraUtm(e), [lo, la] = GEO.utmParaGeo(x, y, PL.d.car.zona), info = $('#pl-coord'); if (info) info.textContent = `${x.toFixed(0)} E  ${y.toFixed(0)} N  (${CALC.gms ? CALC.gms(la, 'lat') + ' ' + CALC.gms(lo, 'lon') : la.toFixed(5) + ', ' + lo.toFixed(5)})`; };
  c.onpointerup = async e => { arr = null; if (!moveu && PL.modo === 'acesso') { PL.d.acesso = paraUtm(e); PL.modo = null; await plSalvar(); avisar('Ponto de acesso marcado. Clique em "Projetar" de novo.'); telaPlanejamento(); } };
  // trackpad do Mac manda muitos eventos pequenos: zoom proporcional ao deslocamento e com limites
  c.onwheel = e => { e.preventDefault(); const v = PL.vista; if (!v) return; const [x, y] = paraUtm(e), d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    const mpp = Math.min(PL_ZOOM_MAX, Math.max(PL_ZOOM_MIN, v.mpp * Math.exp(Math.max(-1, Math.min(1, d * 0.002))))), f = mpp / v.mpp;
    v.E = x + (v.E - x) * f; v.N = y + (v.N - y) * f; v.mpp = mpp; plDesenhar(); };
  c.ondblclick = () => { PL.vista = null; plDesenhar(); };
  new ResizeObserver(plDesenhar).observe(c);
}

// ---------- tela ----------
async function telaPlanejamento() {
  const el = $('#aba-planejamento');
  if (!window.florestDesktop) { el.innerHTML = '<p>O Planejamento funciona só no programa de computador (Windows e Mac).</p>'; return; }
  if (PL.d === null) PL.d = (await DB.obterConfig('planejamento')) || undefined;
  document.body.classList.add('largo');
  const d = PL.d;
  if (!d?.car) {
    el.innerHTML = `<div class="pl-intro"><h2>Planejamento do inventário</h2>
      <p>Comece pelo <b>CAR do imóvel</b>: o arquivo .zip baixado do SIMCAR/SICAR (com AIR, APP, ARL, hidrografia…), ou os arquivos .shp, .dbf e .prj selecionados juntos.</p>
      <input type="file" id="pl-car" multiple accept=".zip,.shp,.dbf,.prj,.cpg,.shx">
      <p class="dica">Depois vêm: dinâmica de desmatamento 2000 até hoje, leitura da matrícula, relevo e hidrografia com índices de água e vegetação, e a logística (estradas, esplanadas e faixas). Os dados públicos são baixados da internet; os do imóvel ficam só neste computador.</p></div>
      <div id="pl-prog" class="aviso" hidden></div>`;
    $('#pl-car').onchange = e => plImportarCar(e.target);
    return;
  }
  plGarantirGrade();
  const q = d.car.quadro, din = d.dinamica, rel = d.relevo, hid = d.hidro, ind = d.indices, mat = d.matricula, lg = d.logistica, p = d.params;
  const passo = (n, titulo, feito, corpo, aberto) => `<details class="pl-passo" ${aberto ? 'open' : ''}><summary><span class="pl-num ${feito ? 'ok' : ''}">${feito ? '✓' : n}</span> ${titulo}</summary><div>${corpo}</div></details>`;
  const par = (k, rot, passo2 = 1) => `<label>${rot}<input type="number" step="${passo2}" data-par="${k}" value="${p[k]}"></label>`;
  const anos = din ? Object.keys(din.tabela).sort() : [];
  const temDados = !!PL.r.perda || !!PL.r.decl;
  el.innerHTML = `
  <div class="pl-grade">
   <div class="pl-painel">
    <label>Nome do imóvel<input id="pl-nome" value="${esc(d.nome)}" placeholder="Fazenda…"></label>
    <div id="pl-prog" class="aviso" hidden></div>
    ${!temDados && (din || rel) ? '<p class="dica">Os mapas de satélite e relevo não ficam salvos: clique de novo em "Gerar" para vê-los no mapa. Os resultados e arquivos abaixo continuam valendo.</p>' : ''}
    ${passo(1, 'CAR do imóvel', true, `
      <table class="lista"><tr><td>Imóvel</td><td>${plHa(q.imovel)} ha</td></tr><tr><td>APP</td><td>${plHa(q.app)} ha</td></tr><tr><td>Reserva legal</td><td>${plHa(q.arl)} ha</td></tr>
      <tr><td>Vegetação nativa</td><td>${plHa(q.vegetacao)} ha</td></tr><tr><td>Área consolidada</td><td>${plHa(q.consolidada)} ha</td></tr><tr><td>Fuso</td><td>${d.car.zona}S</td></tr></table>
      <label>Área de manejo (AMF/UPA)<select id="pl-upa">
        ${[['vegetacao', 'Vegetação nativa do CAR'], ['arl', 'Reserva legal do CAR'], ['imovel', 'Imóvel menos área consolidada'], ['importada', 'AMF/UPA importada' + (d.upaNome ? ': ' + d.upaNome : '')]].map(([v, t]) => `<option value="${v}" ${d.upaFonte === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <p class="dica">${plHa(d.upaHa)} ha considerados. Importar AMF/UPA (shapefile ou KML): <input type="file" id="pl-upa-arq" multiple accept=".zip,.shp,.dbf,.prj,.kml,.kmz"></p>
      <p class="dica">Trocar de imóvel: <input type="file" id="pl-car" multiple accept=".zip,.shp,.dbf,.prj,.cpg,.shx"></p>
      <div class="pl-sub"><b>Base da SEMA-MT</b> (geoportal): CAR dos vizinhos, AUTEX/AEF/AD, embargos e autos, desmatamento 2012–2018, hidrografia, UC e terras indígenas da região do imóvel. Fica salva neste computador.
        <button class="grande" id="pl-sema">${d.sema ? '↻ Atualizar dados da SEMA-MT' : '⬇ Baixar dados da SEMA-MT'}</button>
        ${plSemaHtml(d)}
        <label>Imagem do ano (mosaicos da SEMA)<select id="pl-sema-img"><option value="">nenhuma</option>${SEMA.IMAGENS.map((im, i) => `<option value="${i}" ${PL.semaImg?.idx === i ? 'selected' : ''}>${esc(im.nome)}</option>`).join('')}</select></label></div>`, !!d.car && !d.sema)}
    ${passo(2, 'Dinâmica de desmatamento 2000 até hoje', !!din, `
      <p class="dica">Cruza a perda anual de floresta (Hansen/GFC, Landsat 30 m) com o PRODES e o DETER do INPE (corte raso, corte seletivo e cicatriz de queimada) e com a imagem atual. A causa sugerida precisa ser conferida pela RT na imagem.</p>
      <button class="grande" id="pl-din">${din ? '↻ Gerar de novo' : '▶ Gerar dinâmica'}</button>
      ${din ? `<table class="lista"><tr><th>Ano</th><th>Desmate</th><th>Seletiva</th><th>Fogo</th></tr>${anos.map(a => `<tr><td>${a}</td><td>${plHa(din.tabela[a].desmate)}</td><td>${plHa(din.tabela[a].seletiva)}</td><td>${plHa(din.tabela[a].fogo)}</td></tr>`).join('')}</table>
        <p class="dica">Floresta em 2000: ${plHa(din.floresta2000Ha)} ha. Polígonos: ${din.feicoes.desmate.length} desmate, ${din.feicoes.seletiva.length} seletiva, ${din.feicoes.fogo.length} fogo.</p>
        ${plHistoricoManejo(din)}
        ${din.alertasLegais.map(a => `<div class="alerta">${esc(a)}</div>`).join('')}
        <p class="dica">Fontes: ${din.fontes.map(esc).join('; ')}</p>
        <button class="grande" id="pl-din-exp">⬇ DINAMICA.zip (DESMATE, EXP_SELETIVA, EXP_EVENTUAL e RESTRICAO_HISTORICO)</button>` : ''}
      <div class="pl-sub"><b>Somar camadas da RT</b> (ex.: seletiva ou fogo interpretados no QGIS, MapBiomas Fogo, dinâmica antiga)
        <div class="linha2"><select id="pl-imp-classe"><option value="desmate">Desmate</option><option value="seletiva">Exploração seletiva</option><option value="fogo">Fogo (eventual)</option></select>
        <input id="pl-imp-ano" type="number" placeholder="ano (se não houver campo ANO)"></div>
        <input type="file" id="pl-imp" multiple accept=".zip,.shp,.dbf,.prj,.kml,.kmz">
        ${d.importados.length ? `<p class="dica">${d.importados.length} polígonos importados. <button class="link" id="pl-imp-limpar">remover</button></p>` : ''}</div>`, !din)}
    ${passo(3, 'Matrícula (manejo averbado)', !!mat, `
      <p class="dica">PDF da certidão de inteiro teor (digital ou escaneada) ou foto das páginas. A leitura escaneada (OCR) leva cerca de 10 s por página.</p>
      <input type="file" id="pl-mat" accept=".pdf,.png,.jpg,.jpeg">
      ${mat ? `<div class="${mat.achados[0].atos.length ? 'alerta' : 'aviso'}">${esc(mat.resumo)}</div>
        <table class="lista"><tr><td>Matrícula</td><td>${esc(mat.numero)}</td></tr><tr><td>CNM</td><td>${esc(mat.cnm)}</td></tr><tr><td>Área</td><td>${esc(mat.area)}${mat.area ? ' ha' : ''}</td></tr><tr><td>Atos</td><td>${esc(mat.atos.join(', '))}</td></tr></table>
        ${mat.achados.filter(a => a.atos.length).map(a => `<p><b>${esc(a.nome)}</b>: ${a.atos.map(x => `<span title="${esc(x.trecho)}">${esc(x.rotulo)}${x.areas.length ? ` (${esc(x.areas.join(', '))} ha)` : ''}</span>`).join(', ')}</p>`).join('')}
        <details><summary class="dica">Texto lido (pode corrigir e analisar de novo)</summary><textarea id="pl-mat-txt" rows="10">${esc(d.matriculaTexto || '')}</textarea><button id="pl-mat-reanalisar">Analisar texto</button></details>` : ''}`, false)}
    ${passo(4, 'Declividade, hidrografia e índices de água e vegetação', !!rel, `
      <p class="dica">Relevo SRTM: declividade (classes Embrapa), APP por declividade (&gt; 45°) e uso restrito (25–45°), canais de drenagem cruzados com a hidrografia do CAR. Sentinel-2 da última seca: NDVI, NDWI e NBR cruzados com APP, reserva legal e hidrografia do CAR.</p>
      <button class="grande" id="pl-rel">${rel ? '↻ Calcular de novo' : '▶ Calcular'}</button>
      ${rel ? `<table class="lista"><tr><th>Declividade</th><th>ha</th></tr>${rel.classes.map(c => `<tr><td>${esc(c.nome)} (${c.de}–${c.ate < 1e8 ? c.ate : '∞'}%)</td><td>${plHa(c.ha)}</td></tr>`).join('')}</table>
        <p class="dica">Altitude ${br(rel.altitude[0], 0)}–${br(rel.altitude[1], 0)} m · APP declividade ${plHa(rel.appDeclividadeHa)} ha · uso restrito ${plHa(rel.usoRestritoHa)} ha</p>` : ''}
      ${hid ? `<div class="${hid.kmForaDoCar > 0.5 ? 'alerta' : 'aviso'}">Drenagem pelo relevo: ${br(hid.kmCanal, 1)} km; ${br(hid.kmForaDoCar, 1)} km fora da hidrografia do CAR (${hid.trechos} trechos, APP provável de ${plHa(hid.appProvavelHa)} ha). Confira em campo.</div>
        <label class="confirma"><input type="checkbox" id="pl-usar-canais" ${d.usarCanais ? 'checked' : ''}> Tratar esses canais como APP na logística</label>` : ''}
      ${ind ? `<p class="dica">Sentinel-2 ${esc(d.cena?.data || '')} (${esc(d.cena?.tiles || '')}) · NDVI médio ${br(ind.ndviMedio, 2)} · floresta densa ${plHa(ind.florestaDensaHa)} ha · aberto ${plHa(ind.abertoHa)} ha (ARL ${plHa(ind.abertoEmArlHa)}, APP ${plHa(ind.abertoEmAppHa)}) · água ${plHa(ind.aguaHa)} ha (fora do CAR ${plHa(ind.aguaForaCarHa)}) · nuvem ${plHa(ind.nuvemHa)} ha</p>` : ''}
      ${rel ? '<button class="grande" id="pl-rel-exp">⬇ Declividade e canais (.zip)</button>' : ''}
      <details><summary class="dica">Parâmetros</summary><div class="linha2">${par('areaDrenagemHa', 'Área mínima do canal (ha)')}${par('toleranciaCanalCarM', 'Tolerância ao CAR (m)')}${par('ndviFloresta', 'NDVI de floresta', 0.01)}${par('hansenCoberturaMin', 'Copa mínima Hansen (%)')}</div></details>`, !!din && !rel)}
    ${passo(5, 'Logística: estradas, esplanadas e faixas', !!lg, `
      <p class="dica">Estradas existentes (shapefile/KML) ou do OpenStreetMap. A principal liga o acesso e atravessa a UPA; as secundárias saem dela a cada espaçamento; as esplanadas ficam nas secundárias, fora de APP. As travessias de APP ficam listadas.</p>
      <div class="linha2"><label class="botao-foto">Estradas existentes<input type="file" id="pl-ex" multiple accept=".zip,.shp,.dbf,.prj,.kml,.kmz" hidden></label><button id="pl-osm">Buscar no OpenStreetMap</button></div>
      <p class="dica">${(d.existentes || []).length} estradas existentes. ${d.existentes?.length ? '<button class="link" id="pl-ex-limpar">remover</button>' : ''} · Acesso: ${d.acesso ? `marcado <button class="link" id="pl-acesso-limpar">tirar</button>` : 'automático'} <button class="link" id="pl-acesso">marcar no mapa</button></p>
      <div class="linha3">${par('azimuteFaixas', 'Azimute das faixas (°)')}${par('larguraFaixaM', 'Largura da faixa (m)')}${par('espacoSecundariasM', 'Entre secundárias (m)')}${par('espacoEsplanadasM', 'Entre esplanadas (m)')}${par('larguraPrincipalM', 'Largura principal (m)', 0.5)}${par('larguraSecundariaM', 'Largura secundária (m)', 0.5)}${par('esplanadaLarguraM', 'Esplanada largura (m)')}${par('esplanadaComprimentoM', 'Esplanada compr. (m)')}${par('declMaxEstradaPct', 'Declividade máx. estrada (%)')}</div>
      <button class="grande" id="pl-log">${lg ? '↻ Projetar de novo' : '▶ Projetar'}</button>
      ${lg ? `<table class="lista"><tr><th></th><th>Qtd.</th><th>m</th><th>ha</th></tr>${lg.quadro.map(x => `<tr><td>${esc(x.tipo)}</td><td>${x.qtd}</td><td>${br(x.comprimento, 0)}</td><td>${plHa(x.areaHa)}</td></tr>`).join('')}
        <tr><th>Total</th><td></td><td></td><th>${plHa(lg.infraHa)} (${br(lg.infraPct, 2)}%)</th></tr></table>
        <p class="dica">UPA ${plHa(lg.areaUpaHa)} ha · ${lg.faixas.length} faixas · arraste médio ${br(lg.arrasteMedioM, 0)} m, máximo ${br(lg.arrasteMaxM, 0)} m · ${lg.travessias.length} travessias de APP</p>
        ${lg.alertas.map(a => `<div class="alerta">${esc(a)}</div>`).join('')}
        <button class="grande" id="pl-log-exp">⬇ Infraestrutura (.zip: principal, secundárias, esplanadas, faixas)</button>
        <button class="principal" id="pl-campo">Enviar mapa e faixas para o app de campo</button>` : ''}`, !!rel && !lg)}
    ${passo(6, 'Relatório do planejamento', false, `<p class="dica">Resumo de todas as fases, com fontes, parâmetros e as normas de cada limite.</p><button class="grande" id="pl-rel-html">⬇ Relatório (.html, abre no navegador e imprime em PDF)</button>`, false)}
   </div>
   <div class="pl-mapa">
    <div class="pl-camadas">${[...plCamadasRaster().map(([id, nome]) => [id, nome]), ['imovel', 'Imóvel'], ['app', 'APP'], ['arl', 'Reserva legal'], ['consolidada', 'Consolidada'], ['upa', 'AMF/UPA'], ['existentes', 'Estradas existentes'],
      ...(PL.semaImg ? [['semaImg', 'Imagem ' + PL.semaImg.nome]] : []),
      ...(d.sema ? SEMA.CAMADAS.filter(c => d.sema.dados[c.id]?.feicoes.length).map(c => ['s_' + c.id, 'SEMA: ' + c.nome]) : []),
      ...(lg ? [['principal', 'Principal'], ['secundarias', 'Secundárias'], ['esplanadas', 'Esplanadas'], ['faixas', 'Faixas'], ['travessias', 'Travessias']] : [])].map(([id, nome]) => `<label><input type="checkbox" data-camada="${id}" ${(id.startsWith('s_') ? plSemaOculta(id.slice(2)) : PL.ocultas[id]) ? '' : 'checked'}> ${esc(nome)}</label>`).join('')}</div>
    <div class="pl-tela"><canvas id="pl-canvas" class="${PL.modo === 'acesso' ? 'mirando' : ''}"></canvas><button id="pl-centro" class="pl-centro" title="Centralizar no imóvel (ou duplo clique no mapa)">⌖ Centralizar</button></div>
    <div class="dica" id="pl-coord">${PL.modo === 'acesso' ? 'Clique no mapa onde a estrada de acesso chega ao imóvel.' : 'Arraste para mover, rolagem para aproximar, duplo clique para centralizar.'}</div>
   </div>
  </div>`;
  const on = (id, ev, fn) => { const x = $('#' + id); if (x) x[ev] = fn; };
  on('pl-nome', 'onchange', async e => { d.nome = e.target.value.trim(); await plSalvar(); });
  on('pl-car', 'onchange', e => plImportarCar(e.target));
  on('pl-upa', 'onchange', async e => { if (e.target.value === 'importada' && !d.upaFeicoes) return $('#pl-upa-arq').click(); d.upaFonte = e.target.value; plAtualizarUpa(); await plSalvar(); telaPlanejamento(); });
  on('pl-upa-arq', 'onchange', e => plImportarUpa(e.target));
  on('pl-sema', 'onclick', plBuscarSema);
  on('pl-sema-img', 'onchange', e => plImagemSema(e.target.value === '' ? -1 : +e.target.value));
  on('pl-din', 'onclick', plGerarDinamica); on('pl-din-exp', 'onclick', plExportarDinamica);
  on('pl-imp', 'onchange', e => plImportarDinamica(e.target));
  on('pl-imp-limpar', 'onclick', async () => { d.importados = []; await plSalvar(); telaPlanejamento(); });
  on('pl-mat', 'onchange', e => plLerMatricula(e.target));
  on('pl-mat-reanalisar', 'onclick', async () => { d.matriculaTexto = $('#pl-mat-txt').value; d.matricula = PLAN.lerMatricula(d.matriculaTexto); await plSalvar(); telaPlanejamento(); });
  on('pl-rel', 'onclick', plGerarRelevo); on('pl-rel-exp', 'onclick', plExportarRelevo);
  on('pl-usar-canais', 'onchange', async e => { d.usarCanais = e.target.checked; await plSalvar(); });
  on('pl-ex', 'onchange', e => plImportarExistentes(e.target)); on('pl-osm', 'onclick', plBuscarOsm);
  on('pl-ex-limpar', 'onclick', async () => { d.existentes = []; await plSalvar(); telaPlanejamento(); });
  on('pl-acesso', 'onclick', () => { PL.modo = 'acesso'; telaPlanejamento(); });
  on('pl-acesso-limpar', 'onclick', async () => { d.acesso = null; await plSalvar(); telaPlanejamento(); });
  on('pl-log', 'onclick', plProjetarLogistica); on('pl-log-exp', 'onclick', plExportarLogistica); on('pl-campo', 'onclick', plEnviarCampo);
  on('pl-rel-html', 'onclick', plRelatorio);
  on('pl-centro', 'onclick', () => { PL.vista = null; plDesenhar(); });
  document.querySelectorAll('#aba-planejamento [data-par]').forEach(i => i.onchange = async () => { const v = num(i.value); if (v != null) { d.params[i.dataset.par] = v; await plSalvar(); } });
  document.querySelectorAll('#aba-planejamento [data-camada]').forEach(i => i.onchange = () => { PL.ocultas[i.dataset.camada] = !i.checked; plDesenhar(); });
  plLigarMapa(); plDesenhar();
}
