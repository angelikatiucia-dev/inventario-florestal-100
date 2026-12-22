// Abertura da fase de exploração: dados da AUTEX e do detentor (para o SISFLORA e a NF) e importação dos arquivos aprovados
// pela SEMA: shapes da UPA, UT, infraestrutura (estradas, esplanadas, faixas) e o inventário aprovado em shape (pontos).
// Depois a administradora gera o "pacote de abertura" para os celulares da equipe.

const AB_PAPEIS = [['upa', 'UPA', 'poligono', '#ff3b30'], ['ut', 'UT', 'poligono', '#ff9500'], ['estradas', 'Estradas', 'linha', '#8e5a2b'], ['esplanadas', 'Esplanadas (pátios)', 'poligono', '#af52de'],
  ['faixas', 'Faixas (picadas)', 'linha', '#ffffff'], ['imovel', 'Limite do imóvel', 'poligono', '#ffd400'], ['app', 'APP e hidrografia', 'poligono', '#007aff'],
  ['inventario', 'Inventário aprovado (pontos)', 'ponto', ''], ['outra', 'Outra camada do mapa', 'linha', '#cccccc'], ['ignorar', 'Não usar', '', '']];
const AB = { camadas: null };

const abSem = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
function abPapel(c) {
  const n = abSem(c.nome), campos = (c.campos || []).map(f => abSem(f.nome || f));
  if (c.tipo === 'ponto') return campos.includes('NUM_ARVORE') || /INVENT|ARVORE/.test(n) ? 'inventario' : 'ignorar';
  if (/ESPLAN|PATIO/.test(n)) return 'esplanadas';
  if (/ESTRAD|RAMAL|ACESSO|ARRASTE|TRILHA/.test(n)) return 'estradas';
  if (/FAIXA|PICADA/.test(n)) return 'faixas';
  if (/(^|[_\W])UTS?([_\W\d]|$)/.test(n) && !/UPA/.test(n)) return 'ut';
  if (/UPA/.test(n)) return 'upa';
  if (/(^|[_\W])AIR([_\W\d]|$)|IMOVEL|PROPRIED|LIMITE/.test(n)) return 'imovel';
  if (/(^|[_\W])APP([_\W\d]|$)|HIDRO|RIO|CORREGO|NASCENTE|DRENAG|MASSA/.test(n)) return 'app';
  return 'outra';
}
async function abLerArquivos(input) {
  const inflar = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(x => new Uint8Array(x));
  const saida = {};
  for (const f of input.files) {
    const b = new Uint8Array(await f.arrayBuffer());
    if (/\.zip$/i.test(f.name)) { const z = await GEO.lerZip(b, inflar); for (const [k, v] of Object.entries(z)) if (/\.zip$/i.test(k)) Object.assign(saida, await GEO.lerZip(v, inflar)); else saida[k] = v; }
    else saida[f.name] = b;
  }
  return saida;
}
const abAtrib = (at, ...nomes) => { const m = {}; for (const k of Object.keys(at || {})) m[abSem(k)] = at[k]; for (const n of nomes) { const v = m[n]; if (v != null && String(v).trim() !== '') return typeof v === 'string' ? v.trim() : v; } return null; };
const abNum = v => v == null ? null : typeof v === 'number' ? v : num(String(v).replace(/\s/g, ''));
function abCategoria(at) {
  const t = abSem(abAtrib(at, 'CATEGORIA', 'CATEG', 'CLASSE', 'SITUACAO')), tipo = abNum(abAtrib(at, 'TIPO'));
  if (/PORTA|SEMENT/.test(t)) return 'Porta Sementes';
  if (/PROIB|PROTEG|IMUNE/.test(t)) return 'Proibida de corte';
  if (/REMANESC/.test(t)) return 'Remanescente';
  if (/CORTE|EXPLOR|ABATE/.test(t)) return 'Corte';
  return { 1: 'Corte', 2: 'Proibida de corte', 3: 'Porta Sementes', 6: 'Remanescente' }[tipo] || null;
}

