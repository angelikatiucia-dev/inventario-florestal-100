// Base de dados do Geoportal da SEMA-MT (geoportal.sema.mt.gov.br) para o Planejamento.
// O programa baixa só a área do imóvel (com uma margem) pelo WFS do GeoServer da SEMA e guarda no banco local,
// para funcionar depois sem internet. As imagens anuais (Landsat, Sentinel) vêm pelo WMS, já no fuso UTM do imóvel.
// A chave de acesso (authkey) é a pública que o próprio geoportal usa; ela é lida do catálogo na hora, não fica no código.

const SEMA = (() => {
  const CATALOGO = 'https://basegeo-api.sema.mt.gov.br/api/camadas/sema';
  const OWS = 'https://geo.sema.mt.gov.br/geoserver/ows';

  // grupo: car | autorizacao | fiscalizacao | dinamica | agua | restricao
  const CAMADAS = [
    { id: 'car_atp', nome: 'CAR validado (imóveis)', camada: 'Geoportal:CAR_ATP', grupo: 'car', cor: '#ffe680' },
    { id: 'car_analise', nome: 'CAR em análise', camada: 'Geoportal:MVW_REQUERIMENTO_ATP', grupo: 'car', cor: '#ffb380' },
    { id: 'car_app', nome: 'APP (CAR validado)', camada: 'Geoportal:CAR_APP', grupo: 'car', cor: '#5aa9ff' },
    { id: 'car_arl', nome: 'Reserva legal (CAR validado)', camada: 'Geoportal:CAR_ARL', grupo: 'car', cor: '#7bd88f' },
    { id: 'car_nascente', nome: 'Nascentes (CAR validado)', camada: 'Geoportal:CAR_NASCENTE', grupo: 'agua', cor: '#00e5ff' },
    { id: 'autex', nome: 'AUTEX (PMFS)', camada: 'Geoportal:AUTEX_PMFS_SEMA', grupo: 'autorizacao', cor: '#34c759' },
    { id: 'aef', nome: 'AEF (exploração florestal)', camada: 'Geoportal:AUTORIZACAO_EXPLORACAO_SEMA', grupo: 'autorizacao', cor: '#30d158' },
    { id: 'ad', nome: 'AD (desmatamento autorizado)', camada: 'Geoportal:AUTORIZACAO_DESMATE_SEMA', grupo: 'autorizacao', cor: '#a2845e' },
    { id: 'embargo_sema', nome: 'Áreas embargadas SEMA', camada: 'Geoportal:AREAS_EMBARGADAS_SEMA', grupo: 'fiscalizacao', cor: '#ff2d55' },
    { id: 'embargo_siga', nome: 'Áreas embargadas SIGA', camada: 'Geoportal:AREA_EMBARGADA_SIGA_POLIGONO', grupo: 'fiscalizacao', cor: '#ff375f' },
    { id: 'autos_siga', nome: 'Autos de infração SIGA', camada: 'Geoportal:AUTOS_DE_INFRACAO_SIGA_POLIGONO', grupo: 'fiscalizacao', cor: '#ff9f0a' },
    { id: 'desembargo_sema', nome: 'Áreas desembargadas SEMA', camada: 'Geoportal:AREAS_DESEMBARGADAS_SEMA', grupo: 'fiscalizacao', cor: '#bf5af2' },
    ...[2012, 2013, 2014, 2015, 2016, 2017, 2018].map(a => ({ id: 'desmat_' + a, nome: 'Desmatamento SEMA ' + a, camada: 'Geoportal:DESMATAMENTO_SEMA_' + a, grupo: 'dinamica', cor: '#ff453a', ano: a })),
    { id: 'cursos', nome: "Cursos d'água (SEMA)", camada: 'Geoportal:HID_CURSOS_DAGUA', grupo: 'agua', cor: '#0a84ff' },
    { id: 'massa', nome: "Massa d'água (SEMA)", camada: 'Geoportal:HID_MASSA_DAGUA', grupo: 'agua', cor: '#0a84ff' },
    { id: 'sfb_drenagem', nome: 'Drenagem SFB (1:25.000)', camada: 'Geoportal:SFB_HIDRO_TRECHO_DRENAGEM', grupo: 'agua', cor: '#64d2ff' },
    { id: 'sfb_massa', nome: "Massa d'água SFB", camada: 'Geoportal:SFB_HIDRO_MASSA_DAGUA', grupo: 'agua', cor: '#64d2ff' },
    { id: 'uc', nome: 'Unidades de conservação', camada: 'Geoportal:UNIDADES_CONSERVACAO', grupo: 'restricao', cor: '#ff9500' },
    { id: 'uc_amort', nome: 'UC: zona de amortecimento', camada: 'Geoportal:UC_AMORTECIMENTO', grupo: 'restricao', cor: '#ffcc00' },
    { id: 'ti', nome: 'Terras indígenas', camada: 'Geoportal:TERRAS_INDIGENAS', grupo: 'restricao', cor: '#ff6482' },
    { id: 'ti_amort', nome: 'TI: amortecimento', camada: 'Geoportal:TI_AMORTECIMENTO', grupo: 'restricao', cor: '#ffa3b5' },
    { id: 'uso_restrito', nome: 'Áreas de uso restrito', camada: 'Geoportal:AREAS_USO_RESTRITO', grupo: 'restricao', cor: '#ffd60a' },
    { id: 'assent_incra', nome: 'Assentamentos INCRA', camada: 'Geoportal:ASSENTAMENTOS_INCRA', grupo: 'restricao', cor: '#ac8e68' },
  ];

  // imagens anuais (WMS) para conferir a dinâmica ano a ano
  const IMAGENS = [
    ...Array.from({ length: 2011 - 1984 + 1 }, (_, i) => 1984 + i).filter(a => a !== 2001 && a !== 2002).map(a => ({ ano: a, camada: 'Mosaicos:LANDSAT_5_' + a, nome: 'Landsat-5 ' + a })),
    { ano: 2002, camada: 'Mosaicos:LANDSAT_7_2002', nome: 'Landsat-7 2002' },
    { ano: 2008, camada: 'Mosaicos:MOSAICO_SPOT_SEPLAN', nome: 'SPOT 2008 (SEPLAN)' },
    { ano: 2012, camada: 'Mosaicos:RESOURCESAT_2012', nome: 'Resourcesat 2012' },
    ...[2013, 2014, 2015, 2016, 2017, 2018].map(a => ({ ano: a, camada: 'Mosaicos:LANDSAT_8_' + a, nome: 'Landsat-8 ' + a })),
    ...Array.from({ length: 2025 - 2016 + 1 }, (_, i) => 2016 + i).map(a => ({ ano: a, camada: 'Mosaicos:SENTINEL_2_' + a, nome: 'Sentinel-2 ' + a })),
  ].sort((a, b) => a.ano - b.ano || a.nome.localeCompare(b.nome));

  // dados pessoais não vão para o banco local (só o que serve ao planejamento)
  const PESSOAIS = /CPF|CNPJ|PROPRIET|^NOME$|AUTUADO|INFRATOR|MATRICULA_TECNICO|^RESPONSAVEL/i;

  function chaveDoCatalogo(texto) { const m = /authkey=([0-9a-f-]{20,})/i.exec(texto); return m ? m[1] : null; }

  // bbox [lonMin, latMin, lonMax, latMax] dos limites UTM, com margem em metros
  function bboxGeo([x0, y0, x1, y1], zona, margem = 2000) {
    const cantos = [[x0 - margem, y0 - margem], [x1 + margem, y0 - margem], [x0 - margem, y1 + margem], [x1 + margem, y1 + margem]].map(([x, y]) => GEO.utmParaGeo(x, y, zona));
    return [Math.min(...cantos.map(c => c[0])), Math.min(...cantos.map(c => c[1])), Math.max(...cantos.map(c => c[0])), Math.max(...cantos.map(c => c[1]))];
  }
  function urlWfs(camada, bbox, chave, max = 5000) {
    return `${OWS}?service=WFS&version=1.0.0&request=GetFeature&typeName=${encodeURIComponent(camada)}&outputFormat=application/json&srsName=EPSG:4674&maxFeatures=${max}&bbox=${bbox.map(v => v.toFixed(6)).join(',')}&authkey=${chave}`;
  }
  // WMS já reprojetado para SIRGAS 2000 / UTM do imóvel (EPSG 31960 + fuso)
  function urlWms(camada, [x0, y0, x1, y1], zona, largura, altura, chave) {
    return `${OWS}?service=WMS&version=1.1.1&request=GetMap&layers=${encodeURIComponent(camada)}&styles=&srs=EPSG:${31960 + zona}&bbox=${x0},${y0},${x1},${y1}&width=${largura}&height=${altura}&format=image/jpeg&authkey=${chave}`;
  }

  // O WFS devolve a geometria inteira de quem toca o bbox (o desmatamento SEMA de um ano é um só multipolígono do estado):
  // recorta no bbox para guardar só a região do imóvel.
  function recortarAnel(anel, [x0, y0, x1, y1]) { // Sutherland-Hodgman
    let pts = anel;
    const lados = [[p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]], [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
      [p => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]], [p => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
    for (const [dentro, corte] of lados) {
      if (!pts.length) break;
      const saida = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], da = dentro(a), db = dentro(b);
        if (da) saida.push(a); if (da !== db) saida.push(corte(a, b)); }
      pts = saida;
    }
    return pts.length >= 3 ? pts : null;
  }
  function recortarLinha(linha, [x0, y0, x1, y1]) { // trechos cujos segmentos tocam o bbox
    const trechos = []; let atual = [];
    for (let i = 1; i < linha.length; i++) {
      const a = linha[i - 1], b = linha[i];
      if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) { if (atual.length > 1) trechos.push(atual); atual = []; continue; }
      if (!atual.length) atual.push(a); atual.push(b);
    }
    if (atual.length > 1) trechos.push(atual);
    return trechos;
  }


  // GeoJSON (lon, lat SIRGAS) -> { tipo, feicoes:[{atrib, partes}] } em UTM, recortado no bbox (lon/lat) se houver
  function feicoesDeGeoJson(js, zona, bbox) {
    const feicoes = []; let tipo = null;
    const conv = anel => anel.map(([lo, la]) => GEO.geoParaUtm(la, lo, zona));
    const poli = aneis => bbox ? aneis.map(a => recortarAnel(a, bbox)).filter(Boolean) : aneis;
    const lin = l => bbox ? recortarLinha(l, bbox) : [l];
    const pts = ps => bbox ? ps.filter(([x, y]) => x >= bbox[0] && x <= bbox[2] && y >= bbox[1] && y <= bbox[3]) : ps;
    for (const f of js.features || []) {
      const g = f.geometry; if (!g) continue;
      const atrib = {}; for (const [k, v] of Object.entries(f.properties || {})) if (!PESSOAIS.test(k) && v != null && v !== '' && v !== ' ') atrib[k] = v;
      let partes = [];
      if (g.type === 'Polygon') { tipo = 'poligono'; partes = poli(g.coordinates).map(conv); }
      else if (g.type === 'MultiPolygon') { tipo = 'poligono'; partes = g.coordinates.flatMap(p => poli(p).map(conv)); }
      else if (g.type === 'LineString') { tipo = 'linha'; partes = lin(g.coordinates).map(conv); }
      else if (g.type === 'MultiLineString') { tipo = 'linha'; partes = g.coordinates.flatMap(lin).map(conv); }
      else if (g.type === 'Point' || g.type === 'MultiPoint') { tipo = 'ponto'; const p = pts(g.type === 'Point' ? [g.coordinates] : g.coordinates); partes = p.length ? [conv(p)] : []; }
      if (partes.length) feicoes.push({ atrib, partes });
    }
    return { tipo, feicoes, total: js.totalFeatures ?? (js.features || []).length, recebidas: (js.features || []).length };
  }

  // quanto de cada feição cai dentro da máscara (ha para polígonos, km para linhas, nº de pontos)
  function celula(g, x, y) { const i = Math.floor((x - g.x0) / g.cel), j = Math.floor((g.y0 - y) / g.cel); return i < 0 || j < 0 || i >= g.nx || j >= g.ny ? -1 : j * g.nx + i; }
  function sobreposicao(g, mascara, f, tipo) {
    if (tipo === 'poligono') { const r = GEO.rasterizarPoligonos(g, [f]); let n = 0; for (let k = 0; k < r.length; k++) if (r[k] && mascara[k]) n++; return n * g.cel * g.cel / 10000; }
    if (tipo === 'linha') {
      let m = 0;
      for (const p of f.partes) for (let s = 1; s < p.length; s++) {
        const [ax, ay] = p[s - 1], [bx, by] = p[s], L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / (g.cel / 2)));
        for (let t = 0; t < n; t++) { const k = celula(g, ax + (bx - ax) * (t + 0.5) / n, ay + (by - ay) * (t + 0.5) / n); if (k >= 0 && mascara[k]) m += L / n; }
      }
      return m / 1000;
    }
    let n = 0; for (const p of f.partes) for (const [x, y] of p) { const k = celula(g, x, y); if (k >= 0 && mascara[k]) n++; } return n;
  }

  const dataBr = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : s; };
  const ident = (c, a) => {
    if (c.grupo === 'autorizacao') return `${a.MODELO || a.OBJETIVO || c.nome} nº ${a.TITULO || '?'}${a.PROCESSO ? ', processo ' + a.PROCESSO : ''}${a.ATIVACAO ? ', de ' + dataBr(a.ATIVACAO) : ''}${a.VENCIMENTO ? ' a ' + dataBr(a.VENCIMENTO) : ''}${a.SITUACAO ? ' (' + a.SITUACAO + ')' : ''}${a.EMPREENDIMENTO ? ', ' + a.EMPREENDIMENTO : ''}`;
    if (c.grupo === 'fiscalizacao') return `${a.TIPO_DO_AUTO || c.nome}${a.NUMERO_TERMO_EMBARGO ? ' nº ' + a.NUMERO_TERMO_EMBARGO : a.NUMERO_AUTO_INFRACAO ? ' nº ' + a.NUMERO_AUTO_INFRACAO : a.T_EMBARGO ? ' nº ' + a.T_EMBARGO : a.A_INFRAC ? ' auto ' + a.A_INFRAC : ''}${a.NUMERO_PROCESSO || a.N_PROCESSO ? ', processo ' + (a.NUMERO_PROCESSO || a.N_PROCESSO) : ''}${a.DATA_DO_AUTO || a.DAT_LAVRAT ? ', de ' + dataBr(a.DATA_DO_AUTO || a.DAT_LAVRAT) : ''}${a.DANO ? ' (' + a.DANO + ')' : ''}`;
    if (c.grupo === 'car') return `${a.NUMEROESTADUAL || a.NUMERO_CAR || a.CODIGO || ''} ${a.NOMEPROPRIEDADE || ''}${a.SITUACAO_CAR ? ' (' + a.SITUACAO_CAR + ')' : ''}`.trim();
    if (c.grupo === 'restricao') return a.NOMETI || a.NOME_UC || a.NOMEUC || a.NOME || a.NOME_PROJETO || a.NOME_PROJ || c.nome;
    return c.nome;
  };

  // cruza a base baixada com o imóvel: alertas, quadro por camada e alertas de desmate para a dinâmica
  function analisar(g, m, dados) {
    const quadro = [], alertas = [], avisos = [], autorizacoes = [], dinamica = [];
    const fmt = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    for (const c of CAMADAS) {
      const d = dados[c.id]; if (!d) continue;
      let dentro = 0, nDentro = 0; const itens = [];
      for (const f of d.feicoes) {
        const s = sobreposicao(g, m.imovel, f, d.tipo); if (!(s > 0)) continue;
        dentro += s; nDentro++; itens.push({ f, s });
      }
      const un = d.tipo === 'poligono' ? 'ha' : d.tipo === 'linha' ? 'km' : '';
      quadro.push({ id: c.id, nome: c.nome, grupo: c.grupo, tipo: d.tipo, naRegiao: d.feicoes.length, noImovel: nDentro, medida: dentro, unidade: un, incompleto: d.total > (d.recebidas ?? d.feicoes.length) });
      if (c.grupo === 'fiscalizacao' && c.id !== 'desembargo_sema') for (const { f, s } of itens) if (s >= 0.01) alertas.push(`${ident(c, f.atrib)}: ${fmt(s)} ha sobre o imóvel (${c.nome}).`);
      if (c.grupo === 'restricao') for (const { f, s } of itens) if (s >= 0.01) (/amort|Assent|restrito/i.test(c.nome) ? avisos : alertas).push(`${c.nome}: ${ident(c, f.atrib)}, ${fmt(s)} ha dentro do imóvel.`);
      if (c.grupo === 'autorizacao') for (const { f, s } of itens) if (s >= 0.1) autorizacoes.push({ tipo: c.id.toUpperCase(), texto: ident(c, f.atrib), ha: s, vencimento: f.atrib.VENCIMENTO || '', pdf: f.atrib.LINK_PDF || '' });
      if (c.grupo === 'dinamica') for (const { f } of itens) dinamica.push({ classe: 'desmate', ano: c.ano || +f.atrib.ANO || 0, data: '', origem: 'SEMA', feicoes: [{ atrib: {}, partes: f.partes }] });
    }
    // outros CAR sobre o imóvel (o maior é o próprio imóvel)
    const areaImovel = GEO.contar(m.imovel) * g.cel * g.cel / 10000;
    for (const id of ['car_atp', 'car_analise']) {
      const d = dados[id]; if (!d) continue; const c = CAMADAS.find(x => x.id === id);
      const sob = d.feicoes.map(f => ({ f, s: sobreposicao(g, m.imovel, f, 'poligono') })).filter(x => x.s >= 0.1).sort((a, b) => b.s - a.s);
      for (const x of sob) if (x.s < areaImovel * 0.9) avisos.push(`${c.nome} ${ident(c, x.f.atrib)} cobre ${fmt(x.s)} ha do imóvel: confira se é sobreposição de limites (IN SEMA 06/2023: UPA sobreposta a outra propriedade em mais de 10 m sobrestá o processo).`);
    }
    if (autorizacoes.length) avisos.push(`${autorizacoes.length} autorização(ões) da SEMA sobre o imóvel (AUTEX, AEF ou AD): confira com a matrícula e com a dinâmica.`);
    return { quadro, alertas, avisos, autorizacoes, dinamica };
  }

  return { CATALOGO, OWS, CAMADAS, IMAGENS, chaveDoCatalogo, recortarAnel, recortarLinha, bboxGeo, urlWfs, urlWms, feicoesDeGeoJson, sobreposicao, analisar };
})();
if (typeof module !== 'undefined') module.exports = SEMA;
