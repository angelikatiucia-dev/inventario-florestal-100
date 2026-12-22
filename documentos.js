// Rascunho da NFA-e (nota fiscal avulsa da Sefaz-MT, emitida de graça no site da Sefaz Digital) e da GF1 (SISFLORA 2.0),
// montado a partir do romaneio fechado, do cliente e do veículo. O app NÃO emite nem entra nos sistemas: o operador
// confere cada campo, copia para o site oficial e emite com o acesso dele. Depois anota aqui os números da NF e da GF.
// CFOP, natureza da operação, NCM e preço são informados pelo escritório (conferir com o contador).
const DOC = (() => {
  const FISCAL = () => ({ natureza: '', cfopInterno: '', cfopInterestadual: '', ncm: '', unidade: 'M3', infAdic: '', precos: {} });
  const VALIDADE_GF = { interna: 6, interestadualExtra: 10 };   // Decreto 937/2024: 6 dias em MT, mais 10 até o destino fora de MT
  const ufOrigem = 'MT';

  function montar(m, toras, P, projeto, especie, nomeEsp) {
    const F = { ...FISCAL(), ...(P.fiscal || {}) };
    const cli = m.cliente || {}, vei = m.veiculo || {}, uf = (cli.uf || ufOrigem).toUpperCase(), inter = uf !== ufOrigem;
    const esp = {};
    for (const t of toras) {
      const e = esp[t.codEsp] = esp[t.codEsp] || { codEsp: t.codEsp, popular: nomeEsp(t.codEsp), cientifico: especie(t.codEsp)?.cientifico || '', toras: 0, volume: 0 };
      e.toras++; e.volume += t.volume;
    }
    const itens = Object.values(esp).map(e => {
      const vol = +e.volume.toFixed(4), preco = +F.precos?.[e.codEsp] || 0;
      return { ...e, volume: vol, descricao: `Madeira em tora - ${e.popular}${e.cientifico ? ' (' + e.cientifico + ')' : ''}`, ncm: F.ncm, unidade: F.unidade, preco, total: +(vol * preco).toFixed(2) };
    }).sort((a, b) => a.popular.localeCompare(b.popular));
    const volume = +itens.reduce((s, i) => s + i.volume, 0).toFixed(4), total = +itens.reduce((s, i) => s + i.total, 0).toFixed(2);
    const gpsCarga = m.fotosCarga?.[0]?.gps || m.gps || null;
    const coord = g => g && g.lat != null ? `${(+g.lat).toFixed(6)}, ${(+g.lon).toFixed(6)}` : '';
    const doc = m.doc || {};
    const infAdic = [F.infAdic, `Romaneio nº ${m.numero}`, P.autexNumero && `AUTEX ${P.autexNumero}`, P.ccsemaDetentor && `CC-SEMA remetente ${P.ccsemaDetentor}`,
      m.destinoCcsema && `CC-SEMA destinatário ${m.destinoCcsema}`, doc.gfNumero && `GF1 nº ${doc.gfNumero}`, `${toras.length} toras, ${String(volume).replace('.', ',')} m³`].filter(Boolean).join(' · ');

    const nfa = {
      emitente: [['Nome do produtor / detentor', P.detentorNome], ['CPF/CNPJ', P.detentorDoc], ['Inscrição estadual', P.inscricaoEstadual], ['Imóvel (local de saída)', projeto.imovel], ['Município', projeto.municipio], ['UF', ufOrigem]],
      operacao: [['Natureza da operação', F.natureza], ['CFOP', inter ? F.cfopInterestadual : F.cfopInterno], ['Operação', inter ? `Interestadual (${ufOrigem} → ${uf})` : 'Interna (dentro de MT)']],
      destinatario: [['Nome / razão social', cli.nome || m.destino], ['CPF/CNPJ', cli.doc], ['Inscrição estadual', cli.ie], ['Endereço', cli.endereco], ['Município', cli.municipio || m.destinoMunicipio], ['UF', uf]],
      itens,
      totais: [['Volume total (m³)', volume], ['Valor total dos produtos (R$)', total]],
      transporte: [['Modalidade do frete', ''], ['Placa do caminhão', vei.placa || m.placa], ['Placa do reboque', vei.placa2], ['Tipo de veículo', vei.tipo], ['RENAVAM', vei.renavam], ['Transportador (proprietário)', vei.proprietario], ['CPF/CNPJ do transportador', vei.proprietarioDoc], ['Motorista', m.motorista], ['CPF do motorista', m.motoristaCpf], ['Quantidade de volumes (toras)', toras.length]],
      infAdic,
    };
    const gf = [
      ['Tipo', 'GF1 (madeira em tora)'], ['Nº da NF vinculada', doc.nfNumero || ''], ['AUTEX', P.autexNumero], ['CC-SEMA do remetente', P.ccsemaDetentor], ['CC-SEMA do destinatário', m.destinoCcsema],
      ['IE do destinatário', cli.ie], ['Coordenadas de origem (lat, lon)', coord(gpsCarga)], ['Coordenadas de destino (lat, lon)', coord(cli)], ['Placa', vei.placa || m.placa], ['Volume total (m³)', volume],
      ['Validade', inter ? `${VALIDADE_GF.interna} dias em MT + ${VALIDADE_GF.interestadualExtra} dias até o destino` : `${VALIDADE_GF.interna} dias`],
    ];
    const pend = [];
    const falta = (v, txt) => { if (v == null || v === '' || v === 0) pend.push(txt); };
    falta(P.detentorNome, 'Nome do detentor (Configurar)'); falta(P.detentorDoc, 'CPF/CNPJ do detentor (Configurar)'); falta(P.inscricaoEstadual, 'Inscrição estadual do detentor (Abertura)');
    falta(P.autexNumero, 'Número da AUTEX (Abertura)'); falta(P.ccsemaDetentor, 'CC-SEMA do detentor (Configurar)');
    falta(F.natureza, 'Natureza da operação'); falta(inter ? F.cfopInterestadual : F.cfopInterno, `CFOP ${inter ? 'interestadual' : 'interno'}`); falta(F.ncm, 'NCM da madeira em tora');
    falta(cli.doc, 'CPF/CNPJ do cliente'); falta(cli.ie, 'IE do cliente'); falta(m.destinoCcsema, 'CC-SEMA do cliente'); falta(coord(cli), 'Coordenadas do cliente (foto do pátio)');
    falta(coord(gpsCarga), 'Coordenadas da carga (foto da carga)'); falta(vei.placa || m.placa, 'Placa do veículo'); falta(m.motoristaCpf, 'CPF do motorista');
    itens.forEach(i => { if (!(i.preco > 0)) pend.push(`Preço por m³ de ${i.popular}`); });
    return { nfa, gf, pendencias: pend, interestadual: inter, volume, total };
  }
  return { FISCAL, VALIDADE_GF, montar };
})();
if (typeof module !== 'undefined') module.exports = DOC;

