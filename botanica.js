// Identificação botânica assistida.
// A equipe descreve a árvore (casca, tronco, exsudato, folha) e tira fotos; o app compara com as
// referências já confirmadas e sugere as espécies mais parecidas. Cada confirmação vira nova referência.

const CARACTERES = [
  { k: 'base', nome: 'Base do tronco', op: ['Sem sapopema', 'Sapopema pequena', 'Sapopema grande (tabular)', 'Raízes escora', 'Base acanalada'] },
  { k: 'fuste', nome: 'Forma do fuste', op: ['Cilíndrico', 'Acanalado / fenestrado', 'Tortuoso', 'Oco frequente'] },
  { k: 'cascaTextura', nome: 'Casca externa: textura', op: ['Lisa', 'Áspera', 'Fissurada', 'Reticulada / escamosa', 'Desprende em placas', 'Com lenticelas', 'Com acúleos / espinhos'] },
  { k: 'cascaCor', nome: 'Casca externa: cor', op: ['Branca / acinzentada', 'Cinza', 'Marrom', 'Avermelhada', 'Amarelada', 'Esverdeada', 'Preta'] },
  { k: 'vivaCor', nome: 'Casca viva (corte): cor', op: ['Branca / creme', 'Amarela', 'Alaranjada', 'Rosada', 'Vermelha', 'Marrom'] },
  { k: 'vivaTextura', nome: 'Casca viva: textura', op: ['Fibrosa', 'Granulosa / arenosa', 'Laminada', 'Compacta'] },
  { k: 'cheiro', nome: 'Cheiro do corte', op: ['Sem cheiro', 'Resinoso / aromático', 'Adocicado', 'Alho / cebola', 'Desagradável', 'Canela / cravo'] },
  { k: 'exsudato', nome: 'Exsudato', op: ['Nenhum', 'Látex branco', 'Látex amarelo', 'Resina transparente', 'Resina branca', 'Seiva vermelha', 'Goma / mucilagem'] },
  { k: 'folhaTipo', nome: 'Folha: tipo', op: ['Simples', 'Composta pinada', 'Composta bipinada', 'Composta digitada', 'Bifoliolada'] },
  { k: 'folhaDisp', nome: 'Folha: disposição', op: ['Alterna', 'Oposta', 'Verticilada'] },
  { k: 'folhaMargem', nome: 'Folha: margem', op: ['Lisa', 'Serreada / dentada'] },
  { k: 'folhaOutros', nome: 'Folha: detalhe', op: ['Nenhum', 'Glândulas no pecíolo', 'Pontos translúcidos', 'Estípulas visíveis', 'Face de baixo ferrugínea', 'Face de baixo prateada'] },
];
const TIPOS_FOTO = ['Árvore inteira', 'Tronco / base', 'Casca externa', 'Casca viva (corte)', 'Folha', 'Flor / fruto'];

// Compara duas descrições: acertos / características observadas nas duas.
function semelhanca(a, b) {
  let comp = 0, ok = 0;
  for (const c of CARACTERES) { if (a[c.k] && b[c.k]) { comp++; if (a[c.k] === b[c.k]) ok++; } }
  return { comp, ok, nota: comp ? ok / comp : 0 };
}

function sugerir(descricao, limite = 6) {
  const porEsp = {};
  for (const r of S.referencias) {
    const s = semelhanca(descricao, r.caracteres); if (!s.comp) continue;
    const x = porEsp[r.codEsp] = porEsp[r.codEsp] || { codEsp: r.codEsp, refs: 0, soma: 0, melhor: 0, comp: 0, foto: null };
    x.refs++; x.soma += s.nota; if (s.nota > x.melhor) { x.melhor = s.nota; x.comp = s.comp; }
    if (!x.foto && r.fotos && r.fotos.length) x.foto = r.fotos[0].img;
  }
  // nota final: melhor semelhança, com peso pela média das referências da espécie
  return Object.values(porEsp).map(x => ({ ...x, nota: 0.7 * x.melhor + 0.3 * x.soma / x.refs }))
    .filter(x => x.melhor > 0).sort((a, b) => b.nota - a.nota).slice(0, limite);
}

function reduzirFoto(arquivo, max = 900) {
  return new Promise((ok, erro) => {
    const img = new Image(), url = URL.createObjectURL(arquivo);
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = erro; img.src = url;
  });
}

async function salvarReferencia(codEsp, caracteres, fotos, origem) {
  if (!codEsp || !Object.values(caracteres).some(Boolean)) return;
  const r = { id: uid(), codEsp: String(codEsp), caracteres: { ...caracteres }, fotos: fotos || [], origem, autor: S.sessao.equipe, criadoEm: new Date().toISOString() };
  await DB.salvar('referencias', r); S.referencias.push(r);
}

