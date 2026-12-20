// Clientes (destinatários da madeira) e veículos transportadores, com a pasta de documentos de cada um.
// Servem para preencher o romaneio, a GF e a NF. Fotos tiradas pelo app saem carimbadas com data, hora e coordenadas.

const CAD = {
  TIPOS_DOC_CLIENTE: ['Cartão CNPJ', 'Inscrição estadual', 'CC-SEMA', 'Licença de Operação (LO)', 'Parecer técnico da LO', 'Outro'],
  TIPOS_FOTO_CLIENTE: ['Fachada', 'Pátio'],
  TIPOS_DOC_VEICULO: ['CRLV', 'CNH do motorista', 'Outro'],
  editando: null, aba: 'clientes',
};
const CAD_PARAM = () => ({ fotoMaxDias: 180, ...(S.projeto.cadastros || {}) });

async function cadCarregar() { if (!S.clientes) { S.clientes = await DB.listar('clientes'); S.veiculos = await DB.listar('veiculos'); } }

// ---------- foto carimbada (data, hora, coordenadas, quem tirou) ----------
function cadCarimbarFoto(arquivo, gps, legenda, max = 1400) {
  return new Promise((ok, erro) => {
    const img = new Image(), url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'), w = Math.round(img.width * f), h = Math.round(img.height * f);
      c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const agora = new Date(), fs = Math.max(14, Math.round(w / 42));
      const linhas = [`${agora.toLocaleString('pt-BR')}`, gps ? `Lat ${gps.lat.toFixed(6)}  Lon ${gps.lon.toFixed(6)}  ±${Math.round(gps.prec)} m` : 'SEM GPS', `${legenda} · ${S.usuario?.nome || ''}`];
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - fs * 1.35 * linhas.length - fs * 0.6, w, fs * 1.35 * linhas.length + fs * 0.6);
      g.fillStyle = '#fff'; g.font = `600 ${fs}px system-ui, sans-serif`; linhas.forEach((t, i) => g.fillText(t, fs * 0.6, h - fs * 0.5 - (linhas.length - 1 - i) * fs * 1.35));
      ok({ id: uid(), img: c.toDataURL('image/jpeg', 0.78), data: agora.toISOString(), gps, por: S.usuario?.login, legenda });
    };
    img.onerror = erro; img.src = url;
  });
}
function cadLerArquivo(arquivo) {
  return new Promise((ok, erro) => { if (arquivo.size > 8e6) return erro(new Error('Arquivo acima de 8 MB. Reduza o PDF ou tire foto do documento.')); const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsDataURL(arquivo); });
}
const cadDias = iso => iso ? (Date.now() - new Date(iso)) / 864e5 : Infinity;
const cadHoje = () => new Date().toISOString().slice(0, 10);

