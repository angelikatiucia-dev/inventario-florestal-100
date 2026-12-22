// Aba "Exploração": abate, arraste, repique (toras com etiqueta QR), baldeio para a esplanada central, romaneio de carga,
// produção da equipe e monitoramento. Funciona sem internet: cada celular guarda os registros e manda o pacote ao escritório
// quando tiver rede. Os cálculos ficam em exploracao-calc.js (EXP).

const EX = { vista: null, busca: '', etapa: 'todas', perto: false, arvoreSel: null, repique: null, carga: null, doc: null, de: '', ate: '' };

// ---------- dados ----------
// completa os parâmetros que faltam sem trocar o objeto (as telas guardam referência a ele)
function exP() { const d = EXP.PARAMETROS(), e = S.projeto.explo || (S.projeto.explo = {}); for (const k in d) if (!(k in e)) e[k] = d[k];
  // 1.0.14: fórmula de volume informada pela administradora passa a ser a padrão (uma vez)
  if (!e.formulaMt) { e.formulaVolume = 'mt'; e.formulaMt = true; }
  return e; }
async function exCarregar() {
  S.eventos = await DB.listar('exploracao'); S.toras = await DB.listar('toras'); S.romaneios = await DB.listar('romaneios');
}
// árvores do inventário com volume e posição (UTM e geográfica)
function exArvores() {
  if (EX.cacheArv && EX.cacheArv.n === S.arvores && EX.cacheArv.len === S.arvores.length && EX.cacheArv.proj === S.projeto) return EX.cacheArv.lista;
  const lista = S.arvores.map(a => { const r = calcular(a); return { ...a, vcc: a.vccAprovado ?? r.vcc, vsc: a.vscAprovado ?? r.vsc, dap: r.dap, E: r.calc?.E ?? null, N: r.calc?.N ?? null, lat: r.geo?.lat ?? null, lon: r.geo?.lon ?? null }; });
  EX.cacheArv = { n: S.arvores, len: S.arvores.length, proj: S.projeto, lista }; return lista;
}
const exSit = () => EXP.situacoes(S.eventos || [], S.toras || []);
const exFuncao = () => S.usuario?.papel === 'admin' ? 'encarregado' : (S.usuario?.funcao || '');
const exPode = f => { const x = exFuncao(); return x === 'encarregado' || x === f; };
const exGps = () => S.gps ? { lat: S.gps.lat, lon: S.gps.lon, prec: S.gps.prec } : null;
const exEu = () => ({ login: S.usuario?.login || '', nome: S.usuario?.nome || '', funcao: exFuncao() });
// ----- colaboradores (comissão por m³): quem operou a motosserra, o trator do arraste ou fez o repique -----
const exColabs = ativ => (exP().colaboradores || []).filter(c => c.ativo !== false && (!ativ || c.valores?.[ativ] != null && c.valores[ativ] !== ''));
function exOperadorHtml(ativ, rotulo) {
  const cs = exColabs(ativ); if (!cs.length) return '';
  const salvo = localStorage.getItem('ex-op-' + ativ), meu = cs.find(c => c.login && c.login === S.usuario?.login);
  const sel = cs.some(c => c.id === salvo) ? salvo : meu?.id || '';
  return `<label>${rotulo}<select id="ex-op-${ativ}"><option value="">escolha…</option>${cs.map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select></label>`;
}
// guarda a escolha na hora, para não perder quando a tela é redesenhada (repique redesenha a cada campo)
if (typeof document !== 'undefined') document.addEventListener('change', e => { const id = e.target?.id || ''; if (id.startsWith('ex-op-') && e.target.value) localStorage.setItem(id, e.target.value); });
// devolve { operador, operadorNome } ou null se faltou escolher (quando há colaboradores cadastrados)
function exOperadorEscolhido(ativ, raiz = document) {
  const el = raiz.querySelector('#ex-op-' + ativ); if (!el) return {};
  if (!el.value) { avisar('Escolha o operador.', 'erro'); return null; }
  localStorage.setItem('ex-op-' + ativ, el.value);
  return { operador: el.value, operadorNome: exColabs().find(c => c.id === el.value)?.nome || '' };
}
const exNomeEsp = cod => especie(cod)?.nome || cod || '';
const exVol = v => br(v || 0, 3);
const exUtm = (lat, lon) => { const u = CALC.geoParaUtm(lat, lon, +S.projeto.zonaUtm); return [u.E, u.N]; };

async function exRegistrar(tipo, a, extra = {}) {
  const e = { id: uid(), tipo, arvoreId: a?.id ?? null, plaqueta: a?.plaqueta ?? null, data: new Date().toISOString(), gps: exGps(), ...exEu(), enviado: false, ...extra };
  await DB.salvar('exploracao', e); S.eventos.push(e); exAvisoRede(); return e;
}
// correção: o registro não some, fica anulado com quem anulou e por quê (trilha de auditoria)
async function exAnular(loja, obj, motivo) {
  Object.assign(obj, { anulado: true, anuladoPor: S.usuario?.login, anuladoEm: new Date().toISOString(), motivoAnulacao: motivo, enviado: false, alteradoEm: new Date().toISOString() });
  await DB.salvar(loja, obj); exAvisoRede();
}

// ---------- tela ----------
const EX_VISTAS = [
  ['abertura', '📂 Abertura (shapes aprovados)', () => S.usuario?.papel === 'admin'], ['mapa', '🗺 Mapa', () => true], ['campo', '🪓 Abater árvores', () => exPode('motosserra') || exPode('arraste')], ['repique', '🪵 Lançamento das toras', () => exPode('repique')], ['patios', '🚛 Esplanadas', () => exPode('baldeio') || exPode('repique') || exPode('romaneio')],
  ['romaneio', '📋 Romaneio', () => exPode('romaneio')], ['cadastros', '🏭 Clientes e veículos', () => exPode('romaneio')], ['producao', '💰 Produção', () => true], ['equipe', '👷 Colaboradores (R$/m³)', () => S.usuario?.papel === 'admin'], ['monitor', '🛰 Monitoramento', () => S.usuario?.papel === 'admin'],
  ['config', '⚙️ Configurar', () => S.usuario?.papel === 'admin'], ['envio', '📡 Enviar', () => true],
];
async function telaExploracao() {
  if (!S.eventos) await exCarregar();
  await cadCarregar();
  exP();
  // sem a abertura feita, a administradora cai direto nela
  if (!EX.vista) EX.vista = S.usuario?.papel === 'admin' && !exP().abertura ? 'abertura' : { repique: 'repique', romaneio: 'romaneio', baldeio: 'patios' }[exFuncao()] || 'campo';
  if (EX.vista === 'mapa') { EX.vista = 'campo'; return mostrarAba('mapa'); }
  const vistas = EX_VISTAS.filter(v => v[2]());
  if (!vistas.some(v => v[0] === EX.vista)) EX.vista = 'campo';
  const pend = exPendentes();
  $('#aba-exploracao').innerHTML = `
    <div class="botoes ex-vistas">${vistas.map(([id, nome]) => `<button data-exv="${id}" class="${EX.vista === id ? 'sel' : ''}">${nome}${id === 'envio' && pend ? ` (${pend})` : ''}</button>`).join('')}${exPode('repique') || exPode('baldeio') || exPode('romaneio') ? '<button id="ex-consulta">📷 Ler etiqueta</button>' : ''}</div>
    ${!S.arvores.length ? '<div class="alerta">Este aparelho não tem as árvores do inventário. Importe o backup do inventário (aba Exportar) ou o pacote da exploração (Enviar → Receber).</div>' : ''}
    ${exFuncao() ? '' : '<div class="alerta">Seu usuário não tem função na exploração. Peça à administradora para definir (Projeto → Usuários).</div>'}
    <div id="ex-corpo"></div>`;
  if ($('#ex-consulta')) $('#ex-consulta').onclick = exConsultarTora;
  $('#aba-exploracao .ex-vistas').onclick = e => { const b = e.target.closest('[data-exv]'); if (!b) return; if (b.dataset.exv === 'mapa') return mostrarAba('mapa'); EX.vista = b.dataset.exv; EX.doc = null; EX.colab = null; EX.cubagem = false; telaExploracao(); };
  ({ campo: exVistaCampo, repique: exVistaRepique, patios: exVistaPatios, romaneio: exVistaRomaneio, producao: exVistaProducao, monitor: exVistaMonitor, config: exVistaConfig, envio: exVistaEnvio, cadastros: cadTela, abertura: exVistaAbertura, equipe: exVistaEquipe })[EX.vista]();
}
const exCorpo = html => { $('#ex-corpo').innerHTML = html; };

