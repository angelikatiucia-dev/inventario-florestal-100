// App de coleta do inventário florestal 100% — PMFS/MT
// Funciona offline: os dados ficam no aparelho e saem pelos arquivos de exportação.

const CATEGORIAS = [
  { nome: 'Corte', tipo: 1, finalidade: 'Serraria' },
  { nome: 'Remanescente', tipo: 6, finalidade: 'Não madeirável' },
  { nome: 'Porta Sementes', tipo: 3, finalidade: 'Não madeirável' },
  { nome: 'Proibida de corte', tipo: 2, finalidade: 'Não madeirável' },
];
const FINALIDADES = ['Serraria', 'Laminadora', 'Não madeirável'];

const PROJETO_PADRAO = () => ({
  imovel: '', municipio: '', car: '', rt: '',
  zonaUtm: 21, sul: true, larguraFaixa: 50, ladoY: 1,
  capMin: 100, capMax: 700, altMin: 4, altMax: 20, gpsTol: 20, volMaxArvore: 40,
  incluirPonta: false, metaCubagem: 20, minCubagem: 12,
  upas: [{ num: 1, ano: new Date().getFullYear(), areaHa: 0, ff: 0.7 }],
  faixas: [],               // {upa, ut, faixa, e0, n0, azimute, comprimento}
  especies: ESPECIES_PADRAO,
  listaCampo: CAMPO.listaPadrao(),   // códigos da equipe de campo e o vínculo com a SEMA
  ...PARCELA_PADRAO(),
  ...REGRAS_PADRAO(),
});

const S = { projeto: null, arvores: [], cubagens: [], referencias: [], rascunho: null, trilhas: [], fotosMapa: [], parcelas: [], amostras: [], parcelaAtual: null, mapa: null, sessao: { upa: 1, ut: 1, faixa: 1, equipe: '' }, editando: null, gps: null, gpsWatch: null };

// ---------- utilidades ----------
const $ = sel => document.querySelector(sel);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const br = (v, casas) => v == null ? '' : (casas == null ? String(v) : v.toFixed(casas)).replace('.', ',');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const avisar = (msg, tipo = 'ok') => { const t = $('#toast'); t.textContent = msg; t.className = 'toast ' + tipo; setTimeout(() => t.className = 'toast', 3500); };

// Onde o app está rodando: APK (Capacitor), programa de computador (Electron) ou navegador/PWA
const NATIVO = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const DESKTOP = /Electron/.test(navigator.userAgent);

async function compartilharNativo(nome, blob) {
  const { Filesystem, Share } = window.Capacitor.Plugins;
  const b64 = await new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = erro; r.readAsDataURL(blob); });
  const res = await Filesystem.writeFile({ path: nome, data: b64, directory: 'CACHE' });
  await Share.share({ title: nome, dialogTitle: 'Salvar ou enviar ' + nome, url: res.uri });
}

// Pergunta com campo de texto. O prompt() do navegador não existe no programa de computador (Electron).
// Devolve o texto, ou null se a pessoa cancelar.
function perguntar(pergunta, valor = '') {
  return new Promise(ok => {
    const d = document.createElement('dialog'); d.className = 'perguntar';
    d.innerHTML = `<form method="dialog"><label>${esc(pergunta)}<input name="r" value="${esc(valor)}" autocomplete="off"></label>
      <div class="linha2"><button value="sim" class="principal">OK</button><button value="nao" type="button">Cancelar</button></div></form>`;
    d.querySelector('[value="nao"]').onclick = () => d.close('nao');
    d.onclose = () => { const r = d.returnValue === 'sim' ? d.querySelector('input').value.trim() : null; d.remove(); ok(r); };
    document.body.appendChild(d); d.showModal(); d.querySelector('input').select();
  });
}
function baixar(nome, conteudo, tipo = 'text/csv;charset=utf-8') {
  const blob = new Blob([conteudo], { type: tipo });
  if (NATIVO) { compartilharNativo(nome, blob).catch(e => { if (!/cancel/i.test(e?.message || '')) avisar('Não foi possível salvar: ' + (e?.message || e), 'erro'); }); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function lerArquivoTexto(input) {
  return new Promise((ok, erro) => {
    const f = input.files[0]; if (!f) return erro(new Error('Nenhum arquivo escolhido'));
    const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsText(f, 'utf-8');
  });
}

// Pacotes do app (usuários, mapa, backup, exploração): JSON por dentro. Saem com final .txt porque o
// seletor de arquivos do Android não lista .json entre os documentos; os .json antigos continuam valendo.
function lerPacote(texto) {
  let d = null; try { d = JSON.parse(String(texto).replace(/^\uFEFF/, '')); } catch (e) { /* avisa abaixo */ }
  if (!d || typeof d !== 'object') throw new Error('Este arquivo não é do Florest ou chegou incompleto. Peça para enviar de novo.');
  return d;
}

// ---------- "Abrir com" e "Compartilhar" do Android (arquivo tocado no WhatsApp, e-mail...) ----------
function ligarArquivoRecebido() {
  const P = NATIVO && window.Capacitor.Plugins.ArquivoRecebido; if (!P) return;
  const buscar = async () => {
    try {
      const { uri } = await P.pegar(); if (!uri) return;
      const texto = await (await fetch(window.Capacitor.convertFileSrc(uri))).text();
      window.Capacitor.Plugins.Filesystem.deleteFile({ path: uri }).catch(() => {});
      await receberPacote(lerPacote(texto));
    } catch (e) { avisar(e?.message || 'Não foi possível abrir o arquivo.', 'erro'); }
  };
  P.addListener('arquivo', buscar); buscar();
}

async function receberPacote(d) {
  if (!S.usuario) {
    if (!(await AUTH.usuarios()).length && (d.usuarios || d.tipo === 'florest-abertura')) return importarPrimeiroAcesso(d);
    S.pacoteEspera = d; return avisar('Arquivo recebido. Entre com seu login para importar.');
  }
  const explo = S.usuario.papel === 'admin' || !!S.usuario.funcao;
  const [oque, importar] = {
    'pacote-mapa': [`o mapa "${d.nome}"? Ele troca o mapa e as faixas deste aparelho.`, () => aplicarPacoteMapa(d)],
    'inventario100-usuarios': ['os usuários?', () => importarBackupDados(d)],
    'inventario100-backup': [`o backup de ${d.equipe || 'outro aparelho'} (${resumoColeta(d)})?`, () => importarBackupDados(d, aparelhoVazio() || confirm('Usar também a configuração do projeto do backup (faixas, espécies, UPAs)? Ela troca a deste aparelho.'))],
    'florest-exploracao': [`os registros de exploração de ${d.nome || d.de || 'outro aparelho'}?`, () => exReceberPacote(d)],
    'florest-abertura': ['o pacote de abertura? Ele SUBSTITUI o projeto e as árvores deste aparelho.', () => exReceberPacote(d)],
  }[d.tipo] || [];
  if (!importar) throw new Error('Este arquivo não é do Florest.');
  if (/^florest-/.test(d.tipo) && !explo) throw new Error('Este arquivo é da equipe da exploração.');
  if (!confirm('Importar ' + oque)) return;
  const msg = await importar();
  if (msg) { avisar(msg); mostrarAba(document.querySelector('nav button.ativo')?.dataset.aba || 'mapa'); }
}

function lerTabela(texto) {
  const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
  if (!linhas.length) return [];
  const sep = linhas[0].includes(';') ? ';' : linhas[0].includes('\t') ? '\t' : ',';
  const rows = linhas.map(l => l.split(sep).map(c => c.trim().replace(/^"|"$/g, '')));
  return num(rows[0][0]) == null ? rows.slice(1) : rows;   // ignora cabeçalho
}

const protegidaPorNome = cient => /^(Bertholletia|Hevea)\b/.test(cient || '');   // castanheira e seringueira
function daTabelaSema(cod) {
  const t = TABELA_SEMA.find(r => String(r[0]) === String(cod));
  return t ? { cod: t[0], nome: t[2], cientifico: t[1], codSema: String(t[0]), dmc: 50, protegida: protegidaPorNome(t[1]) } : null;
}
const especieSema = cod => S.projeto.especies.find(e => String(e.cod) === String(cod)) || daTabelaSema(cod);
// Aceita também o código da equipe ("C3"): devolve a espécie vinculada ou, sem vínculo, uma provisória só com o nome popular.
const especie = cod => { const n = CAMPO.numero(cod); if (!n) return especieSema(cod); const v = CAMPO.item(S.projeto.listaCampo, n)?.codSema; return (v && especieSema(v)) || CAMPO.provisoria(S.projeto.listaCampo, n); };
const rotuloEsp = e => `${e.cod} - ${e.nome} (${e.cientifico})`;
function buscarSema(texto, limite = 40) {
  const q = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); if (q.length < 2) return [];
  const sem = v => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const res = []; for (const r of TABELA_SEMA) { if (String(r[0]) === q || sem(r[2]).includes(q) || sem(r[1]).includes(q)) { res.push(r); if (res.length >= limite) break; } }
  return res;
}
// Busca na Tabela de Essências da SEMA inteira, pelo código ou pelo nome (popular ou científico).
// Espécies do projeto aparecem primeiro. Código exato e começo do nome vêm antes de "contém".
function buscarEspecies(texto, limite = 30) {
  const sem = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = sem(texto); if (!q) return [];
  const doProjeto = new Set(S.projeto.especies.map(e => String(e.cod)));
  const pontos = (cod, pop, cie) => {
    cod = String(cod); pop = sem(pop); cie = sem(cie);
    if (cod === q) return 0;
    if (/^\d+$/.test(q)) return cod.startsWith(q) ? 1 : -1;
    if (pop.startsWith(q)) return 2;
    if (pop.split(/[\s-]+/).some(p => p.startsWith(q))) return 3;
    if (cie.startsWith(q)) return 4;
    if (q.length >= 3 && (pop.includes(q) || cie.includes(q))) return 5;
    return -1;
  };
  const res = [];
  for (const r of TABELA_SEMA) { const p = pontos(r[0], r[2], r[1]); if (p >= 0) res.push([p - (doProjeto.has(String(r[0])) ? 0.5 : 0), r]); }
  for (const e of S.projeto.especies) if (!TABELA_SEMA.some(r => String(r[0]) === String(e.cod))) { const p = pontos(e.cod, e.nome, e.cientifico); if (p >= 0) res.push([p - 0.5, [e.cod, e.cientifico, e.nome]]); }
  res.sort((a, b) => a[0] - b[0] || String(a[1][2]).localeCompare(String(b[1][2])));
  return res.slice(0, limite).map(([, r]) => ({ ...(especie(r[0]) || { cod: r[0], nome: r[2], cientifico: r[1] }), doProjeto: doProjeto.has(String(r[0])) }));
}

// Liga a lista de sugestões ao campo de espécie (coleta e parcelas).
function ligarBuscaEspecie(input, aoEscolher) {
  const caixa = document.createElement('div'); caixa.className = 'sugestoes-esp'; caixa.hidden = true;
  input.after(caixa);
  const mostrar = () => {
    const txt = input.value; if (/^\S+ - /.test(txt) && especie(txt.split(' - ')[0])) { caixa.hidden = true; return; }
    const equipe = CAMPO.buscar(S.projeto.listaCampo, txt), lista = buscarEspecies(txt);
    caixa.innerHTML = equipe.map(x => { const v = x.codSema && especie(x.codSema); return `<button type="button" data-cod="C${esc(x.cod)}"><b>${esc(x.cod)}</b> · ${esc(x.nome)} ${v ? `<i>${esc(v.cientifico)}</i>` : ''} <span class="selo azul">equipe</span></button>`; }).join('');
    caixa.innerHTML += lista.length ? lista.map(e => `<button type="button" data-cod="${esc(e.cod)}"><b>SEMA ${esc(e.cod)}</b> · ${esc(e.nome)} <i>${esc(e.cientifico)}</i>${e.doProjeto ? ' <span class="selo">projeto</span>' : ''}</button>`).join('')
      : (txt.trim() && !equipe.length ? '<div class="dica">Nada encontrado na lista da equipe nem na tabela da SEMA.</div>' : '');
    caixa.hidden = !caixa.innerHTML;
  };
  input.addEventListener('input', mostrar);
  input.addEventListener('focus', () => { if (input.value && !/^\S+ - /.test(input.value)) mostrar(); });
  caixa.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-cod]'); if (!b) return;
    const e = especie(b.dataset.cod), n = CAMPO.numero(b.dataset.cod); input.value = n ? rotuloCampo(n) : rotuloEsp(e); caixa.hidden = true;
    input.dispatchEvent(new Event('input', { bubbles: true })); aoEscolher?.(e);
  });
}

