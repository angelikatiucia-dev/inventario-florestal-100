// Parcelas: permanentes (PMFS — 1 a cada 200 ha, TR 02 item 4) e amostrais para lenha
// (PEF — parcelas de lenha 10 x 100 m, erro de até 10% a 95% de probabilidade, TR 03 item 2.6 e TR 12 item 3.2).

const TIPOS_PROJETO = {
  PMFS: { nome: 'PMFS — Plano de Manejo Florestal Sustentável', tipoParcela: 'permanente' },
  PEF: { nome: 'PEF — Plano de Exploração Florestal', tipoParcela: 'amostral' },
};

const PARCELA_PADRAO = () => ({
  tipoProjeto: 'PMFS', areaPlano: 0,          // AMF (PMFS) ou área do PEF (ha)
  haPorParcela: 200,                          // PMFS: 1 parcela permanente a cada 200 ha (mínimo 1)
  parcelaLarg: 10, parcelaComp: 250,          // 10 x 250 m (ou 50 x 50 / 10 x 100 no PEF)
  capMinParcela: 31.4,                        // PMFS: DAP >= 10 cm; PEF: DAP >= 15 cm (CAP 47,1)
  ffParcela: 0.7, cascaParcela: 10, fatorSt: 1.3, erroMax: 10, volEstat: 'vcc', maxNaoIdent: 20,
});

// t de Student bicaudal, 95%
const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042];
function t95(gl) {
  if (gl < 1) return NaN;
  if (gl <= 30) return T95[gl - 1];
  const z = 1.959964, z3 = z ** 3, z5 = z ** 5, z7 = z ** 7;
  return z + (z3 + z) / (4 * gl) + (5 * z5 + 16 * z3 + 3 * z) / (96 * gl ** 2) + (3 * z7 + 19 * z5 + 17 * z3 - 15 * z) / (384 * gl ** 3);
}

// Amostragem casual simples. vols = volume (m³) de cada parcela.
function estatisticaAmostral(vols, areaParcelaHa, areaTotalHa, erroMax = 10, fatorSt = 1.3) {
  const n = vols.length;
  if (n < 2 || !areaParcelaHa) return { n, ok: false };
  const y = vols.map(v => v / areaParcelaHa);                     // m³/ha
  const media = y.reduce((s, v) => s + v, 0) / n;
  const variancia = y.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1);
  const dp = Math.sqrt(variancia), cv = media ? dp / media * 100 : 0;
  const N = areaTotalHa > 0 ? areaTotalHa / areaParcelaHa : Infinity;
  const f = n / N, finita = (1 - f) < 0.98;                       // população finita se 1 - f < 0,98
  const erroPadrao = dp / Math.sqrt(n) * (finita ? Math.sqrt(1 - f) : 1);
  const t = t95(n - 1), erroAbs = t * erroPadrao, erroRel = media ? erroAbs / media * 100 : Infinity;
  // intensidade necessária: menor n em que t(n-1)²·CV² / (E² + t²·CV²/N) <= n
  let nNec = 2;
  for (; nNec < 100000; nNec++) {
    const tt = t95(nNec - 1), a = tt * tt * cv * cv;
    if ((finita ? a / (erroMax * erroMax + a / N) : a / (erroMax * erroMax)) <= nNec) break;
  }
  return {
    ok: true, n, N, f, finita, media, variancia, dp, cv, t, erroPadrao, erroAbs, erroRel,
    icMin: media - erroAbs, icMax: media + erroAbs,
    total: areaTotalHa ? media * areaTotalHa : null, totalMin: areaTotalHa ? (media - erroAbs) * areaTotalHa : null, totalMax: areaTotalHa ? (media + erroAbs) * areaTotalHa : null,
    mediaSt: media * fatorSt, totalSt: areaTotalHa ? media * areaTotalHa * fatorSt : null,
    atende: erroRel <= erroMax, nNecessario: nNec, faltam: Math.max(0, nNec - n),
  };
}

function parcelasNecessarias(P) {
  if (P.tipoProjeto !== 'PMFS') return null;
  return Math.max(1, Math.ceil((+P.areaPlano || 0) / (+P.haPorParcela || 200)));
}

function volumeAmostra(a, P) {
  const dap = CALC.dap(a.cap), ab = CALC.ab(dap), vcc = ab * (a.altura || 0) * (+P.ffParcela || 0.7);
  return { dap, ab, vcc, vsc: vcc * (1 - (+P.cascaParcela || 0) / 100) };
}

function resumoParcela(p, P) {
  const arv = S.amostras.filter(a => a.parcelaId === p.id && (a.medicao || 1) === (p.medicaoAtual || 1));
  const v = arv.map(a => volumeAmostra(a, P));
  const soma = k => v.reduce((s, x) => s + x[k], 0);
  return { arv, n: arv.length, ab: soma('ab'), vcc: soma('vcc'), vsc: soma('vsc'), areaHa: (p.largura * p.comprimento) / 10000 };
}

function estatisticaProjeto() {
  const P = S.projeto;
  const ps = S.parcelas.filter(p => p.tipo === 'amostral');
  const vols = ps.map(p => resumoParcela(p, P)[P.volEstat || 'vcc']);
  const areaP = (+P.parcelaLarg * +P.parcelaComp) / 10000;
  return estatisticaAmostral(vols, areaP, +P.areaPlano, +P.erroMax || 10, +P.fatorSt || 1.3);
}

// Posição da árvore da parcela, igual à coleta: X ao longo da linha início → fim, Y para o lado (direita ou esquerda, como nas faixas).
// Sem X e Y, ou sem início e fim marcados, vale a coordenada do GPS gravada na árvore.
function eixoParcela(p) {
  if (!p?.ini || !p.fim) return null;
  const z = +S.projeto.zonaUtm, a = CALC.geoParaUtm(p.ini.lat, p.ini.lon, z), b = CALC.geoParaUtm(p.fim.lat, p.fim.lon, z);
  if (CALC.distancia(a, b) < 5) return null;
  return { e0: a.E, n0: a.N, azimute: (Math.atan2(b.E - a.E, b.N - a.N) * 180 / Math.PI + 360) % 360 };
}
function posicaoAmostra(a, p) {
  const z = +S.projeto.zonaUtm, eixo = a.x != null && a.y != null ? eixoParcela(p) : null;
  const gps = a.gpsLat != null ? CALC.geoParaUtm(a.gpsLat, a.gpsLon, z) : null;
  const calc = eixo ? CALC.posicaoNaFaixa(eixo, a.x, a.y, +S.projeto.ladoY || 1) : null;
  const pos = calc || gps; if (!pos) return null;
  return { E: pos.E, N: pos.N, origem: calc ? 'X e Y' : 'GPS', geo: calc ? CALC.utmParaGeo(calc.E, calc.N, z, S.projeto.sul) : { lat: a.gpsLat, lon: a.gpsLon }, distGps: calc && gps ? CALC.distancia(calc, gps) : null };
}
// árvores da medição atual de cada parcela, com a posição
const amostrasNoMapa = () => { const ps = Object.fromEntries(S.parcelas.map(p => [p.id, p])); return S.amostras.filter(a => ps[a.parcelaId] && (a.medicao || 1) === (ps[a.parcelaId].medicaoAtual || 1)).map(a => ({ a, p: ps[a.parcelaId], pos: posicaoAmostra(a, ps[a.parcelaId]) })).filter(x => x.pos); };