// ---------- tela (no topo de Exploração → Configurar) ----------
function abHtml() {
  const P = exP(), ab = P.abertura || {}, cam = AB.camadas;
  const ok = (v, t) => `<li class="${v ? 'bom' : 'ruim'}">${v ? '✓' : '✗'} ${t}</li>`;
  const temCam = id => S.mapa?.camadas?.some(c => c.id === id);
  const aprov = S.arvores.filter(a => a.aprovado).length;
  const campo = (k, rot, ph = '') => `<label>${rot}<input data-ab="${k}" value="${esc(P[k] ?? '')}" placeholder="${ph}"></label>`;
  return `<h3>Abertura da exploração</h3>
    <ul class="ab-lista">
      ${ok(P.autexNumero, 'Número da AUTEX')}${ok(P.codigoSisflora, 'Prefixo do código no SISFLORA (ligado à AUTEX)')}${ok(P.inscricaoEstadual, 'Inscrição estadual do detentor (para a NF)')}
      ${ok(temCam('upa'), 'Limite da UPA')}${ok(temCam('ut'), 'UTs')}${ok(temCam('estradas') && temCam('esplanadas'), 'Infraestrutura: estradas e esplanadas')}
      ${ok(aprov, `Inventário aprovado em shape${aprov ? ` (${aprov} árvores)` : ''}`)}${ok(P.patios?.some(p => p.tipo === 'central'), 'Esplanada central marcada')}
    </ul>
    <details ${P.autexNumero ? '' : 'open'}><summary>AUTEX e detentor</summary>
      <div class="linha2">${campo('autexNumero', 'Número da AUTEX')}<label>Validade da AUTEX<input type="date" data-ab="autexValidade" value="${esc(P.autexValidade || '')}"></label></div>
      ${campo('codigoSisflora', 'Prefixo do código das árvores no SISFLORA', 'ex.: 51.4014.2024')}
      <p class="dica">Vem com a AUTEX: o SISFLORA numera as árvores como prefixo.plaqueta + letra da tora (51.4014.2024.185A).</p>
      <div class="linha2">${campo('detentorNome', 'Detentor (nome ou razão social)')}${campo('detentorDoc', 'CPF ou CNPJ do detentor')}</div>
      <div class="linha2">${campo('inscricaoEstadual', 'Inscrição estadual (NF)')}${campo('ccsemaDetentor', 'CC-SEMA do detentor')}</div>
      <button id="ab-salvar">Salvar dados da AUTEX</button>
    </details>
    <details ${cam ? 'open' : ''}><summary>Arquivos aprovados pela SEMA (shapes)</summary>
      <p class="dica">Escolha o .zip aprovado ou os arquivos .shp, .dbf e .prj juntos: UPA, UT, estradas, esplanadas, faixas e o shape do inventário (INVENTARIO.shp, pontos). O app reconhece pelo nome; confira o que cada arquivo vai ser antes de aplicar.</p>
      <input type="file" id="ab-arqs" multiple accept=".zip,.shp,.dbf,.prj,.cpg,.shx">
      ${cam ? `<table class="lista"><tr><th>Arquivo</th><th>Feições</th><th>Usar como</th></tr>${cam.map((c, i) => `<tr><td>${esc(c.nome)}</td><td>${c.feicoes.length} ${c.tipo}</td><td><select data-abp="${i}">${AB_PAPEIS.filter(([id, , t]) => c.tipo === 'ponto' ? ['inventario', 'ignorar'].includes(id) : t !== 'ponto').map(([id, n]) => `<option value="${id}" ${c.papel === id ? 'selected' : ''}>${n}</option>`).join('')}</select></td></tr>`).join('')}</table>
        ${cam.some(c => c.papel === 'inventario') ? `<label class="confirma"><input type="checkbox" id="ab-subst" ${S.arvores.length && !S.arvores.some(a => a.aprovado) ? 'checked' : ''}> Substituir as árvores deste aparelho pelo inventário aprovado (árvores com registro de exploração são mantidas)</label>` : ''}
        <button class="principal" id="ab-aplicar">Aplicar os arquivos aprovados</button>` : ''}
    </details>
    ${S.usuario?.papel === 'admin' ? `<button class="grande" id="ab-pacote">Pacote de abertura para os celulares da equipe (.json)</button>
    <p class="dica">Leva a configuração, o mapa com a infraestrutura, o inventário aprovado e os logins. No celular: no primeiro acesso, importe o pacote na tela de login; ou em Exploração → Enviar → Receber.</p>` : ''}`;
}
function abLigar(recarregar) {
  const P = exP();
  $('#ab-salvar').onclick = async () => {
    document.querySelectorAll('[data-ab]').forEach(i => { P[i.dataset.ab] = i.value.trim(); });
    P.codigoSisflora = P.codigoSisflora.replace(/\.$/, '');
    await salvarProjeto(); avisar('Dados da AUTEX salvos.'); recarregar();
  };
  $('#ab-arqs').onchange = async e => {
    try {
      const camadas = GEO.lerShapefiles(await abLerArquivos(e.target));
      if (!camadas.length) throw new Error('Nenhum shapefile encontrado (precisa do .shp e do .dbf, e de preferência do .prj).');
      AB.camadas = camadas.map(c => ({ ...c, papel: abPapel(c) })); recarregar();
    } catch (err) { avisar(err.message, 'erro'); }
  };
  document.querySelectorAll('[data-abp]').forEach(s => s.onchange = () => { AB.camadas[+s.dataset.abp].papel = s.value; });
  if ($('#ab-aplicar')) $('#ab-aplicar').onclick = async () => { try { avisar(await abAplicar($('#ab-subst')?.checked)); AB.camadas = null; recarregar(); } catch (err) { console.error(err); avisar(err.message, 'erro'); } };
  if ($('#ab-pacote')) $('#ab-pacote').onclick = abExportarPacote;
}