const upa = n => S.projeto.upas.find(u => +u.num === +n);
const faixaGeo = (u, t, f) => S.projeto.faixas.find(x => +x.upa === +u && +x.ut === +t && +x.faixa === +f);
const categoria = nome => CATEGORIAS.find(c => c.nome === nome);

// ---------- cálculo de uma árvore ----------
function calcular(a) {
  const u = upa(a.upa); const ff = u ? +u.ff : 0.7;
  const r = { ff, dap: null, ab: null, vcc: null, vsc: null, calc: null, geo: null, distGps: null };
  if (a.cap > 0 && a.altura > 0) Object.assign(r, CALC.volumes(a.cap, a.altura, ff));
  const fx = faixaGeo(a.upa, a.ut, a.faixa);
  if (fx && a.x != null && a.y != null) {
    r.calc = CALC.posicaoNaFaixa(fx, a.x, a.y, +S.projeto.ladoY);
    r.geo = CALC.utmParaGeo(r.calc.E, r.calc.N, +S.projeto.zonaUtm, S.projeto.sul);
  }
  if (r.calc && a.gpsLat != null) r.distGps = CALC.distancia(r.calc, CALC.geoParaUtm(a.gpsLat, a.gpsLon, +S.projeto.zonaUtm));
  // posição final: calculada pela faixa; sem faixa cadastrada, a do GPS
  if (!r.geo && a.gpsLat != null) { r.geo = { lat: a.gpsLat, lon: a.gpsLon }; r.calc = CALC.geoParaUtm(a.gpsLat, a.gpsLon, +S.projeto.zonaUtm); }
  return r;
}

// ---------- validações (especificação aprovada) ----------
function proximaPlaqueta() { return S.arvores.reduce((m, a) => Math.max(m, +a.plaqueta || 0), 0) + 1; }

function validar(a, novo) {
  const P = S.projeto, erros = [], alertas = [];
  const r = calcular(a);
  if (!(a.plaqueta > 0)) erros.push('Informe o número da plaqueta.');
  else {
    const dup = S.arvores.find(x => +x.plaqueta === +a.plaqueta && x.id !== a.id);
    if (dup) erros.push(`Plaqueta ${a.plaqueta} já cadastrada (faixa ${dup.faixa}).`);
    else if (novo && +a.plaqueta !== proximaPlaqueta()) alertas.push(`Plaqueta fora da sequência: a próxima seria ${proximaPlaqueta()}.`);
  }
  const e = especie(a.codEsp);
  if (!e) { if (a.pendenteId) alertas.push('Espécie a confirmar (identificação botânica pendente).'); else erros.push('Escolha a espécie da lista ou use "Não sei a espécie".'); }
  if (!a.categoria) erros.push('Escolha a categoria.');
  if (!(a.cap > 0)) erros.push('Informe o CAP.');
  else if (a.cap < P.capMin) erros.push(`CAP abaixo de ${P.capMin} cm: árvore não entra no inventário.`);
  else if (a.cap > P.capMax) alertas.push(`CAP acima de ${P.capMax} cm. Confira a medida.`);
  if (!(a.altura > 0)) erros.push('Informe a altura comercial.');
  else if (a.altura < P.altMin || a.altura > P.altMax) alertas.push(`Altura fora de ${P.altMin} a ${P.altMax} m. Confira.`);
  if (!a.qf) erros.push('Informe a qualidade de fuste.');
  if (!a.sf) erros.push('Informe a sanidade.');
  if (e && r.dap != null) {
    const st = statusEspecie(e);
    if (st.proibida && a.categoria === 'Corte') erros.push(`${e.nome}: ${st.motivo} Marque "Proibida de corte".`);
    else if (st.proibida && a.categoria !== 'Proibida de corte') alertas.push(`${e.nome}: ${st.motivo} O certo é a categoria "Proibida de corte".`);
    if (st.vulneravel && a.categoria === 'Corte') alertas.push(`${e.nome} é vulnerável (VU): deixe ${P.psPctVU}% como porta-sementes e no mínimo ${P.psPor100haVU} árv./100 ha.`);
    if (a.categoria === 'Corte') { const l = analisePortaSementes(a.upa).find(x => String(x.codEsp) === String(a.codEsp)); if (l && !l.densOk) alertas.push(`${e.nome} tem ${br(l.dens, 3)} árv./ha na UPA (mínimo ${br(P.densMinCorte, 2)}): não pode ser abatida.`); }
    if (a.categoria === 'Corte' && r.dap < e.dmc) erros.push(`DAP ${br(r.dap, 1)} cm abaixo do DMC de ${e.dmc} cm para ${e.nome}.`);
    if ((a.categoria === 'Remanescente' || a.categoria === 'Porta Sementes') && r.dap < e.dmc - 15)
      alertas.push(`DAP ${br(r.dap, 1)} cm abaixo do DMM (${e.dmc - 15} cm).`);
  }
  if (a.x == null || a.y == null) erros.push('Informe X e Y na faixa.');
  else {
    if (a.x < 0) erros.push('X não pode ser negativo.');
    if (a.y < 0 || a.y > P.larguraFaixa) erros.push(`Y deve ficar entre 0 e ${P.larguraFaixa} m.`);
    const fx = faixaGeo(a.upa, a.ut, a.faixa);
    if (fx && fx.comprimento && a.x > fx.comprimento) erros.push(`X além do fim da picada (${fx.comprimento} m).`);
    if (!fx) alertas.push('Faixa sem ponto inicial cadastrado: a coordenada será só a do GPS.');
  }
  if (r.distGps != null && r.distGps > P.gpsTol) alertas.push(`GPS a ${br(r.distGps, 0)} m da posição calculada (tolerância ${P.gpsTol} m).`);
  if (a.gpsLat == null) alertas.push('Sem coordenada de GPS.');
  if (r.vcc != null && r.vcc > P.volMaxArvore) alertas.push(`Volume de ${br(r.vcc, 2)} m³ acima de ${P.volMaxArvore} m³.`);
  return { erros, alertas, r };
}