// ---------- tela ----------
// modo 'coleta': veio da ficha da árvore (S.rascunho); modo 'ensinar': cadastro de referência; 'confirmar': árvore pendente
function telaIdentificar() {
  const B = S.botanica = S.botanica || { modo: 'ensinar', caracteres: {}, fotos: [] };
  if (B.modo === 'coleta' && S.rascunho) { B.caracteres = S.rascunho.caracteres || B.caracteres; B.fotos = S.rascunho.fotos || B.fotos; }
  const pendentes = S.arvores.filter(a => a.pendenteId);
  const contagem = {}; S.referencias.forEach(r => contagem[r.codEsp] = (contagem[r.codEsp] || 0) + 1);
  const titulo = { coleta: `Identificar a árvore da plaqueta ${esc(S.rascunho?.plaqueta ?? '')}`, ensinar: 'Ensinar o app: cadastrar referência', confirmar: `Confirmar a espécie da plaqueta ${esc(B.arvore?.plaqueta ?? '')}` }[B.modo];

  $('#aba-identificar').innerHTML = `
    <div class="botoes">
      <button data-modo="ensinar" class="${B.modo === 'ensinar' ? 'sel' : ''}">Ensinar o app</button>
      <button data-modo="pendentes" class="${B.modo === 'pendentes' ? 'sel' : ''}">A confirmar (${pendentes.length})</button>
      <button data-modo="banco" class="${B.modo === 'banco' ? 'sel' : ''}">Referências (${S.referencias.length})</button>
    </div>
    <div id="i-corpo"></div>`;
  document.querySelectorAll('#aba-identificar [data-modo]').forEach(b => b.onclick = () => { S.botanica = { modo: b.dataset.modo, caracteres: {}, fotos: [] }; telaIdentificar(); });

  const corpo = $('#i-corpo');
  if (B.modo === 'pendentes') {
    corpo.innerHTML = pendentes.length ? pendentes.map(a => `<div class="calc">Plaqueta <b>${a.plaqueta}</b> · faixa ${a.faixa} · CAP ${a.cap} · ${a.fotos?.length || 0} fotos
      <button class="link" data-conf="${a.id}">identificar</button></div>`).join('') : '<p class="dica">Nenhuma árvore aguardando identificação.</p>';
    corpo.onclick = e => { const id = e.target.dataset.conf; if (!id) return; const a = S.arvores.find(x => x.id === id);
      S.botanica = { modo: 'confirmar', arvore: a, caracteres: { ...(a.caracteres || {}) }, fotos: [...(a.fotos || [])] }; telaIdentificar(); };
    return;
  }
  if (B.modo === 'banco') {
    const esp = Object.keys(contagem).map(c => ({ c, e: especie(c), n: contagem[c] })).sort((x, y) => (x.e?.nome || '').localeCompare(y.e?.nome || ''));
    corpo.innerHTML = `<p class="dica">Cada referência é uma árvore de espécie conhecida, descrita e fotografada. Quanto mais referências por espécie, melhores as sugestões.</p>
      <table class="lista"><thead><tr><th>Espécie</th><th>Refs.</th><th>Fotos</th></tr></thead><tbody>
      ${esp.map(x => `<tr><td>${esc(x.e?.nome || x.c)}<br><small><i>${esc(x.e?.cientifico || '')}</i></small></td><td>${x.n}</td>
        <td>${S.referencias.filter(r => r.codEsp === x.c).reduce((s, r) => s + (r.fotos?.length || 0), 0)}</td></tr>`).join('')}</tbody></table>`;
    return;
  }

  corpo.innerHTML = `
    <h3>${titulo}</h3>
    ${B.modo === 'ensinar' ? `<label>Espécie (já conhecida)<input id="i-esp" list="lista-esp-i" placeholder="nome popular, científico ou código SEMA" value="${esc(B.esp || '')}"></label>
      <datalist id="lista-esp-i">${S.projeto.especies.map(e => `<option value="${esc(rotuloEsp(e))}">`).join('')}</datalist>` : ''}
    <p class="dica">Marque só o que conseguir observar. Toque de novo para desmarcar.</p>
    ${CARACTERES.map(c => `<div class="rotulo">${c.nome}</div><div class="botoes" data-car="${c.k}">
      ${c.op.map(o => `<button data-v="${esc(o)}" class="${B.caracteres[c.k] === o ? 'sel' : ''}">${esc(o)}</button>`).join('')}</div>`).join('')}
    <h3>Fotos</h3>
    <div class="linha2"><select id="i-tipofoto">${TIPOS_FOTO.map(t => `<option>${t}</option>`).join('')}</select>
      <label class="botao-foto">+ Tirar foto<input id="i-foto" type="file" accept="image/*" capture="environment" hidden></label></div>
    <div class="fotos">${B.fotos.map((f, i) => `<figure><img src="${f.img}"><figcaption>${esc(f.tipo)} <button class="link perigo" data-delfoto="${i}">x</button></figcaption></figure>`).join('')}</div>
    ${B.modo !== 'ensinar' ? `<h3>Espécies mais parecidas</h3><div id="i-sugestoes"></div>` : ''}
    <div id="i-acoes"></div>`;

  if ($('#i-esp')) $('#i-esp').oninput = e => B.esp = e.target.value;
  corpo.querySelectorAll('[data-car]').forEach(g => g.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    B.caracteres[g.dataset.car] = B.caracteres[g.dataset.car] === b.dataset.v ? null : b.dataset.v;
    g.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x.dataset.v === B.caracteres[g.dataset.car]));
    mostrarSugestoes();
  });
  $('#i-foto').onchange = async e => {
    for (const f of e.target.files) B.fotos.push({ tipo: $('#i-tipofoto').value, img: await reduzirFoto(f) });
    guardarRascunho(); telaIdentificar();
  };
  corpo.querySelectorAll('[data-delfoto]').forEach(b => b.onclick = () => { B.fotos.splice(+b.dataset.delfoto, 1); guardarRascunho(); telaIdentificar(); });

  function guardarRascunho() { if (B.modo === 'coleta' && S.rascunho) { S.rascunho.caracteres = B.caracteres; S.rascunho.fotos = B.fotos; } }

  function mostrarSugestoes() {
    guardarRascunho();
    if (B.modo === 'ensinar') return;
    const obs = Object.values(B.caracteres).filter(Boolean).length;
    const sug = sugerir(B.caracteres);
    $('#i-sugestoes').innerHTML = !S.referencias.length ? '<p class="dica">Ainda não há referências cadastradas. Use "Ensinar o app" com árvores de espécie conhecida.</p>'
      : obs < 3 ? '<p class="dica">Marque pelo menos 3 características para ver sugestões.</p>'
      : !sug.length ? '<p class="dica">Nenhuma referência parecida.</p>'
      : sug.map(x => { const e = especie(x.codEsp) || { nome: x.codEsp, cientifico: '' };
          return `<div class="sugestao">${x.foto ? `<img src="${x.foto}">` : ''}<div><b>${esc(e.nome)}</b> <small><i>${esc(e.cientifico)}</i></small><br>
            ${Math.round(x.nota * 100)}% parecida · ${x.refs} referência${x.refs > 1 ? 's' : ''}</div><button data-escolher="${esc(x.codEsp)}">É esta</button></div>`; }).join('');
  }

  const acoes = $('#i-acoes');
  if (B.modo === 'ensinar') {
    acoes.innerHTML = `<button class="principal" id="i-salvar">Salvar referência</button>`;
    $('#i-salvar').onclick = async () => {
      const cod = ($('#i-esp').value.split(' - ')[0] || '').trim();
      if (!especie(cod)) return avisar('Escolha a espécie.', 'erro');
      if (Object.values(B.caracteres).filter(Boolean).length < 3) return avisar('Marque pelo menos 3 características.', 'erro');
      await salvarReferencia(cod, B.caracteres, B.fotos, 'cadastro');
      avisar(`Referência de ${especie(cod).nome} salva.`); S.botanica = { modo: 'ensinar', caracteres: {}, fotos: [] }; telaIdentificar(); scrollTo(0, 0);
    };
  } else {
    acoes.innerHTML = `<label>Ou escolha a espécie direto<input id="i-esp2" list="lista-esp-i2" placeholder="nome popular, científico ou código"></label>
      <datalist id="lista-esp-i2">${S.projeto.especies.map(e => `<option value="${esc(rotuloEsp(e))}">`).join('')}</datalist>
      <button id="i-usar">Usar esta espécie</button>
      ${B.modo === 'coleta' ? '<button class="principal" id="i-depois">Não sei: salvar como "a confirmar"</button>' : ''}`;
    const escolher = async cod => {
      if (!especie(cod)) return avisar('Espécie não encontrada.', 'erro');
      if (B.modo === 'coleta') {
        Object.assign(S.rascunho, { codEsp: String(cod), caracteres: B.caracteres, fotos: B.fotos, pendenteId: false, identificadoPeloApp: true });
        S.botanica = null; mostrarAba('coleta');
      } else {
        const a = B.arvore; Object.assign(a, { codEsp: String(cod), caracteres: B.caracteres, fotos: B.fotos, pendenteId: false, identificadoEm: new Date().toISOString() });
        await DB.salvar('arvores', a); await salvarReferencia(cod, B.caracteres, B.fotos, 'confirmação');
        if (!S.projeto.especies.find(e => String(e.cod) === String(cod))) { S.projeto.especies.push(especie(cod)); await salvarProjeto(); }
        avisar(`Plaqueta ${a.plaqueta}: ${especie(cod).nome}. Referência salva.`); S.botanica = { modo: 'pendentes' }; telaIdentificar();
      }
    };
    $('#i-sugestoes').onclick = e => { const c = e.target.dataset.escolher; if (c) escolher(c); };
    $('#i-usar').onclick = () => escolher(($('#i-esp2').value.split(' - ')[0] || '').trim());
    if (B.modo === 'coleta') $('#i-depois').onclick = () => {
      Object.assign(S.rascunho, { codEsp: '', caracteres: B.caracteres, fotos: B.fotos, pendenteId: true }); S.botanica = null; mostrarAba('coleta');
    };
    mostrarSugestoes();
  }
}