// ---------- tela ----------
function docFiscal() { const P = exP(); P.fiscal = { ...DOC.FISCAL(), ...(P.fiscal || {}) }; return P.fiscal; }
function docTela(id) {
  const m = S.romaneios.find(x => x.id === id); if (!m) return;
  const P = exP(), F = docFiscal(), toras = m.toras.map(t => S.toras.find(x => x.id === t)).filter(Boolean);
  const R = DOC.montar(m, toras, P, S.projeto, especie, exNomeEsp), d = m.doc || {};
  const admin = S.usuario?.papel === 'admin';
  const val = v => v == null || v === '' ? '<i class="vazio">falta</i>' : esc(typeof v === 'number' ? String(v).replace('.', ',') : v);
  const linha = ([k, v]) => `<tr><th>${esc(k)}</th><td>${val(v)}</td><td>${v != null && v !== '' ? `<button class="link" data-copia="${esc(String(typeof v === 'number' ? String(v).replace('.', ',') : v))}">copiar</button>` : ''}</td></tr>`;
  const bloco = (t, l) => `<h4>${t}</h4><table class="lista doc-campos">${l.map(linha).join('')}</table>`;
  exCorpo(`
    <button class="link" id="doc-voltar">← voltar aos romaneios</button>
    <h3>Rascunho da NFA-e e da GF1 · romaneio ${m.numero}</h3>
    <div class="aviso">O app só monta o rascunho. A NFA-e é emitida por vocês no site da Sefaz-MT (Sefaz Digital) e a GF1 no SISFLORA, com o acesso do operador. Confira cada campo antes de emitir.</div>
    ${R.pendencias.length ? `<div class="alerta"><b>Falta preencher:</b><br>${R.pendencias.map(esc).join('<br>')}</div>` : '<div class="aviso">Todos os campos do rascunho estão preenchidos.</div>'}
    ${d.nfNumero || d.gfNumero ? `<div class="aviso">Emitidas: NF ${esc(d.nfNumero || '–')} · GF1 ${esc(d.gfNumero || '–')}</div>` : ''}
    ${admin ? `<details ${F.natureza && F.ncm ? '' : 'open'}><summary>Dados fiscais (definidos pelo contador)</summary>
      <label>Natureza da operação<input data-fis="natureza" value="${esc(F.natureza)}" placeholder="ex.: Venda de produção do estabelecimento"></label>
      <div class="linha2"><label>CFOP dentro de MT<input data-fis="cfopInterno" value="${esc(F.cfopInterno)}" inputmode="numeric"></label><label>CFOP para outro estado<input data-fis="cfopInterestadual" value="${esc(F.cfopInterestadual)}" inputmode="numeric"></label></div>
      <div class="linha2"><label>NCM da madeira em tora<input data-fis="ncm" value="${esc(F.ncm)}"></label><label>Unidade<input data-fis="unidade" value="${esc(F.unidade)}"></label></div>
      <label>Texto fixo das informações complementares<textarea data-fis="infAdic" rows="2">${esc(F.infAdic)}</textarea></label>
      <p class="dica">Esses dados valem para todas as notas. Confirme com o contador; o app não sugere CFOP nem NCM.</p></details>` : ''}
    <h3>1. NFA-e (Sefaz-MT)</h3>
    ${bloco('Emitente (produtor)', R.nfa.emitente)}
    ${bloco('Operação', R.nfa.operacao)}
    ${bloco('Destinatário', R.nfa.destinatario)}
    <h4>Produtos</h4>
    <div style="overflow-x:auto"><table class="lista doc-campos"><tr><th>Descrição</th><th>NCM</th><th>Un.</th><th>Qtd (m³)</th><th>R$/m³</th><th>Total R$</th></tr>
    ${R.nfa.itens.map(i => `<tr><td>${esc(i.descricao)} <button class="link" data-copia="${esc(i.descricao)}">copiar</button></td><td>${val(i.ncm)}</td><td>${esc(i.unidade)}</td><td>${val(i.volume)} <button class="link" data-copia="${String(i.volume).replace('.', ',')}">copiar</button></td>
      <td>${admin ? `<input class="doc-preco" data-preco="${esc(i.codEsp)}" type="number" step="0.01" inputmode="decimal" value="${i.preco || ''}">` : val(i.preco)}</td><td>${val(i.total)}</td></tr>`).join('')}</table></div>
    ${bloco('Totais', R.nfa.totais)}
    ${bloco('Transporte', R.nfa.transporte)}
    <h4>Informações complementares</h4><div class="doc-texto">${esc(R.nfa.infAdic)}</div><button class="link" data-copia="${esc(R.nfa.infAdic)}">copiar</button>
    <h3>2. GF1 (SISFLORA 2.0)</h3>
    <p class="dica">Cada GF vai com uma NF. Emita a NFA-e primeiro e anote o número abaixo; ele entra na GF1.</p>
    ${bloco('Guia florestal', R.gf)}
    <label>Memorial da rota (rota única até o destino)<textarea id="doc-rota" rows="3" placeholder="ex.: saída pela estrada da fazenda até a MT-xxx, depois BR-xxx até ...">${esc(d.rota || '')}</textarea></label>
    <button class="link" data-copia-rota="1">copiar rota</button>
    <h3>3. Depois de emitir</h3>
    <div class="linha2"><label>Nº da NFA-e<input id="doc-nf" value="${esc(d.nfNumero || '')}"></label><label>Nº da GF1<input id="doc-gf" value="${esc(d.gfNumero || '')}"></label></div>
    <button class="principal" id="doc-salvar">Salvar rota e números</button>
    <button class="grande" id="doc-imprimir">Imprimir rascunho</button>`);
  $('#doc-voltar').onclick = () => { EX.doc = null; exVistaRomaneio(); };
  const reler = () => { const y = scrollY; docTela(id); scrollTo(0, y); };
  const copiar = async txt => { try { await navigator.clipboard.writeText(txt); avisar('Copiado: ' + txt.slice(0, 40)); } catch (e) { perguntar('Copie o texto:', txt); } };
  $('#ex-corpo').querySelectorAll('[data-copia]').forEach(b => b.onclick = () => copiar(b.dataset.copia));
  $('#ex-corpo').querySelector('[data-copia-rota]').onclick = () => copiar($('#doc-rota').value);
  $('#ex-corpo').querySelectorAll('[data-fis]').forEach(i => i.onchange = async () => { F[i.dataset.fis] = i.value.trim(); await salvarProjeto(); reler(); });
  $('#ex-corpo').querySelectorAll('[data-preco]').forEach(i => i.onchange = async () => { F.precos[i.dataset.preco] = num(i.value) || 0; await salvarProjeto(); reler(); });
  $('#doc-salvar').onclick = async () => {
    m.doc = { ...(m.doc || {}), rota: $('#doc-rota').value.trim(), nfNumero: $('#doc-nf').value.trim(), gfNumero: $('#doc-gf').value.trim(), por: S.usuario?.login };
    m.alteradoEm = new Date().toISOString(); m.enviado = false;
    await DB.salvar('romaneios', m); exAvisoRede(); avisar('Salvo.'); reler();
  };
  $('#doc-imprimir').onclick = () => docImprimir(m, R);
}
function docImprimir(m, R) {
  const t = (titulo, l) => `<h3>${titulo}</h3><table>${l.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v == null ? '' : String(v))}</td></tr>`).join('')}</table>`;
  const html = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><title>Rascunho NF e GF ${m.numero}</title><style>body{font:12px system-ui;margin:16px}table{border-collapse:collapse;width:100%;margin-bottom:8px}td,th{border:1px solid #999;padding:3px 4px;text-align:left}th{background:#eee;width:35%}h1{font-size:18px}h3{margin:12px 0 4px}</style>
  <h1>Rascunho para conferência: NFA-e e GF1 do romaneio nº ${m.numero}</h1><p>Documento interno. Não vale como nota fiscal nem como guia florestal.</p>
  ${R.pendencias.length ? `<p><b>Falta preencher:</b> ${R.pendencias.map(esc).join('; ')}</p>` : ''}
  ${t('Emitente', R.nfa.emitente)}${t('Operação', R.nfa.operacao)}${t('Destinatário', R.nfa.destinatario)}
  <h3>Produtos</h3><table><tr><th>Descrição</th><th>NCM</th><th>Un.</th><th>Qtd (m³)</th><th>R$/m³</th><th>Total R$</th></tr>${R.nfa.itens.map(i => `<tr><td>${esc(i.descricao)}</td><td>${esc(i.ncm)}</td><td>${esc(i.unidade)}</td><td>${br(i.volume, 4)}</td><td>${br(i.preco, 2)}</td><td>${br(i.total, 2)}</td></tr>`).join('')}</table>
  ${t('Totais', R.nfa.totais)}${t('Transporte', R.nfa.transporte)}<h3>Informações complementares</h3><p>${esc(R.nfa.infAdic)}</p>
  ${t('GF1', R.gf)}<h3>Rota</h3><p>${esc(m.doc?.rota || '')}</p>
  <p style="margin-top:40px">Conferido por ______________________________ em ____/____/______</p></html>`;
  exImprimirHtml(html, nomeArq('Rascunho_NF_GF_' + String(m.numero).padStart(4, '0')) + '.html');
}