// pendências que impedem ou pedem atenção na emissão (usadas também no romaneio)
function cadPendCliente(c) {
  const p = CAD_PARAM(), erros = [], alertas = [];
  if (!c) return { erros: ['Escolha o cliente (destino).'], alertas };
  if (!c.doc) erros.push('Cliente sem CNPJ/CPF.');
  if (!c.ie) erros.push('Cliente sem inscrição estadual.');
  if (!c.ccsema) erros.push('Cliente sem CC-SEMA.');
  if (!c.loNumero) erros.push('Cliente sem número da Licença de Operação.');
  else if (c.loValidade && c.loValidade < cadHoje()) erros.push(`Licença de Operação do cliente vencida em ${c.loValidade.split('-').reverse().join('/')}.`);
  if (!(c.docs || []).some(d => d.tipo === 'Parecer técnico da LO')) alertas.push('Falta o parecer técnico da LO na pasta do cliente.');
  for (const t of CAD.TIPOS_FOTO_CLIENTE) {
    const f = (c.fotos || []).filter(x => x.legenda === t).sort((a, b) => b.data.localeCompare(a.data))[0];
    if (!f) erros.push(`Falta a foto da ${t.toLowerCase()} da empresa.`);
    else if (cadDias(f.data) > p.fotoMaxDias) alertas.push(`Foto da ${t.toLowerCase()} com ${Math.round(cadDias(f.data))} dias (atualizar a cada ${p.fotoMaxDias}).`);
    else if (!f.gps) alertas.push(`Foto da ${t.toLowerCase()} sem coordenadas.`);
  }
  return { erros, alertas };
}
function cadPendVeiculo(v) {
  const erros = [], alertas = [];
  if (!v) return { erros: ['Escolha o veículo.'], alertas };
  if (!v.placa) erros.push('Veículo sem placa.');
  if (!v.motoristaNome || !v.motoristaCpf) alertas.push('Veículo sem motorista padrão (nome e CPF).');
  if (!(v.docs || []).some(d => d.tipo === 'CRLV')) alertas.push('Falta o CRLV na pasta do veículo.');
  return { erros, alertas };
}
const cadCoordCliente = c => { const f = (c?.fotos || []).filter(x => x.legenda === 'Pátio' && x.gps).sort((a, b) => b.data.localeCompare(a.data))[0] || (c?.fotos || []).find(x => x.gps); return f?.gps || (c?.lat != null ? { lat: +c.lat, lon: +c.lon } : null); };

// ---------- tela (Exploração → Clientes e veículos) ----------
async function cadTela() {
  await cadCarregar();
  const E = CAD.editando;
  if (E) return E.tipo === 'cliente' ? cadFichaCliente(E.obj) : cadFichaVeiculo(E.obj);
  const linhaC = c => { const pe = cadPendCliente(c); return `<tr class="clicavel" data-cedit="${c.id}"><td><b>${esc(c.nome)}</b><br><small>${esc(c.doc || '')} · ${esc(c.municipio || '')}</small></td><td>${esc(c.ccsema || '')}</td><td>${pe.erros.length ? `<span class="selo vermelho">${pe.erros.length} pendência(s)</span>` : pe.alertas.length ? `<span class="selo laranja">${pe.alertas.length} alerta(s)</span>` : '<span class="selo">ok</span>'}</td></tr>`; };
  const linhaV = v => { const pe = cadPendVeiculo(v); return `<tr class="clicavel" data-vedit="${v.id}"><td><b>${esc(v.placa)}</b> ${esc(v.tipo || '')}<br><small>${esc(v.motoristaNome || '')}</small></td><td>${esc(v.proprietario || '')}</td><td>${pe.erros.length ? `<span class="selo vermelho">${pe.erros.length}</span>` : pe.alertas.length ? `<span class="selo laranja">${pe.alertas.length} alerta(s)</span>` : '<span class="selo">ok</span>'}</td></tr>`; };
  exCorpo(`
    <div class="botoes"><button data-cada="clientes" class="${CAD.aba === 'clientes' ? 'sel' : ''}">Clientes (${S.clientes.length})</button><button data-cada="veiculos" class="${CAD.aba === 'veiculos' ? 'sel' : ''}">Veículos (${S.veiculos.length})</button></div>
    ${CAD.aba === 'clientes' ? `<button class="principal" id="cad-novoc">+ Novo cliente</button>
      <table class="lista"><tr><th>Cliente</th><th>CC-SEMA</th><th>Pasta</th></tr>${S.clientes.filter(c => !c.inativo).sort((a, b) => a.nome.localeCompare(b.nome)).map(linhaC).join('')}</table>
      <p class="dica">Pasta do cliente: CNPJ, inscrição estadual, CC-SEMA, Licença de Operação com o parecer técnico e fotos da fachada e do pátio com data e coordenadas (atualizar a cada ${CAD_PARAM().fotoMaxDias} dias).</p>`
    : `<button class="principal" id="cad-novov">+ Novo veículo</button>
      <table class="lista"><tr><th>Veículo</th><th>Proprietário</th><th>Pasta</th></tr>${S.veiculos.filter(v => !v.inativo).sort((a, b) => a.placa.localeCompare(b.placa)).map(linhaV).join('')}</table>
      <p class="dica">Em cada carga o romaneador tira a foto do caminhão carregado, com data e coordenadas.</p>`}`);
  $('#ex-corpo .botoes').onclick = e => { const b = e.target.closest('[data-cada]'); if (b) { CAD.aba = b.dataset.cada; cadTela(); } };
  if ($('#cad-novoc')) $('#cad-novoc').onclick = () => { CAD.editando = { tipo: 'cliente', obj: { id: uid(), nome: '', docs: [], fotos: [], novo: true } }; cadTela(); };
  if ($('#cad-novov')) $('#cad-novov').onclick = () => { CAD.editando = { tipo: 'veiculo', obj: { id: uid(), placa: '', docs: [], fotos: [], novo: true } }; cadTela(); };
  $('#ex-corpo').querySelectorAll('[data-cedit]').forEach(r => r.onclick = () => { CAD.editando = { tipo: 'cliente', obj: structuredClone(S.clientes.find(c => c.id === r.dataset.cedit)) }; cadTela(); });
  $('#ex-corpo').querySelectorAll('[data-vedit]').forEach(r => r.onclick = () => { CAD.editando = { tipo: 'veiculo', obj: structuredClone(S.veiculos.find(v => v.id === r.dataset.vedit)) }; cadTela(); });
}