// ---------- tela ----------
function telaParcelas() {
  const P = S.projeto, el = $('#aba-parcelas');
  const p = S.parcelas.find(x => x.id === S.parcelaAtual);
  if (p) return telaParcelaDetalhe(p);
  const pmfs = P.tipoProjeto === 'PMFS', nec = parcelasNecessarias(P);
  const lista = [...S.parcelas].sort((a, b) => a.numero - b.numero);
  const proximo = lista.reduce((m, x) => Math.max(m, x.numero), 0) + 1;
  let estat = '';
  if (!pmfs) {
    const e = estatisticaProjeto();
    estat = e.ok ? `<h3>Estatística (lenha, ${P.volEstat === 'vsc' ? 'VSC' : 'VCC'})</h3>
      <table class="lista"><tbody>
      <tr><td>Parcelas medidas (n)</td><td>${e.n}</td></tr>
      <tr><td>Média</td><td>${br(e.media, 3)} m³/ha · ${br(e.mediaSt, 3)} st/ha</td></tr>
      <tr><td>Variância · desvio-padrão</td><td>${br(e.variancia, 3)} · ${br(e.dp, 3)}</td></tr>
      <tr><td>Coeficiente de variação</td><td>${br(e.cv, 2)}%</td></tr>
      <tr><td>t de Student (95%, ${e.n - 1} gl)</td><td>${br(e.t, 3)}</td></tr>
      <tr><td>Erro-padrão da média</td><td>${br(e.erroPadrao, 3)} m³/ha ${e.finita ? '(pop. finita)' : ''}</td></tr>
      <tr><td>Erro de amostragem</td><td class="${e.atende ? 'bom' : 'ruim'}"><b>${br(e.erroRel, 2)}%</b> (${br(e.erroAbs, 3)} m³/ha) — limite ${P.erroMax}%</td></tr>
      <tr><td>Intervalo de confiança (ha)</td><td>${br(e.icMin, 3)} a ${br(e.icMax, 3)} m³/ha</td></tr>
      ${e.total != null ? `<tr><td>Volume total (${br(+P.areaPlano, 2)} ha)</td><td>${br(e.total, 2)} m³ · ${br(e.totalSt, 2)} st<br><small>IC ${br(e.totalMin, 2)} a ${br(e.totalMax, 2)} m³</small></td></tr>` : ''}
      <tr><td>Parcelas necessárias</td><td class="${e.atende ? 'bom' : 'ruim'}">${e.nNecessario}${e.faltam ? ` (faltam ${e.faltam})` : ' ✓'}</td></tr>
      </tbody></table>
      ${!e.atende ? `<div class="erro">Erro acima de ${P.erroMax}%: instale mais ${e.faltam} parcela(s) (TR 03, item 2.6).</div>` : '<div class="aviso">Erro dentro do limite de 10% a 95% de probabilidade.</div>'}
      ${naoIdentHtml()}`
      : `<p class="dica">A estatística aparece com 2 parcelas ou mais.</p>`;
  }
  el.innerHTML = `
    <div class="aviso">${esc(TIPOS_PROJETO[P.tipoProjeto]?.nome || '')} · ${br(+P.areaPlano || 0, 2)} ha
      ${pmfs ? `<br>Parcelas permanentes: <b class="${lista.length >= nec ? 'bom' : 'ruim'}">${lista.filter(x => x.tipo === 'permanente').length} de ${nec}</b> (1 a cada ${P.haPorParcela} ha, mínimo 1)` : `<br>Parcelas amostrais para lenha, DAP ≥ ${br(P.capMinParcela / Math.PI, 0)} cm`}
      ${!+P.areaPlano && S.usuario?.papel === 'admin' ? '<br><small>Informe a área na aba Projeto.</small>' : ''}</div>
    ${estat}
    <h3>Parcelas</h3>
    <table class="lista"><thead><tr><th>Nº</th><th>UT</th><th>Árv.</th><th>${pmfs ? 'AB m²' : 'VCC m³'}</th><th>GPS</th></tr></thead><tbody>
    ${lista.map(x => { const r = resumoParcela(x, P), m = x.medicaoAtual || 1, falta = m > 1 ? r.arv.filter(REMED.pendente).length : 0; return `<tr data-abrir="${x.id}" class="clicavel"><td><b>${x.numero}</b>${m > 1 ? ` <small>${m}ª med.</small>` : ''}</td><td>${esc(x.ut ?? '')}</td><td>${falta ? `${r.n - falta} de ${r.n}` : r.n}</td><td>${pmfs ? br(r.ab, 3) : br(r.vcc, 3)}</td><td>${x.ini && x.fim ? '✓' : x.ini ? 'início' : '—'}</td></tr>`; }).join('')}
    </tbody></table>
    ${pmfs ? htmlFicha() : ''}
    <h3>Nova parcela</h3>
    <div class="linha3"><label>Número<input id="pp-num" type="number" inputmode="numeric" value="${proximo}"></label>
    <label>UPA<input id="pp-upa" type="number" inputmode="numeric" value="${S.sessao.upa}"></label>
    <label>UT<input id="pp-ut" type="number" inputmode="numeric" value="${S.sessao.ut}"></label></div>
    <div class="linha2"><label>Largura (m)<input id="pp-larg" type="number" value="${P.parcelaLarg}"></label>
    <label>Comprimento (m)<input id="pp-comp" type="number" value="${P.parcelaComp}"></label></div>
    <button class="principal" id="pp-criar">Criar parcela ${proximo}</button>`;
  document.querySelectorAll('[data-abrir]').forEach(tr => tr.onclick = () => { S.parcelaAtual = tr.dataset.abrir; S.amostraEditando = null; S.ingresso = false; telaParcelas(); });
  if (pmfs) ligarFicha();
  $('#pp-criar').onclick = async () => {
    const numero = num($('#pp-num').value);
    if (!numero) return avisar('Informe o número da parcela.', 'erro');
    if (S.parcelas.some(x => x.numero === numero)) return avisar(`A parcela ${numero} já existe.`, 'erro');
    const nova = { id: uid(), numero, tipo: TIPOS_PROJETO[P.tipoProjeto].tipoParcela, upa: num($('#pp-upa').value), ut: num($('#pp-ut').value),
      largura: num($('#pp-larg').value) || 10, comprimento: num($('#pp-comp').value) || 250, ini: null, fim: null, medicaoAtual: 1,
      medicoes: [{ n: 1, data: new Date().toISOString().slice(0, 10), fase: P.tipoProjeto === 'PMFS' ? 'Antes da exploração' : 'Inventário' }],
      coletor: S.usuario?.login, criadoEm: new Date().toISOString() };
    if (nova.largura * nova.comprimento < 2500 && P.tipoProjeto === 'PMFS') avisar('Atenção: parcela permanente precisa de no mínimo 0,25 ha (TR 02, 4.6).', 'erro');
    await DB.salvar('parcelas', nova); S.parcelas.push(nova); S.parcelaAtual = nova.id; telaParcelas();
  };
}