// ---------- telas ----------
function mostrarAba(nome) {
  if ((nome === 'projeto' || nome === 'planejamento' || nome === 'posinventario' || nome === 'primeirafase' || nome === 'vincular') && S.usuario?.papel !== 'admin') nome = 'coleta';
  if (nome === 'planejamento' && !window.florestDesktop) nome = 'coleta';
  document.body.classList.toggle('largo', nome === 'planejamento' || nome === 'posinventario' || nome === 'primeirafase');
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === nome));
  document.querySelector(`nav button[data-aba="${nome}"]`)?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  document.querySelectorAll('section.aba').forEach(s => s.hidden = s.id !== 'aba-' + nome);
  ({ mapa: telaMapa, coleta: telaColeta, arvores: telaArvores, identificar: telaIdentificar, cubagem: telaCubagem, parcelas: telaParcelas, projeto: telaProjeto, exportar: telaExportar, planejamento: telaPlanejamento, posinventario: telaPosInventario, primeirafase: telaPrimeiraFase, exploracao: telaExploracao, vincular: telaVincular })[nome]();
  if (nome === 'coleta' || nome === 'mapa' || nome === 'parcelas' || nome === 'exploracao' || TRILHA.ativa) iniciarGps(); else pararGps();
}

// ----- Coleta -----
function telaColeta() {
  const ss = S.sessao, a = S.editando || S.rascunho;
  const opcoesEsp = S.projeto.especies.map(e => `<option value="${esc(rotuloEsp(e))}">`).join('');
  $('#aba-coleta').innerHTML = `
    <div class="linha3">
      <label>UPA<input id="c-upa" type="number" inputmode="numeric" value="${a ? a.upa : ss.upa}"></label>
      <label>UT<input id="c-ut" type="number" inputmode="numeric" value="${a ? a.ut : ss.ut}"></label>
      <label>Faixa<input id="c-faixa" type="number" inputmode="numeric" value="${a ? a.faixa : ss.faixa}"></label>
    </div>
    ${S.editando ? `<div class="aviso">Editando a plaqueta ${esc(a.plaqueta)} <button class="link" id="c-cancelar">cancelar</button></div>` : ''}
    <label>Plaqueta<input id="c-plaqueta" type="number" inputmode="numeric" value="${a ? a.plaqueta : proximaPlaqueta()}"></label>
    <label>Espécie<input id="c-esp" autocomplete="off" placeholder="código da equipe, nome ou código SEMA" value="${esc(textoEspecie(a))}"></label>
    ${a && a.pendenteId ? '<div class="alerta">Espécie a confirmar: a árvore será salva com as fotos e características para identificação.</div>' : ''}
    ${a && (a.fotos?.length || a.caracteres) ? `<div class="dica">Identificação: ${a.fotos?.length || 0} fotos, ${Object.values(a.caracteres || {}).filter(Boolean).length} características.</div>` : ''}
    <div id="c-esp-info"></div>
    <button id="c-identificar">Não sei a espécie: identificar</button>
    <div class="rotulo">Categoria</div>
    <div class="botoes" id="c-cat">${CATEGORIAS.map(c => `<button data-v="${c.nome}" class="${a && a.categoria === c.nome ? 'sel' : ''}">${c.nome}</button>`).join('')}</div>
    <div class="linha2">
      <label>CAP (cm)<input id="c-cap" type="number" inputmode="numeric" value="${a ? a.cap : ''}"></label>
      <label>Altura comercial (m)<input id="c-alt" type="number" inputmode="decimal" value="${a ? a.altura : ''}"></label>
    </div>
    <div class="rotulo">Qualidade de fuste</div>
    <div class="botoes" id="c-qf">${[[1, '1 Reto'], [2, '2 Semi-tortuoso'], [3, '3 Tortuoso']].map(([v, t]) => `<button data-v="${v}" class="${(a?.qf ?? 1) == v ? 'sel' : ''}">${t}</button>`).join('')}</div>
    <div class="rotulo">Sanidade</div>
    <div class="botoes" id="c-sf">${[[1, '1 Sadio'], [2, '2 Doente'], [3, '3 Muito doente']].map(([v, t]) => `<button data-v="${v}" class="${(a?.sf ?? 1) == v ? 'sel' : ''}">${t}</button>`).join('')}</div>
    <div class="linha2">
      <label>X ao longo da picada (m)<input id="c-x" type="number" inputmode="decimal" value="${a ? a.x ?? '' : ''}"></label>
      <label>Y lateral (m)<input id="c-y" type="number" inputmode="decimal" value="${a ? a.y ?? '' : ''}"></label>
    </div>
    <div class="gps" id="c-gps"></div>
    ${S.editando ? `<div class="dica">Coordenada gravada: ${a.gpsLat != null ? `${a.gpsLat.toFixed(6)}, ${a.gpsLon.toFixed(6)} (±${a.gpsPrec} m)` : 'nenhuma'} <button class="link" id="c-regps">Usar o GPS de agora</button></div>` : ''}
    <label>Finalidade<select id="c-fin">${FINALIDADES.map(f => `<option ${a && a.finalidade === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
    <label>Observação<input id="c-obs" value="${a ? esc(a.obs) : ''}"></label>
    <div class="rotulo">Fotos da árvore</div>
    <div class="linha2"><select id="c-tipofoto">${TIPOS_FOTO.map(t => `<option>${t}</option>`).join('')}</select>
      <label class="botao-foto">📷 Tirar foto<input id="c-foto" type="file" accept="image/*" capture="environment" hidden></label></div>
    <div class="fotos">${(a?.fotos || []).map((f, i) => `<figure><img src="${f.img}"><figcaption>${esc(f.tipo)} <button class="link perigo" data-delfotoc="${i}">x</button></figcaption></figure>`).join('')}</div>
    <div id="c-resultado" class="resultado"></div>
    <label class="confirma" id="c-confirma" hidden><input type="checkbox" id="c-ok"> Conferi os alertas e quero salvar assim</label>
    <button class="principal" id="c-salvar">${a ? 'Salvar alterações' : 'Salvar árvore'}</button>`;

  const sel = (grupo, v) => document.querySelectorAll(`#${grupo} button`).forEach(b => b.classList.toggle('sel', b.dataset.v == v));
  ['c-cat', 'c-qf', 'c-sf'].forEach(g => $('#' + g).onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    sel(g, b.dataset.v);
    if (g === 'c-cat') $('#c-fin').value = categoria(b.dataset.v).finalidade;
    atualizar();
  });
  document.querySelectorAll('#aba-coleta input, #aba-coleta select').forEach(i => i.oninput = atualizar);
  $('#c-salvar').onclick = salvarArvore;
  ligarBuscaEspecie($('#c-esp'), e => {
    // espécie proibida de corte: já marca a categoria certa
    if (statusEspecie(e).proibida) { sel('c-cat', 'Proibida de corte'); $('#c-fin').value = categoria('Proibida de corte').finalidade; avisar(statusEspecie(e).motivo, 'erro'); }
    atualizar();
  });
  const trocarFotos = fn => { const atual = lerFormulario(); atual.fotos = fn([...(atual.fotos || [])]); if (S.editando) S.editando = atual; else S.rascunho = atual; telaColeta(); };
  $('#c-foto').onchange = async e => { const tipo = $('#c-tipofoto').value, novas = []; for (const f of e.target.files) novas.push({ tipo, img: await reduzirFoto(f) }); trocarFotos(l => l.concat(novas)); };
  document.querySelectorAll('[data-delfotoc]').forEach(b => b.onclick = () => trocarFotos(l => { l.splice(+b.dataset.delfotoc, 1); return l; }));
  if (S.editando) $('#c-regps').onclick = () => {
    if (!S.gps) return avisar('Sem sinal de GPS ainda.', 'erro');
    S.editando = { ...lerFormulario(), gpsLat: S.gps.lat, gpsLon: S.gps.lon, gpsPrec: S.gps.prec }; telaColeta(); avisar('Coordenada trocada. Salve para gravar.');
  };
  if (S.editando) $('#c-cancelar').onclick = () => { S.editando = null; S.rascunho = null; telaColeta(); };
  $('#c-identificar').onclick = () => {
    S.rascunho = lerFormulario(); S.botanica = { modo: 'coleta', caracteres: S.rascunho.caracteres || {}, fotos: S.rascunho.fotos || [] };
    mostrarAba('identificar');
  };
  mostrarGps(); atualizar();
}