// ----- Árvores (motosserrista e arraste) -----
function exVistaCampo() {
  const sit = exSit(), arv = exArvores(), q = EX.busca.trim();
  const cont = { inventariada: 0, abatida: 0, nao_abatida: 0, arrastada: 0, repicada: 0 };
  arv.forEach(a => { if (a.categoria === 'Corte') cont[sit[a.id]?.etapa || 'inventariada']++; });
  let lista = arv.filter(a => (!q || String(a.plaqueta).startsWith(q)) && (EX.etapa === 'todas' || (EX.etapa === 'outras' ? a.categoria !== 'Corte' : a.categoria === 'Corte' && (sit[a.id]?.etapa || 'inventariada') === EX.etapa)));
  const eu = S.gps && exUtm(S.gps.lat, S.gps.lon), dist = a => eu && a.E != null ? Math.hypot(a.E - eu[0], a.N - eu[1]) : null;
  lista = EX.perto && eu ? lista.sort((a, b) => (dist(a) ?? 1e12) - (dist(b) ?? 1e12)) : lista.sort((a, b) => a.plaqueta - b.plaqueta);
  const corEtapa = { inventariada: '', abatida: 'laranja', nao_abatida: 'cinza', arrastada: 'azul', repicada: '' };
  exCorpo(`
    <div class="cartoes">
      <div><b>${cont.inventariada}</b>para cortar</div><div><b>${cont.abatida}</b>cortadas (para arrastar)</div><div><b>${cont.arrastada}</b>na esplanada</div>
      <div><b>${cont.repicada}</b>repicadas</div><div><b>${cont.nao_abatida}</b>não cortadas</div><div><b>${(S.toras || []).filter(t => !t.anulado).length}</b>toras</div>
    </div>
    <div class="linha2"><label>Plaqueta<input id="ex-busca" type="number" inputmode="numeric" value="${esc(EX.busca)}" placeholder="número da plaqueta"></label>
      <label>Mostrar<select id="ex-etapa">${[['todas', 'Todas'], ['inventariada', 'Corte: para cortar'], ['abatida', 'Corte: cortadas (para arrastar)'], ['arrastada', 'Corte: na esplanada'], ['repicada', 'Corte: repicadas'], ['nao_abatida', 'Corte: não cortadas'], ['outras', 'Remanescentes, porta-sementes e proibidas']].map(([v, t]) => `<option value="${v}" ${EX.etapa === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <label class="confirma"><input type="checkbox" id="ex-perto" ${EX.perto ? 'checked' : ''}> Mais perto de mim primeiro (GPS)</label>
    <div id="ex-card"></div>
    <table class="lista clicavel-linhas"><thead><tr><th>Plaq.</th><th>Espécie</th><th>Cat.</th><th>VCC</th><th>UT/Faixa</th><th>Situação</th>${eu ? '<th>m</th>' : ''}</tr></thead><tbody>
    ${lista.slice(0, 150).map(a => { const et = sit[a.id]?.etapa || 'inventariada', d = dist(a);
      return `<tr data-exarv="${a.id}" class="clicavel${EX.arvoreSel === a.id ? ' selecionada' : ''}"><td><b>${a.plaqueta}</b></td><td>${esc(exNomeEsp(a.codEsp))}</td><td>${esc((a.categoria || '').slice(0, 5))}</td><td>${br(a.vcc, 2)}</td><td>${a.ut}/${a.faixa}</td>
        <td>${a.categoria === 'Corte' ? `<span class="selo ${corEtapa[et]}">${esc(EXP.ETAPAS[et])}</span>` : '<span class="selo">não cortar</span>'}</td>${eu ? `<td>${d == null ? '' : d.toFixed(0)}</td>` : ''}</tr>`; }).join('')}
    </tbody></table>${lista.length > 150 ? `<p class="dica">Mostrando 150 de ${lista.length}. Digite a plaqueta ou use o filtro.</p>` : ''}`);
  $('#ex-busca').oninput = e => { EX.busca = e.target.value; const um = exArvores().filter(a => String(a.plaqueta) === EX.busca); if (um.length === 1) EX.arvoreSel = um[0].id; exVistaCampo(); $('#ex-busca').focus(); };
  $('#ex-etapa').onchange = e => { EX.etapa = e.target.value; exVistaCampo(); };
  $('#ex-perto').onchange = e => { EX.perto = e.target.checked; exVistaCampo(); };
  $('#ex-corpo tbody').onclick = e => { const tr = e.target.closest('[data-exarv]'); if (!tr) return; EX.arvoreSel = tr.dataset.exarv; exVistaCampo(); $('#ex-card').scrollIntoView({ block: 'start' }); };
  if (EX.arvoreSel) exMostrarCartao($('#ex-card'), EX.arvoreSel, exVistaCampo);
}

// Ficha da árvore (dados do inventário) e o que cada função pode registrar
function exCartaoArvore(id) {
  const a = exArvores().find(x => x.id === id); if (!a) return '';
  const s = exSit()[id] || {}, et = s.etapa || 'inventariada', e = especie(a.codEsp), P = exP();
  const eu = S.gps && exUtm(S.gps.lat, S.gps.lon), d = eu && a.E != null ? Math.hypot(a.E - eu[0], a.N - eu[1]) : null;
  const corte = a.categoria === 'Corte';
  const hist = (s.eventos || []).map(x => `<li>${new Date(x.data).toLocaleString('pt-BR')} · ${esc({ abate: 'Abatida', nao_abate: 'Não abatida: ' + (x.motivo || ''), arraste: 'Arrastada para ' + (EXP.patio(P, x.patio)?.nome || 'esplanada') }[x.tipo] || x.tipo)} · ${esc(x.nome || x.login)}${x.anulado ? ' <i>(anulado)</i>' : ''}</li>`).join('');
  let acoes = '';
  if (!corte) acoes = `<div class="aviso ex-naocortar"><b>NÃO CORTAR.</b> Esta árvore é <b>${esc(a.categoria)}</b>. Não precisa registrar nada.</div>`;
  else if (et === 'inventariada') {
    if (exPode('motosserra')) acoes = `${exOperadorHtml('motosserra', 'Operador da motosserra')}<button class="principal" id="exa-abate">🪓 ✔ Cortada</button>
      <div class="rotulo">Não vai cortar? Informe o motivo</div>
      <div class="botoes" id="exa-motivos">${P.motivosNaoAbate.map(m => `<button data-mot="${esc(m)}">${esc(m)}</button>`).join('')}</div>
      <input id="exa-obs" placeholder="observação (opcional)">`;
    else acoes = '<p class="dica">Aguardando o corte (motosserra).</p>';
  } else if (et === 'abatida') {
    if (exPode('arraste')) acoes = `${exOperadorHtml('arraste', 'Operador do arraste')}<label>Esplanada de destino<select id="exa-patio">${exOpcoesPatio('')}</select></label><button class="principal" id="exa-arraste">🚜 ✔ Arrastada para a esplanada</button>`;
    else acoes = '<p class="dica">Cortada. Aguardando o arraste (trator).</p>';
  } else if (et === 'arrastada') {
    acoes = exPode('repique') ? `<button class="principal" id="exa-repique">Fazer o repique desta árvore</button>` : `<p class="dica">Na esplanada ${esc(EXP.patio(P, s.arraste?.patio)?.nome || '')}. Aguardando o repique.</p>`;
  } else if (et === 'nao_abatida') acoes = `<div class="alerta">Não abatida: ${esc(s.naoAbate.motivo)}${s.naoAbate.obs ? ' · ' + esc(s.naoAbate.obs) : ''}</div>`;
  else if (et === 'repicada') acoes = `<div class="calc">${s.toras.length} toras: ${s.toras.map(t => `${esc(t.codigo)} (etiq. ${t.etiqueta}, ${exVol(t.volume)} m³)`).join(', ')}</div>`;
  const ultimo = [...(s.eventos || [])].reverse().find(x => !x.anulado);
  const podeDesfazer = ultimo && (S.usuario?.papel === 'admin' || (ultimo.login === S.usuario?.login && Date.now() - new Date(ultimo.data) < 30 * 60000));
  return `<div class="ex-ficha">
    <div class="ex-ficha-topo"><b class="ex-plaq">${a.plaqueta}</b><span>${esc(e?.nome || a.codEsp)} <i>${esc(e?.cientifico || '')}</i></span>${e ? seloEspecie(e) : ''}</div>
    <div class="ex-grade">
      <div><small>Categoria</small><b>${esc(a.categoria)}</b></div><div><small>UPA · UT · Faixa</small><b>${a.upa} · ${a.ut} · ${a.faixa}</b></div><div><small>X · Y na faixa</small><b>${a.x ?? '–'} · ${a.y ?? '–'} m</b></div>
      <div><small>CAP · DAP</small><b>${a.cap ?? '–'} · ${br(a.dap, 1)} cm</b></div><div><small>Altura comercial</small><b>${br(a.altura)} m</b></div><div><small>VCC · VSC</small><b>${br(a.vcc, 3)} · ${br(a.vsc, 3)} m³</b></div>
      <div><small>Fuste · Sanidade</small><b>${a.qf ?? '–'} · ${a.sf ?? '–'}</b></div><div><small>Finalidade</small><b>${esc(a.finalidade || '')}</b></div><div><small>Distância de você</small><b>${d == null ? 'sem GPS' : d.toFixed(0) + ' m'}</b></div>
    </div>
    ${a.obs ? `<div class="dica">Obs. do inventário: ${esc(a.obs)}</div>` : ''}
    ${a.fotos?.length ? `<div class="fotos">${a.fotos.slice(0, 3).map(f => `<figure><img src="${f.img}"><figcaption>${esc(f.tipo)}</figcaption></figure>`).join('')}</div>` : ''}
    ${acoes}
    ${corte && d != null && d > P.gpsTolAbate && et === 'inventariada' && exPode('motosserra') ? `<div class="alerta">Você está a ${d.toFixed(0)} m da posição da árvore no inventário. Confira a plaqueta antes de marcar.</div>` : ''}
    ${!S.gps && corte && et !== 'repicada' ? '<div class="alerta">Sem GPS: o registro vai sem a posição. Espere o GPS se puder.</div>' : ''}
    <button class="principal ex-navegar" id="exa-nav">🧭 Navegar até a árvore (GPS)</button>
    <div class="linha2"><button id="exa-mapa">Ver no mapa</button>${podeDesfazer ? `<button id="exa-desfazer" class="perigo">Desfazer último registro</button>` : '<span></span>'}</div>
    ${hist ? `<details><summary class="dica">Histórico</summary><ul class="dica">${hist}</ul></details>` : ''}
  </div>`;
}
function exMostrarCartao(el, id, depois) {
  el.innerHTML = exCartaoArvore(id); const a = S.arvores.find(x => x.id === id); if (!a) return;
  const feito = msg => { avisar(msg); depois(); };
  const b = s => el.querySelector(s);
  const op = ativ => { const sel = b('#ex-op-' + ativ); if (!sel) return {}; if (!sel.value) { avisar('Escolha o operador.', 'erro'); return null; } localStorage.setItem('ex-op-' + ativ, sel.value); return { operador: sel.value, operadorNome: exColabs().find(c => c.id === sel.value)?.nome || '' }; };
  if (b('#exa-abate')) b('#exa-abate').onclick = async () => { const o = op('motosserra'); if (!o) return; await exRegistrar('abate', a, o); feito(`Plaqueta ${a.plaqueta} abatida.`); };
  if (b('#exa-motivos')) b('#exa-motivos').onclick = async ev => { const m = ev.target.closest('[data-mot]'); if (!m) return; const o = op('motosserra'); if (!o) return; await exRegistrar('nao_abate', a, { motivo: m.dataset.mot, obs: b('#exa-obs').value, ...o }); feito(`Plaqueta ${a.plaqueta}: não abatida (${m.dataset.mot}).`); };
  if (b('#exa-arraste')) b('#exa-arraste').onclick = async () => { const p = b('#exa-patio').value; if (!p) return avisar('Escolha a esplanada.', 'erro'); const o = op('arraste'); if (!o) return; await exRegistrar('arraste', a, { patio: p, ...o }); feito(`Plaqueta ${a.plaqueta} arrastada.`); };
  if (b('#exa-repique')) b('#exa-repique').onclick = () => { EX.repique = null; EX.vista = 'repique'; EX.repiqueArv = id; mostrarAba('exploracao'); };
  b('#exa-nav').onclick = () => { if (!S.mapa) return avisar('Este aparelho não tem o mapa. Importe o pacote de abertura.', 'erro'); navegarAte(id); };
  b('#exa-mapa').onclick = () => { const r = calcular(a); if (!r.calc) return avisar('Árvore sem posição.', 'erro'); if (!S.mapa) return avisar('Carregue o mapa do projeto na aba Mapa.', 'erro'); MAPA.seguir = false; MAPA.vista = { ...(MAPA.vista || {}), E: r.calc.E, N: r.calc.N, mpp: 0.6 }; S.mapaSel = id; mostrarAba('mapa'); };
  if (b('#exa-desfazer')) b('#exa-desfazer').onclick = async () => {
    const s = exSit()[id], ult = [...(s?.eventos || [])].reverse().find(x => !x.anulado); if (!ult) return;
    const motivo = await perguntar('Por que desfazer este registro?'); if (!motivo) return;
    await exAnular('exploracao', ult, motivo); feito('Registro desfeito (fica no histórico).');
  };
}
window.exTocarArvoreMapa = id => { const el = $('#m-arv'); if (!el) return; S.mapaSel = id; if (!S.eventos) return exCarregar().then(() => window.exTocarArvoreMapa(id)); exP(); exMostrarCartao(el, id, () => { window.exTocarArvoreMapa(id); desenhar(); }); };

function exOpcoesPatio(sel, so) {
  const ps = (exP().patios || []).filter(p => !so || p.tipo === so);
  if (!ps.length) return '<option value="">(cadastre as esplanadas em Configurar)</option>';
  return '<option value="">escolha…</option>' + ps.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.nome)}${p.tipo === 'central' ? ' (central)' : ''}</option>`).join('');
}

// ----- Repique: toras A, B, C… do pé para a ponta, todas de uma vez -----
function exVistaRepique() {
  const P = exP(), sit = exSit();
  if (EX.repiqueArv && (!EX.repique || EX.repique.arvoreId !== EX.repiqueArv)) {
    const a = S.arvores.find(x => x.id === EX.repiqueArv);
    if (a) EX.repique = { arvoreId: a.id, patio: sit[a.id]?.arraste?.patio || '', toras: [exNovaTora([])] };
    EX.repiqueArv = null;
  }
  if (EX.cubagem) {
    exCorpo('<button class="link" id="exr-cubv">← voltar ao lançamento das toras</button><div id="ex-cub"></div>');
    $('#exr-cubv').onclick = () => { EX.cubagem = false; exVistaRepique(); };
    telaCubagem.alvo = $('#ex-cub'); telaCubagem(); return;
  }
  const R = EX.repique, a = R && exArvores().find(x => x.id === R.arvoreId), s = R && sit[R.arvoreId];
  const fila = exArvores().filter(x => sit[x.id]?.etapa === 'arrastada').sort((x, y) => x.plaqueta - y.plaqueta);
  if (!R || !a) {
    exCorpo(`<label>Plaqueta da árvore que chegou na esplanada<input id="exr-plaq" type="number" inputmode="numeric"></label>
      <button class="principal" id="exr-abrir">Abrir repique</button>
      ${S.usuario?.papel === 'admin' ? '<p class="dica">No escritório você pode lançar as toras de qualquer árvore de corte, mesmo sem o abate marcado no campo.</p>' : ''}
      <h3>Na esplanada, aguardando repique (${fila.length})</h3>
      <table class="lista"><tr><th>Plaq.</th><th>Espécie</th><th>VCC inv.</th><th>Esplanada</th></tr>
      ${fila.map(x => `<tr class="clicavel" data-exrep="${x.id}"><td><b>${x.plaqueta}</b></td><td>${esc(exNomeEsp(x.codEsp))}</td><td>${br(x.vcc, 2)}</td><td>${esc(EXP.patio(P, sit[x.id].arraste?.patio)?.nome || '')}</td></tr>`).join('')}</table>`);
    if (S.usuario?.papel === 'admin' || exFuncao() === 'encarregado') {
      $('#ex-corpo').insertAdjacentHTML('afterbegin', '<button class="grande" id="exr-cub">📏 Cubagem rigorosa (fator de forma da próxima UPA)</button>');
      $('#exr-cub').onclick = () => { EX.cubagem = true; exVistaRepique(); };
    }
    const lanc = (S.toras || []).filter(t => !t.anulado).sort((x, y) => String(y.data).localeCompare(String(x.data)));
    $('#ex-corpo').insertAdjacentHTML('beforeend', `<h3>Toras lançadas (${lanc.length})</h3>
      <div style="overflow-x:auto"><table class="lista ex-lanc"><tr><th>Etiqueta</th><th>Árvore-mãe</th><th>Seção</th><th>Espécie</th><th>D1</th><th>D2</th><th>D3</th><th>D4</th><th>C. flor.</th><th>C. com.</th><th>Vol. flor.</th><th>Vol. com.</th><th>Data</th></tr>
      ${lanc.slice(0, 300).map(t => `<tr><td>${t.etiqueta}</td><td>${t.plaqueta}</td><td>${esc(t.secao)}</td><td>${esc(exNomeEsp(t.codEsp))}</td><td>${t.d1 ?? ''}</td><td>${t.d2 ?? ''}</td><td>${t.d3 ?? ''}</td><td>${t.d4 ?? ''}</td><td>${t.compFlorestal ?? ''}</td><td>${t.compComercial ?? ''}</td><td>${t.volFlorestal != null ? exVol(t.volFlorestal) : '–'}</td><td>${t.volComercial != null ? exVol(t.volComercial) : '–'}</td><td>${new Date(t.data).toLocaleDateString('pt-BR')}</td></tr>`).join('') || '<tr><td colspan="13">Nenhuma tora lançada ainda.</td></tr>'}</table></div>`);
    const abrir = id => { EX.repiqueArv = id; exVistaRepique(); };
    $('#exr-abrir').onclick = () => { const p = $('#exr-plaq').value, x = S.arvores.find(y => String(y.plaqueta) === p); if (!x) return avisar('Plaqueta não está no inventário.', 'erro'); abrir(x.id); };
    $('#ex-corpo table').onclick = e => { const tr = e.target.closest('[data-exrep]'); if (tr) abrir(tr.dataset.exrep); };
    return;
  }
  const ja = s?.toras?.length, et = s?.etapa || 'inventariada';
  const mt = !P.formulaVolume || P.formulaVolume === 'mt';
  R.toras.forEach((t, i) => { t.secao = EXP.letra(i); t.codigo = EXP.codigoTora(a.plaqueta, i); const v = EXP.volumesTora(t, P); t.volFlorestal = v.florestal; t.volComercial = v.comercial; t.volume = EXP.volumeTora(t, P); });
  const vol = R.toras.reduce((x, t) => x + t.volume, 0), volF = R.toras.reduce((x, t) => x + t.volFlorestal, 0), volC = R.toras.reduce((x, t) => x + t.volComercial, 0), volCmp = mt ? volF : vol, comp = R.toras.reduce((x, t) => x + (+t.compFlorestal || 0), 0);
  const avisos = [];
  if (a.categoria !== 'Corte') avisos.push(['erro', `A plaqueta ${a.plaqueta} é ${a.categoria}: não é árvore de corte.`]);
  if (ja) avisos.push(['erro', `Esta árvore já foi repicada (${s.toras.length} toras). Para corrigir, a administradora anula as toras no Monitoramento.`]);
  const admin = S.usuario?.papel === 'admin';
  if (et === 'inventariada' || et === 'nao_abatida') avisos.push(admin ? ['alerta', 'Esta árvore não foi marcada como abatida no campo. Ao salvar, o app registra o abate e o arraste junto com o lançamento (lançamento pelo escritório).'] : ['erro', 'Esta árvore não foi marcada como abatida.']);
  else if (et === 'abatida') avisos.push(['alerta', 'Esta árvore não foi marcada como arrastada. O repique vai registrar a chegada na esplanada.']);
  if (a.vcc > 0 && volCmp > a.vcc * (1 + P.volTolArvorePct / 100)) avisos.push(['alerta', `Volume ${mt ? 'florestal ' : ''}das toras (${exVol(volCmp)} m³) acima do inventariado (${exVol(a.vcc)} m³) em ${((volCmp / a.vcc - 1) * 100).toFixed(0)}%.`]);
  if (a.altura > 0 && comp > 2 * a.altura) avisos.push(['alerta', `Soma dos comprimentos (${br(comp, 1)} m) maior que o dobro da altura do inventário (${a.altura} m).`]);
  R.toras.forEach(t => { if (+t.d3 > 0 && +t.d1 > 0 && (+t.d3 + +t.d4) > (+t.d1 + +t.d2)) avisos.push(['alerta', `Tora ${t.codigo}: ponta mais grossa que o pé. Confira.`]); });
  const ocupadas = new Set((S.toras || []).filter(t => !t.anulado).map(t => +t.etiqueta));
  R.toras.forEach(t => { if (ocupadas.has(+t.etiqueta)) avisos.push(['erro', `Etiqueta ${t.etiqueta} já foi usada em outra tora.`]); if (P.etiquetas.length && t.etiqueta && !EXP.etiquetaGerada(P, +t.etiqueta)) avisos.push(['erro', `Etiqueta ${t.etiqueta} não está nas faixas geradas no escritório.`]); });
  const nums = R.toras.map(t => +t.etiqueta);
  if (new Set(nums).size !== nums.length) avisos.push(['erro', 'Há etiquetas repetidas nesta árvore.']);
  else if (nums.some((n, i) => i && n !== nums[i - 1] + 1)) avisos.push(['alerta', 'As etiquetas não estão em sequência. Use as etiquetas na ordem, do pé para a ponta.']);
  const campo = (i, k, rot, step = '0.1') => `<label>${rot}<input data-ti="${i}" data-tk="${k}" type="number" inputmode="decimal" step="${step}" value="${esc(R.toras[i][k] ?? '')}"></label>`;
  exCorpo(`
    <div class="ex-ficha"><div class="ex-ficha-topo"><b class="ex-plaq">${a.plaqueta}</b><span>${esc(exNomeEsp(a.codEsp))} <i>${esc(especie(a.codEsp)?.cientifico || '')}</i></span></div>
      <div class="ex-grade"><div><small>Inventário: DAP · H</small><b>${br(a.dap, 1)} cm · ${br(a.altura)} m</b></div><div><small>VCC inventariado</small><b>${exVol(a.vcc)} m³</b></div><div><small>Toras agora</small><b>${R.toras.length}${mt ? ` · flor. ${exVol(volF)} · com. ${exVol(volC)} m³` : ` · ${exVol(vol)} m³`}</b></div></div></div>
    ${exOperadorHtml('repique', 'Quem está fazendo o repique')}
    <label>Esplanada onde está a árvore<select id="exr-patio">${exOpcoesPatio(R.patio)}</select></label>
    <p class="dica">Do pé para a ponta: tora A é a do pé. D1 e D2 são os diâmetros cruzados no pé; D3 e D4 na ponta (cm). ${mt ? `Volume florestal = (média D1 a D4)² × C florestal × π × ${br(+P.fatorForma || 0.7, 2)} ÷ 40.000. Volume comercial = (média D3 e D4)² × C comercial × 0,7854 ÷ 10.000. Vale no romaneio o volume ${P.volumeRomaneio === 'florestal' ? 'florestal' : 'comercial'}.` : `Fórmula: ${P.formulaVolume === 'media4' ? 'média dos 4 diâmetros' : 'Smalian'}, comprimento ${P.comprimentoVolume}.`}</p>
    ${R.toras.map((t, i) => `<div class="ex-tora">
      <div class="ex-tora-topo"><b>Tora ${esc(t.codigo)}</b><span>árvore-mãe ${a.plaqueta} · seção ${esc(t.secao)}</span><span>${mt ? `flor. ${exVol(t.volFlorestal)} · com. ${exVol(t.volComercial)} m³` : `${exVol(t.volume)} m³`}</span>${R.toras.length > 1 ? `<button class="link perigo" data-tdel="${i}">tirar</button>` : ''}</div>
      <div class="linha2"><label>Nº da etiqueta pregada na tora<input data-ti="${i}" data-tk="etiqueta" type="number" inputmode="numeric" value="${esc(t.etiqueta)}" placeholder="${i ? '' : 'próxima livre: ' + EXP.proximaEtiqueta(S.toras || [], P)}"></label><button class="ex-lerqr" data-tqr="${i}">📷 Ler etiqueta</button></div>
      <div class="ex-diam">${campo(i, 'd1', 'D1 pé')}${campo(i, 'd2', 'D2 pé')}${campo(i, 'd3', 'D3 ponta')}${campo(i, 'd4', 'D4 ponta')}</div>
      <div class="linha2">${campo(i, 'compFlorestal', 'Comp. florestal (m)', '0.01')}${campo(i, 'compComercial', 'Comp. comercial (m)', '0.01')}</div></div>`).join('')}
    <button id="exr-mais">+ Tora ${EXP.letra(R.toras.length)}</button>
    <h4>Lançamento das toras</h4>
    <div style="overflow-x:auto"><table class="lista ex-lanc"><tr><th>Etiqueta</th><th>Árvore-mãe</th><th>Seção</th><th>D1</th><th>D2</th><th>D3</th><th>D4</th><th>C. flor. (m)</th><th>C. com. (m)</th><th>Vol. flor. (m³)</th><th>Vol. com. (m³)</th></tr>
    ${R.toras.map(t => `<tr><td>${esc(t.etiqueta || '–')}</td><td>${a.plaqueta}</td><td>${esc(t.secao)}</td><td>${t.d1 ?? ''}</td><td>${t.d2 ?? ''}</td><td>${t.d3 ?? ''}</td><td>${t.d4 ?? ''}</td><td>${t.compFlorestal ?? ''}</td><td>${t.compComercial ?? ''}</td><td>${exVol(t.volFlorestal)}</td><td>${exVol(t.volComercial)}</td></tr>`).join('')}
    <tr class="total"><td colspan="9"><b>Total</b></td><td><b>${exVol(volF)}</b></td><td><b>${exVol(volC)}</b></td></tr></table></div>
    ${avisos.map(([n, t]) => `<div class="${n}">${esc(t)}</div>`).join('')}
    ${avisos.some(x => x[0] === 'alerta') && !avisos.some(x => x[0] === 'erro') ? '<label class="confirma"><input type="checkbox" id="exr-ok"> Conferi os alertas e quero salvar assim</label>' : ''}
    <button class="principal" id="exr-salvar" ${avisos.some(x => x[0] === 'erro') ? 'disabled' : ''}>Salvar as ${R.toras.length} toras da árvore ${a.plaqueta}</button>
    <button class="link" id="exr-cancelar">cancelar e voltar</button>
    <p class="dica">Todas as seções da árvore são lançadas de uma vez, na hora do repique. Depois de salvar, só a administradora pode corrigir.</p>`);
  const reler = () => { const y = scrollY; exVistaRepique(); scrollTo(0, y); };
  $('#ex-corpo').querySelectorAll('[data-tk]').forEach(inp => inp.onchange = () => { const i = +inp.dataset.ti; R.toras[i][inp.dataset.tk] = inp.dataset.tk === 'etiqueta' ? (num(inp.value) ?? '') : num(inp.value); if (inp.dataset.tk === 'etiqueta') exSequenciarEtiquetas(R.toras, i); reler(); });
  $('#exr-patio').onchange = e => { R.patio = e.target.value; };
  $('#exr-mais').onclick = () => { const ant = R.toras[R.toras.length - 1]; R.toras.push(exNovaTora(R.toras)); if (ant && +ant.etiqueta) R.toras[R.toras.length - 1].etiqueta = +ant.etiqueta + 1; reler(); };
  $('#ex-corpo').querySelectorAll('[data-tdel]').forEach(b => b.onclick = () => { R.toras.splice(+b.dataset.tdel, 1); reler(); });
  $('#ex-corpo').querySelectorAll('[data-tqr]').forEach(b => b.onclick = async () => { const txt = await lerQr(); const n = EXP.lerEtiqueta(txt); if (n == null) return; R.toras[+b.dataset.tqr].etiqueta = n; exSequenciarEtiquetas(R.toras, +b.dataset.tqr); reler(); });
  $('#exr-cancelar').onclick = () => { EX.repique = null; exVistaRepique(); };
  $('#exr-salvar').onclick = async () => {
    if (!R.patio) return avisar('Escolha a esplanada.', 'erro');
    for (const t of R.toras) {
      if (mt && (!t.etiqueta || ![t.d1, t.d2, t.d3, t.d4, t.compFlorestal, t.compComercial].every(x => +x > 0))) return avisar(`Tora ${t.codigo}: preencha etiqueta, D1, D2, D3, D4, comprimento florestal e comprimento comercial.`, 'erro');
      if (!mt && (!t.etiqueta || !(+t.d1 > 0) || !(+t.d2 > 0) || !(+t.compFlorestal > 0 || +t.compComercial > 0))) return avisar(`Tora ${t.codigo}: preencha etiqueta, D1, D2 e comprimento.`, 'erro');
    }
    if ($('#exr-ok') && !$('#exr-ok').checked) return avisar('Marque que conferiu os alertas.', 'erro');
    const op = exOperadorEscolhido('repique'); if (!op) return;
    if (et === 'inventariada' || et === 'nao_abatida') await exRegistrar('abate', a, { automatico: true, obs: 'lançado pelo escritório junto com as toras' });
    if (et !== 'arrastada') await exRegistrar('arraste', a, { patio: R.patio, automatico: true });
    const agora = new Date().toISOString(), eu = exEu(), gps = exGps();
    for (const t of R.toras) {
      const tora = { id: uid(), arvoreId: a.id, plaqueta: a.plaqueta, codEsp: a.codEsp, secao: t.secao, codigo: t.codigo, etiqueta: +t.etiqueta,
        d1: +t.d1, d2: +t.d2, d3: +t.d3 || null, d4: +t.d4 || null, compFlorestal: +t.compFlorestal || null, compComercial: +t.compComercial || null,
        volume: +t.volume.toFixed(4), volFlorestal: +t.volFlorestal.toFixed(4), volComercial: +t.volComercial.toFixed(4), formula: P.formulaVolume || 'mt', volumeRomaneio: mt ? (P.volumeRomaneio || 'comercial') : null, patio: R.patio, data: agora, gps, ...eu, ...op, enviado: false };
      await DB.salvar('toras', tora); S.toras.push(tora);
    }
    exAvisoRede(); avisar(`${R.toras.length} toras da árvore ${a.plaqueta} salvas (${exVol(vol)} m³).`); EX.repique = null; exVistaRepique();
  };
}
// A etiqueta é impressa no escritório: o repique digita (ou lê) o número da etiqueta pregada na tora.
// Digitada a da tora A, as seguintes ainda vazias recebem os números em sequência (do pé para a ponta).
function exNovaTora() { return { etiqueta: '', d1: null, d2: null, d3: null, d4: null, compFlorestal: null, compComercial: null }; }
function exSequenciarEtiquetas(toras, i) {
  const base = +toras[i]?.etiqueta; if (!base) return;
  for (let j = i + 1; j < toras.length; j++) if (!toras[j].etiqueta) toras[j].etiqueta = base + (j - i); else break;
}

// ----- Esplanadas e baldeio -----
function exVistaPatios() {
  const P = exP(), ativas = (S.toras || []).filter(t => !t.anulado), carregadas = exCarregadas(), noPatio = ativas.filter(t => !carregadas.has(t.id));
  const hoje = EXP.noRestritivo(new Date(), P);
  const porPatio = {}; noPatio.forEach(t => { const l = porPatio[t.patio] = porPatio[t.patio] || { n: 0, v: 0 }; l.n++; l.v += t.volume; });
  exCorpo(`
    ${hoje ? `<div class="erro">Período restritivo (${exDataMd(P.restritivoIni)} a ${exDataMd(P.restritivoFim)}): só pode sair para a serraria a tora que estiver na esplanada central.</div>` : `<p class="dica">Período restritivo: ${exDataMd(P.restritivoIni)} a ${exDataMd(P.restritivoFim)}.</p>`}
    <table class="lista"><tr><th>Esplanada</th><th>Tipo</th><th>Toras</th><th>m³</th></tr>
    ${(P.patios || []).map(p => `<tr><td>${esc(p.nome)}</td><td>${p.tipo === 'central' ? '<b>central</b>' : 'secundária'}</td><td>${porPatio[p.id]?.n || 0}</td><td>${br(porPatio[p.id]?.v || 0, 2)}</td></tr>`).join('')}</table>
    ${exPode('baldeio') ? `<h3>Baldeio para outra esplanada</h3>
    <p class="dica">Leia a etiqueta de cada tora que subiu no caminhão do baldeio, ou digite a plaqueta para levar todas as toras da árvore.</p>
    <label>Esplanada de destino<select id="exb-dest">${exOpcoesPatio(EX.baldeioDest || (P.patios.find(p => p.tipo === 'central')?.id || ''))}</select></label>
    <div class="linha2"><button class="principal" id="exb-qr">📷 Ler etiqueta</button><span></span></div>
    <div class="linha2"><label>Etiqueta<input id="exb-etq" type="number" inputmode="numeric"></label><label>ou plaqueta (todas as toras)<input id="exb-plaq" type="number" inputmode="numeric"></label></div>
    <button id="exb-ok">Registrar baldeio</button>` : ''}`);
  if (!exPode('baldeio')) return;
  const dest = () => { EX.baldeioDest = $('#exb-dest').value; return EX.baldeioDest; };
  const mover = async lista => {
    const d = dest(); if (!d) return avisar('Escolha a esplanada de destino.', 'erro');
    let n = 0;
    for (const t of lista) {
      if (carregadas.has(t.id)) { avisar(`Tora ${t.codigo} já saiu num romaneio.`, 'erro'); continue; }
      if (t.patio === d) continue;
      await exRegistrar('baldeio', S.arvores.find(a => a.id === t.arvoreId), { toraId: t.id, etiqueta: t.etiqueta, de: t.patio, patio: d });
      t.patio = d; t.alteradoEm = new Date().toISOString(); t.enviado = false; await DB.salvar('toras', t); n++;
    }
    avisar(`${n} tora(s) levadas para ${EXP.patio(P, d)?.nome}.`); exVistaPatios();
  };
  $('#exb-qr').onclick = async () => { const n = EXP.lerEtiqueta(await lerQr()); if (n == null) return; const t = ativas.find(x => +x.etiqueta === n); if (!t) return avisar(`Etiqueta ${n} não cadastrada no repique.`, 'erro'); mover([t]); };
  $('#exb-ok').onclick = () => {
    const e = num($('#exb-etq').value), p = $('#exb-plaq').value;
    const lista = e != null ? ativas.filter(t => +t.etiqueta === e) : ativas.filter(t => String(t.plaqueta) === p);
    if (!lista.length) return avisar('Nenhuma tora encontrada.', 'erro'); mover(lista);
  };
}
const exDataMd = md => md ? md.split('-').reverse().join('/') : '';
const exCarregadas = () => new Set((S.romaneios || []).filter(m => !m.anulado).flatMap(m => m.toras));

// ----- Romaneio de carga -----
function exVistaRomaneio() {
  if (EX.doc && !EX.carga) return docTela(EX.doc);
  const P = exP(), ativas = (S.toras || []).filter(t => !t.anulado), carregadas = exCarregadas(), C = EX.carga;
  if (!C) {
    const lista = [...(S.romaneios || [])].sort((a, b) => b.numero - a.numero);
    exCorpo(`<button class="principal" id="exm-novo">+ Novo romaneio (carregar caminhão)</button>
      <h3>Romaneios</h3>
      <table class="lista"><tr><th>Nº</th><th>Data</th><th>Placa</th><th>Destino</th><th>Toras</th><th>m³</th><th>NF · GF</th><th></th></tr>
      ${lista.map(m => { const v = m.toras.reduce((s, id) => s + (ativas.find(t => t.id === id)?.volume || 0), 0);
        return `<tr class="${m.anulado ? 'inativo' : ''}"><td>${m.numero}</td><td>${new Date(m.data).toLocaleDateString('pt-BR')}</td><td>${esc(m.placa)}</td><td>${esc(m.destino)}</td><td>${m.toras.length}</td><td>${br(v, 2)}</td><td>${esc(m.doc?.nfNumero || '–')} · ${esc(m.doc?.gfNumero || '–')}</td>
        <td>${m.anulado ? '' : `<button class="link" data-mdoc="${m.id}">GF/NF</button> `}<button class="link" data-mxl="${m.id}">planilha</button> <button class="link" data-mimp="${m.id}">imprimir</button>${m.anulado ? ' (anulado)' : S.usuario?.papel === 'admin' ? ` <button class="link perigo" data-manular="${m.id}">anular</button>` : ''}</td></tr>`; }).join('')}</table>
      <p class="dica">O romaneio sai pronto para o operador lançar no SISFLORA 2.0. Em "GF/NF" o app monta o rascunho da NFA-e (Sefaz-MT) e da GF1 para conferência; a emissão é feita pelo operador, nos sites oficiais.</p>`);
    $('#ex-corpo').querySelectorAll('[data-mdoc]').forEach(b => b.onclick = () => { EX.doc = b.dataset.mdoc; docTela(EX.doc); });
    $('#exm-novo').onclick = () => { EX.carga = { id: uid(), numero: Math.max(0, ...(S.romaneios || []).map(m => +m.numero || 0)) + 1, clienteId: '', veiculoId: '', placa: '', motorista: '', motoristaCpf: '', destino: '', destinoCcsema: '', destinoMunicipio: '', obs: '', fotosCarga: [], toras: [] }; exVistaRomaneio(); };
    $('#ex-corpo').querySelectorAll('[data-mxl]').forEach(b => b.onclick = () => exPlanilhaRomaneio(S.romaneios.find(m => m.id === b.dataset.mxl)));
    // anular devolve as toras para a esplanada; o romaneio fica no histórico com quem anulou e o motivo
    $('#ex-corpo').querySelectorAll('[data-manular]').forEach(b => b.onclick = async () => {
      const m = S.romaneios.find(x => x.id === b.dataset.manular), doc = [m.doc?.nfNumero && `NF ${m.doc.nfNumero}`, m.doc?.gfNumero && `GF ${m.doc.gfNumero}`].filter(Boolean).join(' e ');
      const motivo = await perguntar(`${doc ? `Atenção: este romaneio tem ${doc}. Anular aqui não cancela nada na Sefaz nem no SISFLORA. ` : ''}Anular o romaneio ${m.numero}. As toras voltam para a esplanada. Motivo:`);
      if (!motivo) return;
      await exAnular('romaneios', m, motivo); avisar(`Romaneio ${m.numero} anulado.`); exVistaRomaneio();
    });
    $('#ex-corpo').querySelectorAll('[data-mimp]').forEach(b => b.onclick = () => exImprimirRomaneio(S.romaneios.find(m => m.id === b.dataset.mimp)));
    return;
  }
  const restr = EXP.noRestritivo(new Date(), P), sel = C.toras.map(id => ativas.find(t => t.id === id)).filter(Boolean);
  const porEsp = {}; sel.forEach(t => { const l = porEsp[t.codEsp] = porEsp[t.codEsp] || { n: 0, v: 0 }; l.n++; l.v += t.volume; });
  const campo = (k, rot) => `<label>${rot}<input data-mk="${k}" value="${esc(C[k] ?? '')}"></label>`;
  const cli = S.clientes.find(c => c.id === C.clienteId), vei = S.veiculos.find(v => v.id === C.veiculoId);
  const pc = cadPendCliente(cli), pv = cadPendVeiculo(vei);
  if (!C.fotosCarga?.length) pv.erros.push('Tire a foto do caminhão carregado (com data e coordenadas).');
  EX.pendCarga = [...pc.erros, ...pv.erros];
  exCorpo(`
    <h3>Romaneio nº ${C.numero}</h3>
    <label>Cliente (destino)<select id="exm-cli"><option value="">escolha…</option>${S.clientes.filter(c => !c.inativo).sort((a, b) => a.nome.localeCompare(b.nome)).map(c => `<option value="${c.id}" ${c.id === C.clienteId ? 'selected' : ''}>${esc(c.nome)} · ${esc(c.municipio || '')}</option>`).join('')}</select></label>
    ${cli ? `<div class="dica">CNPJ/CPF ${esc(cli.doc || '–')} · IE ${esc(cli.ie || '–')} · CC-SEMA ${esc(cli.ccsema || '–')} · LO ${esc(cli.loNumero || '–')}${cli.loValidade ? ' até ' + cli.loValidade.split('-').reverse().join('/') : ''}</div>` : ''}
    ${pc.erros.map(x => `<div class="erro">${esc(x)}</div>`).join('')}${pc.alertas.map(x => `<div class="alerta">${esc(x)}</div>`).join('')}
    <label>Veículo<select id="exm-vei"><option value="">escolha…</option>${S.veiculos.filter(v => !v.inativo).sort((a, b) => a.placa.localeCompare(b.placa)).map(v => `<option value="${v.id}" ${v.id === C.veiculoId ? 'selected' : ''}>${esc(v.placa)}${v.placa2 ? ' + ' + esc(v.placa2) : ''} · ${esc(v.tipo || '')}</option>`).join('')}</select></label>
    <p class="dica">Cliente ou veículo novo: cadastre em "Clientes e veículos".</p>
    <div class="linha2">${campo('motorista', 'Motorista')}${campo('motoristaCpf', 'CPF do motorista')}</div>
    <div class="linha2"><label class="botao-foto">📷 Foto do caminhão carregado<input id="exm-foto" type="file" accept="image/*" capture="environment" hidden></label><span class="dica">${(C.fotosCarga || []).length} foto(s)</span></div>
    <div class="fotos">${(C.fotosCarga || []).map((f, i) => `<figure><img src="${f.img}"><figcaption>${new Date(f.data).toLocaleTimeString('pt-BR')}${f.gps ? '' : ' · sem GPS'} <button class="link perigo" data-mfdel="${i}">x</button></figcaption></figure>`).join('')}</div>
    ${pv.erros.map(x => `<div class="erro">${esc(x)}</div>`).join('')}${pv.alertas.map(x => `<div class="alerta">${esc(x)}</div>`).join('')}
    ${restr ? '<div class="erro">Período restritivo: só entram toras que estão na esplanada central.</div>' : ''}
    <button class="principal" id="exm-qr">📷 Ler etiqueta da tora</button>
    <div class="linha2"><label>ou digite a etiqueta<input id="exm-etq" type="number" inputmode="numeric"></label><button id="exm-add">Adicionar</button></div>
    <div class="cartoes"><div><b>${sel.length}</b>toras</div><div><b>${br(sel.reduce((s, t) => s + t.volume, 0), 3)}</b>m³</div><div><b>${Object.keys(porEsp).length}</b>espécies</div></div>
    <table class="lista"><tr><th>Etiq.</th><th>Tora</th><th>Espécie</th><th>m³</th><th>Esplanada</th><th></th></tr>
    ${sel.map(t => `<tr><td>${t.etiqueta}</td><td>${esc(t.codigo)}</td><td>${esc(exNomeEsp(t.codEsp))}</td><td>${exVol(t.volume)}</td><td>${esc(EXP.patio(P, t.patio)?.nome || '')}</td><td><button class="link perigo" data-mdel="${t.id}">tirar</button></td></tr>`).join('')}</table>
    <label>Observação<input data-mk="obs" value="${esc(C.obs)}"></label>
    <button class="principal" id="exm-fechar" ${sel.length ? '' : 'disabled'}>Fechar romaneio e gerar planilha</button>
    <button class="link" id="exm-cancelar">cancelar</button>`);
  $('#ex-corpo').querySelectorAll('[data-mk]').forEach(i => i.oninput = () => { C[i.dataset.mk] = i.value; });
  $('#exm-cli').onchange = e => { const c = S.clientes.find(x => x.id === e.target.value); Object.assign(C, { clienteId: c?.id || '', destino: c?.nome || '', destinoCcsema: c?.ccsema || '', destinoMunicipio: c?.municipio || '' }); exVistaRomaneio(); };
  $('#exm-vei').onchange = e => { const v = S.veiculos.find(x => x.id === e.target.value); Object.assign(C, { veiculoId: v?.id || '', placa: v?.placa || '', motorista: C.motorista || v?.motoristaNome || '', motoristaCpf: C.motoristaCpf || v?.motoristaCpf || '' }); exVistaRomaneio(); };
  $('#exm-foto').onchange = async e => {
    if (!S.gps) return avisar('Espere o GPS: a foto da carga precisa das coordenadas.', 'erro');
    for (const f of e.target.files) C.fotosCarga.push(await cadCarimbarFoto(f, { ...S.gps }, `Romaneio ${C.numero} · ${C.placa || 'veículo'}`, 1200));
    exVistaRomaneio();
  };
  $('#ex-corpo').querySelectorAll('[data-mfdel]').forEach(b => b.onclick = () => { C.fotosCarga.splice(+b.dataset.mfdel, 1); exVistaRomaneio(); });
  const adicionar = n => {
    const t = ativas.find(x => +x.etiqueta === n);
    if (!t) return avisar(`Etiqueta ${n} não está no repique.`, 'erro');
    if (C.toras.includes(t.id)) return avisar(`Tora ${t.codigo} já está neste romaneio.`, 'erro');
    if (carregadas.has(t.id)) return avisar(`Tora ${t.codigo} já saiu em outro romaneio.`, 'erro');
    if (restr && !EXP.ehCentral(P, t.patio)) return avisar(`Tora ${t.codigo} está em ${EXP.patio(P, t.patio)?.nome || 'esplanada secundária'}. No período restritivo só sai da esplanada central.`, 'erro');
    if (!EXP.ehCentral(P, t.patio)) avisar(`Atenção: tora ${t.codigo} não está na esplanada central.`, 'erro'); else avisar(`Tora ${t.codigo} · ${exNomeEsp(t.codEsp)} · ${exVol(t.volume)} m³`);
    C.toras.push(t.id); exVistaRomaneio();
  };
  $('#exm-qr').onclick = async () => { const n = EXP.lerEtiqueta(await lerQr()); if (n != null) adicionar(n); };
  $('#exm-add').onclick = () => { const n = num($('#exm-etq').value); if (n != null) adicionar(n); };
  $('#ex-corpo').querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { C.toras = C.toras.filter(id => id !== b.dataset.mdel); exVistaRomaneio(); });
  $('#exm-cancelar').onclick = () => { EX.carga = null; exVistaRomaneio(); };
  $('#exm-fechar').onclick = async () => {
    if (EX.pendCarga.length) return avisar(EX.pendCarga[0], 'erro');
    const cli = S.clientes.find(c => c.id === C.clienteId), vei = S.veiculos.find(v => v.id === C.veiculoId), coord = cadCoordCliente(cli);
    // cópia dos dados do cliente e do veículo no dia da carga (o cadastro pode mudar depois)
    C.cliente = { nome: cli.nome, doc: cli.doc, ie: cli.ie, ccsema: cli.ccsema, endereco: cli.endereco, municipio: cli.municipio, uf: cli.uf, loNumero: cli.loNumero, loValidade: cli.loValidade, lat: coord?.lat ?? null, lon: coord?.lon ?? null };
    C.veiculo = { placa: vei.placa, placa2: vei.placa2, tipo: vei.tipo, renavam: vei.renavam, proprietario: vei.proprietario, proprietarioDoc: vei.proprietarioDoc };
    const m = { ...C, data: new Date().toISOString(), gps: exGps(), patioOrigem: Object.fromEntries(sel.map(t => [t.id, t.patio])), ...exEu(), enviado: false };
    await DB.salvar('romaneios', m); S.romaneios.push(m); EX.carga = null; exAvisoRede();
    avisar(`Romaneio ${m.numero} fechado.`); exPlanilhaRomaneio(m); exVistaRomaneio();
  };
}
function exLinhasRomaneio(m) {
  const P = exP(), porId = Object.fromEntries(exArvores().map(a => [a.id, a]));
  const toras = m.toras.map(id => S.toras.find(t => t.id === id)).filter(Boolean);
  return { toras, linhas: EXP.linhasToras(toras, porId, especie, P) };
}
function exPlanilhaRomaneio(m) {
  const P = exP(), { toras, linhas } = exLinhasRomaneio(m), vol = toras.reduce((s, t) => s + t.volume, 0);
  const cab = [['ROMANEIO DE CARGA', m.numero], ['Data', new Date(m.data).toLocaleString('pt-BR')], ['Imóvel', S.projeto.imovel], ['Município', S.projeto.municipio], ['AUTEX', P.autexNumero], ['Detentor', P.detentorNome], ['CPF/CNPJ', P.detentorDoc], ['Inscrição estadual', P.inscricaoEstadual], ['CC-SEMA do detentor', P.ccsemaDetentor],
    ['Placa', m.placa], ['Placa do reboque', m.veiculo?.placa2 || ''], ['Tipo de veículo', m.veiculo?.tipo || ''], ['Proprietário do veículo', m.veiculo?.proprietario || ''], ['CPF/CNPJ do proprietário', m.veiculo?.proprietarioDoc || ''],
    ['Motorista', m.motorista], ['CPF do motorista', m.motoristaCpf || ''], ['Destino', m.destino], ['CNPJ/CPF do destino', m.cliente?.doc || ''], ['IE do destino', m.cliente?.ie || ''], ['CC-SEMA do destino', m.destinoCcsema],
    ['Endereço do destino', m.cliente?.endereco || ''], ['Município do destino', m.destinoMunicipio], ['UF do destino', m.cliente?.uf || ''], ['LO do destino', m.cliente?.loNumero || ''],
    ['Coordenadas do destino (lat, lon)', m.cliente?.lat != null ? `${(+m.cliente.lat).toFixed(6)}, ${(+m.cliente.lon).toFixed(6)}` : ''], ['Coordenadas da carga (lat, lon)', m.fotosCarga?.[0]?.gps ? `${m.fotosCarga[0].gps.lat.toFixed(6)}, ${m.fotosCarga[0].gps.lon.toFixed(6)}` : ''], ['Romaneador', m.nome || m.login],
    ['Toras', toras.length], ['Volume (m³)', +vol.toFixed(4)], ['Fórmula', P.formulaVolume === 'media4' ? 'Média dos 4 diâmetros' : P.formulaVolume === 'smalian' ? 'Smalian' : `Volume ${P.volumeRomaneio === 'florestal' ? 'florestal' : 'comercial'} (fórmula MT)`], [],
    ['Layout provisório: confira as colunas com o modelo de importação do SISFLORA 2.0 antes do primeiro lançamento.']];
  const esp = {}; toras.forEach(t => { const l = esp[t.codEsp] = esp[t.codEsp] || [t.codEsp, exNomeEsp(t.codEsp), especie(t.codEsp)?.cientifico || '', 0, 0]; l[3]++; l[4] += t.volume; });
  const sisRom = exLinhasSisflora().filter(l => toras.some(t => l[0] === exCodSis(t)));
  baixar(nomeArq('Romaneio_' + String(m.numero).padStart(4, '0')) + '.xlsx', xlsx([{ nome: EXP.SIS_ABA, linhas: [EXP.SIS_CAB, ...sisRom] }, { nome: 'ROMANEIO', linhas: cab }, { nome: 'TORAS', linhas: [EXP.CAB_TORAS, ...linhas] },
    { nome: 'POR_ESPECIE', linhas: [['COD_ESP', 'NOME_POPULAR', 'NOME_CIENTIFICO', 'TORAS', 'VOLUME_M3'], ...Object.values(esp).map(l => [l[0], l[1], l[2], l[3], +l[4].toFixed(4)])] }]));
}
// planilha no modelo "Acompanhamento de Árvores" do SISFLORA 2.0
function exLinhasSisflora() {
  const P = exP();
  return EXP.linhasSisflora(exArvores(), exSit(), (S.toras || []).filter(t => !t.anulado), exCarregadas(), P, especie, t => EXP.patio(P, t.patio)?.nome || '');
}
const exCodSis = t => EXP.codToraSis(exP(), t, (S.toras || []).filter(x => !x.anulado));
function exPlanilhaSisflora() {
  if (!exP().codigoSisflora) avisar('Sem o prefixo do código do SISFLORA (Configurar): o código sai só com a plaqueta.', 'erro');
  baixar(nomeArq('ExportArvores_SISFLORA') + '.xlsx', xlsx([{ nome: EXP.SIS_ABA, linhas: [EXP.SIS_CAB, ...exLinhasSisflora()] }]));
}
// leitor de .xlsx (primeira aba) -> linhas
async function lerXlsx(arquivo) {
  const inflar = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(x => new Uint8Array(x));
  const z = await GEO.lerZip(new Uint8Array(await arquivo.arrayBuffer()), inflar), txt = n => z[n] ? new TextDecoder().decode(z[n]) : '';
  const dom = s => new DOMParser().parseFromString(s, 'application/xml');
  const ss = txt('xl/sharedStrings.xml') ? [...dom(txt('xl/sharedStrings.xml')).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const nomeAba = Object.keys(z).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/g).pop()) - parseInt(b.match(/\d+/g).pop()))[0];
  const col = r => { let n = 0; for (const c of r.replace(/\d+/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  return [...dom(txt(nomeAba)).getElementsByTagName('row')].map(row => {
    const l = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent, k = col(c.getAttribute('r'));
      l[k] = t === 's' ? ss[+v] : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : t === 'str' || t === 'b' ? v : v != null ? +v : null;
    }
    return l;
  });
}

function exImprimirRomaneio(m) {
  const { toras, linhas } = exLinhasRomaneio(m), vol = toras.reduce((s, t) => s + t.volume, 0), P = exP();
  const html = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>Romaneio ${m.numero}</title><style>body{font:12px system-ui;margin:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:3px 4px}th{background:#eee}h1{font-size:18px}</style>
  <h1>Romaneio de carga nº ${m.numero}</h1><p>${esc(S.projeto.imovel)} · ${esc(S.projeto.municipio)} · AUTEX ${esc(P.autexNumero)}<br>Detentor ${esc(P.detentorNome || '')} · CPF/CNPJ ${esc(P.detentorDoc || '')} · IE ${esc(P.inscricaoEstadual || '')} · CC-SEMA ${esc(P.ccsemaDetentor || '')}<br>Data ${new Date(m.data).toLocaleString('pt-BR')} · Placa ${esc(m.placa)} · Motorista ${esc(m.motorista)}<br>
  Destino ${esc(m.destino)} · CNPJ/CPF ${esc(m.cliente?.doc || '')} · IE ${esc(m.cliente?.ie || '')} · CC-SEMA ${esc(m.destinoCcsema)} · ${esc(m.destinoMunicipio)}${m.cliente?.uf ? '/' + esc(m.cliente.uf) : ''}<br>
  Veículo ${esc(m.placa)}${m.veiculo?.placa2 ? ' + ' + esc(m.veiculo.placa2) : ''} · ${esc(m.veiculo?.tipo || '')} · Motorista ${esc(m.motorista)} CPF ${esc(m.motoristaCpf || '')}<br>Toras ${toras.length} · Volume ${br(vol, 4)} m³ · Romaneador ${esc(m.nome || m.login)}</p>
  <table><tr>${['Etiq.', 'Tora', 'Árvore', 'Espécie', 'D1', 'D2', 'D3', 'D4', 'C. flor.', 'C. com.', 'm³', 'Esplanada'].map(h => `<th>${h}</th>`).join('')}</tr>
  ${linhas.map(l => `<tr><td>${l[0]}</td><td>${esc(l[1])}</td><td>${l[2]}</td><td>${esc(l[8])}</td><td>${l[9]}</td><td>${l[10]}</td><td>${l[11]}</td><td>${l[12]}</td><td>${l[13]}</td><td>${l[14]}</td><td>${br(l[17], 4)}</td><td>${esc(l[18])}</td></tr>`).join('')}</table>
  ${(m.fotosCarga || []).map(f => `<img src="${f.img}" style="width:48%;margin:8px 1% 0 0">`).join('')}
  <p style="margin-top:40px">______________________________ Romaneador &nbsp;&nbsp;&nbsp; ______________________________ Motorista</p></html>`;
  exImprimirHtml(html, nomeArq('Romaneio_' + String(m.numero).padStart(4, '0')) + '.html');
}
function exImprimirHtml(html, nome) {
  if (NATIVO) return baixar(nome, html, 'text/html;charset=utf-8');
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
  f.onload = () => { setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { baixar(nome, html, 'text/html;charset=utf-8'); } setTimeout(() => f.remove(), 60000); }, 300); };
  f.srcdoc = html;
}

// ----- Produção (pagamento por produção) -----
// ----- Colaboradores e valor por m³ (comissão) -----
function exVistaEquipe() {
  const P = exP(); P.colaboradores = P.colaboradores || [];
  const E = EX.colab;
  if (E) {
    exCorpo(`
      <button class="link" id="exq-voltar">← voltar</button>
      <h3>${E.novo ? 'Novo colaborador' : 'Editar colaborador'}</h3>
      <label>Nome<input data-cq="nome" value="${esc(E.nome || '')}"></label>
      <div class="linha2"><label>CPF<input data-cq="cpf" value="${esc(E.cpf || '')}" inputmode="numeric"></label><label>Telefone<input data-cq="telefone" value="${esc(E.telefone || '')}" inputmode="tel"></label></div>
      <label>Chave PIX ou conta para pagamento<input data-cq="pix" value="${esc(E.pix || '')}"></label>
      <label>Usuário do app (se ele usa o celular)<select data-cq="login"><option value="">não usa o app</option>${(EX.usuarios || []).map(u => `<option value="${esc(u.login)}" ${u.login === E.login ? 'selected' : ''}>${esc(u.nome || u.login)} (${esc(u.login)})</option>`).join('')}</select></label>
      <h4>Valor pago por m³ (R$)</h4>
      <p class="dica">Preencha só as atividades que ele faz. Em branco, ele não aparece na lista daquela atividade.</p>
      ${EXP.ATIV_COMISSAO.map(([k, n]) => `<label>${n}<input data-cv="${k}" type="number" step="0.01" inputmode="decimal" value="${E.valores?.[k] ?? ''}"></label>`).join('')}
      <label class="confirma"><input type="checkbox" data-cq="ativo" ${E.ativo !== false ? 'checked' : ''}> Ativo</label>
      <button class="principal" id="exq-salvar">Salvar</button>`);
    $('#exq-voltar').onclick = () => { EX.colab = null; exVistaEquipe(); };
    $('#exq-salvar').onclick = async () => {
      const c = { id: E.id || uid(), valores: {} };
      $('#ex-corpo').querySelectorAll('[data-cq]').forEach(i => c[i.dataset.cq] = i.type === 'checkbox' ? i.checked : i.value.trim());
      $('#ex-corpo').querySelectorAll('[data-cv]').forEach(i => { const v = num(i.value); if (v != null) c.valores[i.dataset.cv] = v; });
      if (!c.nome) return avisar('Informe o nome.', 'erro');
      if (!Object.keys(c.valores).length) return avisar('Informe o valor por m³ de pelo menos uma atividade.', 'erro');
      const i = P.colaboradores.findIndex(x => x.id === c.id); if (i >= 0) P.colaboradores[i] = c; else P.colaboradores.push(c);
      await salvarProjeto(); EX.colab = null; avisar('Colaborador salvo.'); exVistaEquipe();
    };
    return;
  }
  const lista = [...P.colaboradores].sort((a, b) => a.nome.localeCompare(b.nome));
  exCorpo(`
    <p class="dica">Cadastre quem opera a motosserra, o trator do arraste e quem faz o repique, com o valor pago por m³. Na hora de marcar abate, arraste ou repique, o celular pede o operador, e a aba Produção calcula a comissão de cada um.</p>
    <button class="principal" id="exq-novo">+ Novo colaborador</button>
    <table class="lista"><tr><th>Nome</th>${EXP.ATIV_COMISSAO.map(([, n]) => `<th>${n.split(' ')[0]}<br><small>R$/m³</small></th>`).join('')}<th>App</th><th></th></tr>
    ${lista.map(c => `<tr class="${c.ativo === false ? 'inativo' : ''}"><td>${esc(c.nome)}</td>${EXP.ATIV_COMISSAO.map(([k]) => `<td>${c.valores?.[k] != null ? br(c.valores[k], 2) : '–'}</td>`).join('')}<td>${esc(c.login || '')}</td><td><button class="link" data-qed="${c.id}">editar</button></td></tr>`).join('') || `<tr><td colspan="${EXP.ATIV_COMISSAO.length + 3}">Nenhum colaborador cadastrado.</td></tr>`}</table>
    <p class="dica">A lista vai para os celulares junto com o pacote da abertura (Abertura → pacote para a equipe) e o backup do projeto.</p>`);
  const abrir = c => { EX.colab = c; DB.listar('usuarios').then(u => { EX.usuarios = u || []; exVistaEquipe(); }).catch(() => { EX.usuarios = []; exVistaEquipe(); }); };
  $('#exq-novo').onclick = () => abrir({ novo: true, ativo: true, valores: {} });
  $('#ex-corpo').querySelectorAll('[data-qed]').forEach(b => b.onclick = () => abrir(JSON.parse(JSON.stringify(P.colaboradores.find(c => c.id === b.dataset.qed)))));
}

function exVistaProducao() {
  const hoje = new Date().toISOString().slice(0, 10);
  if (!EX.de) { const d = new Date(); d.setDate(1); EX.de = d.toISOString().slice(0, 10); EX.ate = hoje; }
  const todos = EXP.producao(exArvores(), S.eventos, S.toras, S.romaneios, EX.de, EX.ate);
  const admin = S.usuario?.papel === 'admin' || exFuncao() === 'encarregado';
  const lista = admin || S.usuario?.funcao === 'romaneio' ? todos : todos.filter(p => p.login === S.usuario?.login);
  const COM = EXP.comissao(exArvores(), S.eventos, S.toras, exP().colaboradores || [], EX.de, EX.ate);
  const meuColab = (exP().colaboradores || []).find(c => c.login && c.login === S.usuario?.login);
  // comissão de todos: só administradora e Operacional (quem faz romaneio, NF e GF). Encarregado vê só produção em m³.
  const veComissao = S.usuario?.papel === 'admin' || S.usuario?.funcao === 'romaneio';
  const ehEncarregado = S.usuario?.papel !== 'admin' && exFuncao() === 'encarregado';
  const comLista = veComissao ? COM.lista : ehEncarregado ? [] : COM.lista.filter(p => meuColab && p.id === meuColab.id);
  const nomeAtiv = Object.fromEntries(EXP.ATIV_COMISSAO);
  const totalGeral = comLista.reduce((x, p) => x + p.total, 0);
  const temProv = comLista.some(p => Object.values(p.ativ).some(l => l.m3Prov > 0));
  exCorpo(`
    <div class="linha2"><label>De<input type="date" id="exp-de" value="${EX.de}"></label><label>Até<input type="date" id="exp-ate" value="${EX.ate}"></label></div>
    ${ehEncarregado ? '' : `<h3>Comissão por m³</h3>
    ${(exP().colaboradores || []).length ? '' : `<div class="alerta">Nenhum colaborador com valor por m³.${admin ? ' Cadastre em "Colaboradores (R$/m³)".' : ''}</div>`}
    <table class="lista"><tr><th>Colaborador</th><th>Atividade</th><th>Qtd</th><th>m³</th><th>R$/m³</th><th>R$</th></tr>
    ${comLista.map(p => Object.entries(p.ativ).map(([k, l], i) => `<tr><td>${i ? '' : esc(p.nome) + (p.semCadastro ? ' <span class="selo laranja">sem cadastro</span>' : '')}</td><td>${esc(nomeAtiv[k])}</td><td>${l.qtd}</td><td>${br(l.m3, 3)}${l.m3Prov > 0 ? '*' : ''}</td><td>${br(l.valorM3, 2)}</td><td>${br(l.valor, 2)}</td></tr>`).join('') + `<tr class="total"><td colspan="5"><b>Total ${esc(p.nome)}</b></td><td><b>${br(p.total, 2)}</b></td></tr>`).join('') || '<tr><td colspan="6">Nada no período.</td></tr>'}
    ${veComissao && comLista.length > 1 ? `<tr class="total"><td colspan="5"><b>Total do período</b></td><td><b>${br(totalGeral, 2)}</b></td></tr>` : ''}</table>
    ${temProv ? '<p class="dica">* Inclui árvores ainda não repicadas: o volume é o do inventário (VCC) e muda para o volume medido nas toras quando o repique for lançado.</p>' : ''}
    <p class="dica">Abate e arraste pagam pelo volume medido nas toras da árvore. Repique paga pelo volume das toras que a pessoa mediu. Registros desfeitos não pagam. "Sem cadastro" é registro feito sem operador cadastrado: cadastre a pessoa e o valor para entrar no pagamento.</p>`}
    <h3>Produção por usuário do app</h3>
    <table class="lista"><tr><th>Pessoa</th><th>Abate<br><small>árv · m³ inv.</small></th><th>Não abat.</th><th>Arraste<br><small>árv · m³</small></th><th>Repique<br><small>toras · m³</small></th><th>Baldeio<br><small>toras · m³</small></th><th>Carga<br><small>rom. · m³</small></th><th>Dias</th></tr>
    ${lista.map(p => `<tr><td>${esc(p.nome)}</td><td>${p.abates} · ${br(p.volAbate, 2)}</td><td>${p.naoAbates}</td><td>${p.arrastes} · ${br(p.volArraste, 2)}</td><td>${p.toras} · ${br(p.volRepique, 2)}</td><td>${p.baldeios} · ${br(p.volBaldeio, 2)}</td><td>${p.romaneios} · ${br(p.volCarga, 2)}</td><td>${p.dias}</td></tr>`).join('') || '<tr><td colspan="8">Nada no período.</td></tr>'}</table>
    <p class="dica">Abate e arraste usam o volume do inventário (VCC) da árvore; repique, baldeio e carga usam o volume medido nas toras. Registros desfeitos não contam.${admin ? '' : ' Você vê só a sua produção.'}</p>
    ${veComissao ? '<button class="grande" id="exp-xl">Planilha de produção e comissão (.xlsx)</button>' : ''}
    <p class="dica">O pagamento usa os dados que chegaram ao escritório. Mande os seus registros na aba Enviar.</p>`);
  $('#exp-de').onchange = e => { EX.de = e.target.value; exVistaProducao(); };
  $('#exp-ate').onchange = e => { EX.ate = e.target.value; exVistaProducao(); };
  if ($('#exp-xl')) $('#exp-xl').onclick = () => {
    const cab = ['PESSOA', 'LOGIN', 'ABATES', 'M3_ABATE_INV', 'NAO_ABATIDAS', 'ARRASTES', 'M3_ARRASTE_INV', 'TORAS_REPIQUE', 'ARVORES_REPIQUE', 'M3_REPIQUE', 'TORAS_BALDEIO', 'M3_BALDEIO', 'ROMANEIOS', 'TORAS_CARGA', 'M3_CARGA', 'DIAS'];
    const r = v => +v.toFixed(4);
    const linhas = todos.map(p => [p.nome, p.login, p.abates, r(p.volAbate), p.naoAbates, p.arrastes, r(p.volArraste), p.toras, p.arvRepique, r(p.volRepique), p.baldeios, r(p.volBaldeio), p.romaneios, p.torasCarga, r(p.volCarga), p.dias]);
    const porId = Object.fromEntries(exArvores().map(a => [a.id, a])), dentro = d => { const x = String(d).slice(0, 10); return x >= EX.de && x <= EX.ate; };
    const det = [['DATA', 'PESSOA', 'ATIVIDADE', 'PLAQUETA', 'TORA', 'ETIQUETA', 'ESPECIE', 'M3', 'ANULADO']];
    for (const e of S.eventos) if (dentro(e.data)) { const a = porId[e.arvoreId], t = e.toraId && S.toras.find(x => x.id === e.toraId); det.push([e.data.replace('T', ' ').slice(0, 16), e.nome || e.login, e.tipo, e.plaqueta, t?.codigo || '', e.etiqueta || '', exNomeEsp(a?.codEsp), r(t ? t.volume : (a?.vcc || 0)), e.anulado ? 'sim' : '']); }
    for (const t of S.toras) if (dentro(t.data)) det.push([t.data.replace('T', ' ').slice(0, 16), t.nome || t.login, 'repique', t.plaqueta, t.codigo, t.etiqueta, exNomeEsp(t.codEsp), r(t.volume), t.anulado ? 'sim' : '']);
    for (const m of S.romaneios) if (dentro(m.data)) det.push([m.data.replace('T', ' ').slice(0, 16), m.nome || m.login, 'romaneio ' + m.numero, '', m.toras.length + ' toras', '', '', r(m.toras.reduce((s, id) => s + (S.toras.find(t => t.id === id)?.volume || 0), 0)), m.anulado ? 'sim' : '']);
    const comis = [['COLABORADOR', 'CPF', 'PIX', 'ATIVIDADE', 'QTD', 'M3', 'M3_PROVISORIO', 'R$_POR_M3', 'VALOR_R$']];
    const cpor = Object.fromEntries((exP().colaboradores || []).map(c => [c.id, c]));
    for (const p of COM.lista) for (const [k, l] of Object.entries(p.ativ)) comis.push([p.nome, cpor[p.id]?.cpf || '', cpor[p.id]?.pix || '', nomeAtiv[k], l.qtd, r(l.m3), r(l.m3Prov), l.valorM3, +l.valor.toFixed(2)]);
    comis.push([], ['TOTAL', '', '', '', '', '', '', '', +COM.lista.reduce((x, p) => x + p.total, 0).toFixed(2)]);
    const comDet = [['DATA', 'COLABORADOR', 'ATIVIDADE', 'PLAQUETA', 'TORA', 'ESPECIE', 'M3', 'PROVISORIO', 'R$_POR_M3', 'VALOR_R$'], ...COM.detalhe.map(d => [d.data.replace('T', ' ').slice(0, 16), d.colaborador, nomeAtiv[d.atividade], d.plaqueta, d.tora, exNomeEsp(d.codEsp), r(d.m3), d.provisorio ? 'sim' : '', d.valorM3, +d.valor.toFixed(2)])];
    baixar(nomeArq(`Producao_${EX.de}_a_${EX.ate}`) + '.xlsx', xlsx([{ nome: 'COMISSAO', linhas: comis }, { nome: 'COMISSAO_DETALHE', linhas: comDet }, { nome: 'PRODUCAO', linhas: [cab, ...linhas] }, { nome: 'DETALHE', linhas: det.sort((a, b) => String(a[0]).localeCompare(String(b[0]))) }]));
  };
}

// ----- Monitoramento (administradora) -----
function exAneisUpa() {
  const cam = S.mapa?.camadas?.find(c => c.id === 'upa'); if (!cam) return null;
  return cam.feicoes.flatMap(f => f.partes);
}
function exAuditoria() {
  return EXP.auditar({ arvores: exArvores(), eventos: S.eventos, toras: S.toras, romaneios: S.romaneios, p: exP(), upaAneis: exAneisUpa(), utm: exUtm });
}
function exVistaMonitor() {
  const P = exP(), R = exAuditoria(), bal = EXP.balanco(exArvores(), exSit(), S.toras, S.romaneios, P);
  const graves = R.filter(r => r.nivel === 'grave').length;
  exCorpo(`
    <h3>Inconsistências</h3>
    ${!exAneisUpa() ? '<div class="alerta">Sem o limite da UPA no mapa deste aparelho: a checagem de exploração fora da UPA não roda. Carregue o pacote de mapa.</div>' : ''}
    <div class="cartoes"><div><b class="${graves ? 'ruim' : 'bom'}">${graves}</b>graves</div><div><b>${R.length - graves}</b>alertas</div><div><b>${S.eventos.length + S.toras.length}</b>registros</div></div>
    ${R.length ? `<table class="lista"><tr><th></th><th>Regra</th><th>O que aconteceu</th><th></th></tr>${R.slice(0, 300).map((r, i) => `<tr><td>${r.nivel === 'grave' ? '<span class="selo vermelho">grave</span>' : '<span class="selo laranja">alerta</span>'}</td><td>${esc(r.regra)}</td><td>${esc(r.texto)}</td><td>${r.arvoreId ? `<button class="link" data-mver="${r.arvoreId}">ver</button>` : ''}</td></tr>`).join('')}</table>` : '<div class="aviso">Nenhuma inconsistência encontrada.</div>'}
    <div id="exm-card"></div>
    <button class="grande" id="exm-xl">Relatório de monitoramento (.xlsx)</button>
    <h3>Volume por espécie</h3>
    <p class="dica">Sem a regra de tolerância do decreto: o app avisa quando o volume medido nas toras passa do autorizado, mas não bloqueia. Autorizado = AUTEX digitada em Configurar ou, sem ela, o ${P.baseAutorizado.toUpperCase()} de corte do inventário.</p>
    <table class="lista"><tr><th>Espécie</th><th>Corte inv.<br><small>árv · m³</small></th><th>Autorizado m³</th><th>Abatidas</th><th>Toras · m³</th><th>Carregado m³</th><th>Saldo m³</th></tr>
    ${bal.map(l => `<tr class="${l.passou || l.semAutorizacao ? 'comalerta' : ''}"><td>${esc(exNomeEsp(l.codEsp))}</td><td>${l.nCorte} · ${br(l.volCorte, 2)}</td><td>${br(l.autorizado, 2)}</td><td>${l.nAbatidas}</td><td>${l.nToras} · ${br(l.volToras, 2)}</td><td>${br(l.volCarregado, 2)}</td><td class="${l.saldo < 0 ? 'ruim' : ''}">${br(l.saldo, 2)}</td></tr>`).join('')}</table>
    <button class="grande" id="exm-toras">Planilha de todas as toras (.xlsx)</button>
    <h3>SISFLORA 2.0</h3>
    <button class="grande" id="exm-sis">Planilha no modelo do SISFLORA: Acompanhamento de Árvores (.xlsx)</button>
    <p class="dica">Árvores em pé saem como "Para Corte"; depois do repique, uma linha por tora (A, B, C…) como "Em Esplanada" ou "Vendida" (já carregada). Código = ${esc(P.codigoSisflora || '(prefixo do SISFLORA, em Configurar)')}.plaqueta + letra.</p>
    <label>Conferir com o SISFLORA: escolha a planilha exportada de lá (ExportArvores.xlsx)<input type="file" id="exm-conc" accept=".xlsx"></label>
    <div id="exm-concres"></div>
    <h3>Corrigir toras</h3>
    <div class="linha2"><label>Plaqueta<input id="exm-plaq" type="number" inputmode="numeric"></label><button id="exm-anular" class="perigo">Anular as toras desta árvore</button></div>
    <p class="dica">As toras anuladas ficam no histórico. Depois a equipe do repique lança de novo.</p>
    <h3>Imagens de satélite</h3>
    <div id="mon-sat"></div>`);
  $('#ex-corpo').querySelectorAll('[data-mver]').forEach(b => b.onclick = () => { exMostrarCartao($('#exm-card'), b.dataset.mver, exVistaMonitor); $('#exm-card').scrollIntoView(); });
  $('#exm-xl').onclick = () => {
    baixar(nomeArq('Monitoramento_Exploracao') + '.xlsx', xlsx([
      { nome: 'INCONSISTENCIAS', linhas: [['NIVEL', 'REGRA', 'DESCRICAO', 'PLAQUETA', 'LOGIN'], ...R.map(r => [r.nivel, r.regra, r.texto, r.plaqueta ?? '', r.login ?? ''])] },
      { nome: 'VOLUME_ESPECIE', linhas: [['COD_ESP', 'ESPECIE', 'ARV_CORTE', 'M3_CORTE_INV', 'M3_AUTORIZADO', 'ARV_ABATIDAS', 'TORAS', 'M3_TORAS', 'M3_CARREGADO', 'SALDO_M3'],
        ...bal.map(l => [l.codEsp, exNomeEsp(l.codEsp), l.nCorte, +l.volCorte.toFixed(4), +l.autorizado.toFixed(4), l.nAbatidas, l.nToras, +l.volToras.toFixed(4), +l.volCarregado.toFixed(4), +l.saldo.toFixed(4)])] }]));
  };
  $('#exm-toras').onclick = () => {
    const ts = S.toras.filter(t => !t.anulado).sort((a, b) => a.etiqueta - b.etiqueta), porId = Object.fromEntries(exArvores().map(a => [a.id, a]));
    baixar(nomeArq('Toras_SISFLORA') + '.xlsx', xlsx([{ nome: 'TORAS', linhas: [EXP.CAB_TORAS, ...EXP.linhasToras(ts, porId, especie, P)] }]));
  };
  $('#exm-sis').onclick = exPlanilhaSisflora;
  $('#exm-conc').onchange = async e => {
    try {
      const f = e.target.files[0]; if (!f) return;
      const sis = EXP.lerSisflora(await lerXlsx(f));
      const prefs = [...new Set(sis.map(x => x.prefixo))];
      if (!P.codigoSisflora) avisar('Informe o prefixo do SISFLORA (ligado à AUTEX) em Configurar → AUTEX e detentor.', 'erro');
      else if (prefs.some(x => x !== P.codigoSisflora)) avisar(`A planilha tem o prefixo ${prefs.join(', ')} e a AUTEX deste projeto é ${P.codigoSisflora}. Confira se é o arquivo certo.`, 'erro');
      const c = EXP.conciliar(sis, exArvores(), exSit(), S.toras, exCarregadas(), especie), r = c.resumo, gr = c.itens.filter(x => x.nivel === 'grave').length;
      EX.conciliacao = c;
      $('#exm-concres').innerHTML = `<div class="cartoes"><div><b>${r.paraCorte}</b>Para Corte</div><div><b>${r.emEsplanada}</b>Em Esplanada</div><div><b>${r.vendida}</b>Vendida (${br(r.volVendida, 2)} m³)</div></div>
        <div class="cartoes"><div><b class="${gr ? 'ruim' : 'bom'}">${gr}</b>graves</div><div><b>${c.itens.length - gr}</b>alertas</div><div><b>${r.linhas}</b>linhas lidas</div></div>
        ${c.itens.length ? `<table class="lista"><tr><th></th><th>Regra</th><th>O que aconteceu</th></tr>${c.itens.slice(0, 300).map(x => `<tr><td>${x.nivel === 'grave' ? '<span class="selo vermelho">grave</span>' : '<span class="selo laranja">alerta</span>'}</td><td>${esc(x.regra)}</td><td>${esc(x.texto)}</td></tr>`).join('')}</table>${c.itens.length > 300 ? `<p class="dica">Mostrando 300 de ${c.itens.length}.</p>` : ''}
        <button class="grande" id="exm-concxl">Conferência SISFLORA × campo (.xlsx)</button>` : '<div class="aviso">O SISFLORA bate com o campo.</div>'}`;
      if ($('#exm-concxl')) $('#exm-concxl').onclick = () => baixar(nomeArq('Conferencia_SISFLORA') + '.xlsx', xlsx([{ nome: 'CONFERENCIA', linhas: [['NIVEL', 'REGRA', 'DESCRICAO', 'PLAQUETA'], ...c.itens.map(x => [x.nivel, x.regra, x.texto, x.plaqueta ?? ''])] }]));
    } catch (err) { console.error(err); avisar(err.message, 'erro'); }
  };
  $('#exm-anular').onclick = async () => {
    const p = $('#exm-plaq').value, ts = S.toras.filter(t => !t.anulado && String(t.plaqueta) === p); if (!ts.length) return avisar('Nenhuma tora ativa nessa plaqueta.', 'erro');
    if (ts.some(t => exCarregadas().has(t.id))) return avisar('Há toras desta árvore em romaneio. Anule o romaneio primeiro.', 'erro');
    const motivo = await perguntar(`Anular ${ts.length} toras da plaqueta ${p}. Motivo:`); if (!motivo) return;
    for (const t of ts) await exAnular('toras', t, motivo); avisar('Toras anuladas.'); exVistaMonitor();
  };
  if (typeof monTela === 'function') monTela($('#mon-sat'));
}

// ----- Abertura (administradora): AUTEX, detentor e shapes aprovados -----
function exVistaAbertura() { exCorpo(abHtml()); abLigar(exVistaAbertura); }

// ----- Configurar (administradora) -----
function exVistaConfig() {
  const P = exP(), corte = {}; exArvores().forEach(a => { if (a.categoria === 'Corte') { const l = corte[a.codEsp] = corte[a.codEsp] || { n: 0, v: 0, s: 0 }; l.n++; l.v += a.vcc || 0; l.s += a.vsc || 0; } });
  const esplMapa = S.mapa?.camadas?.find(c => c.id === 'esplanadas');
  exCorpo(`
    <h3>Esplanadas (pátios)</h3>
    <table class="lista"><tr><th>Nome</th><th>Tipo</th><th></th></tr>${P.patios.map((p, i) => `<tr><td><input data-pn="${i}" value="${esc(p.nome)}"></td><td><select data-pt="${i}"><option value="secundaria">secundária</option><option value="central" ${p.tipo === 'central' ? 'selected' : ''}>central</option></select></td><td><button class="link perigo" data-pdel="${i}">tirar</button></td></tr>`).join('')}</table>
    <div class="linha2"><button id="exc-padd">+ Esplanada</button>${esplMapa ? `<button id="exc-pmapa">Trazer as ${esplMapa.feicoes.length} do mapa</button>` : '<span class="dica">Carregue o mapa para trazer as esplanadas.</span>'}</div>
    <h3>Período restritivo</h3>
    <p class="dica">Dentro dele só sai para a serraria a tora que está na esplanada central. Datas informadas pela RT (VALIDAR na Resolução CTF 10/2017 e na AUTEX).</p>
    <div class="linha2"><label>Início (dia/mês)<input id="exc-ri" value="${exDataMd(P.restritivoIni)}" placeholder="01/02"></label><label>Fim (dia/mês)<input id="exc-rf" value="${exDataMd(P.restritivoFim)}" placeholder="01/04"></label></div>
    <h3>Volume das toras</h3>
    <label>Fórmula do volume da tora<select id="exc-form"><option value="mt">Florestal e comercial (média dos diâmetros, fator de forma)</option><option value="smalian" ${P.formulaVolume === 'smalian' ? 'selected' : ''}>Smalian ((AB pé + AB ponta)/2 × C)</option><option value="media4" ${P.formulaVolume === 'media4' ? 'selected' : ''}>Média dos 4 diâmetros (π/4 × Dm² × C)</option></select></label>
    <div class="linha2"><label>Fator de forma (vol. florestal)<input id="exc-ff" type="number" step="0.01" value="${P.fatorForma ?? 0.7}"></label>
      <label>Volume que vale no romaneio, SISFLORA e NF<select id="exc-vrom"><option value="comercial">comercial</option><option value="florestal" ${P.volumeRomaneio === 'florestal' ? 'selected' : ''}>florestal</option></select></label></div>
    <label>Comprimento do volume (só Smalian e média dos 4)<select id="exc-comp"><option value="comercial">comercial</option><option value="florestal" ${P.comprimentoVolume === 'florestal' ? 'selected' : ''}>florestal</option></select></label>
    <p class="dica">Confira com o modelo de romaneio aceito pelo SISFLORA 2.0 antes de começar. Toras já salvas guardam o volume calculado na hora.</p>
    <h3>Alertas do monitoramento</h3>
    <div class="linha2"><label>GPS × árvore no abate (m)<input id="exc-gps" type="number" value="${P.gpsTolAbate}"></label><label>Velocidade máx. entre abates (km/h)<input id="exc-vel" type="number" value="${P.velMaxKmh}"></label></div>
    <div class="linha2"><label>Toras acima do inventário (%)<input id="exc-tol" type="number" value="${P.volTolArvorePct}"></label><label>Volume máx. por árvore (m³)<input id="exc-vmax" type="number" value="${P.volMaxArvore}"></label></div>
    <h3>Volume autorizado por espécie (AUTEX)</h3>
    <label>Sem volume digitado, usar do inventário<select id="exc-base"><option value="vcc">VCC (com casca)</option><option value="vsc" ${P.baseAutorizado === 'vsc' ? 'selected' : ''}>VSC (sem casca)</option></select></label>
    <table class="lista"><tr><th>Espécie</th><th>Árv. corte</th><th>VCC</th><th>VSC</th><th>m³ na AUTEX</th></tr>
    ${Object.entries(corte).sort((a, b) => b[1].v - a[1].v).map(([cod, l]) => `<tr><td>${esc(exNomeEsp(cod))}</td><td>${l.n}</td><td>${br(l.v, 2)}</td><td>${br(l.s, 2)}</td><td><input data-autex="${esc(cod)}" type="number" step="0.001" value="${P.autex[cod] ?? ''}"></td></tr>`).join('')}</table>
    <button class="principal" id="exc-salvar">Salvar configuração</button>
    <h3>Etiquetas QR das toras</h3>
    <p class="dica">Gere as etiquetas no escritório, com número sequencial. A equipe do repique usa na ordem, uma por tora, do pé para a ponta.</p>
    <div class="linha2"><label>Primeiro número<input id="exc-ede" type="number" value="${Math.max(0, ...P.etiquetas.map(f => f.ate)) + 1}"></label><label>Quantidade<input id="exc-eqt" type="number" value="200"></label></div>
    <label>Etiquetas por folha A4<select id="exc-epf"><option value="24">24 (3 × 8)</option><option value="40">40 (4 × 10)</option><option value="12">12 (2 × 6, grandes)</option></select></label>
    <button class="grande" id="exc-egerar">Gerar e imprimir etiquetas</button>
    ${P.etiquetas.length ? `<table class="lista"><tr><th>De</th><th>Até</th><th>Gerada em</th><th></th></tr>${P.etiquetas.map((f, i) => `<tr><td>${f.de}</td><td>${f.ate}</td><td>${new Date(f.data).toLocaleDateString('pt-BR')}</td><td><button class="link" data-ereimp="${i}">reimprimir</button></td></tr>`).join('')}</table>` : ''}`);
  const salvar = async () => { await salvarProjeto(); };
  const reler = () => exVistaConfig();
  $('#ex-corpo').querySelectorAll('[data-pn]').forEach(i => i.onchange = async () => { P.patios[+i.dataset.pn].nome = i.value; await salvar(); });
  $('#ex-corpo').querySelectorAll('[data-pt]').forEach(i => i.onchange = async () => { P.patios[+i.dataset.pt].tipo = i.value; await salvar(); });
  $('#ex-corpo').querySelectorAll('[data-pdel]').forEach(b => b.onclick = async () => {
    const p = P.patios[+b.dataset.pdel]; if ((S.toras || []).some(t => !t.anulado && t.patio === p.id)) return avisar('Há toras nesta esplanada.', 'erro');
    P.patios.splice(+b.dataset.pdel, 1); await salvar(); reler();
  });
  $('#exc-padd').onclick = async () => { P.patios.push({ id: uid(), nome: `Esplanada ${P.patios.length + 1}`, tipo: P.patios.length ? 'secundaria' : 'central' }); await salvar(); reler(); };
  if ($('#exc-pmapa')) $('#exc-pmapa').onclick = async () => {
    let n = 0;
    esplMapa.feicoes.forEach((f, i) => { const at = f.atrib || {}, nome = String(at.NOME || at.NOME_ESPL || at.ESPLANADA || at.ID || at.id || `Esplanada ${i + 1}`);
      if (!P.patios.some(p => p.nome === nome)) { P.patios.push({ id: uid(), nome, tipo: /central|principal/i.test(JSON.stringify(at)) ? 'central' : 'secundaria' }); n++; } });
    await salvar(); avisar(`${n} esplanadas trazidas do mapa. Marque qual é a central.`); reler();
  };
  $('#exc-salvar').onclick = async () => {
    const md = v => { const m = /^(\d{1,2})\/(\d{1,2})$/.exec(v.trim()); return m ? `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
    const ri = md($('#exc-ri').value), rf = md($('#exc-rf').value); if (!ri || !rf) return avisar('Período restritivo: use dia/mês, como 01/02.', 'erro');
    Object.assign(P, { restritivoIni: ri, restritivoFim: rf, formulaVolume: $('#exc-form').value, fatorForma: num($('#exc-ff').value) || 0.7, volumeRomaneio: $('#exc-vrom').value, comprimentoVolume: $('#exc-comp').value, gpsTolAbate: +$('#exc-gps').value || 50, velMaxKmh: +$('#exc-vel').value || 6,
      volTolArvorePct: +$('#exc-tol').value || 30, volMaxArvore: +$('#exc-vmax').value || 40, baseAutorizado: $('#exc-base').value });
    P.autex = {}; $('#ex-corpo').querySelectorAll('[data-autex]').forEach(i => { if (num(i.value) > 0) P.autex[i.dataset.autex] = num(i.value); });
    await salvar(); avisar('Configuração salva. Mande o backup do projeto para os celulares da equipe.');
  };
  $('#exc-egerar').onclick = async () => {
    const de = Math.round(num($('#exc-ede').value)), qt = Math.round(num($('#exc-eqt').value)); if (!(de > 0) || !(qt > 0) || qt > 5000) return avisar('Informe o primeiro número e a quantidade (até 5000).', 'erro');
    const ate = de + qt - 1; if (P.etiquetas.some(f => de <= f.ate && ate >= f.de)) return avisar('Essa faixa já foi gerada. Use reimprimir.', 'erro');
    P.etiquetas.push({ de, ate, data: new Date().toISOString(), por: S.usuario?.login }); await salvar();
    await exImprimirEtiquetas(de, ate, +$('#exc-epf').value); reler();
  };
  $('#ex-corpo').querySelectorAll('[data-ereimp]').forEach(b => b.onclick = () => { const f = P.etiquetas[+b.dataset.ereimp]; exImprimirEtiquetas(f.de, f.ate, 24); });
}

async function exImprimirEtiquetas(de, ate, porFolha = 24) {
  await carregarScript('vendor/qr/qrcode.js');
  const col = { 12: 2, 24: 3, 40: 4 }[porFolha] || 3, lin = porFolha / col;
  const svg = n => { const q = qrcode(0, 'M'); q.addData(EXP.textoQr(n)); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
  const cel = []; for (let n = de; n <= ate; n++) cel.push(`<div class="e"><div class="q">${svg(n)}</div><div class="t"><b>${String(n).padStart(6, '0')}</b><span>${esc(S.projeto.imovel || '')}</span><span>Tora · Florest</span></div></div>`);
  const html = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>Etiquetas ${de}-${ate}</title><style>
    @page{size:A4;margin:8mm}body{margin:0;font-family:system-ui,sans-serif}
    .g{display:grid;grid-template-columns:repeat(${col},1fr);grid-auto-rows:calc((297mm - 16mm) / ${lin});page-break-after:always}
    .e{border:1px dashed #bbb;display:flex;align-items:center;gap:3mm;padding:2mm;overflow:hidden}.q{height:100%;aspect-ratio:1}.q svg{width:100%;height:100%}
    .t{display:flex;flex-direction:column;font-size:${col > 3 ? 8 : 10}px}.t b{font-size:${col > 3 ? 16 : col > 2 ? 22 : 30}px;letter-spacing:1px}</style>
    ${Array.from({ length: Math.ceil(cel.length / porFolha) }, (_, i) => `<div class="g">${cel.slice(i * porFolha, (i + 1) * porFolha).join('')}</div>`).join('')}</html>`;
  exImprimirHtml(html, nomeArq(`Etiquetas_${de}_a_${ate}`) + '.html');
}

function carregarScript(src) {
  carregarScript.feitos = carregarScript.feitos || {};
  return carregarScript.feitos[src] = carregarScript.feitos[src] || new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('Não carregou ' + src)); document.head.appendChild(s); });
}

// ---------- leitor de QR (câmera ao vivo; se não der, foto da etiqueta) ----------
async function lerQr() {
  const det = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  if (!det) await carregarScript('vendor/qr/jsQR.js').catch(() => null);
  return new Promise(ok => {
    const cx = document.createElement('div'); cx.className = 'qr-tela';
    cx.innerHTML = `<video playsinline muted></video><div class="qr-mira"></div><div class="qr-barra"><label class="botao-foto">📷 Foto da etiqueta<input type="file" accept="image/*" capture="environment" hidden></label><button>Fechar</button></div><form class="qr-digitar"><input type="number" inputmode="numeric" placeholder="ou digite o nº da etiqueta"><button>OK</button></form><div class="qr-msg">Aponte a câmera para a etiqueta</div>`;
    document.body.appendChild(cx);
    const video = cx.querySelector('video'), cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    let fim = false, stream = null;
    const terminar = v => { if (fim) return; fim = true; stream?.getTracks().forEach(t => t.stop()); cx.remove(); if (v) navigator.vibrate?.(80); ok(v); };
    const decodificar = async fonte => {
      if (det) { try { const r = await det.detect(fonte); if (r[0]) return r[0].rawValue; } catch (e) { } }
      if (window.jsQR) { const w = fonte.videoWidth || fonte.naturalWidth || fonte.width, h = fonte.videoHeight || fonte.naturalHeight || fonte.height; if (!w) return null;
        const k = Math.min(1, 900 / Math.max(w, h)); cv.width = w * k; cv.height = h * k; g.drawImage(fonte, 0, 0, cv.width, cv.height);
        const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); return r?.data || null; }
      return null;
    };
    cx.querySelector('.qr-barra button').onclick = () => terminar(null);
    cx.querySelector('.qr-digitar').onsubmit = e => { e.preventDefault(); const v = +e.target.querySelector('input').value; if (v > 0) terminar(EXP.textoQr(v)); };
    cx.querySelector('input').onchange = async e => { const f = e.target.files[0]; if (!f) return; const img = new Image(); img.src = URL.createObjectURL(f); await img.decode().catch(() => null);
      const v = await decodificar(img); if (v) terminar(v); else cx.querySelector('.qr-msg').textContent = 'Não li o código na foto. Tente de novo mais perto.'; };
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then(s => {
      stream = s; video.srcObject = s; video.play();
      const passo = async () => { if (fim) return; if (video.readyState >= 2) { const v = await decodificar(video); if (v) return terminar(v); } setTimeout(passo, 200); };
      passo();
    }).catch(() => { cx.querySelector('.qr-msg').textContent = 'Câmera indisponível: use a foto da etiqueta.'; });
  });
}

// Leitura do QR fora do repique: mostra tudo sobre a tora (árvore, diâmetros, comprimentos, volume, UT)
async function exConsultarTora() {
  if (!S.eventos) await exCarregar();
  const n = EXP.lerEtiqueta(await lerQr()); if (n == null) return;
  const t = (S.toras || []).find(x => +x.etiqueta === n && !x.anulado);
  if (!t) return avisar(EXP.etiquetaGerada(exP(), n) ? `Etiqueta ${n} foi impressa no escritório e ainda está livre: nenhuma tora foi lançada com ela.` : `Etiqueta ${n} não está em nenhuma faixa impressa no escritório.`, 'erro');
  const a = exArvores().find(x => x.id === t.arvoreId) || {}, P = exP(), rom = (S.romaneios || []).find(m => !m.anulado && m.toras.includes(t.id));
  const cx = document.createElement('div'); cx.className = 'qr-tela qr-info';
  cx.innerHTML = `<div class="ex-ficha"><div class="ex-ficha-topo"><b class="ex-plaq">${esc(t.codigo)}</b><span>Etiqueta ${t.etiqueta}</span></div>
    <div class="ex-grade"><div><small>Árvore (plaqueta)</small><b>${t.plaqueta}</b></div><div><small>Espécie</small><b>${esc(exNomeEsp(t.codEsp))}</b></div><div><small>UPA · UT · Faixa</small><b>${a.upa ?? '–'} · ${a.ut ?? '–'} · ${a.faixa ?? '–'}</b></div>
      <div><small>D1 · D2 pé</small><b>${t.d1} · ${t.d2} cm</b></div><div><small>D3 · D4 ponta</small><b>${t.d3 ?? '–'} · ${t.d4 ?? '–'} cm</b></div><div><small>Comp. florestal · comercial</small><b>${t.compFlorestal ?? '–'} · ${t.compComercial ?? '–'} m</b></div>
      <div><small>Volume</small><b>${exVol(t.volume)} m³</b></div><div><small>Esplanada</small><b>${esc(EXP.patio(P, t.patio)?.nome || '')}</b></div><div><small>Romaneio</small><b>${rom ? rom.numero : 'no pátio'}</b></div>
      <div><small>Repique</small><b>${new Date(t.data).toLocaleString('pt-BR')} · ${esc(t.nome || t.login)}</b></div></div>
    <button class="principal">Fechar</button></div>`;
  document.body.appendChild(cx); cx.querySelector('button').onclick = () => cx.remove();
}

// ---------- envio ao escritório (sem servidor: pacote por WhatsApp, e-mail ou cabo) ----------
// Quem não tem função na exploração (equipe do inventário) manda tudo pelo backup: as trilhas dela não contam aqui,
// senão o aviso leva a um pacote sem as árvores coletadas.
function exPendentes() { return !exFuncao() ? 0 : [...(S.eventos || []), ...(S.toras || []), ...(S.romaneios || []), ...(S.clientes || []), ...(S.veiculos || []), ...(S.trilhas || []).filter(t => t.fim)].filter(x => !x.enviado).length; }
function exAvisoRede() {
  const n = exPendentes(), b = $('#ex-rede'); if (!b) return;
  b.hidden = !(n && navigator.onLine); b.innerHTML = `Internet disponível: ${n} registro(s) da exploração para mandar ao escritório. <button class="link" id="ex-rede-ir">Enviar agora</button>`;
  const ir = $('#ex-rede-ir'); if (ir) ir.onclick = () => { EX.vista = 'envio'; mostrarAba('exploracao'); };
}
if (typeof window !== 'undefined') { window.addEventListener('online', exAvisoRede); window.addEventListener('offline', exAvisoRede); }

function exVistaEnvio() {
  const n = exPendentes(), admin = S.usuario?.papel === 'admin';
  exCorpo(`
    <div class="${n ? 'alerta' : 'aviso'}">${n ? `${n} registro(s) ainda não enviados ao escritório.` : 'Tudo enviado.'}</div>
    <button class="principal" id="exe-enviar">Enviar ao escritório (${n} novos)</button>
    <button class="grande" id="exe-tudo">Gerar pacote com tudo da exploração</button>
    <p class="dica">Quando o celular pegar internet, toque em Enviar e mande o arquivo pelo WhatsApp ou e-mail para a administradora. No escritório, ela recebe o pacote aqui embaixo. Os registros não saem do celular: o pacote é uma cópia.</p>
    <h3>Receber pacotes (da equipe ou de abertura)</h3>
    <input type="file" id="exe-receber" multiple>
    ${admin ? `<h3>Mandar o projeto para a equipe</h3><p class="dica">Os celulares da exploração precisam das árvores do inventário, do mapa e da configuração (esplanadas, etiquetas). Mande o backup do projeto (aba Exportar) e o pacote do mapa, e um pacote com tudo da exploração para a equipe ver o que já foi feito.</p>` : ''}`);
  const gerar = async soNovos => {
    const sel = l => (l || []).filter(x => !soNovos || !x.enviado);
    const pac = { tipo: 'florest-exploracao', versao: 1, data: new Date().toISOString(), de: S.usuario?.login, nome: S.usuario?.nome, imovel: S.projeto.imovel, eventos: sel(S.eventos), toras: sel(S.toras), romaneios: sel(S.romaneios), clientes: sel(S.clientes), veiculos: sel(S.veiculos), trilhas: sel((S.trilhas || []).filter(t => t.fim)), explo: admin ? exP() : undefined };
    const total = pac.eventos.length + pac.toras.length + pac.romaneios.length + pac.clientes.length + pac.veiculos.length + pac.trilhas.length; if (!total) return avisar('Nada novo para enviar.', 'erro');
    baixar(nomeArq('Exploracao_' + (S.usuario?.login || 'aparelho') + '_' + new Date().toTimeString().slice(0, 5).replace(':', 'h')) + '.txt', JSON.stringify(pac), 'text/plain');
    for (const [loja, l] of [['exploracao', pac.eventos], ['toras', pac.toras], ['romaneios', pac.romaneios], ['clientes', pac.clientes], ['veiculos', pac.veiculos], ['trilhas', pac.trilhas]]) for (const x of l) if (!x.enviado) { x.enviado = true; await DB.salvar(loja, x); }
    avisar(`${total} registro(s) no pacote.`); exVistaEnvio(); exAvisoRede();
  };
  $('#exe-enviar').onclick = () => gerar(true); $('#exe-tudo').onclick = () => gerar(false);
  $('#exe-receber').onchange = async e => {
    try { let msg = []; for (const f of e.target.files) msg.push(await exReceberPacote(lerPacote(await f.text()))); avisar(msg.join(' ')); telaExploracao(); }
    catch (err) { avisar(err.message, 'erro'); }
  };
}
// junta registros vindos de outro aparelho: o mais recente vence (alteradoEm ou data)
async function exReceberPacote(d) {
  if (d.tipo === 'florest-abertura') return abAplicarPacote(d);
  if (d.tipo !== 'florest-exploracao') throw new Error('Arquivo não é um pacote da exploração.');
  if (!S.eventos) await exCarregar();
  await cadCarregar();
  let n = 0; const quando = x => x.alteradoEm || x.data || x.fim || '';
  for (const [loja, chave] of [['exploracao', 'eventos'], ['toras', 'toras'], ['romaneios', 'romaneios'], ['clientes', 'clientes'], ['veiculos', 'veiculos'], ['trilhas', 'trilhas']]) {
    const meus = S[chave] || (S[chave] = []);
    for (const x of d[chave] || []) {
      const i = meus.findIndex(y => y.id === x.id);
      if (i >= 0 && quando(meus[i]) >= quando(x)) continue;
      const novo = { ...x, enviado: true }; await DB.salvar(loja, novo); if (i >= 0) meus[i] = novo; else meus.push(novo); n++;
    }
  }
  if (d.explo && S.usuario?.papel !== 'admin') { Object.assign(exP(), d.explo); await salvarProjeto(); }
  return `${n} registro(s) recebidos de ${d.nome || d.de || 'outro aparelho'}.`;
}
// para o backup geral do app
async function exDadosBackup() { if (!S.eventos) await exCarregar(); await cadCarregar(); return { exploracao: S.eventos, toras: S.toras, romaneios: S.romaneios, clientes: S.clientes, veiculos: S.veiculos }; }
async function exImportarBackup(d) { if (d.exploracao || d.toras || d.romaneios || d.clientes || d.veiculos) await exReceberPacote({ tipo: 'florest-exploracao', eventos: d.exploracao, toras: d.toras, romaneios: d.romaneios, clientes: d.clientes, veiculos: d.veiculos, nome: d.equipe }); }