function naoIdentHtml() {
  const P = S.projeto, todas = S.amostras.filter(a => S.parcelas.find(p => p.id === a.parcelaId)?.tipo === 'amostral');
  if (!todas.length) return '';
  const ni = todas.filter(a => !a.codEsp).length, pct = ni / todas.length * 100;
  return pct > (+P.maxNaoIdent || 20) ? `<div class="erro">${br(pct, 1)}% dos indivíduos sem identificação (máximo ${P.maxNaoIdent}%, TR 03 2.6.2 m).</div>`
    : `<p class="dica">Não identificados: ${br(pct, 1)}% (máximo ${P.maxNaoIdent}%).</p>`;
}

function telaParcelaDetalhe(p) {
  const P = S.projeto, el = $('#aba-parcelas'), pmfs = p.tipo === 'permanente';
  const r = resumoParcela(p, P), med = p.medicaoAtual || 1;
  const todas = S.amostras.filter(a => a.parcelaId === p.id);
  const prox = REMED.proximoNumero(todas);   // número de árvore morta ou cortada não volta a ser usado
  const ed = S.amostraEditando;
  // da 2ª medição em diante: as árvores da anterior já estão na lista e só recebem a medida nova
  // 1ª medição que veio da ficha (ou que já tem a 2ª aberta): dá para corrigir, incluir a árvore que faltou e marcar a não encontrada
  const primeira = pmfs && med === 1 && (REMED.ultimaMedicao(p) > 1 || todas.some(a => a.daFicha));
  const rem = pmfs && med > 1, remed = !!(ed && ed.origem), porId = rem || remed ? amostrasPorId() : {}, ant = remed ? REMED.anterior(porId, ed) : null;
  const rs = rem ? REMED.resumo(S.amostras, p, med) : null, semForm = (rem || primeira) && !ed && !S.ingresso, anos = ant ? REMED.anosEntre(p, ant.medicao || 1, med) : null;
  const opcoesEsp = S.projeto.especies.map(e => `<option value="${esc(rotuloEsp(e))}">`).join('');
  const pt = q => q ? `${gmsSimlam(q.lat, 'lat')} ${gmsSimlam(q.lon, 'lon')} <small>${q.prec == null ? 'da ficha' : `±${Math.round(q.prec)} m`}</small>` : '<i>não marcado</i>';
  const txtSalvar = remed ? (r.arv.some(a => REMED.pendente(a) && a.id !== ed.id) ? 'Salvar e ir para a próxima' : 'Salvar') : ed ? 'Salvar alterações' : 'Salvar árvore na parcela';
  const medidas = `<div class="linha2"><label>CAP (cm)<input id="pa-cap" type="number" inputmode="decimal" value="${ed?.cap ?? ''}" ${ant ? `placeholder="antes ${br(ant.cap)}"` : ''}></label>
    <label>Altura (m)<input id="pa-alt" type="number" inputmode="decimal" value="${ed?.altura ?? ''}" ${ant?.altura ? `placeholder="antes ${br(ant.altura)}"` : ''}></label></div>`;
  el.innerHTML = `
    <button class="link" id="pd-voltar">← todas as parcelas</button>
    <h3>Parcela ${p.numero} · ${pmfs ? 'permanente' : 'amostral (lenha)'}</h3>
    <div class="calc">UPA ${esc(p.upa ?? '')} · UT ${esc(p.ut ?? '')} · ${p.largura} × ${p.comprimento} m (${br(r.areaHa, 4)} ha)<br>
      ${r.n} árvores · AB ${br(r.ab, 3)} m² · VCC ${br(r.vcc, 3)} m³ · VSC ${br(r.vsc, 3)} m³ · ${br(r.vcc / r.areaHa, 2)} m³/ha${pmfs ? '' : ` · ${br(r.vcc / r.areaHa * P.fatorSt, 2)} st/ha`}</div>
    <div class="linha2"><div><div class="rotulo">Início</div>${pt(p.ini)}<br><button id="pd-ini">📍 Marcar início no GPS</button></div>
    <div><div class="rotulo">Fim</div>${pt(p.fim)}<br><button id="pd-fim">📍 Marcar fim no GPS</button></div></div>
    <div class="gps" id="pd-gps"></div>
    ${pmfs ? `<div class="linha2"><label>Medição<select id="pd-med">${(p.medicoes || []).map(m => `<option value="${m.n}" ${m.n === med ? 'selected' : ''}>${m.n}ª — ${esc(m.fase)} (${esc(m.data)})</option>`).join('')}</select></label>
      <button id="pd-novamed">+ Nova medição</button></div>
      <p class="dica">1ª antes da exploração, 2ª logo após, 3ª três anos depois e depois a cada 5 anos (TR 02, 4.8).</p>` : ''}
    ${rem ? `<h3>${med}ª medição</h3>
      <div class="cartoes"><div><b>${rs.anteriores - rs.faltam} de ${rs.anteriores}</b>árvores remedidas</div><div><b>${rs.ingressos}</b>árvores novas</div><div><b>${rs.mortas + rs.cortadas + rs.naoAchadas}</b>mortas, cortadas ou não encontradas</div></div>
      ${ed || S.ingresso ? '' : `${rs.faltam ? `<button class="principal" id="pd-proxima">${rs.faltam === rs.anteriores ? 'Começar a remedir' : `Continuar a remedir (faltam ${rs.faltam})`}</button>` : `<div class="aviso">Todas as árvores da medição anterior já foram conferidas.</div>`}
      <button class="grande" id="pd-ingresso">+ Árvore nova (ingresso)</button>
      <button class="grande" id="pd-corrigir">✎ Corrigir a 1ª medição (nome, CAP, altura, incluir árvore)</button>`}
      ${!rs.ingressos && rs.faltam === rs.anteriores && med === REMED.ultimaMedicao(p) && !ed && !S.ingresso ? '<button class="link perigo" id="pd-apagarmed">Apagar esta medição (nada foi lançado)</button>' : ''}` : ''}
    ${primeira ? `<h3>Corrigir a 1ª medição</h3>
      <p class="dica">Toque em "editar" na árvore para mudar nome, CAP ou altura, ou para marcar como não encontrada. O valor antigo da ficha fica guardado, e nome, número e posição mudam também nas medições seguintes.</p>
      ${semForm ? `<button class="grande" id="pd-ingresso">+ Incluir árvore que faltou na 1ª medição</button>${REMED.ultimaMedicao(p) > 1 ? `<button class="principal" id="pd-voltarmed">Voltar para a ${REMED.ultimaMedicao(p)}ª medição</button>` : ''}` : ''}` : ''}
    <div id="pa-form" ${semForm ? 'hidden' : ''}>
    <h3>${remed ? `Árvore ${esc(ed.plaqueta)} · ${esc(nomeAmostra(ed))}` : ed ? `Editando árvore ${ed.plaqueta}` : rem ? 'Árvore nova (ingresso)' : primeira ? 'Incluir árvore na 1ª medição' : 'Árvore da parcela'}</h3>
    ${primeira && ed?.ficha ? `<div class="calc">Na ficha original: ${esc(nomeAmostra(ed.ficha))} · CAP ${br(ed.ficha.cap) || 'sem dado'} · altura ${br(ed.ficha.altura) || 'sem dado'}</div>` : ''}
    ${remed ? `<div class="calc">${ant ? `Medição anterior (${ant.medicao || 1}ª): <b>CAP ${br(ant.cap)}</b> · <b>altura ${br(ant.altura) || 'sem dado'}</b>` : 'Sem medida anterior'}${ed.x != null && ed.y != null ? `<br>Fica em X ${br(ed.x)} · Y ${br(ed.y)}` : ''}${ant?.obs ? `<br>Obs. anterior: ${esc(ant.obs)}` : ''}${(ant?.medicao || 1) === 1 && ant ? '<br><button class="link" id="pa-corrigir">✎ corrigir a 1ª medição desta árvore</button>' : ''}</div>`
      : rem ? `<p class="dica">Só para árvore que não estava na medição anterior e agora alcançou CAP ${br(P.capMinParcela, 1)} cm.</p>` : ''}
    ${remed ? '<details class="camadas" id="pa-mais"><summary>Corrigir número, espécie ou posição</summary>' : ''}
    <div class="linha2"><label>Nº na parcela<input id="pa-plaq" type="number" inputmode="numeric" value="${ed ? ed.plaqueta : prox}"></label>
    ${pmfs ? `<label>Plaqueta do IF 100% (se tiver)<input id="pa-plaqif" type="number" inputmode="numeric" value="${ed?.plaquetaIf ?? ''}"></label>` : `<label>Subparcela<input id="pa-sub" type="number" inputmode="numeric" value="${ed?.sub ?? ''}"></label>`}</div>
    <label>Espécie<input id="pa-esp" autocomplete="off" placeholder="código da equipe, nome ou código SEMA (em branco = não identificada)" value="${esc(textoEspecie(ed) || (primeira && ed?.nomeFicha) || '')}"></label>
    ${remed ? '' : medidas}
    <div class="linha2"><label>X ao longo da parcela (m)<input id="pa-x" type="number" inputmode="decimal" value="${ed?.x ?? ''}"></label>
    <label>Y lateral (m)<input id="pa-y" type="number" inputmode="decimal" value="${ed?.y ?? ''}"></label></div>
    <div class="gps" id="pa-gps"></div>
    ${remed ? '</details>' + medidas : ''}
    ${pmfs ? `<div class="rotulo">${remed ? 'Situação' : 'Sanidade'}</div><div class="botoes" id="pa-sf">${[[1, 'Sadia'], [2, 'Doente'], [3, 'Muito doente'], [9, 'Morta'], ...(remed ? [['cortada', 'Cortada'], ['naoachada', 'Não encontrada']] : primeira ? [['naoachada', 'Não encontrada']] : [])].map(([v, t]) => `<button data-v="${v}" class="${(SAIDAS[ed?.saida] && ed.saida !== 'morta' ? ed.saida : ed?.sf ?? 1) == v ? 'sel' : ''}">${t}</button>`).join('')}</div>` : ''}
    <label>Observação<input id="pa-obs" value="${esc(ed?.obs ?? '')}"></label>
    <div id="pa-res" class="resultado"></div>
    <button class="principal" id="pa-salvar">${txtSalvar}</button>
    ${remed ? `<button id="pa-pular">Pular esta</button> ${REMED.pendente(ed) ? '' : ' <button class="link perigo" id="pa-limpar">apagar a medida</button>'}` : ''}
    ${ed || rem || primeira ? `<button class="link" id="pa-cancelar">${rem || primeira ? 'voltar para a lista' : 'cancelar edição'}</button>` : ''}
    </div>
    <h3>Árvores (${r.n})</h3>
    <button id="pd-mapa">🗺 Ver a parcela no mapa</button>
    ${rem ? tabelaRemedicao(r.arv, porId) : `<table class="lista"><thead><tr><th>Nº</th><th>Espécie</th><th>CAP</th><th>H</th><th>VCC</th><th>X / Y</th><th>GPS</th><th></th></tr></thead><tbody>
    ${[...r.arv].sort((a, b) => a.plaqueta - b.plaqueta).map(a => `<tr><td>${a.plaqueta}</td><td>${esc(nomeAmostra(a))}${a.incluida ? ' <span class="selo">incluída</span>' : a.corrigidaEm ? ' <span class="selo azul">corrigida</span>' : ''}${a.saida === 'naoachada' ? ' <span class="selo cinza">não encontrada</span>' : ''}</td><td>${br(a.cap)}</td><td>${br(a.altura)}</td><td>${br(volumeAmostra(a, P).vcc, 4)}</td><td>${a.x != null && a.y != null ? `${br(a.x)} / ${br(a.y)}` : '—'}</td><td>${a.gpsLat != null ? '✓' : '—'}</td>
      <td><button class="link" data-edam="${a.id}">editar</button> <button class="link perigo" data-delam="${a.id}">x</button></td></tr>`).join('')}
    </tbody></table>`}
    ${S.usuario?.papel === 'admin' ? `<button class="perigo" id="pd-apagar">Apagar parcela ${p.numero}</button>` : ''}`;

  // coordenada que vai na árvore: a já gravada (ao editar) ou a do GPS neste momento
  let novoGps = !(ed && ed.gpsLat != null);
  const gpsArvore = () => novoGps ? (S.gps ? { gpsLat: S.gps.lat, gpsLon: S.gps.lon, gpsPrec: S.gps.prec } : { gpsLat: ed?.gpsLat ?? null, gpsLon: ed?.gpsLon ?? null, gpsPrec: ed?.gpsPrec ?? null })
    : { gpsLat: ed.gpsLat, gpsLon: ed.gpsLon, gpsPrec: ed.gpsPrec };
  if (ed && ed.cap != null && ed.gpsLat == null) novoGps = false;   // árvore antiga sem coordenada: só grava se a pessoa pedir
  const foraXY = (x, y) => x != null && (x < 0 || x > p.comprimento) ? `X deve ficar entre 0 e ${p.comprimento} m.` : y != null && (y < 0 || y > p.largura) ? `Y deve ficar entre 0 e ${p.largura} m.` : '';
  const atual = () => {
    const cap = num($('#pa-cap').value), alt = num($('#pa-alt').value), msgs = [];
    if (cap != null && cap < P.capMinParcela) msgs.push(`<div class="${primeira ? 'alerta' : 'erro'}">CAP abaixo do mínimo de inclusão (${br(P.capMinParcela, 1)} cm = DAP ${br(P.capMinParcela / Math.PI, 0)} cm).</div>`);
    if (cap != null && cap > P.capMax) msgs.push(`<div class="alerta">CAP acima de ${P.capMax} cm. Confira.</div>`);
    if (alt != null && (alt < 2 || alt > 40)) msgs.push('<div class="alerta">Altura fora de 2 a 40 m. Confira.</div>');
    if (cap != null && ant) { REMED.conferir(ant, cap, alt, anos).forEach(t => msgs.push(`<div class="alerta">${esc(t)} Confira.</div>`)); if (cap >= ant.cap - 1) msgs.push(`<div class="calc">Cresceu ${br((cap - ant.cap) / Math.PI, 1)} cm de DAP${anos ? ` em ${br(anos, 1)} ano(s)` : ''}.</div>`); }
    if (cap != null && rem && !ed && cap > P.capMinParcela * 1.5) msgs.push('<div class="alerta">Esta árvore já é grande para ser nova. Veja se ela não está na lista da medição anterior com outro número.</div>');
    const x = num($('#pa-x').value), y = num($('#pa-y').value), pos = posicaoAmostra({ x, y, ...gpsArvore() }, p);
    if (foraXY(x, y)) msgs.push(`<div class="erro">${foraXY(x, y)}</div>`);
    else if (pos?.distGps > P.gpsTol) msgs.push(`<div class="alerta">GPS a ${br(pos.distGps, 0)} m da posição calculada por X e Y (tolerância ${P.gpsTol} m). Confira.</div>`);
    if (x != null && !remed && !eixoParcela(p)) msgs.push('<div class="alerta">Marque o início e o fim da parcela no GPS para o mapa usar X e Y. Até lá, a árvore aparece na coordenada do GPS.</div>');
    const v = cap && alt ? volumeAmostra({ cap, altura: alt }, P) : null;
    $('#pa-res').innerHTML = (v ? `<div class="calc">DAP ${br(v.dap, 1)} cm · VCC ${br(v.vcc, 4)} m³ · VSC ${br(v.vsc, 4)} m³</div>` : '') + msgs.join('');
  };
  ['#pa-cap', '#pa-alt', '#pa-x', '#pa-y'].forEach(s => $(s).oninput = atual); atual();
  ligarBuscaEspecie($('#pa-esp'));
  if ($('#pa-sf')) $('#pa-sf').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; document.querySelectorAll('#pa-sf button').forEach(x => x.classList.toggle('sel', x === b)); };
  $('#pd-voltar').onclick = () => { S.parcelaAtual = null; S.voltarPara = null; S.amostraEditando = null; S.ingresso = false; telaParcelas(); };
  const irPara = a => { S.amostraEditando = a; S.ingresso = false; telaParcelas(); $('#pa-form').scrollIntoView({ block: 'start' }); $('#pa-cap').focus({ preventScroll: true }); };
  if ($('#pd-proxima')) $('#pd-proxima').onclick = () => irPara(REMED.proxima(r.arv));
  if ($('#pd-ingresso')) $('#pd-ingresso').onclick = () => { S.ingresso = true; telaParcelas(); $('#pa-form').scrollIntoView({ block: 'start' }); };
  // vai corrigir a 1ª medição e depois volta para onde estava
  const corrigir1a = async a => { S.voltarPara = { med, id: ed?.id }; p.medicaoAtual = 1; S.amostraEditando = null; S.ingresso = false; await DB.salvar('parcelas', p); a ? irPara(a) : telaParcelas(); };
  const voltarMed = async () => {
    const v = S.voltarPara; S.voltarPara = null; p.medicaoAtual = v?.med || REMED.ultimaMedicao(p); S.amostraEditando = null; S.ingresso = false; await DB.salvar('parcelas', p);
    const a = v?.id && S.amostras.find(x => x.id === v.id); a ? irPara(a) : telaParcelas();
  };
  if ($('#pd-corrigir')) $('#pd-corrigir').onclick = () => corrigir1a();
  if ($('#pa-corrigir')) $('#pa-corrigir').onclick = () => corrigir1a(ant);
  if ($('#pd-voltarmed')) $('#pd-voltarmed').onclick = voltarMed;
  if ($('#pa-pular')) $('#pa-pular').onclick = () => { const q = REMED.proxima(r.arv, ed); q ? irPara(q) : avisar('Não falta outra árvore.'); };
  if ($('#pa-limpar')) $('#pa-limpar').onclick = async () => { const a = { ...ed, cap: null, altura: null, sf: 1, saida: null, pela1a: false, obs: '', alteradoEm: new Date().toISOString() }; await gravar(a); irPara(a); };
  if ($('#pd-apagarmed')) $('#pd-apagarmed').onclick = async ev => {
    if (ev.target.dataset.conf !== '1') { ev.target.dataset.conf = '1'; ev.target.textContent = `Toque de novo para apagar a ${med}ª medição`; return; }
    for (const a of r.arv) await DB.apagar('amostras', a.id);
    S.amostras = S.amostras.filter(a => !(a.parcelaId === p.id && (a.medicao || 1) === med)); p.medicoes = p.medicoes.filter(m => m.n !== med); p.medicaoAtual = REMED.ultimaMedicao(p); await DB.salvar('parcelas', p); telaParcelas();
  };
  const gravar = async a => { await DB.salvar('amostras', a); const i = S.amostras.findIndex(x => x.id === a.id); if (i >= 0) S.amostras[i] = a; else S.amostras.push(a); };
  const mostrarGpsP = () => {
    const g = $('#pd-gps'); if (g) g.textContent = S.gps ? `GPS: ±${Math.round(S.gps.prec)} m` : 'Aguardando GPS…';
    const h = $('#pa-gps'); if (!h) return; const c = gpsArvore(), txt = c.gpsLat != null ? `${c.gpsLat.toFixed(6)}, ${c.gpsLon.toFixed(6)} · ±${Math.round(c.gpsPrec)} m` : '';
    h.innerHTML = ed && !novoGps ? `Coordenada gravada: ${txt || 'nenhuma'} <button class="link" id="pa-regps">Usar o GPS de agora</button>` : txt ? `Coordenada da árvore: ${txt}` : '<span class="alerta">Coordenada da árvore: buscando GPS…</span>';
    if ($('#pa-regps')) $('#pa-regps').onclick = () => { if (!S.gps) return avisar('Sem sinal de GPS ainda.', 'erro'); novoGps = true; mostrarGpsP(); };
    atual();
  };
  $('#pd-mapa').onclick = () => verParcelaNoMapa(p);
  mostrarGpsP(); S.aoAtualizarGps = mostrarGpsP;
  const marcar = campo => async () => {
    if (!S.gps) return avisar('Sem sinal de GPS ainda.', 'erro');
    if (S.gps.prec > P.gpsTol) avisar(`Precisão de ±${Math.round(S.gps.prec)} m (tolerância ${P.gpsTol} m). Salvo mesmo assim.`, 'erro');
    p[campo] = { lat: S.gps.lat, lon: S.gps.lon, prec: S.gps.prec, data: new Date().toISOString() };
    await DB.salvar('parcelas', p); telaParcelas();
  };
  $('#pd-ini').onclick = marcar('ini'); $('#pd-fim').onclick = marcar('fim');
  if ($('#pd-med')) $('#pd-med').onchange = async e => { p.medicaoAtual = +e.target.value; S.voltarPara = null; S.amostraEditando = null; S.ingresso = false; await DB.salvar('parcelas', p); telaParcelas(); };
  if ($('#pd-novamed')) $('#pd-novamed').onclick = async () => {
    const falta = r.arv.filter(REMED.pendente).length, b = $('#pd-novamed');
    if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = `Abrir a ${REMED.ultimaMedicao(p) + 1}ª medição? Toque de novo${rem && falta ? ` (ainda faltam ${falta} árvores nesta)` : ''}`; return; }
    S.amostraEditando = null; S.ingresso = false; const n = await abrirMedicao(p); avisar(`${p.medicaoAtual}ª medição aberta com ${n} árvores para remedir.`); telaParcelas();
  };
  $('#pa-salvar').onclick = async () => {
    const plaqueta = num($('#pa-plaq').value), cap = num($('#pa-cap').value), altura = num($('#pa-alt').value);
    const sit = document.querySelector('#pa-sf button.sel')?.dataset.v ?? null, saida = sit === '9' ? 'morta' : SAIDAS[sit] ? sit : null;
    if (remed && saida) {   // morta, cortada ou não encontrada: não pede medida
      const a = { ...ed, cap: null, altura: null, sf: saida === 'morta' ? 9 : 1, saida, pela1a: false, obs: $('#pa-obs').value, coletor: S.usuario?.login, alteradoEm: new Date().toISOString() };
      await gravar(a); avisar(`Árvore ${a.plaqueta}: ${SAIDAS[saida]}.`); return seguir(a);
    }
    let esp = lerEspecie($('#pa-esp').value, ed || {}); if (primeira && !especie(esp.codEsp)) esp = { codEsp: '', codCampo: null, especieFixa: false };
    const codEsp = esp.codEsp;
    const nomeLivre = primeira && !codEsp ? $('#pa-esp').value.trim() : '';   // nome que não está em nenhuma lista: fica como veio da ficha
    if ($('#pa-esp').value.trim() && !codEsp && (!primeira || /^\d+$/.test(nomeLivre))) return avisar('Código não encontrado na lista da equipe.', 'erro');
    if (nomeLivre && nomeLivre !== ed?.nomeFicha && $('#pa-salvar').dataset.nome !== nomeLivre) { $('#pa-salvar').dataset.nome = nomeLivre; $('#pa-salvar').textContent = `"${nomeLivre}" não está na lista: toque de novo para usar assim`; return; }
    if (!plaqueta) return avisar('Informe o número da árvore na parcela.', 'erro');
    const mudouNum = !ed || +ed.plaqueta !== plaqueta;
    if (mudouNum && r.arv.some(a => +a.plaqueta === plaqueta && a.id !== ed?.id)) return avisar(`Já existe a árvore ${plaqueta} nesta parcela.`, 'erro');
    if (mudouNum && rem && !remed && todas.some(a => +a.plaqueta === plaqueta && a.id !== ed?.id)) return avisar(`O número ${plaqueta} já foi de outra árvore desta parcela. Use ${prox} ou outro número livre.`, 'erro');
    if (mudouNum && primeira && todas.some(a => +a.plaqueta === plaqueta)) return avisar(`O número ${plaqueta} já é de outra árvore desta parcela. Use ${prox} ou outro número livre.`, 'erro');
    if (!(primeira && ed && cap === (ed.cap ?? null) && altura === (ed.altura ?? null)) && (!cap || !altura)) return avisar('Informe CAP e altura.', 'erro');
    if (!remed && !primeira && cap < P.capMinParcela) return avisar(`CAP abaixo do mínimo de inclusão (${br(P.capMinParcela, 1)} cm).`, 'erro');
    if (codEsp && !especie(codEsp)) return avisar('Espécie não encontrada na lista da equipe nem na tabela da SEMA.', 'erro');
    const x = num($('#pa-x').value), y = num($('#pa-y').value);
    // incluída no escritório ou longe da árvore: coordenada ruim não entra
    const gps = primeira && !ed && !(S.gps?.prec <= P.gpsTol) ? { gpsLat: null, gpsLon: null, gpsPrec: null } : gpsArvore();
    if (foraXY(x, y) && !((remed || primeira) && ed && x === (ed.x ?? null) && y === (ed.y ?? null))) return avisar(foraXY(x, y), 'erro');
    const duvida = remed ? REMED.conferir(ant, cap, altura, anos) : [], chave = `${cap}|${altura}`;
    if (duvida.length && $('#pa-salvar').dataset.conferido !== chave) { $('#pa-salvar').dataset.conferido = chave; $('#pa-salvar').textContent = 'Medida conferida: toque de novo para salvar'; return avisar(duvida[0], 'erro'); }
    // árvore gravada antes de existir X e Y pode ser corrigida sem eles
    if ((x == null || y == null) && !remed && !primeira && !(ed && ed.cap != null && ed.x == null)) return avisar('Informe X e Y da árvore na parcela.', 'erro');
    if (gps.gpsLat == null && !remed && !primeira && !(ed && ed.cap != null) && $('#pa-salvar').dataset.semgps !== '1') { $('#pa-salvar').dataset.semgps = '1'; $('#pa-salvar').textContent = 'Sem GPS: toque de novo para salvar só com X e Y'; return; }
    const a = { ...(ed || { id: uid(), parcelaId: p.id, medicao: med, criadoEm: new Date().toISOString(), coletor: S.usuario?.login }),
      plaqueta, ...esp, x, y, ...gps, cap, altura, obs: $('#pa-obs').value, sf: saida === 'naoachada' ? ed?.sf || 1 : sit ? +sit : null, saida,
      ...(remed ? { coletor: S.usuario?.login, pela1a: false } : primeira ? { corrigidaEm: new Date().toISOString(), corrigidaPor: S.usuario?.login, ...(ed ? ed.incluida || ed.ficha ? {} : { ficha: REMED.identidade(ed) } : { incluida: true }) } : rem && !ed ? { ingresso: true } : {}),
      plaquetaIf: $('#pa-plaqif') ? num($('#pa-plaqif').value) : null, sub: $('#pa-sub') ? num($('#pa-sub').value) : null, alteradoEm: new Date().toISOString() };
    if (codEsp && !CAMPO.numero(codEsp) && !S.projeto.especies.find(e => String(e.cod) === codEsp)) { S.projeto.especies.push(especie(codEsp)); await salvarProjeto(); }
    if (codEsp) delete a.nomeFicha; else if (primeira) { if (nomeLivre) a.nomeFicha = nomeLivre; else delete a.nomeFicha; }
    await gravar(a); if (primeira) await refletirArvore(p, ed || a, a);
    if (primeira && S.voltarPara?.id) { avisar(`1ª medição da árvore ${plaqueta} corrigida.`); return voltarMed(); }
    avisar(`Árvore ${plaqueta} da parcela ${p.numero} salva.`); seguir(a);
  };
  // depois de salvar: na remedição vai para a próxima que falta; na ficha nova fica pronto para outra árvore
  const seguir = a => {
    const q = remed ? REMED.proxima(REMED.daMedicao(S.amostras, p, med), a) : null;
    if (q) return irPara(q);
    S.amostraEditando = null; if (remed) { S.ingresso = false; avisar('Não falta nenhuma árvore da medição anterior nesta parcela.'); }
    telaParcelas(); if (!rem && !primeira) $('#pa-cap')?.focus(); else if (!remed && S.ingresso) $('#pa-form').scrollIntoView({ block: 'start' });
  };
  if ($('#pa-cancelar')) $('#pa-cancelar').onclick = () => { if (primeira && S.voltarPara?.id) return voltarMed(); S.amostraEditando = null; S.ingresso = false; telaParcelas(); };
  document.querySelectorAll('[data-edam]').forEach(b => b.onclick = () => { irPara(S.amostras.find(a => a.id === b.dataset.edam)); });
  document.querySelectorAll('[data-delam]').forEach(b => b.onclick = async () => {
    const seg = primeira ? S.amostras.filter(a => a.origem === b.dataset.delam) : [];
    if (seg.some(a => !REMED.pendente(a) && !a.pela1a)) return avisar('Esta árvore já foi lançada na medição seguinte. Em vez de apagar, use "editar" e marque Não encontrada.', 'erro');
    if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'apagar?'; return; }
    for (const a of seg) await DB.apagar('amostras', a.id);
    S.amostras = S.amostras.filter(a => !seg.includes(a)); await DB.apagar('amostras', b.dataset.delam); S.amostras = S.amostras.filter(a => a.id !== b.dataset.delam); telaParcelas();
  });
  if ($('#pd-apagar')) $('#pd-apagar').onclick = async ev => {
    if (!S.confirmaApagarParcela) { S.confirmaApagarParcela = true; ev.target.textContent = 'Toque de novo para apagar a parcela e suas árvores'; return; }
    S.confirmaApagarParcela = false;
    for (const a of S.amostras.filter(x => x.parcelaId === p.id)) await DB.apagar('amostras', a.id);
    S.amostras = S.amostras.filter(x => x.parcelaId !== p.id); await DB.apagar('parcelas', p.id);
    S.parcelas = S.parcelas.filter(x => x.id !== p.id); S.parcelaAtual = null; telaParcelas();
  };
}