function lerFormulario() {
  const g = id => $(id).value, selv = grupo => { const b = document.querySelector(`#${grupo} button.sel`); return b ? b.dataset.v : null; };
  const base = S.editando || S.rascunho || { id: uid(), criadoEm: new Date().toISOString() };
  const esp = lerEspecie(g('#c-esp'), base), codEsp = esp.codEsp;
  // editar não troca a coordenada gravada no campo (o escritório também edita); para regravar há o botão "Usar o GPS de agora"
  const gps = S.editando ? { gpsLat: base.gpsLat, gpsLon: base.gpsLon, gpsPrec: base.gpsPrec }
    : S.gps ? { gpsLat: S.gps.lat, gpsLon: S.gps.lon, gpsPrec: S.gps.prec } : { gpsLat: null, gpsLon: null, gpsPrec: null };
  return {
    ...base, upa: num(g('#c-upa')), ut: num(g('#c-ut')), faixa: num(g('#c-faixa')), plaqueta: num(g('#c-plaqueta')),
    ...esp, categoria: selv('c-cat'), cap: num(g('#c-cap')), altura: num(g('#c-alt')),
    qf: num(selv('c-qf')), sf: num(selv('c-sf')), x: num(g('#c-x')), y: num(g('#c-y')),
    finalidade: g('#c-fin'), obs: g('#c-obs'), equipe: S.sessao.equipe, coletor: base.coletor || S.usuario?.login || '', ...gps,
    pendenteId: codEsp ? false : !!base.pendenteId,
  };
}

function atualizar() {
  const a = lerFormulario(); const { erros, alertas, r } = validar(a, !S.editando);
  const eSel = especie(a.codEsp);
  if ($('#c-esp-info')) $('#c-esp-info').innerHTML = eSel ? `<div class="dica"><b>${esc(eSel.nome)}</b> ${eSel.campo ? '(código da equipe; o escritório define o nome científico)' : `<i>${esc(eSel.cientifico)}</i>`}</div>${seloEspecie(eSel)}${resumoEspecieColeta(a.codEsp, a.upa)}` : '';
  $('#c-resultado').innerHTML = `
    <div class="calc">DAP <b>${br(r.dap, 1)}</b> cm · AB <b>${br(r.ab, 4)}</b> m² · VCC <b>${br(r.vcc, 3)}</b> m³ · VSC <b>${br(r.vsc, 3)}</b> m³ <small>(FF ${br(r.ff)})</small></div>
    ${r.calc ? `<div class="calc">UTM ${br(r.calc.E, 1)} E · ${br(r.calc.N, 1)} N</div>` : ''}
    ${erros.map(e => `<div class="erro">${esc(e)}</div>`).join('')}
    ${alertas.map(e => `<div class="alerta">${esc(e)}</div>`).join('')}`;
  $('#c-confirma').hidden = !(alertas.length && !erros.length);
}

async function salvarArvore() {
  const a = lerFormulario(); const { erros, alertas } = validar(a, !S.editando);
  if (erros.length) return avisar('Corrija os erros em vermelho antes de salvar.', 'erro');
  if (alertas.length && !$('#c-ok').checked) return avisar('Marque que conferiu os alertas.', 'erro');
  a.alertas = alertas; a.alteradoEm = new Date().toISOString();
  if (a.codEsp && !CAMPO.aVincular(a) && !S.projeto.especies.find(e => String(e.cod) === String(a.codEsp))) { S.projeto.especies.push(especie(a.codEsp)); await salvarProjeto(); }
  if (a.identificadoPeloApp && a.codEsp) { await salvarReferencia(a.codEsp, a.caracteres || {}, a.fotos || [], 'coleta'); delete a.identificadoPeloApp; }
  await DB.salvar('arvores', a);
  const i = S.arvores.findIndex(x => x.id === a.id); if (i >= 0) S.arvores[i] = a; else S.arvores.push(a);
  S.sessao = { ...S.sessao, upa: a.upa, ut: a.ut, faixa: a.faixa }; await DB.salvarConfig('sessao', S.sessao);
  avisar(`Plaqueta ${a.plaqueta} salva.`);
  S.editando = null; S.rascunho = null; telaColeta(); $('#c-plaqueta').focus(); scrollTo(0, 0);
}

