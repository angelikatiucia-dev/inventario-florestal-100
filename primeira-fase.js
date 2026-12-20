// Aba "1ª fase": Licença Florestal (e-SAC/SIMLAM) antes do inventário 100%. Protocolar a 1ª fase cedo adianta a análise;
// depois do protocolo a IN SEMA 06/2023 só permite a infraestrutura mínima para o inventário (estradas primárias até 6 m).
// O app monta os arquivos; a RT revisa, assina e protocola.

const PF_GRUPOS = ['Imóvel rural', 'Proprietário do imóvel', 'Detentor do POA', 'Elaborador/executor (responsável técnico)', 'Representante legal (se houver)'];

function pfHa(v) { return POS.fmt(v || 0, 2); }

function pfHistorico() {
  const din = PI_.plan?.dinamica;
  if (!window.florestDesktop) return '<p class="dica">A dinâmica de desmate (seletiva e fogo) é feita na aba Planejamento, no programa de computador.</p>';
  if (!din) return '<div class="alerta">Gere a dinâmica de desmatamento na aba Planejamento para conferir seletiva e fogo antes de protocolar.</div>';
  const r = din.restricoes;
  if (!r) return '<div class="alerta">Gere a dinâmica de novo no Planejamento: a versão salva não tem o histórico de seletiva e fogo por área.</div>';
  const linha = (txt, ha, acao, ruim) => `<tr><td>${txt}</td><td>${pfHa(ha)}</td><td>${ha > 0 ? (ruim ? `<b>${acao}</b>` : acao) : 'ok'}</td></tr>`;
  return `<table class="lista"><tr><th>Histórico da área</th><th>ha</th><th>O que fazer</th></tr>
    ${linha('Exploração seletiva (qualquer ano)', r.seletivaHa, 'Informar a exploração seletiva anterior', false)}
    ${linha('Fogo (qualquer ano)', r.fogoHa, 'Informar o fogo na área', false)}
    ${linha('Duas seletivas na mesma área', r.duplaSeletiva.ha, 'Não pode manejar: tirar da AMF/UPA', true)}
    ${linha('Seletiva + fogo na mesma área', r.seletivaFogo.ha, 'Apresentar o relatório técnico de fogo (gerado abaixo)', true)}</table>
    ${alertasHistorico().map(a => `<div class="alerta">${esc(a)}</div>`).join('')}`;
}

async function telaPrimeiraFase() {
  const el = $('#aba-primeirafase'), P = S.projeto;
  await piCarregar();
  const np = { ...(P.posPendencia1 || {}), fase: '1' };
  const campoPoa = ([k, rot, , tipo]) => tipo === 'texto'
    ? `<label>${rot}<textarea data-poa="${k}" rows="3">${esc(poaValor(k))}</textarea></label>`
    : `<label>${rot}<input data-poa="${k}" value="${esc(poaValor(k))}"></label>`;
  const temFogo = PI_.plan?.dinamica?.restricoes?.seletivaFogo.ha > 0;
  el.innerHTML = `
    <h2>1ª fase: Licença Florestal</h2>
    <p class="dica">A 1ª fase pode ser protocolada antes do inventário 100%, o que adianta a aprovação. Depois do protocolo só é permitida a infraestrutura mínima para o inventário: proteção, acampamento e estradas primárias de até 6 m (IN SEMA 06/2023). As pastas seguem o modelo das fazendas Vale do Verde XX e XXII.</p>

    <h3>1. Imóvel e partes</h3>
    <label>Área de Manejo Florestal (AMF, ha)<input id="pf-amf" type="number" step="0.0001" value="${esc(P.areaPlano || '')}"></label>
    ${campoPoa(['protocoloLf', 'Nº do processo/protocolo da Licença Florestal (se já houver)'])}
    ${POA_CAMPOS.filter(([t]) => PF_GRUPOS.includes(t)).map(([titulo, campos]) => `<details><summary>${esc(titulo)}</summary>${campos.map(campoPoa).join('')}</details>`).join('')}

    <h3>2. Histórico de exploração seletiva e fogo</h3>
    <p class="dica">Duas explorações seletivas na mesma área: a área não pode entrar no manejo. Uma seletiva e um fogo na mesma área: apresentar o relatório técnico de fogo.</p>
    ${pfHistorico()}

    <h3>3. Exportar para o protocolo</h3>
    <button class="grande" id="pf-pacote"><b>⬇ 1ª fase: Licença Florestal / E-SAC (.zip)</b></button>
    <details><summary>Documentos avulsos</summary>
    <button class="grande" id="pf-oficio">Ofício: partes e relação jurídica (.docx)</button>
    <button class="grande" id="pf-pub">Súmula para publicação no DOE e jornal (.docx)</button>
    ${temFogo ? '<button class="grande" id="pf-fogo">Relatório técnico de fogo (.docx)</button>' : ''}
    </details>

    <h3>4. Resposta a notificação da 1ª fase (NP)</h3>
    <div class="linha2"><label>NP nº<input data-np1="numero" value="${esc(np.numero || '')}"></label>
      <label>Processo nº<input data-np1="processo" value="${esc(np.processo || '')}"></label></div>
    <label>Itens da notificação<textarea data-np1="itens" rows="6" placeholder="1. Apresentar publicação...">${esc(np.itens || '')}</textarea></label>
    <button class="grande" id="pf-pend"><b>⬇ Resposta à pendência da 1ª fase (.zip)</b></button>

    <h3>Checklist da 1ª fase</h3>
    ${htmlChecklist(1, null)}`;

  const nome = b => `${b}_${(P.imovel || 'projeto').replace(/[^\w-]+/g, '_')}`;
  const gerar = async (fn, base) => {
    try { const b = await fn(); baixar(nome(base) + '.zip', b, 'application/zip'); avisar('Pacote gerado. Revise os .docx, salve em PDF, assine e protocole.'); }
    catch (err) { console.error(err); avisar('Erro ao gerar o pacote: ' + err.message, 'erro'); }
  };
  $('#pf-amf').onchange = async e => { P.areaPlano = num(e.target.value) || ''; await salvarProjeto(); avisar('Salvo.'); };
  el.querySelectorAll('[data-poa]').forEach(i => i.onchange = async () => { P.poa = P.poa || {}; P.poa[i.dataset.poa] = i.value; await salvarProjeto(); avisar('Salvo.'); });
  el.querySelectorAll('[data-chk]').forEach(i => i.onchange = async () => { P.posChecklist = { ...(P.posChecklist || {}), [i.dataset.chk]: i.checked }; await salvarProjeto(); });
  el.querySelectorAll('[data-np1]').forEach(i => i.onchange = async () => { P.posPendencia1 = { ...(P.posPendencia1 || {}), [i.dataset.np1]: i.value }; await salvarProjeto(); });
  $('#pf-pacote').onclick = () => gerar(() => pacoteFase1(null), '1a_FASE_LF');
  $('#pf-oficio').onclick = () => baixar(nome('OFICIO_FASE1') + '.docx', docOficioFase1(null), 'application/octet-stream');
  $('#pf-pub').onclick = () => baixar(nome('PUBLICACAO') + '.docx', docPublicacao(null), 'application/octet-stream');
  if ($('#pf-fogo')) $('#pf-fogo').onclick = () => baixar(nome('RELATORIO_FOGO') + '.docx', docRelatorioFogo(), 'application/octet-stream');
  $('#pf-pend').onclick = () => gerar(() => pacotePendencia(null, { ...(P.posPendencia1 || {}), fase: '1' }), 'PENDENCIA_1a_FASE_NP' + (P.posPendencia1?.numero || '').replace(/\D+/g, ''));
}