function cadHtmlPasta(o, tiposDoc, tiposFoto) {
  return `<h3>Pasta de documentos</h3>
    <div class="linha2"><select id="cad-tdoc">${tiposDoc.map(t => `<option>${t}</option>`).join('')}</select><label class="botao-foto">📎 Anexar documento (PDF ou foto)<input id="cad-doc" type="file" accept="application/pdf,image/*" hidden></label></div>
    <table class="lista">${(o.docs || []).map((d, i) => `<tr><td>${esc(d.tipo)}</td><td>${esc(d.nome)}</td><td>${new Date(d.data).toLocaleDateString('pt-BR')}</td><td><button class="link" data-dver="${i}">abrir</button> <button class="link perigo" data-ddel="${i}">tirar</button></td></tr>`).join('') || '<tr><td class="dica">Nenhum documento.</td></tr>'}</table>
    ${tiposFoto.length ? `<h3>Fotos com data e coordenadas</h3>
    <div class="linha2"><select id="cad-tfoto">${tiposFoto.map(t => `<option>${t}</option>`).join('')}</select><label class="botao-foto">📷 Tirar foto aqui<input id="cad-foto" type="file" accept="image/*" capture="environment" hidden></label></div>
    <p class="dica">A foto sai carimbada com a data, a hora e o GPS do celular na hora. Tire no local (fachada e pátio da empresa).</p>
    <div class="fotos">${(o.fotos || []).map((f, i) => `<figure><img src="${f.img}"><figcaption>${esc(f.legenda)} · ${new Date(f.data).toLocaleDateString('pt-BR')}${f.gps ? '' : ' · <b class="ruim">sem GPS</b>'} <button class="link perigo" data-fdel="${i}">x</button></figcaption></figure>`).join('')}</div>` : ''}`;
}
function cadLigarPasta(o, reler) {
  $('#cad-doc').onchange = async e => { try { const f = e.target.files[0]; if (!f) return; o.docs = o.docs || []; o.docs.push({ id: uid(), tipo: $('#cad-tdoc').value, nome: f.name, arquivo: await cadLerArquivo(f), data: new Date().toISOString(), por: S.usuario?.login }); reler(); } catch (err) { avisar(err.message, 'erro'); } };
  document.querySelectorAll('[data-dver]').forEach(b => b.onclick = () => { const d = o.docs[+b.dataset.dver]; baixar(d.nome, cadBlob(d.arquivo), cadBlob(d.arquivo).type); });
  document.querySelectorAll('[data-ddel]').forEach(b => b.onclick = () => { o.docs.splice(+b.dataset.ddel, 1); reler(); });
  if ($('#cad-foto')) $('#cad-foto').onchange = async e => {
    const tipo = $('#cad-tfoto').value; if (!S.gps) avisar('Sem GPS agora: a foto vai sem coordenadas. Espere o GPS se puder.', 'erro');
    for (const f of e.target.files) { o.fotos = o.fotos || []; o.fotos.push(await cadCarimbarFoto(f, S.gps ? { ...S.gps } : null, tipo)); } reler();
  };
  document.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { o.fotos.splice(+b.dataset.fdel, 1); reler(); });
}
const cadBlob = dataUrl => { const [cab, b64] = dataUrl.split(','), tipo = /data:([^;]+)/.exec(cab)?.[1] || 'application/octet-stream'; return new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: tipo }); };