// lista da remedição: primeiro as que faltam, na ordem do X (ou do número)
function tabelaRemedicao(arv, porId) {
  const o = REMED.ordenar(arv), lista = [...o.filter(REMED.pendente), ...o.filter(a => !REMED.pendente(a))];
  return `<table class="lista"><thead><tr><th>Nº</th><th>Espécie</th><th>CAP antes</th><th>CAP agora</th><th>H antes</th><th>H agora</th><th></th></tr></thead><tbody>
    ${lista.map(a => { const q = a.origem ? REMED.anterior(porId, a) : null, falta = REMED.pendente(a), sit = a.sf === 9 ? 'morta' : SAIDAS[a.saida];
      return `<tr><td>${esc(a.plaqueta)}</td><td>${esc(nomeAmostra(a))}${a.ingresso ? ' <span class="selo">nova</span>' : ''}${a.x != null && a.y != null ? `<br><small>X ${br(a.x)} · Y ${br(a.y)}</small>` : ''}</td><td>${br(q?.cap)}</td>${sit ? `<td colspan="3">${sit}</td>` : `<td><b>${br(a.cap)}</b></td><td>${br(q?.altura)}</td><td><b>${br(a.altura)}</b></td>`}
        <td><button class="link" data-edam="${esc(a.id)}">${falta ? 'medir' : 'editar'}</button>${a.origem ? '' : ` <button class="link perigo" data-delam="${esc(a.id)}">x</button>`}</td></tr>`; }).join('')}
    </tbody></table>`;
}

