// Lista de códigos da equipe de campo e o vínculo com a Tabela de Essências da SEMA.
// No campo a árvore é lançada pelo código da equipe (só nome popular). O escritório decide o nome científico na aba "Vincular espécies".
//
// Na árvore: codCampo = código da equipe; codEsp = código da SEMA, ou "C" + codCampo enquanto não houver vínculo
// (o "C" evita confusão: 3 na equipe é Angelim pedra, 3 na SEMA é Fava-amargosa). especieFixa = espécie decidida só para aquela árvore.

// RELAÇÃO DE ESPÉCIES de 22/03/2025: [código, nome popular]
const LISTA_CAMPO = [
  [1, "Amarelinho"], [2, "Amescla"], [3, "Angelim pedra"], [4, "Angelim-saia"], [5, "Timbori"], [6, "Sorveira"],
  [7, "Roxinho"], [8, "Melancieiro"], [9, "Cambará"], [10, "Camabará rosa"], [11, "Canela"], [12, "Caroba"],
  [13, "Tachi Branco"], [14, "Uxi-curuá"], [15, "Catanudo"], [16, "Jutaí-pororoca"], [17, "Cedrinho"], [18, "Cedro amazonense"],
  [19, "Chamapanhe"], [20, "Peroba mica"], [21, "Pinho cuiabano"], [22, "Farinha seca"], [23, "Goiabão"], [24, "Breu-mescla"],
  [25, "Figueira"], [26, "Garapeira"], [27, "Faveira"], [28, "Guanandi"], [29, "Guarantã"], [30, "curupixá"],
  [31, "Inharê"], [32, "Itaúba"], [33, "Arapari"], [34, "Jatobá"], [35, "Jacariuba"], [36, "Leiteiro"],
  [37, "Pente de macaco"], [38, "Manjoleiro"], [39, "Mandiocão"], [40, "Inhaiba"], [41, "Marupá"], [42, "Sem nome comum"],
  [43, "Marfim"], [44, "Libra"], [45, "Copaiba"], [46, "Quaiquara"], [47, "Umiri"], [48, "Peroba"],
  [49, "Maria preta"], [50, "Bolão"], [51, "Pateiro"], [52, "Ipê"], [53, "Pau pereira"], [54, "Sucupira"],
  [55, "Mirindiba"], [56, "Barrigudo"], [57, "Marmelada"], [58, "Pequiá"], [59, "Camaçari-vermelho"], [61, "Jambo"],
  [62, "Ingazeiro"], [64, "Amoreira"], [66, "João duro"], [67, "Canela cutia"], [68, "Maçaranduba"], [69, "Tachi preto"],
  [71, "Sumaúma"], [72, "Peroba rosa"], [73, "Algodão"], [74, "Mata calado"], [75, "Goiabinha"], [76, "Tauri Vermelho"],
  [77, "Paineira"], [78, "Mororo falso"], [80, "Muiracatiara"], [81, "Rosinha"], [82, "Mamica-de-porca"], [83, "Vassourinha"],
  [84, "Canelão"], [86, "Vermelhinho"], [87, "Camabará branco"], [88, "Pindaíba"], [89, "Cafezinho"], [90, "Embaúba"],
  [91, "Angelim-amargoso"], [92, "Guarita"], [93, "Seringueira"], [94, "Vinagreiro"], [95, "Cega corrente"], [97, "3 folhas"],
  [98, "Abacateiro"], [99, "Bajão"], [100, "Tauari"], [101, "Cedro marinheiro"], [102, "Morcegueira"], [103, "Cedro rosa"],
  [104, "Pau peixe"], [105, "Burra leiteira"], [106, "Louro"], [107, "Pariri"], [108, "Faveira-Dura"], [109, "Agelim Macho"],
  [110, "Murici"], [111, "Espeteiro"], [113, "Mescla aroeira"], [114, "Louro Freijó"], [115, "Calcio"], [116, "Piqui"],
  [117, "Cajueiro"], [118, "Toco"], [119, "Berolo"], [120, "Abiu"], [122, "Pitomba"], [123, "Jequitibá-rosa"],
  [124, "Castanheira"], [125, "Arica"], [126, "Mata-Mata"], [127, "Copiúba"], [128, "Cumaru"], [129, "Catuaba"],
  [130, "Pau Sangue"], [131, "Angelim falso"], [132, "Oiticica"], [133, "Frejó"], [134, "Amapá"], [135, "Ucuúba"],
  [136, "Caxeta"], [137, "Tamarino"], [138, "Caraju"], [139, "Tamburil"], [140, "Faveiro Ferro"], [141, "Axixá"],
  [142, "Garote"], [143, "Orelhinha"], [144, "Breu Manga"], [145, "Louro Cravo"], [146, "Lacre"], [147, "Imbirata"],
  [148, "Tento"], [149, "Cedro Alagoano"], [150, "Virola"], [151, "Imbiruçu"], [152, "Canabu"], [153, "Muratinga"],
  [154, "Jequitiba"], [155, "Paraju"], [156, "Uxirana"], [157, "Acoita Cavalo"], [158, "Escova"], [159, "Oculba"],
  [160, "Pajura"], [161, "Camapu"], [162, "Angelim Mantega"], [163, "Utirana"], [164, "Coração de Nego"], [165, "Angelim Ferro"],
  [166, "Pintadim"], [167, "Caucho"], [168, "Imbirusu"], [169, "Oreia de Macaco"], [170, "Poxirana"], [171, "Jataí"],
  [172, "Cumaru Ferro"], [173, "Cumaru Rosa"], [174, "Angelim Tento"], [175, "Abil casa seca"], [176, "Muirapiranga"], [177, "Angico"],
  [178, "Cajarana"], [180, "Imbira Quiabo"], [181, "Faveira branca"], [182, "Jequitiba Carvão"], [183, "Sucupira-amarela"], [184, "Angelim Coco"],
  [185, "Tarumã"], [186, "Coloral"], [200, "Currupicha"], [250, "Mogno"], [254, "Peroba Br"], [255, "Guariúba"],
  [256, "Piranheira"], [257, "Brocado"],
];