function cadFichaCliente(c) {
  const pe = cadPendCliente(c), campo = (k, rot, tipo = 'text', ph = '') => `<label>${rot}<input data-cc="${k}" type="${tipo}" value="${esc(c[k] ?? '')}" placeholder="${ph}"></label>`;
  exCorpo(`<h3>${c.novo ? 'Novo cliente' : esc(c.nome)}</h3>
    ${campo('nome', 'Razão social')}
    <div class="linha2">${campo('doc', 'CNPJ ou CPF')}${campo('ie', 'Inscrição estadual')}</div>
    <div class="linha2">${campo('ccsema', 'CC-SEMA')}${campo('atividade', 'Atividade (serraria, laminadora…)')}</div>
    ${campo('endereco', 'Endereço')}
    <div class="linha2">${campo('municipio', 'Município')}${campo('uf', 'UF', 'text', 'MT')}</div>
    <div class="linha2">${campo('loNumero', 'Licença de Operação (nº)')}${campo('loValidade', 'Validade da LO', 'date')}</div>
    <div class="linha2">${campo('contato', 'Contato')}${campo('telefone', 'Telefone')}</div>
    ${cadHtmlPasta(c, CAD.TIPOS_DOC_CLIENTE, CAD.TIPOS_FOTO_CLIENTE)}
    ${pe.erros.map(x => `<div class="erro">${esc(x)}</div>`).join('')}${pe.alertas.map(x => `<div class="alerta">${esc(x)}</div>`).join('')}
    <button class="principal" id="cad-salvar">Salvar cliente</button>
    <div class="linha2"><button id="cad-zip">Baixar a pasta do cliente (.zip)</button><button class="link" id="cad-voltar">voltar sem salvar</button></div>
    ${c.novo ? '' : '<button class="link perigo" id="cad-inativar">desativar cliente</button>'}`);
  const ler = () => document.querySelectorAll('[data-cc]').forEach(i => { c[i.dataset.cc] = i.value.trim(); });
  const reler = () => { ler(); cadFichaCliente(c); };
  cadLigarPasta(c, reler);
  $('#cad-salvar').onclick = async () => { ler(); if (!c.nome) return avisar('Informe a razão social.', 'erro'); await cadSalvar('clientes', c); };
  $('#cad-voltar').onclick = () => { CAD.editando = null; cadTela(); };
  $('#cad-zip').onclick = () => { ler(); cadZipPasta(c, `Cliente_${c.nome}`); };
  if ($('#cad-inativar')) $('#cad-inativar').onclick = async () => { c.inativo = true; await cadSalvar('clientes', c); };
}
function cadFichaVeiculo(v) {
  const pe = cadPendVeiculo(v), campo = (k, rot, tipo = 'text') => `<label>${rot}<input data-cv="${k}" type="${tipo}" value="${esc(v[k] ?? '')}"></label>`;
  exCorpo(`<h3>${v.novo ? 'Novo veículo' : esc(v.placa)}</h3>
    <div class="linha2">${campo('placa', 'Placa')}<label>Tipo<select data-cv="tipo">${['Caminhão truck', 'Carreta', 'Bitrem', 'Rodotrem', 'Outro'].map(t => `<option ${v.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="linha2">${campo('placa2', 'Placa do reboque (se houver)')}${campo('renavam', 'RENAVAM')}</div>
    <div class="linha2">${campo('proprietario', 'Proprietário / transportadora')}${campo('proprietarioDoc', 'CPF/CNPJ do proprietário')}</div>
    <div class="linha2">${campo('motoristaNome', 'Motorista padrão')}${campo('motoristaCpf', 'CPF do motorista')}</div>
    ${campo('capacidadeM3', 'Capacidade (m³)', 'number')}
    ${cadHtmlPasta(v, CAD.TIPOS_DOC_VEICULO, ['Veículo'])}
    ${pe.erros.map(x => `<div class="erro">${esc(x)}</div>`).join('')}${pe.alertas.map(x => `<div class="alerta">${esc(x)}</div>`).join('')}
    <button class="principal" id="cad-salvar">Salvar veículo</button>
    <div class="linha2"><button id="cad-zip">Baixar a pasta do veículo (.zip)</button><button class="link" id="cad-voltar">voltar sem salvar</button></div>
    ${v.novo ? '' : '<button class="link perigo" id="cad-inativar">desativar veículo</button>'}`);
  const ler = () => document.querySelectorAll('[data-cv]').forEach(i => { v[i.dataset.cv] = i.value.trim(); });
  const reler = () => { ler(); cadFichaVeiculo(v); };
  cadLigarPasta(v, reler);
  $('#cad-salvar').onclick = async () => { ler(); v.placa = v.placa.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!v.placa) return avisar('Informe a placa.', 'erro');
    if (S.veiculos.some(x => x.placa === v.placa && x.id !== v.id && !x.inativo)) return avisar('Já existe um veículo com essa placa.', 'erro'); await cadSalvar('veiculos', v); };
  $('#cad-voltar').onclick = () => { CAD.editando = null; cadTela(); };
  $('#cad-zip').onclick = () => { ler(); cadZipPasta(v, `Veiculo_${v.placa}`); };
  if ($('#cad-inativar')) $('#cad-inativar').onclick = async () => { v.inativo = true; await cadSalvar('veiculos', v); };
}
async function cadSalvar(loja, o) {
  delete o.novo; o.alteradoEm = new Date().toISOString(); o.alteradoPor = S.usuario?.login; o.enviado = false;
  await DB.salvar(loja, o); const l = S[loja], i = l.findIndex(x => x.id === o.id); if (i >= 0) l[i] = o; else l.push(o);
  avisar('Salvo.'); CAD.editando = null; exAvisoRede(); cadTela();
}
function cadZipPasta(o, nome) {
  const limpo = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_');
  const ficha = Object.entries(o).filter(([k, v]) => !['docs', 'fotos', 'id', 'enviado', 'novo'].includes(k) && typeof v !== 'object').map(([k, v]) => `${k}: ${v}`).join('\r\n');
  const arqs = [{ nome: 'ficha.txt', dados: ficha + '\r\n' },
    ...(o.docs || []).map((d, i) => ({ nome: `documentos/${String(i + 1).padStart(2, '0')}_${limpo(d.tipo)}_${limpo(d.nome)}`, dados: Uint8Array.from(atob(d.arquivo.split(',')[1]), c => c.charCodeAt(0)) })),
    ...(o.fotos || []).map((f, i) => ({ nome: `fotos/${String(i + 1).padStart(2, '0')}_${limpo(f.legenda)}_${f.data.slice(0, 10)}${f.gps ? `_${f.gps.lat.toFixed(5)}_${f.gps.lon.toFixed(5)}` : ''}.jpg`, dados: Uint8Array.from(atob(f.img.split(',')[1]), c => c.charCodeAt(0)) }))];
  baixar(limpo(nome) + '.zip', zipar(arqs), 'application/zip');
}