// ---------- exportação ----------
function exportarAmostrasXY() {
  if (!S.amostras.length) return avisar('Nenhuma árvore de parcela cadastrada.', 'erro');
  const ps = Object.fromEntries(S.parcelas.map(p => [p.id, p])), c7 = v => v == null ? '' : +v.toFixed(7), c2 = v => v == null ? '' : +v.toFixed(2);
  const linhas = S.amostras.filter(a => ps[a.parcelaId]).sort((a, b) => ps[a.parcelaId].numero - ps[b.parcelaId].numero || (a.medicao || 1) - (b.medicao || 1) || a.plaqueta - b.plaqueta).map(a => {
    const p = ps[a.parcelaId], e = especie(a.codEsp), q = posicaoAmostra(a, p), v = a.cap && a.altura ? volumeAmostra(a, S.projeto) : {};
    return [p.numero, a.medicao || 1, a.plaqueta, a.codCampo ?? '', e?.codSema ? +e.codSema || e.codSema : '', e?.nome || a.nomeFicha || 'Não identificada', e?.cientifico || '', a.cap ?? '', c2(v.dap), a.altura ?? '', a.x ?? '', a.y ?? '',
      c2(q?.E), c2(q?.N), c7(q?.geo.lat), c7(q?.geo.lon), q?.origem || '', c7(a.gpsLat), c7(a.gpsLon), a.gpsPrec ?? '', a.obs || '', a.sf === 9 ? 'morta' : SAIDAS[a.saida] || (REMED.pendente(a) ? 'falta medir' : a.ingresso ? 'ingresso' : ''),
      a.incluida ? 'incluída depois na 1ª medição' : a.ficha ? `ficha original: nº ${a.ficha.plaqueta}, ${nomeAmostra(a.ficha)}, CAP ${br(a.ficha.cap)}, altura ${br(a.ficha.altura)}` : ''];
  });
  baixar(nomeArq('Arvores_Parcelas_XY') + '.xlsx', xlsx([{ nome: 'ARVORES', linhas: [['PARCELA', 'MEDICAO', 'ARVORE', 'COD_CAMPO', 'COD_SEMA', 'NOME_POPULAR', 'NOME_CIENTIFICO', 'CAP', 'DAP', 'ALTURA', 'X', 'Y', 'UTM_E', 'UTM_N', 'LATITUDE', 'LONGITUDE', 'POSICAO_POR', 'GPS_LAT', 'GPS_LON', 'GPS_PRECISAO', 'OBS', 'SITUACAO', 'CORRECAO'], ...linhas] }]));
}