const CAMPO = (() => {
  const limpo = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const RE_COD = /^C(\d+)$/;
  const listaPadrao = () => LISTA_CAMPO.map(([cod, nome]) => ({ cod: String(cod), nome, codSema: null }));
  const item = (lista, n) => (lista || []).find(x => x.cod === String(n)) || null;
  const numero = codEsp => (RE_COD.exec(String(codEsp ?? '')) || [])[1] || null;
  const aVincular = r => !!numero(r.codEsp);

  // Espécie provisória, enquanto o escritório não decide. Castanheira e seringueira já ficam proibidas de corte no campo.
  const provisoria = (lista, n) => {
    const nome = item(lista, n)?.nome || `Código de campo ${n}`;
    return { cod: 'C' + n, nome, cientifico: '', codSema: '', dmc: 50, protegida: /^(castanheira|seringueira)\b/.test(limpo(nome)), campo: true };
  };

  // Campos de espécie a gravar, a partir de um código sem ambiguidade: "C3" (equipe) ou "3" (SEMA).
  function doCodigo(lista, codEsp, base = {}) {
    codEsp = String(codEsp ?? ''); const n = numero(codEsp);
    if (n) return { codEsp: String(item(lista, n)?.codSema || codEsp), codCampo: n, especieFixa: false };
    if (codEsp && base.codCampo) return { codEsp, codCampo: base.codCampo, especieFixa: true };
    return { codEsp, codCampo: null, especieFixa: false };
  }

  // O que a pessoa digitou. Número puro que existe na lista da equipe é código da equipe; código SEMA igual só vale escolhido na lista ("3 - Fava...").
  function doTexto(lista, texto, base = {}) {
    const t = String(texto ?? '').trim();
    const m = /^C(\d+)(?:\s+-\s|$)/i.exec(t);
    if (m) return doCodigo(lista, item(lista, m[1]) || String(base.codCampo) === m[1] ? 'C' + m[1] : '', {});
    if (/^\d+$/.test(t) && item(lista, +t)) return doCodigo(lista, 'C' + +t);
    const porNome = t && (lista || []).filter(x => limpo(x.nome) === limpo(t));
    if (porNome?.length === 1) return doCodigo(lista, 'C' + porNome[0].cod);
    const r = doCodigo(lista, t.split(' - ')[0].trim(), base);
    // código da SEMA escolhido na lista não precisa da conferência "era da equipe?"; reabrir uma árvore antiga sem trocar a espécie não conta
    if (item(lista, r.codEsp) && String(base.codEsp ?? '') !== r.codEsp) r.especieConferida = true;
    return r;
  }

  function buscar(lista, texto, limite = 8) {
    const q = limpo(texto).replace(/^c(?=\d+$)/, ''); if (!q) return [];
    const nota = x => { const n = limpo(x.nome);
      if (/^\d+$/.test(q)) return x.cod === q ? 0 : x.cod.startsWith(q) ? 1 : n.startsWith(q) ? 2 : -1;
      return n.startsWith(q) ? 1 : n.split(' ').some(p => p.startsWith(q)) ? 2 : q.length >= 3 && n.includes(q) ? 3 : -1; };
    return (lista || []).map(x => [nota(x), x]).filter(([p]) => p >= 0).sort((a, b) => a[0] - b[0] || +a[1].cod - +b[1].cod).slice(0, limite).map(([, x]) => x);
  }

  // Aplica o vínculo a um registro (árvore, amostra, cubagem, referência). Devolve true se mudou.
  function aplicar(lista, r) {
    const n = r.codCampo ?? numero(r.codEsp); if (n == null || r.especieFixa || r.pendenteId) return false;
    const novo = String(item(lista, n)?.codSema || 'C' + n);
    if (String(r.codEsp) === novo && r.codCampo != null) return false;
    r.codCampo = String(n); r.codEsp = novo; return true;
  }

  // Ao receber de novo o backup de um celular, não perde o que o escritório já decidiu para a árvore.
  function mesclar(local, vem) {
    if (!local) return vem;
    const manter = () => ({ ...vem, codEsp: local.codEsp, codCampo: local.codCampo ?? null, especieFixa: !!local.especieFixa, pendenteId: !!local.pendenteId,
      ...(local.codEspAntigo ? { codEspAntigo: local.codEspAntigo } : {}), ...(local.especieConferida ? { especieConferida: true } : {}), ...(local.identificadoEm ? { identificadoEm: local.identificadoEm } : {}) });
    if (vem.pendenteId && local.identificadoEm && !local.pendenteId) return manter();
    if (local.especieFixa && !vem.especieFixa && vem.codCampo != null && String(vem.codCampo) === String(local.codCampo)) return manter();
    if ((local.codEspAntigo || local.especieConferida) && vem.codCampo == null && String(vem.codEsp) === String(local.codEspAntigo || local.codEsp)) return manter();
    return vem;
  }

  // Ao trocar a configuração do projeto pela de um backup, conserva os vínculos já decididos aqui.
  function mesclarLista(local, vem) {
    const r = (vem || []).map(x => ({ ...x }));
    for (const l of local || []) { const x = item(r, l.cod); if (!x) r.push({ ...l }); else if (!x.codSema && l.codSema) x.codSema = l.codSema; }
    return r;
  }

  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const at = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) { at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (at[j] < menor) menor = at[j]; }
      if (menor > max) return max + 1; ant = at;
    }
    return ant[b.length];
  }

  // Candidatas da SEMA pelo nome popular, uma por espécie. Aceita grafia parecida ("Quaiquara" → "Quariquara").
  // tabela: [[código, científico, popular]]; usadas: espécies do projeto, que ficam na frente quando o nome empata.
  let indice = null, daTabela = null;
  function sugerir(tabela, usadas, nome, limite = 8) {
    if (daTabela !== tabela) { indice = new Map(); daTabela = tabela; for (const r of tabela) { const k = limpo(r[2]); if (!indice.has(k)) indice.set(k, []); indice.get(k).push(r); } }
    const q = limpo(nome), qj = q.replace(/ /g, ''), qp = q.split(' '); if (!q) return [];
    const esp = c => String(c || '').trim().split(/\s+/).slice(0, 2).join(' ').toLowerCase();
    const codUsado = new Set(usadas.map(e => String(e.cod))), espUsada = new Set(usadas.map(e => esp(e.cientifico)).filter(Boolean));
    const tol = qj.length >= 8 ? 2 : qj.length >= 5 ? 1 : 0, porEsp = new Map();
    for (const [k, regs] of indice) {
      const kj = k.replace(/ /g, ''), kp = k.split(' ');
      let nota = 0, tipo = '';
      if (kj === qj) { nota = 100; tipo = 'igual'; }
      else {
        const d = tol ? distancia(qj, kj, tol) : 9;
        if (d <= tol) { nota = 92 - 6 * d; tipo = 'parecido'; }
        else if (qp.every(p => kp.includes(p))) { nota = kp[0] === qp[0] ? 76 : 66; tipo = 'contem'; }
        else if (qp.length > 1 && kp.every(p => qp.includes(p)) && kp[0] === qp[0]) { nota = 70; tipo = 'contem'; }
      }
      if (!nota) continue;
      for (const r of regs) {
        const e = esp(r[1]), usada = codUsado.has(String(r[0])) || espUsada.has(e), n = nota + (codUsado.has(String(r[0])) ? 5 : usada ? 4 : 0);
        const x = porEsp.get(e); if (!x || n > x.nota) porEsp.set(e, { cod: r[0], cientifico: r[1], nome: r[2], nota: n, tipo, usada });
      }
    }
    return [...porEsp.values()].sort((a, b) => b.nota - a.nota || a.cientifico.localeCompare(b.cientifico)).slice(0, limite);
  }

  return { limpo, listaPadrao, item, numero, aVincular, provisoria, doCodigo, doTexto, buscar, aplicar, mesclar, mesclarLista, sugerir };
})();