async function abAplicar(substituir) {
  const P = S.projeto, zona = +P.zonaUtm || 21, msgs = [];
  // zona do projeto: se ainda não tem mapa, usa a do primeiro shape em UTM
  const zShape = AB.camadas.find(c => c.crs?.zona)?.crs.zona; const z = S.mapa ? zona : (zShape || zona);
  P.zonaUtm = z;
  const usar = AB.camadas.filter(c => c.papel !== 'ignorar').map(c => ({ ...GEO.paraUtm(c, z), papel: c.papel }));
  // camadas do mapa
  const mapa = S.mapa || { tipo: 'pacote-mapa', versao: 1, nome: P.imovel || 'Projeto', zona: z, sul: true, camadas: [], imagem: null };
  const porPapel = {};
  for (const c of usar.filter(c => c.papel !== 'inventario')) (porPapel[c.papel] = porPapel[c.papel] || []).push(c);
  for (const [papel, cs] of Object.entries(porPapel)) {
    const [, nome, tipo, cor] = AB_PAPEIS.find(x => x[0] === papel);
    mapa.camadas = mapa.camadas.filter(c => c.id !== papel);
    mapa.camadas.push({ id: papel, nome: papel === 'outra' ? cs.map(c => c.nome).join(', ') : nome, tipo: cs[0].tipo === 'poligono' ? 'poligono' : tipo, cor, origem: 'SEMA (aprovado)', feicoes: cs.flatMap(c => c.feicoes.map(f => ({ atrib: f.atrib, partes: f.partes }))) });
    msgs.push(`${nome}: ${cs.reduce((s, c) => s + c.feicoes.length, 0)}`);
  }
  if (Object.keys(porPapel).length) {
    S.mapa = mapa; await DB.salvarConfig('mapa', mapa); MAPA.vista = null;
    if (porPapel.faixas) P.faixas = numerarFaixas(mapa, {});
    // esplanadas aprovadas viram os pátios
    if (porPapel.esplanadas) {
      const ex = exP(); const cam = mapa.camadas.find(c => c.id === 'esplanadas'); let n = 0;
      cam.feicoes.forEach((f, i) => { const nome = String(abAtrib(f.atrib, 'NOME', 'NOME_ESPL', 'ESPLANADA', 'DESCRICAO', 'ID_ESPL') ?? `Esplanada ${i + 1}`);
        if (!ex.patios.some(p => p.nome === nome)) { ex.patios.push({ id: uid(), nome, tipo: /CENTRAL|PRINCIPAL/.test(abSem(JSON.stringify(f.atrib))) ? 'central' : 'secundaria' }); n++; } });
      if (n) msgs.push(`${n} esplanadas cadastradas`);
    }
  }
  // inventário aprovado (pontos)
  const inv = usar.filter(c => c.papel === 'inventario');
  if (inv.length) msgs.push(await abImportarInventario(inv.flatMap(c => c.feicoes), substituir));
  exP().abertura = { data: new Date().toISOString(), por: S.usuario?.login, arquivos: AB.camadas.filter(c => c.papel !== 'ignorar').map(c => `${c.nome} → ${c.papel}`) };
  await salvarProjeto(); EX.cacheArv = null;
  return 'Aplicado. ' + msgs.join(' · ');
}