// ----- GPS -----
function iniciarGps() {
  if (!navigator.geolocation || S.gpsWatch != null) return;
  S.gpsWatch = navigator.geolocation.watchPosition(p => {
    S.gps = { lat: p.coords.latitude, lon: p.coords.longitude, prec: Math.round(p.coords.accuracy), hora: new Date(),
      curso: p.coords.speed > 0.7 && p.coords.heading >= 0 ? p.coords.heading : null };   // para onde está andando, quando o aparelho não tem bússola
    mostrarGps(); if ($('#c-resultado')) atualizar(); aoMudarGps(); if ($('#pd-gps')) S.aoAtualizarGps?.();
  }, err => { S.gpsErro = err.message; mostrarGps(); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
function pararGps() { if (TRILHA.ativa) return; if (S.gpsWatch != null) navigator.geolocation.clearWatch(S.gpsWatch); S.gpsWatch = null; }
function mostrarGps() {
  const el = $('#c-gps'); if (!el) return;
  if (!navigator.geolocation) el.innerHTML = '<span class="alerta">Aparelho sem GPS disponível.</span>';
  else if (S.gps) el.innerHTML = `GPS: ${S.gps.lat.toFixed(6)}, ${S.gps.lon.toFixed(6)} · precisão <b class="${S.gps.prec > 15 ? 'ruim' : 'bom'}">${S.gps.prec} m</b>`;
  else el.innerHTML = S.gpsErro ? `<span class="alerta">GPS: ${esc(S.gpsErro)}</span>` : 'Buscando GPS…';
}

// ----- Árvores -----
function telaArvores() {
  const filtro = S.filtroFaixa ?? '';
  const lista = S.arvores.filter(a => filtro === '' || String(a.faixa) === String(filtro)).sort((a, b) => b.plaqueta - a.plaqueta);
  const resumo = {}; let volCorte = 0;
  S.arvores.forEach(a => { resumo[a.categoria] = (resumo[a.categoria] || 0) + 1; if (a.categoria === 'Corte') volCorte += calcular(a).vcc || 0; });
  const dups = plaquetasDuplicadas();
  $('#aba-arvores').innerHTML = `
    <div class="cartoes">
      <div><b>${S.arvores.length}</b>árvores</div>
      ${CATEGORIAS.map(c => `<div><b>${resumo[c.nome] || 0}</b>${c.nome}</div>`).join('')}
      <div><b>${br(volCorte, 1)}</b>m³ corte (VCC)</div>
    </div>
    ${dups.length ? `<div class="erro">Plaquetas repetidas: ${dups.join(', ')}</div>` : ''}
    <label>Filtrar por faixa<input id="a-filtro" type="number" inputmode="numeric" value="${esc(filtro)}"></label>
    <table class="lista"><thead><tr><th>Plaq.</th><th>Faixa</th><th>Espécie</th><th>Cat.</th><th>CAP</th><th>H</th><th>VCC</th><th></th></tr></thead>
    <tbody>${lista.slice(0, 300).map(a => `<tr class="${a.alertas && a.alertas.length ? 'comalerta' : ''}">
      <td>${a.plaqueta}</td><td>${a.faixa}</td><td>${a.pendenteId ? '<b class="ruim">A confirmar</b>' : `${esc(especie(a.codEsp)?.nome || a.codEsp)}${a.codCampo != null ? ` <small>C${esc(a.codCampo)}</small>` : ''}${CAMPO.aVincular(a) ? ' <span class="selo cinza">a vincular</span>' : ''}`}</td><td>${esc(a.categoria.slice(0, 5))}</td>
      <td>${a.cap}</td><td>${br(a.altura)}</td><td>${br(calcular(a).vcc, 2)}</td>
      <td><button class="link" data-ed="${a.id}">editar</button> <button class="link perigo" data-del="${a.id}">apagar</button></td></tr>`).join('')}</tbody></table>
    ${lista.length > 300 ? `<p class="dica">Mostrando 300 de ${lista.length}. Use o filtro por faixa.</p>` : ''}
    ${htmlPortaSementes()}`;
  $('#a-filtro').onchange = e => { S.filtroFaixa = e.target.value; telaArvores(); };
  $('#aba-arvores tbody').onclick = async ev => {
    const ed = ev.target.dataset.ed, del = ev.target.dataset.del;
    if (ed) { S.editando = S.arvores.find(a => a.id === ed); mostrarAba('coleta'); }
    if (del) {
      if (S.confirmaApagar !== del) { S.confirmaApagar = del; ev.target.textContent = 'confirmar?'; return; }
      await DB.apagar('arvores', del); S.arvores = S.arvores.filter(a => a.id !== del); avisar('Árvore apagada.'); telaArvores();
    }
  };
}

function plaquetasDuplicadas() {
  const c = {}; S.arvores.forEach(a => c[a.plaqueta] = (c[a.plaqueta] || 0) + 1);
  return Object.keys(c).filter(k => c[k] > 1);
}

// ----- Cubagem -----
function telaCubagem() {
  const P = S.projeto;
  const porEsp = {};
  S.cubagens.forEach(c => (porEsp[c.nome] = porEsp[c.nome] || []).push(c.ff));
  const total = CALC.estatisticas(S.cubagens.map(c => c.ff));
  const linhas = Object.keys(porEsp).sort().map(n => {
    const st = CALC.estatisticas(porEsp[n]);
    return `<tr><td>${esc(n)}</td><td class="${st.n >= P.minCubagem ? 'bom' : 'ruim'}">${st.n}/${P.metaCubagem}</td><td>${br(st.media, 4)}</td><td>${br(st.cv, 1)}%</td></tr>`;
  }).join('');
  // a Cubagem saiu do menu e abre dentro de Exploração → Lançamento das toras (telaCubagem.alvo)
  (telaCubagem.alvo?.isConnected ? telaCubagem.alvo : $('#aba-cubagem')).innerHTML = `
    <p class="dica">Cubagem rigorosa (Huber, seções de 2 m) das árvores abatidas, para o fator de forma da próxima UPA.</p>
    <label>Plaqueta da árvore abatida<input id="k-plaq" type="number" inputmode="numeric"></label>
    <div id="k-arv" class="calc"></div>
    <label>Comprimento da tora (m)<input id="k-comp" type="number" inputmode="decimal"></label>
    <div class="rotulo">Diâmetros no meio de cada seção de 2 m (cm): D1, D3, D5…</div>
    <div id="k-diams" class="diams"></div>
    <button id="k-mais">+ seção</button>
    <label>Diâmetro da ponta (cm, opcional)<input id="k-ponta" type="number" inputmode="decimal"></label>
    <div id="k-res" class="resultado"></div>
    <button class="principal" id="k-salvar">Salvar cubagem</button>
    <h3>Fator de forma por espécie</h3>
    <table class="lista"><thead><tr><th>Espécie</th><th>Árvores</th><th>FF médio</th><th>CV</th></tr></thead><tbody>${linhas}</tbody>
    <tfoot><tr><th>Total</th><th>${total.n}</th><th>${br(total.media, 4)}</th><th class="${total.cv < 15 ? 'bom' : 'ruim'}">${br(total.cv, 1)}%</th></tr></tfoot></table>
    <div class="linha2"><label>Aplicar o FF médio na UPA<input id="k-upa" type="number" inputmode="numeric" value="${Math.max(...P.upas.map(u => +u.num)) + 1}"></label>
    <button id="k-aplicar" ${total.n && total.cv < 15 ? '' : 'disabled'}>Aplicar FF ${br(total.media, 4)}</button></div>
    ${total.n && total.cv >= 15 ? '<div class="alerta">CV acima de 15%: o FF não pode ser usado (TR 02).</div>' : ''}`;

  const addD = (v = '') => { const i = document.createElement('input'); i.type = 'number'; i.inputMode = 'decimal'; i.value = v; i.oninput = calcK; $('#k-diams').append(i); };
  for (let i = 0; i < 6; i++) addD();
  $('#k-mais').onclick = () => addD();
  ['#k-plaq', '#k-comp', '#k-ponta'].forEach(s => $(s).oninput = calcK);
  function dadosK() {
    const arv = S.arvores.find(a => +a.plaqueta === num($('#k-plaq').value));
    const diams = [...document.querySelectorAll('#k-diams input')].map(i => num(i.value)).filter(v => v > 0);
    return { arv, comp: num($('#k-comp').value), diams, ponta: num($('#k-ponta').value) || 0 };
  }
  function calcK() {
    const d = dadosK();
    $('#k-arv').innerHTML = d.arv ? `${esc(especie(d.arv.codEsp)?.nome)} · CAP ${d.arv.cap} · H ${br(d.arv.altura)} · ${esc(d.arv.categoria)}` : 'Plaqueta não encontrada no inventário.';
    if (d.comp && d.diams.length) {
      const k = CALC.cubagem(d.comp, d.diams, d.ponta, P.incluirPonta);
      $('#k-res').innerHTML = `<div class="calc">V real <b>${br(k.vr, 4)}</b> m³ · V cilíndrico <b>${br(k.vc, 4)}</b> m³ · <b>FF ${br(k.ff, 4)}</b></div>`;
    } else $('#k-res').innerHTML = '';
  }
  $('#k-salvar').onclick = async () => {
    const d = dadosK();
    if (!d.arv) return avisar('Plaqueta não encontrada no inventário.', 'erro');
    if (!d.comp || d.diams.length < 2) return avisar('Informe o comprimento e pelo menos 2 diâmetros.', 'erro');
    const k = CALC.cubagem(d.comp, d.diams, d.ponta, P.incluirPonta);
    const c = { id: uid(), plaqueta: d.arv.plaqueta, faixa: d.arv.faixa, codEsp: d.arv.codEsp, codCampo: d.arv.codCampo ?? null, especieFixa: !!d.arv.especieFixa, nome: especie(d.arv.codEsp)?.nome || '', cap: d.arv.cap, altura: d.arv.altura,
      comprimento: d.comp, diametros: d.diams, ponta: d.ponta, ...k, criadoEm: new Date().toISOString() };
    await DB.salvar('cubagens', c); S.cubagens.push(c); avisar(`Cubagem da plaqueta ${c.plaqueta} salva. FF ${br(k.ff, 4)}`); telaCubagem();
  };
  $('#k-aplicar').onclick = async () => {
    const n = num($('#k-upa').value); let u = upa(n);
    if (!u) { u = { num: n, ano: new Date().getFullYear() + 1, areaHa: 0, ff: 0.7 }; P.upas.push(u); }
    u.ff = +total.media.toFixed(4); await salvarProjeto(); avisar(`UPA ${n} agora usa FF ${br(u.ff)}.`); telaCubagem();
  };
}

// ----- Projeto -----
async function salvarProjeto() { await DB.salvarConfig('projeto', S.projeto); }

function telaProjeto() {
  const P = S.projeto;
  const campo = (k, rot, tipo = 'text') => `<label>${rot}<input data-k="${k}" type="${tipo}" value="${esc(P[k])}"></label>`;
  $('#aba-projeto').innerHTML = `
    <div id="p-usuarios"></div>
    <h3>Tipo de projeto</h3>
    <label>Projeto<select data-k="tipoProjeto">${Object.entries(TIPOS_PROJETO).map(([k, t]) => `<option value="${k}" ${P.tipoProjeto === k ? 'selected' : ''}>${t.nome}</option>`).join('')}</select></label>
    ${campo('areaPlano', P.tipoProjeto === 'PMFS' ? 'Área de manejo florestal — AMF (ha)' : 'Área do PEF (ha)', 'number')}
    <h3>Parcelas ${P.tipoProjeto === 'PMFS' ? 'permanentes' : 'amostrais (lenha)'}</h3>
    ${P.tipoProjeto === 'PMFS' ? `<p class="dica">TR 02: 1 parcela a cada ${P.haPorParcela} ha de AMF (mínimo 1), área mínima 0,25 ha (10 × 250 m ou 50 × 50 m). Necessárias: <b>${parcelasNecessarias(P)}</b>.</p>${campo('haPorParcela', 'Hectares por parcela', 'number')}`
      : `<p class="dica">Parcelas de lenha de 10 × 100 m (0,1 ha), DAP ≥ 15 cm (CAP ≥ 47,1 cm), erro máximo de 10% a 95% de probabilidade, m³ → st = 1,3, até 20% de indivíduos não identificados.</p>`}
    <div class="linha3">${campo('parcelaLarg', 'Largura (m)', 'number')}${campo('parcelaComp', 'Comprimento (m)', 'number')}${campo('capMinParcela', 'CAP mínimo de inclusão (cm)', 'number')}</div>
    <div class="linha3">${campo('ffParcela', 'Fator de forma', 'number')}${campo('cascaParcela', 'Desconto de casca (%)', 'number')}${campo('fatorSt', 'Fator m³ → st', 'number')}</div>
    ${P.tipoProjeto === 'PEF' ? `<div class="linha3">${campo('erroMax', 'Erro máximo (%)', 'number')}${campo('maxNaoIdent', 'Máx. não identificados (%)', 'number')}
      <label>Volume na estatística<select data-k="volEstat"><option value="vcc" ${P.volEstat !== 'vsc' ? 'selected' : ''}>VCC (com casca)</option><option value="vsc" ${P.volEstat === 'vsc' ? 'selected' : ''}>VSC (sem casca)</option></select></label></div>
      <button id="p-dmc45">Aplicar DMC de 45 cm (toras do PEF) em todas as espécies</button>` : ''}
    <h3>Imóvel</h3>
    ${campo('imovel', 'Nome do imóvel')}${campo('municipio', 'Município')}${campo('car', 'CAR')}${campo('rt', 'Responsável técnico')}
    <h3>UPAs e fator de forma</h3>
    <table class="lista"><thead><tr><th>UPA</th><th>Ano</th><th>Área (ha)</th><th>FF</th></tr></thead><tbody>
    ${P.upas.map((u, i) => `<tr><td><input data-u="${i}" data-c="num" type="number" value="${u.num}"></td><td><input data-u="${i}" data-c="ano" type="number" value="${u.ano}"></td>
      <td><input data-u="${i}" data-c="areaHa" type="number" value="${u.areaHa}"></td><td><input data-u="${i}" data-c="ff" type="number" step="0.0001" value="${u.ff}"></td></tr>`).join('')}
    </tbody></table>
    <button id="p-novaupa">+ UPA</button>
    <p class="dica">UPA única ou UPA 1: FF 0,7. Da UPA 2 em diante: FF da cubagem (aba Cubagem).</p>
    <h3>Mapa do projeto</h3>
    <p class="dica">${S.mapa ? `Carregado: ${esc(S.mapa.nome)}` : 'Nenhum mapa carregado.'} O pacote (.txt ou .json) traz imagem, limites do imóvel, UPA, UT e faixas. Também aceita shape (AEP do desmate, UPA, picadas, imóvel): escolha o .zip, ou o .shp, o .dbf e o .prj juntos.</p>
    <input type="file" id="p-mapa" multiple>
    ${S.mapa ? `<div class="rotulo">Numerar as faixas do mapa</div>
    <label class="confirma"><input type="checkbox" id="p-ordinv"> Começar a numeração pelo outro lado</label>
    <label class="confirma"><input type="checkbox" id="p-iniinv"> X = 0 na outra ponta da picada</label>
    <button id="p-renum">Gerar faixas pelo mapa</button>` : ''}
    <h3>Faixas (${P.faixas.length} cadastradas)</h3>
    <p class="dica">Arquivo CSV com: UPA; UT; Faixa; E inicial; N inicial; Azimute (graus); Comprimento (m)</p>
    <input type="file" id="p-faixas" accept=".csv,.txt">
    <div class="linha3">${campo('zonaUtm', 'Zona UTM', 'number')}${campo('larguraFaixa', 'Largura da faixa (m)', 'number')}
    <label>Y medido à<select data-k="ladoY"><option value="1" ${P.ladoY == 1 ? 'selected' : ''}>direita</option><option value="-1" ${P.ladoY == -1 ? 'selected' : ''}>esquerda</option></select></label></div>
    <h3>Espécies do projeto (${P.especies.length})</h3>
    <p class="dica">Códigos da Tabela de Essências da SEMA (${TABELA_SEMA.length} registros). Estas aparecem primeiro na coleta; qualquer código da tabela também é aceito.</p>
    <label>Adicionar da tabela SEMA<input id="p-busca" placeholder="nome popular, científico ou código"></label>
    <div id="p-resultados"></div>
    <table class="lista"><thead><tr><th>Cód.</th><th>Espécie</th><th>DMC</th><th>Prot.</th><th></th></tr></thead><tbody>
    ${[...P.especies].sort((x, y) => x.nome.localeCompare(y.nome)).map(e => `<tr><td>${esc(e.cod)}</td><td>${esc(e.nome)}<br><small><i>${esc(e.cientifico)}</i></small></td>
      <td><input data-e="${esc(e.cod)}" data-c="dmc" type="number" value="${e.dmc}" style="width:64px"></td>
      <td><input data-e="${esc(e.cod)}" data-c="protegida" type="checkbox" ${e.protegida ? 'checked' : ''}></td>
      <td><button class="link perigo" data-rem="${esc(e.cod)}">tirar</button></td></tr>`).join('')}
    </tbody></table>
    <h3>Limites de alerta</h3>
    <div class="linha2">${campo('capMin', 'CAP mínimo (cm)', 'number')}${campo('capMax', 'CAP máximo (cm)', 'number')}</div>
    <div class="linha2">${campo('altMin', 'Altura mínima (m)', 'number')}${campo('altMax', 'Altura máxima (m)', 'number')}</div>
    <div class="linha2">${campo('gpsTol', 'Tolerância GPS (m)', 'number')}${campo('volMaxArvore', 'Volume máx. por árvore (m³)', 'number')}</div>
    <label class="confirma"><input type="checkbox" data-k="incluirPonta" ${P.incluirPonta ? 'checked' : ''}> Cubagem: somar a ponta no volume real</label>`;

  htmlUsuarios().then(h => { $('#p-usuarios').innerHTML = h; ligarUsuarios(); });
  document.querySelectorAll('#aba-projeto [data-k]').forEach(i => i.onchange = async () => {
    const k = i.dataset.k; P[k] = i.type === 'checkbox' ? i.checked : (i.type === 'number' || k === 'ladoY') ? num(i.value) : i.value;
    if (k === 'tipoProjeto') { const pef = P.tipoProjeto === 'PEF'; P.capMinParcela = pef ? 47.1 : 31.4; P.parcelaLarg = 10; P.parcelaComp = pef ? 100 : 250; }
    await salvarProjeto(); avisar('Projeto salvo.');
    if (k === 'tipoProjeto' || k === 'areaPlano' || k === 'haPorParcela') telaProjeto();
  });
  if ($('#p-dmc45')) $('#p-dmc45').onclick = async () => { P.especies.forEach(e => e.dmc = 45); await salvarProjeto(); avisar('DMC de 45 cm aplicado em todas as espécies.'); telaProjeto(); };
  document.querySelectorAll('#aba-projeto [data-u]').forEach(i => i.onchange = async () => { P.upas[i.dataset.u][i.dataset.c] = num(i.value); await salvarProjeto(); avisar('UPA salva.'); });
  $('#p-mapa').onchange = importarPacoteMapa;
  if ($('#p-renum')) $('#p-renum').onclick = async () => {
    P.faixas = numerarFaixas(S.mapa, { ordemInversa: $('#p-ordinv').checked, inicioInverso: $('#p-iniinv').checked });
    await salvarProjeto(); avisar(`${P.faixas.length} faixas geradas pelo mapa.`); telaProjeto();
  };
  $('#p-novaupa').onclick = async () => { P.upas.push({ num: Math.max(...P.upas.map(u => +u.num)) + 1, ano: new Date().getFullYear() + 1, areaHa: 0, ff: 0.7 }); await salvarProjeto(); telaProjeto(); };
  $('#p-faixas').onchange = async e => {
    try {
      const rows = lerTabela(await lerArquivoTexto(e.target));
      P.faixas = rows.filter(r => r.length >= 6).map(r => ({ upa: num(r[0]), ut: num(r[1]), faixa: num(r[2]), e0: num(r[3]), n0: num(r[4]), azimute: num(r[5]), comprimento: num(r[6]) }));
      await salvarProjeto(); avisar(`${P.faixas.length} faixas importadas.`); telaProjeto();
    } catch (err) { avisar(err.message, 'erro'); }
  };
  $('#p-busca').oninput = e => {
    $('#p-resultados').innerHTML = buscarSema(e.target.value).map(r => `<div class="calc">${r[0]} - ${esc(r[2])} <i>${esc(r[1])}</i>
      ${P.especies.find(x => String(x.cod) === String(r[0])) ? ' <small>(já no projeto)</small>' : `<button class="link" data-add="${r[0]}">adicionar</button>`}</div>`).join('');
  };
  $('#p-resultados').onclick = async e => {
    const c = e.target.dataset.add; if (!c) return;
    P.especies.push(daTabelaSema(c)); await salvarProjeto(); avisar('Espécie adicionada.'); e.target.replaceWith('✓');
  };
  document.querySelectorAll('#aba-projeto [data-e]').forEach(i => i.onchange = async () => {
    const e = P.especies.find(x => String(x.cod) === i.dataset.e);
    e[i.dataset.c] = i.type === 'checkbox' ? i.checked : num(i.value); await salvarProjeto(); avisar('Espécie salva.');
  });
  document.querySelectorAll('#aba-projeto [data-rem]').forEach(b => b.onclick = async () => {
    P.especies = P.especies.filter(x => String(x.cod) !== b.dataset.rem); await salvarProjeto(); telaProjeto();
  });
}

// ----- Exportar -----
function linhasCsv(cab, linhas) { return '\uFEFF' + [cab, ...linhas].map(l => l.join(';')).join('\r\n') + '\r\n'; }
const ordenadas = () => [...S.arvores].sort((a, b) => a.plaqueta - b.plaqueta);
const nomeArq = base => `${base}_${(S.projeto.imovel || 'projeto').replace(/[^\w-]+/g, '_')}_${new Date().toISOString().slice(0, 10)}`;

function exportarArquivoInventario() {
  if (S.arvores.some(a => a.pendenteId)) return avisar('Há árvores com espécie a confirmar. Identifique antes de exportar para a SEMA.', 'erro');
  if (avisoVincular(S.arvores)) return avisar(avisoVincular(S.arvores), 'erro');
  const cab = ['COD_INVENT', 'COD_UPA', 'COD_UT', 'FAIXA', 'NUM_ARVORE', 'CATEGORIA', 'COD_ESSEN', 'CAP', 'DAP', 'ALTURA', 'VCC', 'VSC', 'AB', 'SF', 'QF', 'FINALIDADE', 'LONGITUDE(GMS)', 'LATITUDE(GMS)'];
  const linhas = ordenadas().map((a, i) => {
    const r = calcular(a), e = especie(a.codEsp) || {};
    return [i + 1, a.upa, a.ut, a.faixa, a.plaqueta, a.categoria, e.codSema || a.codEsp, a.cap, br(r.dap), br(a.altura), br(r.vcc), br(r.vsc), br(r.ab), a.sf, a.qf, a.finalidade,
      r.geo ? CALC.gms(r.geo.lon) : '', r.geo ? CALC.gms(r.geo.lat) : ''];
  });
  baixar(nomeArq('ArquivoInventario') + '.csv', linhasCsv(cab, linhas));
}

function exportarFicha() {
  const cab = ['Talhão', 'Faixa', 'Árvore', 'Tipo', 'Destinação', 'Cod_Esp', 'Nome_Vulgar', 'Nome_Cientifico', 'CAP', 'Altura', 'Classe', 'Sanidade', 'DIF', 'DLEF', 'Vol_C_Casca', 'Vol_S_Casca', 'Área_Basal', 'Coord_X_E', 'Coord_Y_N', 'Cod_SEMA', 'GPS_Lat', 'GPS_Lon', 'GPS_Precisao', 'Equipe', 'Obs', 'Cod_Campo', 'Nome_Campo'];
  const linhas = ordenadas().map(a => {
    const r = calcular(a), e = especie(a.codEsp) || {};
    return [a.ut, a.faixa, a.plaqueta, categoria(a.categoria)?.tipo, a.categoria, a.codEsp, e.nome, e.cientifico, a.cap, br(a.altura), a.qf, a.sf, br(a.x), br(a.y),
      br(r.vcc), br(r.vsc), br(r.ab), r.calc ? br(r.calc.E, 3) : '', r.calc ? br(r.calc.N, 3) : '', e.codSema,
      a.gpsLat != null ? br(a.gpsLat, 7) : '', a.gpsLon != null ? br(a.gpsLon, 7) : '', a.gpsPrec ?? '', a.equipe, (a.obs || '').replace(/;/g, ','), a.codCampo ?? '', a.codCampo != null ? CAMPO.item(S.projeto.listaCampo, a.codCampo)?.nome || '' : ''];
  });
  baixar(nomeArq('Ficha_de_Campo') + '.csv', linhasCsv(cab, linhas));
}

function exportarKml() {
  const cores = { 'Corte': 'ff0000ff', 'Remanescente': 'ff00aa00', 'Porta Sementes': 'ff00ccff', 'Proibida de corte': 'ffff00ff' };
  const estilos = CATEGORIAS.map(c => `<Style id="c${c.tipo}"><IconStyle><color>${cores[c.nome]}</color><scale>0.6</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>`).join('');
  const marcas = ordenadas().map(a => {
    const r = calcular(a); if (!r.geo) return '';
    return `<Placemark><name>${a.plaqueta}</name><styleUrl>#c${categoria(a.categoria)?.tipo}</styleUrl><description>${esc(especie(a.codEsp)?.nome)} | ${a.categoria} | CAP ${a.cap} | H ${a.altura} | VCC ${br(r.vcc, 3)}</description><Point><coordinates>${r.geo.lon.toFixed(7)},${r.geo.lat.toFixed(7)},0</coordinates></Point></Placemark>`;
  }).join('\n');
  baixar(nomeArq('Arvores') + '.kml', `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(S.projeto.imovel)}</name>${estilos}\n${marcas}</Document></kml>`, 'application/vnd.google-earth.kml+xml');
}

function exportarCubagem() {
  const max = Math.max(0, ...S.cubagens.map(c => c.diametros.length));
  const dcol = Array.from({ length: max }, (_, i) => 'D' + (2 * i + 1));
  const cab = ['FAIXA', 'NUM_ARVORE', 'NM_POPULAR', 'CAP', 'ALTURA', 'DAP', 'comp torra', 'DP', 'CP', ...dcol, 'VR', 'VC', 'FF'];
  const linhas = S.cubagens.sort((a, b) => a.nome.localeCompare(b.nome)).map(c => [c.faixa, c.plaqueta, c.nome, c.cap, br(c.altura), br(CALC.dap(c.cap)), br(c.comprimento), br(c.dp, 2), br(c.ponta),
    ...dcol.map((_, i) => br(c.diametros[i])), br(c.vr), br(c.vc), br(c.ff)]);
  baixar(nomeArq('Cubagem_FF') + '.csv', linhasCsv(cab, linhas));
}

function exportarResumoUt() {
  const g = {};
  S.arvores.forEach(a => {
    const k = `${a.upa};${a.ut}`; g[k] = g[k] || { n: 0, corte: 0, rem: 0, ps: 0, vCorte: 0, vRem: 0 };
    const r = calcular(a), x = g[k]; x.n++;
    if (a.categoria === 'Corte') { x.corte++; x.vCorte += r.vcc || 0; } else if (a.categoria === 'Remanescente') { x.rem++; x.vRem += r.vcc || 0; } else if (a.categoria === 'Porta Sementes') x.ps++;
  });
  const linhas = Object.entries(g).map(([k, x]) => [...k.split(';'), x.n, x.corte, x.rem, x.ps, br(x.vCorte, 3), br(x.vRem, 3)]);
  baixar(nomeArq('Resumo_UT') + '.csv', linhasCsv(['UPA', 'UT', 'Árvores', 'Corte', 'Remanescente', 'Porta Sementes', 'VCC corte (m³)', 'VCC remanescente (m³)'], linhas));
}

async function exportarBackup() {
  const dados = { tipo: 'inventario100-backup', versao: 1, data: new Date().toISOString(), equipe: S.sessao.equipe, projeto: S.projeto, arvores: S.arvores, cubagens: S.cubagens, referencias: S.referencias, trilhas: S.trilhas, fotos: S.fotosMapa, parcelas: S.parcelas, amostras: S.amostras, ...(await exDadosBackup()), usuarios: await AUTH.usuarios(), exportadoPor: S.usuario?.login };
  baixar(nomeArq('Backup_' + (S.sessao.equipe || 'aparelho').replace(/[^\w-]+/g, '_')) + '.txt', JSON.stringify(dados), 'text/plain');
}

async function importarBackup(input, substituirProjeto) {
  return importarBackupDados(lerPacote(await lerArquivoTexto(input)), substituirProjeto);
}
// Sem projeto nem árvores: a configuração do backup pode entrar sem perguntar, porque não troca nada.
const aparelhoVazio = () => !S.arvores.length && !S.projeto.imovel && !(S.projeto.faixas || []).length;
async function importarBackupDados(d, substituirProjeto) {
  if (d.tipo === 'inventario100-usuarios') return `${await AUTH.mesclar(d.usuarios)} usuários importados/atualizados.`;
  if (d.tipo !== 'inventario100-backup') throw new Error('Arquivo não é um backup do app.');
  if (d.usuarios) await AUTH.mesclar(d.usuarios);
  if (substituirProjeto) { const lista = S.projeto.listaCampo; S.projeto = { ...PROJETO_PADRAO(), ...d.projeto }; S.projeto.listaCampo = CAMPO.mesclarLista(lista, S.projeto.listaCampo); await salvarProjeto(); }
  let novas = 0;
  for (const a of d.arvores) { const aqui = S.arvores.find(x => x.id === a.id); if (!aqui) novas++; await DB.salvar('arvores', CAMPO.mesclar(aqui, a)); }
  for (const c of d.cubagens || []) await DB.salvar('cubagens', c);
  for (const r of d.referencias || []) await DB.salvar('referencias', r);
  for (const t of d.trilhas || []) await DB.salvar('trilhas', t);
  S.trilhas = await DB.listar('trilhas');
  for (const f of d.fotos || []) await DB.salvar('fotos', f);
  S.fotosMapa = await DB.listar('fotos');
  for (const p of d.parcelas || []) await DB.salvar('parcelas', REMED.mesclarParcela(S.parcelas.find(x => x.id === p.id), p));
  for (const a of d.amostras || []) await DB.salvar('amostras', REMED.mesclarAmostra(S.amostras.find(x => x.id === a.id), a));
  S.parcelas = await DB.listar('parcelas'); S.amostras = await DB.listar('amostras');
  S.referencias = await DB.listar('referencias');
  S.arvores = await DB.listar('arvores'); S.cubagens = await DB.listar('cubagens');
  await aplicarVinculos();
  await refletirPrimeira();
  await exImportarBackup(d);
  const dups = plaquetasDuplicadas();
  return `Backup de ${d.equipe || 'outro aparelho'} importado: ${resumoColeta(d)}. Árvores novas do inventário: ${novas}.` + (dups.length ? ` Atenção: plaquetas repetidas ${dups.join(', ')}.` : '');
}

// "12 árvores do inventário, 13 árvores de parcelas em 1 parcela..." (aparelho ou arquivo de backup)
function resumoColeta(d) {
  const n = (l, um, varios) => { const q = (l || []).length; return q ? `${q} ${q === 1 ? um : varios}` : ''; };
  return [n(d.arvores, 'árvore do inventário', 'árvores do inventário'), n(d.amostras, 'árvore de parcela', 'árvores de parcelas'), n(d.parcelas, 'parcela', 'parcelas'),
    n(d.cubagens, 'cubagem', 'cubagens'), n(d.trilhas, 'trilha', 'trilhas')].filter(Boolean).join(', ') || 'nenhum dado coletado';
}

// Botão de exportação: nunca fica sem resposta. Avisa quando não há árvore do inventário 100% e quando dá erro.
const exportarCom = (fn, soInventario) => async () => {
  if (soInventario && !S.arvores.length) return avisar('Este aparelho não tem árvores do inventário 100%.' + (S.amostras.length ? ' As árvores das parcelas saem no backup e nas planilhas de parcelas.' : ''), 'erro');
  try { await fn(); } catch (e) { console.error(e); avisar('Não foi possível gerar o arquivo: ' + (e?.message || e), 'erro'); }
};

function telaExportar() {
  const dups = plaquetasDuplicadas();
  const pend = S.arvores.filter(a => a.pendenteId).length;
  $('#aba-exportar').innerHTML = `
    ${pend ? `<div class="erro">${pend} árvores com espécie a confirmar (aba Identificar).</div>` : ''}
    ${avisoVincular(S.arvores) ? `<div class="erro">${avisoVincular(S.arvores)}</div>` : ''}
    ${dups.length ? `<div class="erro">Plaquetas repetidas (${dups.join(', ')}). Corrija antes de enviar à SEMA.</div>` : ''}
    <h3>Mandar a coleta para o escritório</h3>
    <p class="dica">Neste aparelho: ${resumoColeta(S)}. O backup leva toda a coleta. Faça no fim de cada dia e mande por WhatsApp ou e-mail. Os dados continuam no celular.</p>
    <button class="principal" id="x-backup">Exportar backup deste aparelho</button>
    <h3>Arquivos do projeto</h3>
    <button class="grande" id="x-inv">ArquivoInventario.csv (SEMA)</button>
    <button class="grande" id="x-ficha">Ficha de Campo (.csv para Excel)</button>
    <button class="grande" id="x-kml">Árvores no mapa (.kml)</button>
    <button class="grande" id="x-resumo">Resumo por UT (.csv)</button>
    <button class="grande" id="x-cub">Cubagem e fator de forma (.csv)</button>
    <button class="grande" id="x-kmz">Trilhas, árvores e faixas (.kmz)</button>
    <button class="grande" id="x-shape">Árvores em shapefile — modelo SEMA INVENTARIO (.zip)</button>
    <button class="grande" id="x-diag">Diagnóstico: porta-sementes e densidade por espécie (.xlsx)</button>
    <button class="grande" id="x-prim">Planilha primitiva (.xlsx)</button>
    <button class="grande" id="x-parc">${S.projeto.tipoProjeto === 'PMFS' ? 'Parcelas permanentes' : 'Parcelas amostrais'} — planilha SIMLAM (.xlsx)</button>
    <button class="grande" id="x-parcxy">Árvores das parcelas com X, Y e coordenada (.xlsx)</button>
    ${S.parcelas.some(p => REMED.ultimaMedicao(p) > 1) ? '<button class="grande" id="x-remed">Remedição das parcelas: crescimento, mortas e ingressos (.xlsx)</button>' : ''}
    ${S.projeto.tipoProjeto === 'PEF' ? '<button class="grande" id="x-estat">Relatório estatístico do inventário amostral (.xlsx)</button>' : ''}
    <h3>Juntar dados das equipes (escritório)</h3>
    <p class="dica">Importe aqui o backup que cada celular mandou.</p>
    <input type="file" id="x-importar">
    <label class="confirma"><input type="checkbox" id="x-subst"> Usar também a configuração do projeto do backup (faixas, espécies, UPAs)</label>
    ${S.usuario?.papel === 'admin' ? `<h3>Limpar aparelho</h3>
    <button class="perigo" id="x-limpar">Apagar todas as árvores deste aparelho</button>` : ''}`;
  // as funções com o parâmetro soGerar não podem receber o evento do clique: ele valeria como "só gerar" e nada seria salvo
  for (const [id, fn, soInventario] of [['x-backup', exportarBackup], ['x-inv', exportarArquivoInventario, true], ['x-ficha', exportarFicha, true], ['x-kml', exportarKml, true], ['x-resumo', exportarResumoUt, true],
    ['x-cub', exportarCubagem], ['x-kmz', exportarKmz], ['x-shape', exportarShapeSema, true], ['x-diag', () => exportarDiagnostico(), true], ['x-prim', () => exportarPrimitiva(), true],
    ['x-parc', () => exportarParcelasSimlam()], ['x-parcxy', exportarAmostrasXY], ['x-remed', exportarRemedicao], ['x-estat', exportarEstatistica]]) if ($('#' + id)) $('#' + id).onclick = exportarCom(fn, soInventario);
  $('#x-importar').onchange = async e => { try { avisar(await importarBackup(e.target, $('#x-subst').checked)); telaExportar(); } catch (err) { avisar(err.message, 'erro'); } };
  if ($('#x-limpar')) $('#x-limpar').onclick = async ev => {
    if (!S.confirmaLimpar) { S.confirmaLimpar = true; ev.target.textContent = 'Toque de novo para confirmar (faça o backup antes!)'; return; }
    S.confirmaLimpar = false; await DB.limpar('arvores'); await DB.limpar('cubagens'); S.arvores = []; S.cubagens = []; avisar('Aparelho limpo.'); telaExportar();
  };
}

// ---------- início ----------
async function iniciar() {
  S.projeto = { ...PROJETO_PADRAO(), ...(await DB.obterConfig('projeto') || {}) };
  S.sessao = { ...S.sessao, ...(await DB.obterConfig('sessao') || {}) };
  S.arvores = await DB.listar('arvores'); S.cubagens = await DB.listar('cubagens'); S.referencias = await DB.listar('referencias');
  S.trilhas = await DB.listar('trilhas'); S.fotosMapa = await DB.listar('fotos'); S.mapa = await DB.obterConfig('mapa') || null;
  S.parcelas = await DB.listar('parcelas'); S.amostras = await DB.listar('amostras');
  await aplicarVinculos();
  document.querySelector('nav').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.aba === 'identificar') S.botanica = null; mostrarAba(b.dataset.aba); };
  if ('serviceWorker' in navigator && location.protocol !== 'file:' && !NATIVO && !DESKTOP) navigator.serviceWorker.register('sw.js');
  ligarInstalacao();
  const sessao = await AUTH.atual();
  if (sessao) await aposLogin(sessao); else await telaLogin();
  ligarArquivoRecebido();
}

async function aposLogin(sessao) {
  S.usuario = sessao; S.sessao.equipe = sessao.nome; await DB.salvarConfig('sessao', S.sessao);
  mostrarUsuarioNoTopo();
  await exCarregar(); exAvisoRede();
  // na exploração, quem tem função de exploração abre direto na aba dela
  mostrarAba(sessao.funcao ? 'exploracao' : S.mapa ? 'mapa' : 'coleta');
  const espera = S.pacoteEspera; S.pacoteEspera = null;
  if (espera) await receberPacote(espera).catch(e => avisar(e.message, 'erro'));
}

if (typeof window !== 'undefined') window.addEventListener('DOMContentLoaded', iniciar);

// Instalação como app (celular e computador)
function ligarInstalacao() {
  const btn = document.getElementById('btn-instalar'), dica = document.getElementById('dica-instalar');
  const instalado = NATIVO || DESKTOP || matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (instalado) return;
  let evento = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evento = e; btn.hidden = false; });
  window.addEventListener('appinstalled', () => { btn.hidden = true; dica.hidden = true; });
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) btn.hidden = false;
  btn.addEventListener('click', async () => {
    if (evento) { evento.prompt(); await evento.userChoice; evento = null; btn.hidden = true; return; }
    dica.textContent = ios
      ? 'No iPhone/iPad: abra no Safari, toque em Compartilhar (quadrado com seta) e depois em "Adicionar à Tela de Início".'
      : 'Use o menu do navegador (⋮) e escolha "Instalar app" ou "Adicionar à tela inicial".';
    dica.hidden = !dica.hidden;
  });
}
