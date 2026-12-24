// Remedição das parcelas (2ª, 3ª medição...): lê a ficha da medição anterior, copia as árvores para a medição nova
// e compara uma medição com a outra. A equipe lança só as medidas novas e as árvores que entraram (ingressos).

const REMED = (() => {
  const limpo = CAMPO.limpo;
  const numero = v => { const n = parseFloat(String(v ?? '').trim().replace(/^(\d{1,3}(?:\.\d{3})+),/, m => m.replace(/\./g, '')).replace(',', '.')); return isNaN(n) ? null : n; };

  // ---------- leitura da planilha ----------
  // .xlsx -> [{ nome, linhas }]. Lê aos poucos: há planilha com um milhão de linhas vazias só com formatação (260 MB abertos).
  async function lerPlanilha(arquivo, maxVazias = 300) {
    const z = await GEO.lerZip(new Uint8Array(await arquivo.arrayBuffer()), dados => ({ comprimido: dados }));
    const fluxo = d => d.comprimido ? new Blob([d.comprimido]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([d]).stream();
    const texto = async n => z[n] ? new Response(fluxo(z[n])).text() : '';
    const ent = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[e] ?? m);
    const textos = s => [...s.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m => ent(m[1])).join('');
    const atrib = (s, k) => ent(new RegExp(`\\s${k}="([^"]*)"`).exec(s)?.[1] ?? '');
    const partilhados = [...(await texto('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => textos(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
    const alvo = Object.fromEntries([...(await texto('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)].map(m => [atrib(m[0], 'Id'), atrib(m[0], 'Target').replace(/^\/?(xl\/)?/, 'xl/')]));
    const col = r => { let n = 0; for (const c of r.replace(/\d+/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
    const lerLinha = xml => { const l = []; let k = 0;
      for (const m of xml.matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const at = m[1] || '', r = atrib(at, 'r'); if (r) k = col(r);
        const t = atrib(at, 't'), v = /<v(?:\s[^>]*)?>([^<]*)<\/v>/.exec(m[2] || '')?.[1];
        const val = t === 's' ? partilhados[+v] : t === 'inlineStr' ? textos(m[2] || '') : v == null || t === 'e' ? null : t === 'str' || t === 'b' ? ent(v) : +v;
        if (val != null && val !== '') l[k] = val; k++;
      }
      return l; };
    const abas = [];
    for (const m of (await texto('xl/workbook.xml')).matchAll(/<sheet\s[^>]*>/g)) {
      const parte = z[alvo[atrib(m[0], 'r:id')]]; if (!parte) continue;
      const linhas = [], leitor = fluxo(parte).getReader(), dec = new TextDecoder(); let resto = '', vazias = 0, fim = false;
      while (!fim) {
        const { done, value } = await leitor.read(); resto += done ? dec.decode() : dec.decode(value, { stream: true });
        const re = /<row(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/row>)/g; let r, ate = 0;
        while ((r = re.exec(resto))) { ate = re.lastIndex; const l = lerLinha(r[1] || ''); linhas.push(l); vazias = l.length ? 0 : vazias + 1; if (vazias > maxVazias) { fim = true; break; } }
        resto = resto.slice(ate); if (done) fim = true;
      }
      leitor.cancel().catch(() => {});
      abas.push({ nome: atrib(m[0], 'name'), linhas });
    }
    if (!abas.length) throw new Error('Não consegui abrir a planilha. Salve no Excel como "Pasta de Trabalho do Excel (.xlsx)" e tente de novo.');
    return abas;
  }
  function deTexto(texto) {
    const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/), sep = [';', '\t', ','].find(s => linhas.slice(0, 15).some(l => l.split(s).length > 2)) || ';';
    return [{ nome: '', linhas: linhas.map(l => l.split(sep).map(c => c.trim().replace(/^"|"$/g, ''))) }];
  }

  // ---------- reconhecimento das colunas ----------
  // "56°3'16,178"W" -> graus decimais
  function graus(v) {
    if (typeof v === 'number') return v;
    const s = String(v ?? '').trim(), m = /^(-?\d+)\s*[°º]\s*(\d+)\s*['’′]\s*([\d.,]+)\s*(?:["”″]|'')?\s*([NSLEWO])?/i.exec(s);
    if (!m) return /^-?[\d.,]+$/.test(s) ? numero(s) : null;
    const g = Math.abs(+m[1]) + +m[2] / 60 + numero(m[3]) / 3600;
    return /[SWO]/i.test(m[4] || '') || m[1].startsWith('-') ? -g : g;
  }
  const COLUNAS = [
    ['parcela', /^(n |no |num |numero |numero da |cod |id )?(parcela|parcelas|amostra|amostras|faixa|pp)( permanente| permanentes| n| no| numero)?$/],
    ['medicao', /^(medicao|n medicao|numero da medicao)$/],
    ['plaqueta', /^(n |no |num |numero |numero da |n da |no da )?(placa|plaqueta|plaquetas|arvore|arvores|arv|plaq|individuo)( n| no| numero)?$|^(n|no|num|numero)$/],
    ['codSema', /^(cod|codigo) sema$/], ['codCampo', /^(cod|codigo) (campo|equipe)$/],
    ['cod', /^(cod|codigo)( da| de)?( esp| especie| especies)?$/],
    ['nome', /^(nome|especie|especies|nome (pop|popular|comum|vulgar)|especie (pop|popular)|nome da especie)$/],
    ['cient', /^(nome )?cientifico$|^nome cient$/],
    ['cap', /^(cap|circunferencia)\b/], ['dap', /^(dap|diametro)\b/], ['altura', /^(altura|alt|h|ht|hc)\b/],
    ['x', /^x( m)?$|^(coord|coordenada) x$/], ['y', /^y( m)?$|^(coord|coordenada) y$/],
    ['upa', /^upa$/], ['ut', /^ut$/], ['gpsLat', /^gps lat$/], ['gpsLon', /^gps lon$/], ['gpsPrec', /^gps precisao$/], ['situacao', /^(situacao|sanidade|sf|estado|condicao|fitossanidade)$/], ['obs', /^(obs|observacao|observacoes)$/],
  ];
  function colunas(linha) {
    const c = {};
    for (let i = 0; i < linha.length; i++) { const t = limpo(linha[i]); if (!t || typeof linha[i] === 'number') continue; const k = COLUNAS.find(([, re]) => re.test(t))?.[0]; if (k) (c[k] ||= []).push(i); }
    return c;
  }
  function situacao(v) {
    const t = limpo(v);
    if (t === '9' || /\bmort/.test(t)) return { sf: 9, saida: 'morta' };
    if (/\b(cortad|abatid|explorad)/.test(t)) return { sf: 1, saida: 'cortada' };
    if (/nao (encontrad|achad|localizad)/.test(t)) return { sf: 1, saida: 'naoachada' };
    return { sf: t === '3' || /muito doente/.test(t) ? 3 : t === '2' || /\bdoente/.test(t) ? 2 : 1 };
  }

  // abas -> { parcelas: [{ numero, ini, fim, upa, ut }], arvores: [...], avisos: [] }. ini e fim como [x, y] já em número.
  function interpretar(abas) {
    const parc = new Map(), arvores = [], avisos = [], p = n => { if (!parc.has(n)) parc.set(n, { numero: n, ini: null, fim: null }); return parc.get(n); };
    let achou = false, semMedida = 0;
    for (const aba of abas) {
      let cab = -1, c = {};
      for (let i = 0; i < Math.min(aba.linhas.length, 30) && cab < 0; i++) { const k = colunas(aba.linhas[i]); if ((k.plaqueta && (k.cap || k.dap)) || (k.parcela && k.x?.length > 1 && k.y?.length > 1)) { cab = i; c = k; } }
      if (cab < 0) continue;
      const dados = aba.linhas.slice(cab + 1);
      if (!c.plaqueta) {   // aba de coordenadas: início e fim de cada parcela
        for (const l of dados) {
          const n = numero(l[c.parcela[0]]); if (!Number.isInteger(n)) continue;
          const pt = i => { const x = graus(l[c.x[i]]), y = graus(l[c.y[i]]); return x != null && y != null ? [x, y] : null; };
          Object.assign(p(n), { ini: pt(0), fim: pt(1) });
        }
        continue;
      }
      if (/^faixa$/.test(limpo(aba.linhas[cab][c.parcela?.[0]])) && aba.linhas[cab].some(t => /categoria|destinac|porta semente|qualidade|fuste/.test(limpo(t)))) throw new Error('Esta parece a ficha do inventário 100%, não a das parcelas.');
      achou = true;
      // ficha com várias medições lado a lado (CAP 1, CAP 2...): vale a última coluna preenchida
      const ultima = k => (c[k] || []).filter(i => dados.some(l => numero(l[i]) != null)).pop(), iCap = ultima('cap'), iDap = ultima('dap'), iAlt = ultima('altura');
      const v = (l, k) => c[k] ? l[c[k][0]] ?? null : null, daAba = /\d+/.exec(aba.nome)?.[0];
      if ((c.cap?.length || 0) > 1) avisos.push(`A aba ${aba.nome || 'da ficha'} tem ${c.cap.length} colunas de CAP. Usei a última preenchida.`);
      if (!c.parcela && !(daAba && /parc|amostra|pp|faixa/i.test(aba.nome))) avisos.push(`A aba ${aba.nome || 'da ficha'} não diz o número da parcela. Coloquei tudo na parcela ${daAba || 1}.`);
      let parcAtual = null;
      for (const l of dados) {
        if (/falta medir/.test(limpo(v(l, 'situacao')))) continue;   // planilha do próprio app, com medição ainda aberta
        const plaq = numero(v(l, 'plaqueta')); if (!Number.isInteger(plaq) || plaq < 1) { const n = c.parcela && numero(v(l, 'parcela')); if (Number.isInteger(n) && n > 0) parcAtual = n; continue; }
        const nP = c.parcela ? numero(v(l, 'parcela')) ?? parcAtual : +daAba || 1; if (!Number.isInteger(nP) || nP < 1) continue; parcAtual = nP;   // célula mesclada: repete a de cima
        const dap = iDap != null ? numero(l[iDap]) : null; let cap = iCap != null ? numero(l[iCap]) : null;
        if (!(cap > 0)) cap = dap > 0 ? Math.round(dap * Math.PI * 10) / 10 : null;
        const alt = iAlt != null ? numero(l[iAlt]) : null, sit = situacao(v(l, 'situacao')), txt = k => String(v(l, k) ?? '').trim();
        if (cap == null && !sit.saida) semMedida++;
        const q = p(nP); q.upa ??= numero(v(l, 'upa')); q.ut ??= numero(v(l, 'ut'));
        arvores.push({ parcela: nP, medicao: numero(v(l, 'medicao')), plaqueta: plaq, cod: txt('cod'), codSema: txt('codSema'), codCampo: txt('codCampo'), nome: txt('nome'), cient: txt('cient'),
          cap, altura: alt > 0 ? alt : null, x: c.x?.length === 1 ? numero(v(l, 'x')) : null, y: c.y?.length === 1 ? numero(v(l, 'y')) : null,
          gpsLat: graus(v(l, 'gpsLat')), gpsLon: graus(v(l, 'gpsLon')), gpsPrec: numero(v(l, 'gpsPrec')), ...sit, obs: txt('obs') });
      }
    }
    if (!achou || !arvores.length) throw new Error('Não achei as árvores na planilha. Ela precisa ter uma linha de títulos com pelo menos: parcela (ou amostra), placa (ou plaqueta) e CAP (ou DAP).');
    if (semMedida) avisos.push(`${semMedida} árvore(s) estão na ficha sem CAP nem DAP. Entram para medir, sem a medida anterior para comparar.`);
    const vistos = new Set(), rep = new Set();
    for (const a of arvores) { const k = `${a.parcela}|${a.medicao || ''}|${a.plaqueta}`; if (vistos.has(k)) rep.add(`${a.plaqueta} (parcela ${a.parcela})`); vistos.add(k); }
    if (rep.size) avisos.push(`Placas repetidas na ficha: ${[...rep].slice(0, 12).join(', ')}${rep.size > 12 ? '…' : ''}. As duas árvores entram; corrija o número depois.`);
    const semCoord = [...parc.values()].filter(q => !q.ini || !q.fim).map(q => q.numero);
    return { parcelas: [...parc.values()].sort((a, b) => a.numero - b.numero), arvores, avisos, semCoord };
  }

  // Espécie da ficha. O número pode ser da lista da equipe ou da SEMA: decide pelo nome que está ao lado. Devolve { codEsp, codCampo } ou null.
  const SEM_NOME = /^(ni|n i|nao identificad[ao]|desconhecid[ao]|sem nome( comum)?|indeterminad[ao])$/;
  function especie(lista, tabela, a) {
    const campo = x => ({ codEsp: 'C' + x.cod, codCampo: x.cod }), sema = r => ({ codEsp: String(r[0]), codCampo: null, especieConferida: true }), naSema = c => tabela.find(r => String(r[0]) === String(c));
    const n = limpo(a.nome), semNome = SEM_NOME.test(n), igual = t => { const x = limpo(t); return x === n || x.replace(/ /g, '') === n.replace(/ /g, '') || (semNome && SEM_NOME.test(x)); };
    if (a.codCampo && CAMPO.item(lista, a.codCampo)) return campo(CAMPO.item(lista, a.codCampo));
    if (a.codSema && naSema(a.codSema)) return sema(naSema(a.codSema));
    const doCod = CAMPO.item(lista, a.cod), s = a.cod && naSema(a.cod);
    if (doCod && (!n || igual(doCod.nome))) return campo(doCod);
    if (s && n && (igual(s[2]) || (a.cient && limpo(s[1]) === limpo(a.cient)))) return sema(s);
    if (s && !n && !doCod) return sema(s);
    if (!n) return null;
    const porNome = (lista || []).filter(x => igual(x.nome)); if (porNome.length === 1) return campo(porNome[0]);
    return null;
  }
  // Palpite para a pessoa conferir: o código da ficha existe na lista da equipe com outro nome (Ingá / Ingazeiro), ou só o nome é parecido.
  function palpite(lista, a) {
    if (CAMPO.item(lista, a.cod)) return String(a.cod);
    if (!lista?.length || !a.nome) return null;
    const p = CAMPO.sugerir(lista.map(x => [x.cod, `c${x.cod} x`, x.nome]), [], a.nome, 2).filter(x => x.tipo !== 'contem' && (x.nota > 80 || limpo(x.nome)[0] === limpo(a.nome)[0]));   // Guarapari não é Arapari
    return p.length && (p.length === 1 || p[0].nota > p[1].nota) ? String(p[0].cod) : null;
  }

  // ---------- medições ----------
  const FASES = ['Antes da exploração', 'Logo após a exploração', '3 anos após'];
  const fase = n => FASES[n - 1] || `${(n - 3) * 5 + 3} anos após`;
  const daMedicao = (amostras, p, n) => amostras.filter(a => a.parcelaId === p.id && (a.medicao || 1) === n);
  const ultimaMedicao = p => Math.max(1, ...(p.medicoes || []).map(m => m.n));
  const saiu = a => a.sf === 9 || a.saida === 'morta' || a.saida === 'cortada';
  const pendente = a => a.cap == null && a.sf !== 9 && !a.saida;
  // mesmo id em qualquer celular: assim o backup de duas equipes não duplica a árvore
  const idNaMedicao = (id, n) => `${String(id).replace(/-m\d+$/, '')}-m${n}`;
  // Última medida da árvore antes desta medição (pula a medição em que ela não foi encontrada).
  function anterior(porId, a) {
    const vistos = new Set();
    for (let b = porId[a.origem]; b && !vistos.has(b.id); b = porId[b.origem]) { if (b.cap != null) return b; vistos.add(b.id); }
    return null;
  }
  // Árvores vivas da medição anterior que ainda não estão na medição n.
  function copias(amostras, p, n, agora) {
    const ant = Math.max(0, ...(p.medicoes || []).map(m => m.n).filter(k => k < n)), ids = new Set(amostras.map(a => a.id)), ja = new Set(daMedicao(amostras, p, n).map(a => a.origem).filter(Boolean));
    return daMedicao(amostras, p, ant || n - 1).filter(a => !saiu(a) && !ja.has(a.id) && !ids.has(idNaMedicao(a.id, n)))
      .map(({ saida, ingresso, alteradoEm, ficha, corrigidaEm, incluida, pela1a, ...a }) => ({ ...a, id: idNaMedicao(a.id, n), medicao: n, cap: null, altura: null, sf: 1, obs: '', origem: a.id, criadoEm: agora, ...(saida === 'naoachada' && a.cap != null ? { saida, pela1a: true } : {}) }));
  }

  // ---------- correção da 1ª medição ----------
  // O que a árvore é (número, espécie, posição) vale para todas as medições; CAP, altura e situação são de cada uma.
  const ESPECIE = ['codEsp', 'codCampo', 'nomeFicha', 'especieFixa', 'especieConferida'], IDENT = [['plaqueta'], ESPECIE, ['x', 'y'], ['plaquetaIf']];
  const chaveEsp = a => a.codCampo ? 'C' + a.codCampo : a.codEsp ? String(a.codEsp) : limpo(a.nomeFicha);   // o vínculo com a SEMA pode mudar o codEsp sem mudar a espécie
  const mesmo = (a, b, ks) => ks === ESPECIE ? chaveEsp(a) === chaveEsp(b) : ks.every(k => String(a[k] ?? '') === String(b[k] ?? ''));
  const identidade = a => Object.fromEntries([...IDENT.flat(), 'cap', 'altura'].filter(k => a[k] !== undefined).map(k => [k, a[k]]));
  // Leva a correção da árvore "a" (que era "antes") para as medições seguintes. Não mexe em medida já lançada nem no que foi corrigido depois lá.
  // Devolve { salvar: [...], apagar: [ids] }.
  function refletir(amostras, p, antes, a, agora) {
    const salvar = new Map(), apagar = [], cadeia = [a.id]; let lista = amostras.map(x => x.id === a.id ? a : x);
    for (let i = 0; i < cadeia.length; i++) for (const c of lista.filter(x => x.origem === cadeia[i] && !cadeia.includes(x.id))) {
      cadeia.push(c.id); const n = { ...c };
      for (const ks of IDENT) if (mesmo(n, antes, ks) && !mesmo(n, a, ks)) for (const k of ks) n[k] = a[k];
      if (c.origem === a.id && c.cap == null) {
        if (a.saida === 'naoachada' && pendente(c)) Object.assign(n, { saida: 'naoachada', pela1a: true });
        else if (a.saida !== 'naoachada' && c.pela1a && c.saida === 'naoachada') Object.assign(n, { saida: null, pela1a: false });
      }
      if (saiu(a) && pendente(n)) { apagar.push(c.id); salvar.delete(c.id); }
      else if (JSON.stringify(n) !== JSON.stringify(c)) salvar.set(c.id, { ...n, alteradoEm: agora });
    }
    lista = lista.filter(x => !apagar.includes(x.id)).map(x => salvar.get(x.id) || x);
    // árvore incluída (ou que voltou a ser viva): entra nas medições já abertas, para medir
    if (!saiu(a)) for (const m of (p.medicoes || []).filter(m => m.n > (a.medicao || 1))) for (const c of copias(lista, p, m.n, agora)) if (cadeia.includes(c.origem)) { cadeia.push(c.id); salvar.set(c.id, c); lista.push(c); }
    return { salvar: [...salvar.values()], apagar };
  }
  const anosEntre = (p, m1, m2) => { const d = n => Date.parse((p.medicoes || []).find(m => m.n === n)?.data || ''), t = (d(m2) - d(m1)) / 31557600000; return t > 0 ? t : null; };

  // Ordem de caminhamento: pelo X quando todas têm; senão pelo número.
  function ordenar(lista) { const comX = lista.length && lista.every(a => a.x != null); return [...lista].sort((a, b) => (comX ? a.x - b.x : 0) || a.plaqueta - b.plaqueta); }
  function proxima(lista, atual) {
    const o = ordenar(lista), i = atual ? o.findIndex(a => a.id === atual.id) : -1;
    return [...o.slice(i + 1), ...o.slice(0, i + 1)].find(a => pendente(a) && a.id !== atual?.id) || null;
  }

  // Próximo número da parcela. Árvore que usa a plaqueta do inventário 100% (42753) não conta na sequência 1, 2, 3...
  function proximoNumero(lista) { const n = lista.map(a => +a.plaqueta || 0), seq = n.filter(v => v < 1000); return Math.max(0, ...(seq.length ? seq : n)) + 1; }

  // O que conferir na medida nova. Limites de campo: diminuiu mais de 1 cm de CAP, cresceu mais de 2 cm de DAP por ano ou perdeu mais de 3 m de altura.
  function conferir(ant, cap, altura, anos) {
    const r = []; if (!ant) return r; const f = v => String(Math.round(v * 10) / 10).replace('.', ',');
    if (cap > 0 && cap < ant.cap - 1) r.push(`CAP menor que o da medição anterior (${f(ant.cap)} cm).`);
    const cresc = (cap - ant.cap) / Math.PI, lim = 2 * Math.max(anos || 0, 1);
    if (cap > 0 && anos && cresc > lim) r.push(`Cresceu ${f(cresc)} cm de DAP desde a medição anterior (CAP ${f(ant.cap)} cm). É muito para ${f(anos)} ano(s).`);
    if (altura > 0 && ant.altura && altura < ant.altura - 3) r.push(`Altura menor que a anterior (${f(ant.altura)} m).`);
    return r;
  }

  function resumo(amostras, p, n) {
    const l = daMedicao(amostras, p, n), rem = l.filter(a => a.origem), c = f => l.filter(f).length;
    return { n: l.length, anteriores: rem.length, medidas: rem.filter(a => !pendente(a) && !saiu(a) && a.saida !== 'naoachada').length, faltam: c(pendente), ingressos: c(a => a.ingresso),
      mortas: rem.filter(a => a.sf === 9 || a.saida === 'morta').length, cortadas: rem.filter(a => a.saida === 'cortada').length, naoAchadas: rem.filter(a => a.saida === 'naoachada').length };
  }

  // Backup de outro celular: árvore ainda sem medida nunca apaga a que já foi medida aqui.
  // Correção da 1ª medição: vale a mais nova.
  function mesclarAmostra(local, vem) { return local && ((!pendente(local) && pendente(vem)) || (local.corrigidaEm && !(vem.corrigidaEm >= local.corrigidaEm))) ? local : CAMPO.mesclar(local, vem); }
  function mesclarParcela(local, vem) {
    if (!local) return vem;
    const med = new Map([...(local.medicoes || []), ...(vem.medicoes || [])].map(m => [m.n, m])), novo = ultimaMedicao(vem) > ultimaMedicao(local);
    return { ...vem, ini: vem.ini || local.ini, fim: vem.fim || local.fim, medicoes: [...med.values()].sort((a, b) => a.n - b.n), medicaoAtual: (novo ? vem : local).medicaoAtual || 1 };
  }

  return { numero, lerPlanilha, deTexto, graus, interpretar, especie, palpite, proximoNumero, fase, daMedicao, ultimaMedicao, saiu, pendente, idNaMedicao, anterior, copias, identidade, refletir, anosEntre, ordenar, proxima, conferir, resumo, mesclarAmostra, mesclarParcela };
})();

// ---------- ligação com o app ----------
const SAIDAS = { morta: 'morta', cortada: 'cortada', naoachada: 'não encontrada' };
const nomeAmostra = a => especie(a.codEsp)?.nome || a.nomeFicha || 'não identificada';
const amostrasPorId = () => Object.fromEntries(S.amostras.map(a => [a.id, a]));
const anteriorDe = a => REMED.anterior(amostrasPorId(), a);

// Grava nas medições seguintes o que mudou numa árvore da 1ª medição.
async function refletirArvore(p, antes, a) {
  const r = REMED.refletir(S.amostras, p, antes, a, new Date().toISOString());
  for (const c of r.salvar) { await DB.salvar('amostras', c); const i = S.amostras.findIndex(x => x.id === c.id); if (i >= 0) S.amostras[i] = c; else S.amostras.push(c); }
  for (const id of r.apagar) await DB.apagar('amostras', id);
  if (r.apagar.length) S.amostras = S.amostras.filter(x => !r.apagar.includes(x.id));
}
// Depois de importar um backup: as correções da 1ª medição valem também nas árvores que vieram do outro aparelho.
async function refletirPrimeira() {
  for (const a of S.amostras.filter(x => x.corrigidaEm)) { const p = S.parcelas.find(x => x.id === a.parcelaId); if (p) await refletirArvore(p, a.ficha || a, a); }
}

// Abre a medição n da parcela (ou completa a que já existe) com as árvores vivas da anterior.
async function abrirMedicao(p, n = REMED.ultimaMedicao(p) + 1) {
  if (!(p.medicoes || []).some(m => m.n === n)) p.medicoes = [...(p.medicoes || [{ n: 1, data: (p.criadoEm || '').slice(0, 10), fase: REMED.fase(1) }]), { n, data: new Date().toISOString().slice(0, 10), fase: REMED.fase(n) }];
  const novas = REMED.copias(S.amostras, p, n, new Date().toISOString());
  for (const c of novas) { await DB.salvar('amostras', c); S.amostras.push(c); }
  p.medicaoAtual = n; await DB.salvar('parcelas', p);
  return novas.length;
}

const FICHA = { lida: null, nome: '' };
const chaveNome = a => CAMPO.limpo(a.nome) || (a.cod ? 'codigo ' + a.cod : '');

async function abrirFicha(arquivo) {
  if (/\.xls$/i.test(arquivo.name)) throw new Error('Esta planilha é do Excel antigo (.xls). Abra no Excel, salve como .xlsx e carregue de novo.');
  const zip = new Uint8Array(await arquivo.slice(0, 2).arrayBuffer()), abas = zip[0] === 0x50 && zip[1] === 0x4B ? await REMED.lerPlanilha(arquivo) : REMED.deTexto(await textoDoArquivo(arquivo));
  const lida = REMED.interpretar(abas); lida.semEspecie = {};
  for (const a of lida.arvores) { a.esp = REMED.especie(S.projeto.listaCampo, TABELA_SEMA, a); const k = chaveNome(a); if (!a.esp && k) (lida.semEspecie[k] ||= { nome: a.nome || `código ${a.cod}`, n: 0, palpite: REMED.palpite(S.projeto.listaCampo, a) }).n++; }
  FICHA.lida = lida; FICHA.nome = arquivo.name;
}
// CSV salvo pelo Excel no Windows não vem em UTF-8
async function textoDoArquivo(arquivo) { const b = await arquivo.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); } }

function htmlFicha() {
  const f = FICHA.lida;
  if (!f) return `<h3>Remedição (2ª, 3ª medição...)</h3>
    <p class="dica">Carregue a ficha de campo da medição anterior. As parcelas e as árvores entram prontas, e a equipe lança só as medidas novas e as árvores que entraram. Serve a planilha do SIMLAM (abas COORDENADAS e AMOSTRAS) ou qualquer .xlsx ou .csv com parcela, placa, espécie, CAP e altura.</p>
    <label>Ficha da medição anterior<input type="file" id="fx-arq"></label>`;
  const comMed = f.arvores.some(a => a.medicao), semXY = f.arvores.filter(a => a.x == null || a.y == null).length, sem = Object.entries(f.semEspecie);
  return `<h3>Conferir a ficha</h3>
    <div class="aviso"><b>${esc(FICHA.nome)}</b><br>${f.parcelas.length} parcela(s): ${f.parcelas.map(p => `${p.numero} (${f.arvores.filter(a => a.parcela === p.numero).length})`).join(', ')}<br>${f.arvores.length} árvores</div>
    ${f.avisos.map(t => `<div class="alerta">${esc(t)}</div>`).join('')}
    ${f.semCoord.length ? `<div class="alerta">Sem coordenada de início e fim: parcela(s) ${f.semCoord.join(', ')}. Marque no GPS quando chegar nelas.</div>` : ''}
    ${semXY ? `<p class="dica">${semXY} árvore(s) sem X e Y na ficha. Elas entram assim mesmo, e o app grava a coordenada do GPS quando a equipe medir.</p>` : ''}
    ${sem.length ? `<div class="rotulo">Nomes que não estão iguais na lista da equipe. Confira os que já vieram preenchidos e escolha os outros, ou deixe em branco para decidir depois.</div>
      ${sem.map(([k, x]) => `<label>${esc(x.nome)} (${x.n} árv.)<input data-nomeficha="${esc(k)}" autocomplete="off" placeholder="código da equipe, nome ou código SEMA" value="${esc(x.palpite ? rotuloCampo(x.palpite) : '')}"></label>`).join('')}` : ''}
    <div class="linha2">${comMed ? '' : `<label>Esta ficha é da<select id="fx-med">${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}">${n}ª medição</option>`).join('')}</select></label>`}
    <label>Data dessa medição<input id="fx-data" type="date"></label></div>
    <p class="dica">Com a data, o app calcula o crescimento por ano e avisa quando a medida nova parece errada.</p>
    <label class="confirma"><input type="checkbox" id="fx-abrir" checked> Já abrir a medição seguinte para a equipe lançar</label>
    <button class="principal" id="fx-ok">Carregar ${f.arvores.length} árvores</button>
    <button class="link" id="fx-nao">cancelar</button>`;
}

function ligarFicha() {
  if ($('#fx-arq')) $('#fx-arq').onchange = async e => {
    const arq = e.target.files[0]; if (!arq) return;
    avisar('Lendo a ficha…');
    try { await abrirFicha(arq); telaParcelas(); $('#fx-ok')?.scrollIntoView({ block: 'end' }); } catch (err) { avisar(err.message, 'erro'); e.target.value = ''; }
  };
  document.querySelectorAll('[data-nomeficha]').forEach(i => ligarBuscaEspecie(i));
  if ($('#fx-nao')) $('#fx-nao').onclick = () => { FICHA.lida = null; telaParcelas(); };
  if ($('#fx-ok')) $('#fx-ok').onclick = async ev => {
    const escolha = {};
    for (const i of document.querySelectorAll('[data-nomeficha]')) if (i.value.trim()) {
      const esp = lerEspecie(i.value, {}); if (!esp.codEsp || !especie(esp.codEsp)) return avisar(`Espécie não encontrada: ${i.value}`, 'erro');
      escolha[i.dataset.nomeficha] = esp;
    }
    ev.target.disabled = true;
    const r = await carregarFicha(FICHA.lida, { medicao: +($('#fx-med')?.value || 1), data: $('#fx-data').value, abrir: $('#fx-abrir').checked, escolha });
    FICHA.lida = null; telaParcelas();
    avisar(`${r.novas} árvores carregadas em ${r.parcelas} parcela(s).${r.repetidas ? ` ${r.repetidas} já estavam no app e ficaram como estavam.` : ''}${r.abertas ? ` ${r.abertas} prontas para medir.` : ''}`);
  };
}

async function carregarFicha(f, { medicao, data, abrir, escolha }) {
  const P = S.projeto, agora = new Date().toISOString(), z = +P.zonaUtm, novasEsp = new Map(); let novas = 0, repetidas = 0, abertas = 0;
  const geo = q => { if (!q) return null; const g = Math.abs(q[0]) > 180 ? CALC.utmParaGeo(q[0], q[1], z, P.sul) : { lat: q[1], lon: q[0] }; return { lat: g.lat, lon: g.lon, prec: null, daFicha: true, data: agora }; };
  for (const q of f.parcelas) {
    const arv = f.arvores.filter(a => a.parcela === q.numero);
    let p = S.parcelas.find(x => x.numero === q.numero);
    if (!p) { p = { id: `ficha-p${q.numero}`, numero: q.numero, tipo: 'permanente', upa: q.upa ?? null, ut: q.ut ?? null, largura: +P.parcelaLarg || 10, comprimento: +P.parcelaComp || 250, ini: null, fim: null, medicaoAtual: 0, medicoes: [], coletor: S.usuario?.login, criadoEm: agora }; S.parcelas.push(p); }
    p.ini ||= geo(q.ini); p.fim ||= geo(q.fim);
    const nums = [...new Set(arv.map(a => a.medicao || medicao))].sort((a, b) => a - b);
    for (const n of nums) {
      const m = p.medicoes.find(x => x.n === n), dt = n === nums.at(-1) ? data : '';
      if (!m) p.medicoes = [...p.medicoes, { n, data: dt, fase: REMED.fase(n) }].sort((a, b) => a.n - b.n); else if (dt) m.data = dt;
      const ja = new Set(REMED.daMedicao(S.amostras, p, n).map(a => +a.plaqueta)), usados = new Set(), antes = Object.fromEntries(REMED.daMedicao(S.amostras, p, n - 1).map(a => [a.plaqueta, a]));
      for (const a of arv.filter(x => (x.medicao || medicao) === n)) {
        if (ja.has(a.plaqueta)) { repetidas++; continue; }
        const esp = a.esp || escolha[chaveNome(a)] || null; let id = `${p.id}-a${a.plaqueta}`; for (let k = 2; usados.has(id); k++) id = `${p.id}-a${a.plaqueta}x${k}`; usados.add(id);
        const reg = { id: REMED.idNaMedicao(id, n), parcelaId: p.id, medicao: n, plaqueta: a.plaqueta, codEsp: '', codCampo: null, especieFixa: false, ...esp, ...(esp ? {} : { nomeFicha: a.nome || (a.cod ? `código ${a.cod}` : '') }),
          x: a.x, y: a.y, gpsLat: a.gpsLat, gpsLon: a.gpsLat == null ? null : a.gpsLon, gpsPrec: a.gpsPrec, cap: a.cap, altura: a.altura, sf: a.sf, ...(a.saida ? { saida: a.saida } : {}), obs: a.obs, plaquetaIf: null, sub: null, daFicha: true,
          ...(antes[a.plaqueta] ? { origem: antes[a.plaqueta].id } : {}), coletor: S.usuario?.login, criadoEm: agora };
        CAMPO.aplicar(P.listaCampo, reg);
        if (reg.codEsp && !CAMPO.numero(reg.codEsp) && !P.especies.some(e => String(e.cod) === reg.codEsp)) novasEsp.set(reg.codEsp, especie(reg.codEsp));
        await DB.salvar('amostras', reg); S.amostras.push(reg); novas++;
      }
    }
    if (REMED.ultimaMedicao(p) === nums.at(-1)) p.medicaoAtual = nums.at(-1);
    await DB.salvar('parcelas', p);
    if (abrir) abertas += await abrirMedicao(p, nums.at(-1) + 1);
  }
  if (novasEsp.size) { P.especies.push(...novasEsp.values()); await salvarProjeto(); }
  return { novas, repetidas, abertas, parcelas: f.parcelas.length };
}

// ---------- planilha comparando as medições ----------
function linhasRemedicao() {
  const P = S.projeto, porId = amostrasPorId(), c = (v, k) => v == null || !isFinite(v) ? '' : +v.toFixed(k);
  const arv = [['PARCELA', 'ARVORE', 'COD_CAMPO', 'COD_SEMA', 'NOME_POPULAR', 'NOME_CIENTIFICO', 'X', 'Y', 'MEDICAO_ANTERIOR', 'MEDICAO_ATUAL', 'ANOS', 'CAP_ANTERIOR', 'CAP_ATUAL', 'DAP_ANTERIOR', 'DAP_ATUAL', 'ALTURA_ANTERIOR', 'ALTURA_ATUAL', 'CRESCIMENTO_DAP_CM', 'CRESCIMENTO_DAP_CM_ANO', 'VCC_ANTERIOR', 'VCC_ATUAL', 'SITUACAO', 'OBS']];
  const res = [['PARCELA', 'MEDICAO', 'DATA', 'FASE', 'ARVORES_ANTERIORES', 'REMEDIDAS', 'INGRESSOS', 'MORTAS', 'CORTADAS', 'NAO_ENCONTRADAS', 'FALTA_MEDIR', 'MORTALIDADE_%', 'INGRESSO_%', 'AREA_BASAL_ANTERIOR_M2', 'AREA_BASAL_ATUAL_M2', 'VCC_ANTERIOR_M3', 'VCC_ATUAL_M3', 'CRESCIMENTO_DAP_MEDIO_CM_ANO']];
  for (const p of [...S.parcelas].sort((a, b) => a.numero - b.numero)) for (const m of p.medicoes || []) {
    const l = REMED.daMedicao(S.amostras, p, m.n).filter(a => a.origem || a.ingresso); if (!l.length) continue;
    const r = REMED.resumo(S.amostras, p, m.n), t = { ab0: 0, ab1: 0, v0: 0, v1: 0, inc: [] };
    for (const a of l.sort((x, y) => x.plaqueta - y.plaqueta)) {
      const ant = REMED.anterior(porId, a), v0 = ant && volumeAmostra(ant, P), v1 = a.cap != null && !REMED.saiu(a) ? volumeAmostra(a, P) : null, e = especie(a.codEsp), anos = ant && REMED.anosEntre(p, ant.medicao || 1, m.n), inc = v0 && v1 ? v1.dap - v0.dap : null;
      if (v0) { t.ab0 += v0.ab; t.v0 += v0.vcc; } if (v1) { t.ab1 += v1.ab; t.v1 += v1.vcc; } if (inc != null && anos) t.inc.push(inc / anos);
      arv.push([p.numero, a.plaqueta, a.codCampo ?? '', e?.codSema ? +e.codSema || e.codSema : '', nomeAmostra(a), e?.cientifico || '', a.x ?? '', a.y ?? '', ant ? ant.medicao || 1 : '', m.n, c(anos, 2), ant?.cap ?? '', a.cap ?? '', c(v0?.dap, 2), c(v1?.dap, 2), ant?.altura ?? '', a.altura ?? '', c(inc, 2), c(inc != null && anos ? inc / anos : null, 3), c(v0?.vcc, 4), c(v1?.vcc, 4),
        a.ingresso ? 'ingresso' : a.sf === 9 ? 'morta' : SAIDAS[a.saida] || (REMED.pendente(a) ? 'falta medir' : 'remedida'), a.obs || '']);
    }
    res.push([p.numero, m.n, m.data || '', m.fase, r.anteriores, r.medidas, r.ingressos, r.mortas, r.cortadas, r.naoAchadas, r.faltam, r.anteriores ? c(r.mortas / r.anteriores * 100, 1) : '', r.anteriores ? c(r.ingressos / r.anteriores * 100, 1) : '', c(t.ab0, 4), c(t.ab1, 4), c(t.v0, 4), c(t.v1, 4), t.inc.length ? c(t.inc.reduce((s, x) => s + x, 0) / t.inc.length, 3) : '']);
  }
  return { arv, res };
}
function exportarRemedicao() {
  const { arv, res } = linhasRemedicao();
  if (arv.length < 2) return avisar('Nenhuma parcela com 2ª medição ou mais.', 'erro');
  baixar(nomeArq('Remedicao_Parcelas') + '.xlsx', xlsx([{ nome: 'RESUMO', linhas: res }, { nome: 'ARVORES', linhas: arv }]));
}

if (typeof module !== 'undefined') module.exports = { REMED };