// ---------- ligação com o app ----------
const rotuloCampo = n => { const x = CAMPO.item(S.projeto.listaCampo, n), e = x?.codSema && especie(x.codSema); return `C${n} - ${x?.nome || 'Código de campo ' + n} (${e ? e.cientifico : 'lista da equipe'})`; };
// texto do campo Espécie para um registro já gravado
const textoEspecie = a => { if (!a?.codEsp) return ''; const n = CAMPO.numero(a.codEsp) || (!a.especieFixa && a.codCampo); if (n) return rotuloCampo(n); const e = especie(a.codEsp); return e ? rotuloEsp(e) : ''; };
const lerEspecie = (texto, base) => CAMPO.doTexto(S.projeto.listaCampo, texto, base);
const avisoVincular = lista => { const n = lista.filter(CAMPO.aVincular).length; return n ? `Há ${n} árvore(s) com código de campo sem nome científico. Decida na aba Vincular espécies antes de exportar.` : ''; };

// Repassa os vínculos a tudo o que está gravado. Chamada ao abrir o app, ao decidir um vínculo e ao importar dados.
async function aplicarVinculos() {
  const L = S.projeto.listaCampo; let n = 0;
  for (const loja of ['arvores', 'amostras', 'referencias', 'cubagens']) for (const r of S[loja]) if (CAMPO.aplicar(L, r)) {
    if (loja === 'cubagens') r.nome = especie(r.codEsp)?.nome || r.nome;
    await DB.salvar(loja, r); if (loja === 'arvores') n++;
  }
  if (n && typeof EX !== 'undefined') EX.cacheArv = null;
  return n;
}