async function abImportarInventario(feicoes, substituir) {
  const P = S.projeto, z = +P.zonaUtm, sit = exSit(), porPlaq = {}; S.arvores.forEach(a => porPlaq[`${a.upa}-${a.plaqueta}`] = porPlaq[`${a.upa}-${a.plaqueta}`] || a);
  const novos = [], semPlaq = [], semCat = []; const vistos = new Set();
  for (const f of feicoes) {
    const at = f.atrib, [E, N] = f.partes[0][0], plaq = abNum(abAtrib(at, 'NUM_ARVORE', 'PLAQUETA', 'NUMERO', 'N_ARVORE', 'ARVORE'));
    if (plaq == null) { semPlaq.push(f); continue; }
    const upaN = abNum(abAtrib(at, 'COD_UPA', 'UPA')) || 1, cat = abCategoria(at); if (!cat) semCat.push(plaq);
    let cod = abAtrib(at, 'COD_ESSEN', 'COD_ESP', 'CODIGO_ESP', 'COD_SEMA');
    let e = cod != null ? especie(String(abNum(cod) ?? cod)) : null;
    if (!e) { const cient = abAtrib(at, 'NM_CIENTIF', 'NOME_CIENT', 'CIENTIFICO'), pop = abAtrib(at, 'NM_POPULAR', 'NOME_POP', 'POPULAR', 'ESPECIE');
      const achou = (cient || pop) && buscarEspecies(cient || pop, 1)[0]; e = achou && (!cient || abSem(achou.cientifico).startsWith(abSem(cient).split(' ').slice(0, 2).join(' '))) ? achou : { cod: String(cod ?? (cient || pop || 'NI')), nome: pop || cient || 'Não identificada', cientifico: cient || '', dmc: 50 }; }
    if (!P.especies.some(x => String(x.cod) === String(e.cod))) P.especies.push({ cod: e.cod, nome: e.nome, cientifico: e.cientifico, codSema: e.codSema || String(e.cod), dmc: e.dmc || 50, protegida: !!e.protegida });
    const g = CALC.utmParaGeo(E, N, z, P.sul), antiga = porPlaq[`${upaN}-${plaq}`];
    const a = { ...(antiga || {}), id: antiga?.id || `aut-${upaN}-${plaq}`, criadoEm: antiga?.criadoEm || new Date().toISOString(), alteradoEm: new Date().toISOString(),
      upa: upaN, ut: abNum(abAtrib(at, 'COD_UT', 'UT')) ?? antiga?.ut ?? 1, faixa: abNum(abAtrib(at, 'FAIXA', 'COD_FAIXA')) ?? antiga?.faixa ?? 0, x: null, y: null, plaqueta: plaq,
      codEsp: String(e.cod), codCampo: null, especieFixa: false, categoria: cat || antiga?.categoria || 'Remanescente', cap: abNum(abAtrib(at, 'CAP')) ?? (abNum(abAtrib(at, 'DAP')) != null ? +(abNum(abAtrib(at, 'DAP')) * Math.PI).toFixed(1) : null),
      altura: abNum(abAtrib(at, 'ALTURA', 'HC', 'ALT_COM')), qf: abNum(abAtrib(at, 'QF')), sf: abNum(abAtrib(at, 'SF')), finalidade: abAtrib(at, 'FINALIDADE') || categoria(cat || 'Remanescente')?.finalidade,
      gpsLat: g.lat, gpsLon: g.lon, gpsPrec: 0, vccAprovado: abNum(abAtrib(at, 'VCC', 'VOLUME', 'VOL_CC')), vscAprovado: abNum(abAtrib(at, 'VSC', 'VOL_SC')),
      aprovado: true, origem: 'Inventário aprovado (shape SEMA)', coletor: antiga?.coletor || '', pendenteId: false };
    novos.push(a); vistos.add(a.id);
  }
  if (!novos.length) throw new Error('O shape do inventário não tem a coluna NUM_ARVORE (número da plaqueta).');
  let removidas = 0;
  if (substituir) for (const a of [...S.arvores]) if (!vistos.has(a.id) && !sit[a.id]) { await DB.apagar('arvores', a.id); removidas++; }
  for (const a of novos) await DB.salvar('arvores', a);
  S.arvores = await DB.listar('arvores');
  const corte = novos.filter(a => a.categoria === 'Corte').length;
  return `Inventário aprovado: ${novos.length} árvores (${corte} de corte)${removidas ? `, ${removidas} antigas removidas` : ''}${semPlaq.length ? `, ${semPlaq.length} pontos sem plaqueta ignorados` : ''}${semCat.length ? `, ${semCat.length} sem categoria (ficaram como remanescente: confira)` : ''}`;
}