// Planilha no modelo SIMLAM (abas COORDENADAS e AMOSTRAS), igual à PARCELA PERMANENTE.xlsx aprovada.
function xlsx(abas) {
  const xmlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const folha = linhas => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${
    linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => v == null || v === '' ? '' : typeof v === 'number' && isFinite(v)
      ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const arqs = [
    { nome: '[Content_Types].xml', dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { nome: '_rels/.rels', dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nome: 'xl/workbook.xml', dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a, i) => `<sheet name="${xmlEsc(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { nome: 'xl/_rels/workbook.xml.rels', dados: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>` },
    ...abas.map((a, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: folha(a.linhas) })),
  ];
  return new Blob([zipar(arqs)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const gmsSimlam = (v, eixo) => { // 56°3'16,178"W
  const a = Math.abs(v), g = Math.floor(a), m = Math.floor((a - g) * 60), s = ((a - g) * 60 - m) * 60;
  return `${g}°${m}'${s.toFixed(3).replace('.', ',')}"${eixo === 'lat' ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'W' : 'E')}`;
};

function exportarParcelasSimlam(soGerar) {
  const P = S.projeto, ps = [...S.parcelas].sort((a, b) => a.numero - b.numero);
  if (!ps.length) return soGerar ? null : avisar('Nenhuma parcela cadastrada.', 'erro');
  if (!soGerar && avisoVincular(S.amostras)) return avisar(avisoVincular(S.amostras), 'erro');
  const coord = [['Parcelas permanentes', 'X', 'Y', 'X', 'Y'], ...ps.map(p => [p.numero,
    p.ini ? gmsSimlam(p.ini.lon, 'lon') : '', p.ini ? gmsSimlam(p.ini.lat, 'lat') : '', p.fim ? gmsSimlam(p.fim.lon, 'lon') : '', p.fim ? gmsSimlam(p.fim.lat, 'lat') : ''])];
  if (P.tipoProjeto === 'PEF') coord[0][0] = 'Parcelas';
  const am = [['FAIXA', 'PLAQUETA', 'COD_ESP', 'NOME_POP', 'CAP', 'DAP', 'ALTURA', 'VSC', 'VCC']];
  // sem medida nesta medição (falta medir, morta, cortada, não encontrada) não vai para a SEMA
  const semMedida = ps.reduce((s, p) => s + resumoParcela(p, P).arv.filter(REMED.pendente).length, 0);
  if (semMedida && !soGerar) avisar(`${semMedida} árvore(s) ainda sem a medida nova ficaram fora da planilha.`, 'erro');
  for (const p of ps) for (const a of resumoParcela(p, P).arv.filter(a => a.cap != null).sort((x, y) => x.plaqueta - y.plaqueta)) {
    const v = volumeAmostra(a, P), e = especie(a.codEsp);
    am.push([p.numero, a.plaqueta, e ? +e.cod || e.cod : '', e ? e.nome : 'Não identificada', a.cap, v.dap, a.altura, +v.vsc.toFixed(4), +v.vcc.toFixed(4)]);
  }
  const b = xlsx([{ nome: 'COORDENADAS', linhas: coord }, { nome: 'AMOSTRAS', linhas: am }]);
  if (soGerar) return b;
  baixar(nomeArq(P.tipoProjeto === 'PMFS' ? 'PARCELA_PERMANENTE' : 'PARCELAS_AMOSTRAIS') + '.xlsx', b);
}

function exportarEstatistica() {
  const P = S.projeto, e = estatisticaProjeto();
  if (!e.ok) return avisar('São necessárias pelo menos 2 parcelas amostrais medidas.', 'erro');
  const ps = S.parcelas.filter(p => p.tipo === 'amostral').sort((a, b) => a.numero - b.numero);
  const linhas = [['Parcela', 'Área (ha)', 'Nº árvores', 'CAP médio (cm)', 'DAP médio (cm)', 'Altura média (m)', 'AB (m²)', 'VCC (m³)', 'VSC (m³)', 'VCC (m³/ha)', 'VCC (st/ha)', 'Árv./ha'],
    ...ps.map(p => { const r = resumoParcela(p, P), m = k => r.n ? r.arv.reduce((s, a) => s + (k === 'dap' ? CALC.dap(a.cap) : a[k]), 0) / r.n : 0;
      return [p.numero, +r.areaHa.toFixed(4), r.n, +m('cap').toFixed(2), +m('dap').toFixed(2), +m('altura').toFixed(2), +r.ab.toFixed(4), +r.vcc.toFixed(4), +r.vsc.toFixed(4), +(r.vcc / r.areaHa).toFixed(4), +(r.vcc / r.areaHa * P.fatorSt).toFixed(4), +(r.n / r.areaHa).toFixed(1)]; })];
  const est = [['Parâmetro', 'Valor'],
    ['Variável', P.volEstat === 'vsc' ? 'VSC (m³/ha)' : 'VCC (m³/ha)'], ['Área do plano (ha)', +P.areaPlano], ['Área da parcela (ha)', P.parcelaLarg * P.parcelaComp / 10000],
    ['Nº de parcelas (n)', e.n], ['Nº potencial de parcelas (N)', isFinite(e.N) ? +e.N.toFixed(1) : ''], ['População', e.finita ? 'finita' : 'infinita'],
    ['Média (m³/ha)', +e.media.toFixed(4)], ['Média (st/ha)', +e.mediaSt.toFixed(4)], ['Variância', +e.variancia.toFixed(4)], ['Desvio-padrão', +e.dp.toFixed(4)],
    ['Coeficiente de variação (%)', +e.cv.toFixed(2)], ['t de Student (95%)', +e.t.toFixed(3)], ['Erro-padrão da média (m³/ha)', +e.erroPadrao.toFixed(4)],
    ['Erro de amostragem absoluto (m³/ha)', +e.erroAbs.toFixed(4)], ['Erro de amostragem relativo (%)', +e.erroRel.toFixed(2)], ['Erro máximo admissível (%)', +P.erroMax],
    ['IC por ha — mínimo (m³/ha)', +e.icMin.toFixed(4)], ['IC por ha — máximo (m³/ha)', +e.icMax.toFixed(4)],
    ['Volume total (m³)', e.total != null ? +e.total.toFixed(2) : ''], ['Volume total (st)', e.totalSt != null ? +e.totalSt.toFixed(2) : ''],
    ['IC total — mínimo (m³)', e.totalMin != null ? +e.totalMin.toFixed(2) : ''], ['IC total — máximo (m³)', e.totalMax != null ? +e.totalMax.toFixed(2) : ''],
    ['Fator de forma', +P.ffParcela], ['Desconto de casca (%)', +P.cascaParcela], ['Fator m³ → st', +P.fatorSt],
    ['Parcelas necessárias', e.nNecessario], ['Atende ao erro máximo?', e.atende ? 'SIM' : 'NÃO']];
  baixar(nomeArq('Estatistica_Inventario_Amostral') + '.xlsx', xlsx([{ nome: 'ESTATISTICA', linhas: est }, { nome: 'PARCELAS', linhas }]));
}