const VINC = { filtro: null, aberto: null, busca: '' };
const FILTROS_VINC = [['usados', 'Usados e sem decisão'], ['decidir', 'Sem decisão'], ['decididos', 'Decididos'], ['todos', 'Todos']];

// Árvores antigas em que o número digitado foi gravado como código da SEMA, mas também existe na lista da equipe.
function trocasDeCodigo() {
  const g = {};
  for (const [loja, lista] of [['arvores', S.arvores], ['amostras', S.amostras]]) for (const a of lista) {
    if (a.codCampo != null || a.especieConferida || a.aprovado || a.pendenteId || !/^\d+$/.test(String(a.codEsp || ''))) continue;
    if (CAMPO.item(S.projeto.listaCampo, a.codEsp)) (g[a.codEsp] ||= []).push({ loja, a });
  }
  return g;
}

function telaVincular() {
  const P = S.projeto, L = P.listaCampo, conta = {}, fixas = {};
  for (const a of [...S.arvores, ...S.amostras]) if (a.codCampo != null) { if (a.especieFixa) fixas[a.codCampo] = (fixas[a.codCampo] || 0) + 1; else conta[a.codCampo] = (conta[a.codCampo] || 0) + 1; }
  // códigos que vieram do campo e não estão na lista do escritório também aparecem
  const linhas = [...L, ...Object.keys(conta).filter(c => !CAMPO.item(L, c)).map(cod => ({ cod, nome: `Código de campo ${cod}`, codSema: null }))].sort((a, b) => +a.cod - +b.cod);
  const usadosSem = linhas.filter(x => conta[x.cod] && !x.codSema), sem = linhas.filter(x => !x.codSema);
  VINC.filtro ??= usadosSem.length ? 'usados' : 'decidir';
  const passa = { usados: x => conta[x.cod] && !x.codSema, decidir: x => !x.codSema, decididos: x => x.codSema, todos: () => true }[VINC.filtro];
  const q = CAMPO.limpo(VINC.busca), vis = linhas.filter(x => (passa(x) || x.cod === VINC.aberto) && (!q || x.cod === q || CAMPO.limpo(x.nome).includes(q)));
  const trocas = trocasDeCodigo();

  $('#aba-vincular').innerHTML = `
    <div class="cartoes"><div><b>${usadosSem.reduce((s, x) => s + conta[x.cod], 0)}</b>árvores esperando decisão</div><div><b>${sem.length}</b>códigos sem decisão</div><div><b>${linhas.length - sem.length}</b>códigos decididos</div></div>
    <p class="dica">A equipe lança a árvore pelo código dela. Aqui o escritório escolhe a espécie da SEMA para cada código, e o app corrige todas as árvores lançadas com ele. A decisão pode ser trocada depois.</p>
    ${Object.keys(trocas).length ? `<div class="alerta"><b>Confira estes números.</b> Foram gravados como código da SEMA, mas também existem na lista da equipe. Se a equipe digitou o código dela, a espécie está errada.</div>
      ${Object.entries(trocas).map(([c, l]) => `<div class="calc">Número <b>${esc(c)}</b> em ${l.length} árvore(s): ${l.slice(0, 8).map(x => esc(x.a.plaqueta)).join(', ')}${l.length > 8 ? '…' : ''}
        <div class="botoes"><button data-troca="${esc(c)}">Era da equipe: ${esc(CAMPO.item(L, c).nome)}</button><button data-certo="${esc(c)}">É da SEMA: ${esc(especie(c)?.nome || c)}</button></div></div>`).join('')}` : ''}
    <div class="botoes vinc-filtros">${FILTROS_VINC.map(([k, t]) => `<button data-filtro="${k}" class="${VINC.filtro === k ? 'sel' : ''}">${t}</button>`).join('')}</div>
    <label>Procurar na lista da equipe<input id="v-busca" value="${esc(VINC.busca)}" placeholder="código ou nome popular"></label>
    <div id="v-lista">${vis.map(x => htmlVinculo(x, conta[x.cod] || 0, fixas[x.cod] || 0)).join('') || '<div class="aviso">Nenhum código neste filtro.</div>'}</div>
    <h3>Lista da equipe</h3>
    <div class="linha2"><label>Código<input id="v-cod" type="number" inputmode="numeric"></label><label>Nome popular<input id="v-nome"></label></div>
    <button id="v-add">Incluir ou renomear código</button>
    <label>Importar lista (CSV: código; nome popular)<input type="file" id="v-csv"></label>
    <button class="grande" id="v-exp">Baixar a lista com os vínculos (.csv para Excel)</button>`;

  $('#v-busca').onchange = e => { VINC.busca = e.target.value; VINC.aberto = null; telaVincular(); };
  $('#aba-vincular').onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.filtro) { VINC.filtro = d.filtro; VINC.aberto = null; telaVincular(); }
    else if (d.abrir) { VINC.aberto = VINC.aberto === d.abrir ? null : d.abrir; telaVincular(); }
    else if (d.usar) await decidirVinculo(VINC.aberto, d.usar);
    else if (d.desfazer) await decidirVinculo(d.desfazer, null);
    else if (d.arv) { S.editando = S.arvores.find(a => a.id === d.arv); mostrarAba('coleta'); scrollTo(0, 0); }
    else if (d.troca || d.certo) {
      const c = d.troca || d.certo;
      for (const { loja, a } of trocas[c]) { if (d.troca) Object.assign(a, { codEspAntigo: String(a.codEsp) }, CAMPO.doCodigo(L, 'C' + c)); else a.especieConferida = true; await DB.salvar(loja, a); }
      if (typeof EX !== 'undefined') EX.cacheArv = null;
      avisar(d.troca ? `${trocas[c].length} árvore(s) corrigidas para ${CAMPO.item(L, c).nome}.` : 'Conferido.'); telaVincular();
    }
  };
  $('#v-add').onclick = async () => {
    const cod = num($('#v-cod').value), nome = $('#v-nome').value.trim(); if (!Number.isInteger(cod) || cod < 1 || !nome) return avisar('Informe o código e o nome popular.', 'erro');
    incluirNaLista([[cod, nome]]); await salvarProjeto(); avisar(`Código ${cod}: ${nome}.`); telaVincular();
  };
  $('#v-csv').onchange = async e => {
    try {
      const r = lerTabela(await lerArquivoTexto(e.target)).map(l => [num(l[0]), l.slice(1).find(Boolean)]).filter(([c, n]) => Number.isInteger(c) && c > 0 && n);
      if (!r.length) throw new Error('Nenhum código encontrado. Use duas colunas: código e nome popular.');
      incluirNaLista(r); await salvarProjeto(); avisar(`${r.length} códigos lidos.`); telaVincular();
    } catch (err) { avisar(err.message, 'erro'); }
  };
  $('#v-exp').onclick = () => baixar(nomeArq('Codigos_Campo_SEMA') + '.csv', linhasCsv(['COD_CAMPO', 'NOME_CAMPO', 'COD_SEMA', 'NOME_CIENTIFICO', 'NOME_POPULAR_SEMA', 'ARVORES'],
    linhas.map(x => { const e = x.codSema && especie(x.codSema); return [x.cod, x.nome, x.codSema || '', e ? e.cientifico : '', e ? e.nome : '', conta[x.cod] || 0].map(v => String(v).replace(/;/g, ',')); })));
  if (VINC.aberto && $('#v-sema')) {
    const mostrar = () => { const t = $('#v-sema').value; $('#v-res').innerHTML = t.trim().length < 2 ? '' : buscarEspecies(t, 25).map(e => htmlCandidata(e, '')).join('') || '<p class="dica">Nada encontrado na tabela da SEMA.</p>'; };
    $('#v-sema').oninput = mostrar;
  }
}