async function abExportarPacote() {
  const P = exP();
  if (!P.autexNumero) avisar('Atenção: sem o número da AUTEX.', 'erro');
  const arvores = S.arvores.map(({ fotos, caracteres, ...a }) => a);   // sem fotos, para o arquivo ficar leve
  await cadCarregar();
  const pac = { tipo: 'florest-abertura', versao: 1, data: new Date().toISOString(), por: S.usuario?.login, projeto: S.projeto, mapa: S.mapa, arvores, clientes: S.clientes, veiculos: S.veiculos, usuarios: await AUTH.usuarios() };
  baixar(nomeArq('Abertura_Exploracao') + '.json', JSON.stringify(pac), 'application/json');
}
// aplica o pacote de abertura no celular (mantém os registros de exploração já feitos)
async function abAplicarPacote(d) {
  if (d.usuarios) await AUTH.mesclar(d.usuarios);
  const lista = S.projeto.listaCampo; S.projeto = { ...PROJETO_PADRAO(), ...d.projeto }; S.projeto.listaCampo = CAMPO.mesclarLista(lista, S.projeto.listaCampo); await salvarProjeto();
  if (d.mapa) { S.mapa = d.mapa; await DB.salvarConfig('mapa', d.mapa); if (typeof MAPA !== 'undefined') MAPA.vista = null; }
  const fotos = Object.fromEntries(S.arvores.filter(a => a.fotos?.length).map(a => [a.id, a.fotos]));
  await DB.limpar('arvores'); for (const a of d.arvores || []) await DB.salvar('arvores', fotos[a.id] ? { ...a, fotos: fotos[a.id] } : a);
  S.arvores = await DB.listar('arvores'); await aplicarVinculos(); if (typeof EX !== 'undefined') EX.cacheArv = null;
  for (const [loja, l] of [['clientes', d.clientes], ['veiculos', d.veiculos]]) for (const x of l || []) await DB.salvar(loja, { ...x, enviado: true });
  S.clientes = null; await cadCarregar();
  return `Abertura da exploração carregada: ${S.arvores.length} árvores, AUTEX ${d.projeto?.explo?.autexNumero || '?'}.`;
}