function incluirNaLista(pares) {
  const L = S.projeto.listaCampo;
  for (const [cod, nome] of pares) { const x = CAMPO.item(L, cod); if (x) x.nome = nome; else L.push({ cod: String(cod), nome, codSema: null }); }
}

const htmlCandidata = (e, nota) => `<div class="calc vinc-cand"><div><i>${esc(e.cientifico)}</i> ${seloEspecie(e)}<br><small>SEMA ${esc(e.cod)} · ${esc(e.nome)}${nota}</small></div><button data-usar="${esc(e.cod)}">Usar</button></div>`;

function htmlVinculo(x, n, nFixas) {
  const e = x.codSema && especie(x.codSema), aberto = VINC.aberto === x.cod;
  const topo = `<button class="vinc-topo" data-abrir="${x.cod}"><b>${x.cod}</b><span>${esc(x.nome)}<br><small>${e ? `<i>${esc(e.cientifico)}</i> · SEMA ${esc(e.cod)}` : 'sem decisão'}</small></span><small>${n ? n + ' árv.' : ''}</small></button>`;
  if (!aberto) return `<div class="vinc ${e ? 'ok' : ''}">${topo}</div>`;
  const sug = CAMPO.sugerir(TABELA_SEMA, S.projeto.especies, x.nome);
  const arv = S.arvores.filter(a => String(a.codCampo) === x.cod);
  return `<div class="vinc aberto ${e ? 'ok' : ''}">${topo}<div class="vinc-corpo">
    ${e ? `<div class="aviso">Decidido: ${esc(e.nome)}, <i>${esc(e.cientifico)}</i> ${seloEspecie(e)} <button class="link perigo" data-desfazer="${x.cod}">desfazer</button></div>` : ''}
    <div class="rotulo">${sug.length ? 'Espécies da SEMA com este nome popular ou parecido' : 'Nenhum nome parecido na SEMA. Procure pelo nome científico.'}</div>
    ${sug.map(c => htmlCandidata(especie(c.cod), `${c.tipo === 'igual' ? '' : ' · nome parecido'}${c.usada ? ' · já está no projeto' : ''}`)).join('')}
    <label>Procurar outra na tabela da SEMA<input id="v-sema" autocomplete="off" placeholder="nome científico, popular ou código"></label><div id="v-res"></div>
    ${arv.length ? `<div class="rotulo">Árvores com este código${nFixas ? ` (${nFixas} com espécie própria)` : ''}. Toque na plaqueta para dar outra espécie só a ela.</div>
      <div class="botoes">${arv.slice(0, 60).map(a => `<button data-arv="${esc(a.id)}">${esc(a.plaqueta)}${a.especieFixa ? ' *' : ''}</button>`).join('')}${arv.length > 60 ? `<small>e mais ${arv.length - 60}</small>` : ''}</div>` : ''}
  </div></div>`;
}

async function decidirVinculo(cod, codSema) {
  const P = S.projeto; let x = CAMPO.item(P.listaCampo, cod);
  if (!x) { x = { cod: String(cod), nome: `Código de campo ${cod}`, codSema: null }; P.listaCampo.push(x); }
  x.codSema = codSema ? String(codSema) : null; x.decididoPor = codSema ? S.usuario?.login || '' : ''; x.decididoEm = codSema ? new Date().toISOString() : '';
  const e = codSema && especie(codSema);
  if (e && !P.especies.some(s => String(s.cod) === String(e.cod))) P.especies.push(e);
  await salvarProjeto(); const n = await aplicarVinculos();
  // o corte marcado no campo pode não valer para a espécie escolhida
  const corte = e ? S.arvores.filter(a => String(a.codCampo) === x.cod && !a.especieFixa && a.categoria === 'Corte') : [];
  const proib = e && statusEspecie(e).proibida ? corte : corte.filter(a => a.cap > 0 && CALC.dap(a.cap) < e.dmc);
  if (proib.length) avisar(`${x.nome} vinculado, mas ${proib.length} árvore(s) de corte não podem ser cortadas (${statusEspecie(e).proibida ? 'espécie proibida' : `DAP abaixo de ${e.dmc} cm`}): plaquetas ${proib.slice(0, 8).map(a => a.plaqueta).join(', ')}${proib.length > 8 ? '…' : ''}.`, 'erro');
  else avisar(codSema ? `${x.nome}: ${e.cientifico}. ${n} árvore(s) atualizadas.` : `${x.nome} voltou para "sem decisão".`);
  VINC.aberto = proib.length || !codSema ? x.cod : null; telaVincular();
}

if (typeof module !== 'undefined') module.exports = { CAMPO, LISTA_CAMPO };
