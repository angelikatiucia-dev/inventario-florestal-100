// Cálculos da fase de Exploração e Monitoramento (sem tela). Funciona no navegador e no Node (testes).
// Abate → arraste → repique (toras A, B, C… com etiqueta QR) → baldeio para a esplanada central → romaneio de carga.
// O app gera o romaneio e as planilhas; o lançamento no SISFLORA 2.0 e a emissão da GF e da NF são feitos pelo operador
// com o certificado digital dele (Decreto 937/2024). Nenhum limite aqui substitui a AUTEX: são alertas para a RT conferir.

const EXP = (() => {
  const PARAMETROS = () => ({
    patios: [],                       // {id, nome, tipo: 'central' | 'secundaria'}
    // período em que só sai para a serraria a tora que estiver na esplanada central (informado pela RT: 01/02 a 01/04).
    // VALIDAR na Resolução CTF 10/2017 e na AUTEX do projeto.
    restritivoIni: '02-01', restritivoFim: '04-01',
    // 'mt' (informada pela administradora): volume florestal = (média D1..D4)² × C florestal × π × fator de forma / 40000;
    //   volume comercial = (média D3, D4 na ponta)² × C comercial × 0,7854 / 10000. Diâmetros em cm, comprimentos em m.
    // 'smalian' ((AB base + AB ponta)/2 × L) e 'media4' (π/4 × Dmédio² × L) ficam como alternativa.
    formulaVolume: 'mt',
    fatorForma: 0.7,
    volumeRomaneio: 'comercial',      // volume que vale no romaneio, SISFLORA, NF e comissão: 'comercial' ou 'florestal'
    comprimentoVolume: 'comercial',   // só para 'smalian' e 'media4': comprimento usado no volume
    gpsTolAbate: 50,                  // m entre o GPS de quem marcou o abate e a posição da árvore no inventário
    velMaxKmh: 6,                     // deslocamento entre dois abates do mesmo operador acima disso = registro suspeito
    volTolArvorePct: 30,              // alerta quando o volume das toras passa do VCC inventariado em mais de X%
    volMaxArvore: 40,                 // m³ por árvore (critério do Ibama em auditorias)
    baseAutorizado: 'vcc',            // volume autorizado por espécie quando a AUTEX não foi digitada: 'vcc' ou 'vsc' do inventário
    autex: {},                        // {codEsp: m³ autorizado na AUTEX}
    autexNumero: '', autexValidade: '',
    etiquetas: [],                    // faixas de etiquetas geradas no escritório {de, ate, data, por}
    codigoSisflora: '',               // informado pela RT junto com a AUTEX
    detentorNome: '', detentorDoc: '', inscricaoEstadual: '', ccsemaDetentor: '',
    patiosPadrao: true,               // prefixo do código das árvores no SISFLORA (ex.: 51.4014.2024): código = prefixo.plaqueta + letra da tora
    motivosNaoAbate: ['Oca', 'Morta', 'Danificada', 'Rachada', 'Inacessível', 'Outro'],
  });

  const FUNCOES = [
    ['motosserra', 'Motosserrista (abate)'],
    ['arraste', 'Operador de arraste (trator)'],
    ['repique', 'Equipe do repique (esplanada)'],
    ['baldeio', 'Baldeio para a esplanada central'],
    ['romaneio', 'Operacional (romaneio, NF e GF, comissão)'],
    ['encarregado', 'Encarregado de exploração (tudo)'],
  ];

  const AB = d => Math.PI * d * d / 40000;   // d em cm → m²
  const media = (...v) => { const x = v.map(Number).filter(n => n > 0); return x.length ? x.reduce((s, n) => s + n, 0) / x.length : 0; };

  // volume geométrico da tora (m³). d1 e d2: diâmetros cruzados no pé (base); d3 e d4: na ponta (cm). Comprimento em m.
  // volumes da tora pela fórmula 'mt': { florestal, comercial } em m³
  function volumesTora(t, p = PARAMETROS()) {
    const ff = +p.fatorForma || 0.7, dm = media(t.d1, t.d2, t.d3, t.d4), dp = media(t.d3, t.d4);
    const florestal = dm > 0 && +t.compFlorestal > 0 ? dm * dm * +t.compFlorestal * Math.PI * ff / 40000 : 0;
    const comercial = dp > 0 && +t.compComercial > 0 ? dp * dp * +t.compComercial * 0.7854 / 10000 : 0;
    return { florestal, comercial };
  }
  function volumeTora(t, p = PARAMETROS()) {
    if (!p.formulaVolume || p.formulaVolume === 'mt') { const v = volumesTora(t, p); return p.volumeRomaneio === 'florestal' ? v.florestal : v.comercial; }
    const L = +(p.comprimentoVolume === 'florestal' ? t.compFlorestal : (t.compComercial || t.compFlorestal)) || 0;
    const db = media(t.d1, t.d2), dp = media(t.d3, t.d4);
    if (!L || !db) return 0;
    if (p.formulaVolume === 'media4') { const dm = media(t.d1, t.d2, t.d3, t.d4); return AB(dm) * L; }
    return (AB(db) + AB(dp || db)) / 2 * L;
  }

  const letra = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const codigoTora = (plaqueta, i) => `${plaqueta}${letra(i)}`;

  // situação de cada árvore a partir do registro de eventos (o último vale; o histórico fica guardado)
  function situacoes(eventos, toras) {
    const por = {};
    for (const e of [...eventos].filter(e => e.arvoreId && !e.anulado).sort((a, b) => String(a.data).localeCompare(String(b.data)))) {
      const s = por[e.arvoreId] = por[e.arvoreId] || { abate: null, naoAbate: null, arraste: null, eventos: [] };
      s.eventos.push(e);
      if (e.tipo === 'abate') { s.abate = e; s.naoAbate = null; }
      if (e.tipo === 'nao_abate') { s.naoAbate = e; s.abate = null; }
      if (e.tipo === 'arraste') s.arraste = e;
    }
    for (const t of toras) { if (t.anulado) continue; const s = por[t.arvoreId] = por[t.arvoreId] || { abate: null, naoAbate: null, arraste: null, eventos: [] }; (s.toras = s.toras || []).push(t); }
    for (const s of Object.values(por)) s.etapa = s.toras?.length ? 'repicada' : s.arraste ? 'arrastada' : s.abate ? 'abatida' : s.naoAbate ? 'nao_abatida' : 'inventariada';
    return por;
  }
  const ETAPAS = { inventariada: 'Para cortar', abatida: 'Cortada (para arrastar)', nao_abatida: 'Não cortada', arrastada: 'Na esplanada (para repicar)', repicada: 'Repicada' };

  // "MM-DD" dentro do período restritivo (o período pode virar o ano)
  function noRestritivo(data, p = PARAMETROS()) {
    const d = new Date(data); if (isNaN(d)) return false;
    const md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const a = p.restritivoIni, b = p.restritivoFim; if (!a || !b) return false;
    return a <= b ? md >= a && md <= b : md >= a || md <= b;
  }

  const patio = (p, id) => (p.patios || []).find(x => x.id === id);
  const ehCentral = (p, id) => patio(p, id)?.tipo === 'central';

  // etiqueta lida do QR: "FLOREST-TORA:000123" ou só o número
  function lerEtiqueta(txt) {
    const m = /(\d{1,9})\s*$/.exec(String(txt || '').trim()); return m ? +m[1] : null;
  }
  const textoQr = n => 'FLOREST-TORA:' + String(n).padStart(6, '0');
  const etiquetaGerada = (p, n) => (p.etiquetas || []).some(f => n >= f.de && n <= f.ate);

  function proximaEtiqueta(toras, p = PARAMETROS()) {
    const usadas = new Set(toras.filter(t => !t.anulado).map(t => +t.etiqueta));
    const maior = Math.max(0, ...usadas);
    // continua a sequência da última usada; se as faixas geradas não cobrem, começa na primeira faixa livre
    let n = maior + 1;
    if ((p.etiquetas || []).length && !etiquetaGerada(p, n)) {
      const f = [...p.etiquetas].sort((a, b) => a.de - b.de).find(f => f.ate > maior); if (f) n = Math.max(f.de, maior + 1);
    }
    while (usadas.has(n)) n++;
    return n;
  }

  // volume autorizado por espécie: AUTEX digitada ou, sem ela, o volume de corte do inventário
  function autorizadoPorEspecie(arvores, p = PARAMETROS()) {
    const r = {};
    for (const a of arvores) if (a.categoria === 'Corte') r[a.codEsp] = (r[a.codEsp] || 0) + ((p.baseAutorizado === 'vsc' ? a.vsc : a.vcc) || 0);
    for (const [cod, v] of Object.entries(p.autex || {})) if (+v > 0) r[cod] = +v;
    return r;
  }

  // balanço por espécie: inventariado (corte), autorizado, abatido (VCC das abatidas), romaneado no repique, carregado
  function balanco(arvores, sit, toras, romaneios, p = PARAMETROS()) {
    const aut = autorizadoPorEspecie(arvores, p), porId = Object.fromEntries(arvores.map(a => [a.id, a])), r = {};
    const linha = cod => r[cod] = r[cod] || { codEsp: cod, nCorte: 0, volCorte: 0, autorizado: aut[cod] || 0, nAbatidas: 0, volAbatido: 0, nToras: 0, volToras: 0, volCarregado: 0 };
    for (const a of arvores) if (a.categoria === 'Corte') { const l = linha(a.codEsp); l.nCorte++; l.volCorte += a.vcc || 0; }
    for (const [id, s] of Object.entries(sit)) { const a = porId[id]; if (a && (s.abate || s.toras?.length)) { const l = linha(a.codEsp); l.nAbatidas++; l.volAbatido += a.vcc || 0; } }
    const carregadas = new Set(romaneios.filter(x => !x.anulado).flatMap(x => x.toras));
    for (const t of toras) { if (t.anulado) continue; const l = linha(t.codEsp); l.nToras++; l.volToras += t.volume || 0; if (carregadas.has(t.id)) l.volCarregado += t.volume || 0; }
    for (const l of Object.values(r)) { l.saldo = l.autorizado - l.volToras; l.passou = l.autorizado > 0 && l.volToras > l.autorizado; l.semAutorizacao = !l.autorizado && l.volToras > 0; }
    return Object.values(r).sort((a, b) => b.volToras - a.volToras || b.volCorte - a.volCorte);
  }

  // produção de cada pessoa (base do pagamento por produção). de/ate: 'AAAA-MM-DD' (inclusive)
  function producao(arvores, eventos, toras, romaneios, de, ate) {
    const porId = Object.fromEntries(arvores.map(a => [a.id, a])), dentro = d => { const x = String(d || '').slice(0, 10); return (!de || x >= de) && (!ate || x <= ate); };
    const r = {}, pessoa = (login, nome) => r[login] = r[login] || { login, nome: nome || login, abates: 0, volAbate: 0, naoAbates: 0, arrastes: 0, volArraste: 0, baldeios: 0, volBaldeio: 0, toras: 0, volRepique: 0, arvRepique: 0, romaneios: 0, torasCarga: 0, volCarga: 0, dias: new Set() };
    const sit = situacoes(eventos, toras);
    for (const e of eventos) {
      if (e.anulado || !dentro(e.data)) continue;
      const p = pessoa(e.login, e.nome), a = porId[e.arvoreId]; p.dias.add(String(e.data).slice(0, 10));
      // conta só o evento que vale (um abate desfeito por correção não paga)
      if (e.tipo === 'abate' && sit[e.arvoreId]?.abate?.id === e.id) { p.abates++; p.volAbate += a?.vcc || 0; }
      if (e.tipo === 'nao_abate' && sit[e.arvoreId]?.naoAbate?.id === e.id) p.naoAbates++;
      if (e.tipo === 'arraste' && sit[e.arvoreId]?.arraste?.id === e.id) { p.arrastes++; p.volArraste += a?.vcc || 0; }
      if (e.tipo === 'baldeio') { const t = toras.find(x => x.id === e.toraId); p.baldeios++; p.volBaldeio += t?.volume || 0; }
    }
    const arvPorPessoa = {};
    for (const t of toras) {
      if (t.anulado || !dentro(t.data)) continue;
      const p = pessoa(t.login, t.nome); p.toras++; p.volRepique += t.volume || 0; p.dias.add(String(t.data).slice(0, 10));
      (arvPorPessoa[t.login] = arvPorPessoa[t.login] || new Set()).add(t.arvoreId);
    }
    for (const [l, s] of Object.entries(arvPorPessoa)) r[l].arvRepique = s.size;
    const vol = Object.fromEntries(toras.map(t => [t.id, t.volume || 0]));
    for (const m of romaneios) {
      if (m.anulado || !dentro(m.data)) continue;
      const p = pessoa(m.login, m.nome); p.romaneios++; p.torasCarga += m.toras.length; p.volCarga += m.toras.reduce((s, id) => s + (vol[id] || 0), 0); p.dias.add(String(m.data).slice(0, 10));
    }
    return Object.values(r).map(p => ({ ...p, dias: p.dias.size })).sort((a, b) => a.nome.localeCompare(b.nome));
  }


  // Comissão por m³ explorado. colaboradores: [{ id, nome, login?, valores: { motosserra, arraste, repique } (R$/m³), ativo }]
  // Abate e arraste pagam pelo volume medido nas toras da árvore; enquanto a árvore não foi repicada, usa o VCC do inventário
  // e marca como provisório. Repique paga pelo volume das toras que o operador mediu. Registros anulados não pagam.
  const ATIV_COMISSAO = [['motosserra', 'Motosserra (abate)'], ['arraste', 'Arraste'], ['repique', 'Repique']];
  function comissao(arvores, eventos, toras, colaboradores, de, ate) {
    const porId = Object.fromEntries(arvores.map(a => [a.id, a])), dentro = d => { const x = String(d || '').slice(0, 10); return (!de || x >= de) && (!ate || x <= ate); };
    const sit = situacoes(eventos, toras), cols = Object.fromEntries((colaboradores || []).map(c => [c.id, c]));
    const porLogin = {}; for (const c of colaboradores || []) if (c.login) porLogin[c.login] = c;
    const volToras = {}; for (const t of toras) if (!t.anulado) volToras[t.arvoreId] = (volToras[t.arvoreId] || 0) + (t.volume || 0);
    const r = {}, det = [];
    const quem = x => (x.operador && cols[x.operador]) || porLogin[x.login] || null;
    const somar = (c, ativ, nome, m3, prov, item) => {
      const id = c ? c.id : 'sem:' + nome, p = r[id] = r[id] || { id, nome: c ? c.nome : nome, semCadastro: !c, ativ: {} };
      const l = p.ativ[ativ] = p.ativ[ativ] || { qtd: 0, m3: 0, m3Prov: 0, valorM3: c ? +(c.valores?.[ativ]) || 0 : 0 };
      l.qtd++; l.m3 += m3; if (prov) l.m3Prov += m3;
      det.push({ ...item, colaborador: p.nome, atividade: ativ, m3, provisorio: prov, valorM3: l.valorM3, valor: m3 * l.valorM3 });
    };
    for (const e of eventos) {
      if (e.anulado || !dentro(e.data) || (e.tipo !== 'abate' && e.tipo !== 'arraste')) continue;
      const st = sit[e.arvoreId]; if (e.tipo === 'abate' ? st?.abate?.id !== e.id : st?.arraste?.id !== e.id) continue;
      if (e.automatico) continue;   // abate ou arraste lançado junto com as toras (escritório/repique), sem operador
      const a = porId[e.arvoreId], medido = volToras[e.arvoreId], prov = !(medido > 0), m3 = prov ? (a?.vcc || 0) : medido;
      somar(quem(e), e.tipo === 'abate' ? 'motosserra' : 'arraste', e.operadorNome || e.nome || e.login, m3, prov, { data: e.data, plaqueta: e.plaqueta, codEsp: a?.codEsp, tora: '' });
    }
    for (const t of toras) {
      if (t.anulado || !dentro(t.data)) continue;
      somar(quem(t), 'repique', t.operadorNome || t.nome || t.login, t.volume || 0, false, { data: t.data, plaqueta: t.plaqueta, codEsp: t.codEsp, tora: t.codigo });
    }
    const lista = Object.values(r).map(p => {
      let total = 0; for (const l of Object.values(p.ativ)) { l.valor = l.m3 * l.valorM3; total += l.valor; }
      return { ...p, total };
    }).sort((a, b) => a.nome.localeCompare(b.nome));
    return { lista, detalhe: det.sort((a, b) => String(a.data).localeCompare(String(b.data))) };
  }

  function dentroAnel(p, anel) {
    let c = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const [xi, yi] = anel[i], [xj, yj] = anel[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // polígonos com furos: dentro de um número ímpar de anéis
  const dentroPoligonos = (pt, aneis) => aneis.filter(a => dentroAnel(pt, a)).length % 2 === 1;

  // Auditoria contínua. ctx = { arvores: [{id, plaqueta, codEsp, categoria, vcc, altura, E, N}], eventos, toras, romaneios, p,
  //   upaAneis: [[ [E,N], ... ]], utm: (lat, lon) => [E, N] }
  // Critérios de inconsistência: Ibama (auditorias de cadeia de custódia) e IN SEMA 06/2023. Não são limites legais de tolerância.
  function auditar(ctx) {
    const { arvores, eventos, toras, romaneios, p, upaAneis, utm } = ctx, R = [];
    const add = (nivel, regra, texto, ref = {}) => R.push({ nivel, regra, texto, ...ref });
    const porId = Object.fromEntries(arvores.map(a => [a.id, a])), sit = situacoes(eventos, toras);
    const temUpa = upaAneis && upaAneis.length;
    const ativos = eventos.filter(e => !e.anulado);

    // 1) árvore que não é de corte e foi abatida, arrastada ou repicada
    for (const [id, s] of Object.entries(sit)) {
      const a = porId[id];
      if (!a) { if (s.abate || s.toras?.length) add('grave', 'Árvore fora do inventário', `Registro de exploração para uma árvore que não está no inventário (plaqueta ${s.abate?.plaqueta || s.toras?.[0]?.plaqueta || '?'}).`); continue; }
      if ((s.abate || s.arraste || s.toras?.length) && a.categoria !== 'Corte')
        add('grave', 'Abate de árvore que não é de corte', `Plaqueta ${a.plaqueta} é ${a.categoria} e tem registro de exploração.`, { plaqueta: a.plaqueta, arvoreId: id });
      // 2) sequência quebrada
      if (s.arraste && !s.abate) add('grave', 'Arraste sem abate', `Plaqueta ${a.plaqueta} foi marcada como arrastada sem ter sido marcada como abatida.`, { plaqueta: a.plaqueta, arvoreId: id });
      if (s.toras?.length && !s.abate) add('grave', 'Repique sem abate', `Plaqueta ${a.plaqueta} tem toras no repique sem ter sido marcada como abatida.`, { plaqueta: a.plaqueta, arvoreId: id });
      else if (s.toras?.length && !s.arraste) add('alerta', 'Repique sem arraste', `Plaqueta ${a.plaqueta} tem toras no repique sem ter sido marcada como arrastada.`, { plaqueta: a.plaqueta, arvoreId: id });
      if (s.naoAbate && s.toras?.length) add('grave', 'Toras de árvore não abatida', `Plaqueta ${a.plaqueta} foi marcada como não abatida (${s.naoAbate.motivo}) e tem toras.`, { plaqueta: a.plaqueta, arvoreId: id });
      // 3) volume das toras × inventário
      if (s.toras?.length) {
        const v = s.toras.reduce((x, t) => x + (t.volume || 0), 0), comp = s.toras.reduce((x, t) => x + (+t.compFlorestal || +t.compComercial || 0), 0);
        if (a.vcc > 0 && v > a.vcc * (1 + p.volTolArvorePct / 100))
          add('alerta', 'Volume das toras acima do inventariado', `Plaqueta ${a.plaqueta}: ${v.toFixed(3)} m³ nas toras contra ${a.vcc.toFixed(3)} m³ no inventário (+${((v / a.vcc - 1) * 100).toFixed(0)}%).`, { plaqueta: a.plaqueta, arvoreId: id });
        if (v > p.volMaxArvore) add('alerta', 'Árvore acima do volume máximo', `Plaqueta ${a.plaqueta}: ${v.toFixed(2)} m³ (limite de alerta ${p.volMaxArvore} m³).`, { plaqueta: a.plaqueta, arvoreId: id });
        if (a.altura > 0 && comp > 2 * a.altura) add('alerta', 'Toras mais compridas que a árvore', `Plaqueta ${a.plaqueta}: ${comp.toFixed(1)} m de toras para ${a.altura} m de altura comercial no inventário.`, { plaqueta: a.plaqueta, arvoreId: id });
        if (new Set(s.toras.map(t => t.codEsp)).size > 1 || s.toras.some(t => String(t.codEsp) !== String(a.codEsp)))
          add('grave', 'Espécie da tora diferente da árvore', `Plaqueta ${a.plaqueta}: as toras não estão com a espécie do inventário.`, { plaqueta: a.plaqueta, arvoreId: id });
      }
    }
    // 4) romaneado quase igual ao inventário em muitas árvores (indício de volume copiado, critério do Ibama)
    const comparadas = Object.entries(sit).filter(([id, s]) => s.toras?.length && porId[id]?.vcc > 0);
    const iguais = comparadas.filter(([id, s]) => Math.abs(s.toras.reduce((x, t) => x + (t.volume || 0), 0) / porId[id].vcc - 1) < 0.01);
    if (comparadas.length >= 20 && iguais.length / comparadas.length > 0.3)
      add('alerta', 'Volume das toras igual ao inventário', `${iguais.length} de ${comparadas.length} árvores repicadas têm volume a menos de 1% do inventário. Confira se as toras foram medidas de fato.`);

    // 5) GPS do registro longe da árvore (registro sem a equipe ter ido ao local) e fora da UPA
    for (const e of ativos) {
      if (!e.gps || !utm) continue;
      const [E, N] = utm(e.gps.lat, e.gps.lon), a = porId[e.arvoreId];
      if (e.tipo === 'abate' || e.tipo === 'nao_abate') {
        if (a?.E != null) { const d = Math.hypot(E - a.E, N - a.N); if (d > p.gpsTolAbate + (e.gps.prec || 0)) add('grave', 'Abate registrado longe da árvore', `Plaqueta ${a.plaqueta}: quem marcou estava a ${d.toFixed(0)} m da árvore (GPS ±${e.gps.prec || '?'} m; tolerância ${p.gpsTolAbate} m). Pode ser árvore marcada sem a equipe ter chegado ao local.`, { plaqueta: a.plaqueta, arvoreId: a.id, login: e.login }); }
      }
      if (temUpa && (e.tipo === 'abate' || e.tipo === 'arraste') && !dentroPoligonos([E, N], upaAneis) && (e.gps.prec || 0) < 30)
        add('grave', 'Exploração fora da UPA', `${e.tipo === 'abate' ? 'Abate' : 'Arraste'} da plaqueta ${a?.plaqueta ?? e.plaqueta} registrado fora do limite da UPA.`, { plaqueta: a?.plaqueta ?? e.plaqueta, arvoreId: e.arvoreId, login: e.login });
    }
    if (temUpa) for (const a of arvores) if (a.E != null && sit[a.id]?.abate && !dentroPoligonos([a.E, a.N], upaAneis))
      add('grave', 'Árvore abatida fora da UPA', `Plaqueta ${a.plaqueta} está fora do limite da UPA no inventário e foi abatida.`, { plaqueta: a.plaqueta, arvoreId: a.id });

    // 6) deslocamento impossível entre dois abates do mesmo operador
    const porOp = {};
    for (const e of ativos) if ((e.tipo === 'abate' || e.tipo === 'nao_abate') && e.gps && utm) (porOp[e.login] = porOp[e.login] || []).push(e);
    for (const lista of Object.values(porOp)) {
      lista.sort((a, b) => String(a.data).localeCompare(String(b.data)));
      for (let i = 1; i < lista.length; i++) {
        const a = lista[i - 1], b = lista[i], h = (new Date(b.data) - new Date(a.data)) / 3600000; if (h <= 0) continue;
        const [E1, N1] = utm(a.gps.lat, a.gps.lon), [E2, N2] = utm(b.gps.lat, b.gps.lon), km = Math.hypot(E2 - E1, N2 - N1) / 1000;
        if (km > 0.2 && km / h > p.velMaxKmh) add('alerta', 'Deslocamento impossível entre abates', `${b.nome || b.login}: plaquetas ${a.plaqueta} e ${b.plaqueta} marcadas com ${(h * 60).toFixed(0)} min de diferença a ${km.toFixed(2)} km (${(km / h).toFixed(1)} km/h).`, { plaqueta: b.plaqueta, arvoreId: b.arvoreId, login: b.login });
      }
    }

    // 7) etiquetas: repetida, fora das faixas geradas, fora de sequência na mesma árvore
    const porEtiq = {};
    for (const t of toras) if (!t.anulado) (porEtiq[t.etiqueta] = porEtiq[t.etiqueta] || []).push(t);
    for (const [n, l] of Object.entries(porEtiq)) if (l.length > 1) add('grave', 'Etiqueta repetida', `Etiqueta ${n} usada em ${l.length} toras (${l.map(t => t.codigo).join(', ')}).`);
    if ((p.etiquetas || []).length) for (const t of toras) if (!t.anulado && !etiquetaGerada(p, +t.etiqueta)) add('grave', 'Etiqueta não gerada no escritório', `Tora ${t.codigo} com a etiqueta ${t.etiqueta}, que não está em nenhuma faixa gerada.`, { plaqueta: t.plaqueta });
    for (const [id, s] of Object.entries(sit)) if (s.toras?.length > 1) {
      const e = s.toras.map(t => +t.etiqueta).sort((a, b) => a - b);
      if (e[e.length - 1] - e[0] !== e.length - 1) add('alerta', 'Etiquetas fora de sequência', `Plaqueta ${porId[id]?.plaqueta ?? s.toras[0].plaqueta}: etiquetas ${e.join(', ')}. As toras de uma árvore devem ser lançadas de uma vez, na sequência.`, { plaqueta: porId[id]?.plaqueta, arvoreId: id });
    }

    // 8) carga: tora fora da esplanada central no período restritivo, tora carregada duas vezes, volume por espécie acima do autorizado
    const carga = {};
    for (const m of romaneios) if (!m.anulado) for (const id of m.toras) (carga[id] = carga[id] || []).push(m);
    for (const [id, ms] of Object.entries(carga)) {
      const t = toras.find(x => x.id === id); if (!t) continue;
      if (ms.length > 1) add('grave', 'Tora em dois romaneios', `Tora ${t.codigo} (etiqueta ${t.etiqueta}) está nos romaneios ${ms.map(m => m.numero).join(' e ')}.`, { plaqueta: t.plaqueta });
      for (const m of ms) if (noRestritivo(m.data, p) && !ehCentral(p, m.patioOrigem?.[id] ?? t.patio))
        add('grave', 'Carga fora da esplanada central no período restritivo', `Tora ${t.codigo} saiu no romaneio ${m.numero} sem estar na esplanada central.`, { plaqueta: t.plaqueta });
    }
    for (const l of balanco(arvores, sit, toras, romaneios, p)) {
      if (l.passou) add('alerta', 'Volume acima do autorizado', `Espécie ${l.codEsp}: ${l.volToras.toFixed(2)} m³ nas toras para ${l.autorizado.toFixed(2)} m³ autorizados (${(l.volToras - l.autorizado).toFixed(2)} m³ acima).`, { codEsp: l.codEsp });
      if (l.semAutorizacao) add('grave', 'Espécie sem volume autorizado', `Espécie ${l.codEsp}: ${l.volToras.toFixed(2)} m³ nas toras e nenhum volume autorizado para ela.`, { codEsp: l.codEsp });
    }
    // 9) abate e arraste no período restritivo
    for (const e of ativos) if ((e.tipo === 'abate' || e.tipo === 'arraste') && noRestritivo(e.data, p))
      add('alerta', 'Exploração no período restritivo', `${e.tipo === 'abate' ? 'Abate' : 'Arraste'} da plaqueta ${e.plaqueta} em ${new Date(e.data).toLocaleDateString('pt-BR')}, dentro do período restritivo.`, { plaqueta: e.plaqueta, arvoreId: e.arvoreId });

    const ordem = { grave: 0, alerta: 1 };
    return R.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || a.regra.localeCompare(b.regra));
  }

  // Planilha de toras para lançar no SISFLORA 2.0 (um registro por tora). O layout oficial de importação não foi publicado:
  // as colunas seguem o romaneio usado em campo e devem ser conferidas com o modelo do SISFLORA antes do primeiro lançamento.
  const CAB_TORAS = ['ETIQUETA', 'NUM_TORA', 'NUM_ARVORE', 'SECAO', 'UPA', 'UT', 'COD_ESP_SEMA', 'NOME_CIENTIFICO', 'NOME_POPULAR',
    'D1_BASE_CM', 'D2_BASE_CM', 'D3_PONTA_CM', 'D4_PONTA_CM', 'COMP_FLORESTAL_M', 'COMP_COMERCIAL_M', 'VOL_FLORESTAL_M3', 'VOL_COMERCIAL_M3', 'VOLUME_M3', 'ESPLANADA', 'DATA_REPIQUE', 'RESPONSAVEL'];
  function linhasToras(toras, arvoresPorId, especieDe, p) {
    return toras.map(t => {
      const a = arvoresPorId[t.arvoreId] || {}, e = especieDe(t.codEsp) || {};
      return [+t.etiqueta, t.codigo, +t.plaqueta, t.secao, a.upa ?? '', a.ut ?? '', e.codSema || e.cod || t.codEsp, e.cientifico || '', e.nome || '',
        +t.d1 || '', +t.d2 || '', +t.d3 || '', +t.d4 || '', +t.compFlorestal || '', +t.compComercial || '', t.volFlorestal != null ? +(+t.volFlorestal).toFixed(4) : '', t.volComercial != null ? +(+t.volComercial).toFixed(4) : '', +(+t.volume).toFixed(4), patio(p, t.patio)?.nome || '', String(t.data).slice(0, 10), t.nome || t.login];
    });
  }

  // ---------- modelo do SISFLORA 2.0: "Acompanhamento de Árvores" (ExportArvores.xlsx) ----------
  // Uma linha por árvore ainda em pé ("Para Corte", sem letra) e uma por tora depois do repique (A, B, C…), com a situação
  // (árvore que deu uma tora só fica sem letra, como no SISFLORA)
  // "Em Esplanada" ou "Vendida". Código = prefixo do projeto no SISFLORA + "." + plaqueta + letra.
  const SIS_ABA = 'Acompanhamento de Árvores';
  const SIS_CAB = ['Código', 'Essência', 'UT', 'Faixa', 'Longitude', 'Latitude', 'Esplanada', 'Volume (M3)', 'Situação'];
  const volBr = v => (+v || 0).toFixed(4).replace('.', ',');
  const codSis = (p, plaq, letra = '') => `${p.codigoSisflora ? p.codigoSisflora + '.' : ''}${plaq}${letra}`;
  // código da tora no SISFLORA; torasAtivas = toras não anuladas (árvore que deu uma tora só fica sem letra)
  const codToraSis = (p, t, torasAtivas) => codSis(p, t.plaqueta, torasAtivas.filter(x => x.arvoreId === t.arvoreId).length > 1 ? t.secao : '');
  const essencia = e => e ? `${e.cientifico || ''} - ${e.nome || ''}` : '';
  // nomeEsplanada(t) -> texto; carregadas: Set de ids de toras em romaneio
  function linhasSisflora(arvores, sit, toras, carregadas, p, especieDe, nomeEsplanada) {
    const L = [];
    for (const a of [...arvores].sort((x, y) => x.plaqueta - y.plaqueta)) {
      if (a.categoria !== 'Corte') continue;
      const s = sit[a.id] || {}, e = especieDe(a.codEsp), lon = a.lon != null ? +a.lon.toFixed(10) : '', lat = a.lat != null ? +a.lat.toFixed(10) : '';
      if (s.toras?.length) for (const t of [...s.toras].sort((x, y) => String(x.secao).localeCompare(String(y.secao))))
        L.push([codSis(p, a.plaqueta, s.toras.length > 1 ? t.secao : ''), essencia(e), a.ut ?? '', a.faixa ?? '', lon, lat, carregadas.has(t.id) ? '' : nomeEsplanada(t), volBr(t.volume), carregadas.has(t.id) ? 'Vendida' : 'Em Esplanada']);
      else if (!s.naoAbate) L.push([codSis(p, a.plaqueta), essencia(e), a.ut ?? '', a.faixa ?? '', lon, lat, '', volBr(p.baseAutorizado === 'vsc' ? a.vsc : a.vcc), 'Para Corte']);
    }
    return L;
  }
  // Lê a planilha exportada do SISFLORA (linhas já como arrays) e compara com o que o app registrou em campo.
  function lerSisflora(linhas) {
    const cab = linhas[0].map(c => String(c ?? '').trim().toLowerCase()), ix = n => cab.findIndex(c => c.startsWith(n));
    const i = { cod: ix('código') >= 0 ? ix('código') : ix('codigo'), ess: ix('ess'), vol: ix('volume'), sit: ix('situa'), esp: ix('esplanada') };
    if (i.cod < 0 || i.vol < 0 || i.sit < 0) throw new Error('A planilha não tem as colunas Código, Volume (M3) e Situação do SISFLORA.');
    return linhas.slice(1).filter(l => l[i.cod]).map(l => {
      const cod = String(l[i.cod]).trim(), m = /(?:^|\.)(\d+)([A-Z]*)$/.exec(cod);
      return { codigo: cod, prefixo: cod.replace(/\.?\d+[A-Z]*$/, ''), plaqueta: m ? +m[1] : null, secao: m ? m[2] : '', essencia: String(l[i.ess] ?? ''), volume: +String(l[i.vol] ?? '0').replace(/\./g, (x, k, s) => s.includes(',') ? '' : '.').replace(',', '.') || 0,
        situacao: String(l[i.sit] ?? '').trim(), esplanada: i.esp >= 0 ? String(l[i.esp] ?? '') : '' };
    });
  }
  function conciliar(sis, arvores, sit, toras, carregadas, especieDe) {
    const R = [], add = (nivel, regra, texto, plaqueta) => R.push({ nivel, regra, texto, plaqueta });
    const porPlaq = {}; arvores.forEach(a => porPlaq[a.plaqueta] = a);
    const torasApp = {}; toras.filter(t => !t.anulado).forEach(t => torasApp[`${t.plaqueta}${t.secao}`] = t);
    const visto = new Set();
    const resumo = { linhas: sis.length, paraCorte: 0, emEsplanada: 0, vendida: 0, volVendida: 0 };
    for (const r of sis) {
      if (/para corte/i.test(r.situacao)) resumo.paraCorte++; else if (/esplanada/i.test(r.situacao)) resumo.emEsplanada++; else if (/vendid/i.test(r.situacao)) { resumo.vendida++; resumo.volVendida += r.volume; }
      const a = porPlaq[r.plaqueta]; visto.add(`${r.plaqueta}${r.secao}`);
      if (!a) { add('grave', 'No SISFLORA e fora do inventário', `${r.codigo} (${r.essencia}) não existe no inventário do app.`, r.plaqueta); continue; }
      if (a.categoria !== 'Corte') add('grave', 'Árvore que não é de corte no SISFLORA', `${r.codigo}: a plaqueta ${a.plaqueta} é ${a.categoria} no inventário.`, a.plaqueta);
      const e = especieDe(a.codEsp); if (e?.cientifico && r.essencia && !r.essencia.toLowerCase().startsWith(String(e.cientifico).toLowerCase().split(' ').slice(0, 2).join(' '))) add('grave', 'Espécie diferente', `${r.codigo}: SISFLORA "${r.essencia}", inventário "${e.cientifico} - ${e.nome}".`, a.plaqueta);
      const s = sit[a.id] || {};
      if (!r.secao && !/para corte/i.test(r.situacao) && s.toras?.length === 1) r.secao = s.toras[0].secao;   // árvore de uma tora só: código sem letra
      if (!r.secao && !/para corte/i.test(r.situacao)) { add('grave', 'Tora no SISFLORA sem registro de campo', `${r.codigo} (${r.volume.toFixed(4)} m³, ${r.situacao}) não tem repique no app. Pode ser tora lançada sem existir.`, a.plaqueta); continue; }
      if (!r.secao) {   // árvore em pé no SISFLORA
        if (s.toras?.length) add('alerta', 'Repique não lançado', `${r.codigo} ainda está "Para Corte" no SISFLORA, mas foi repicada em ${s.toras.length} toras no app.`, a.plaqueta);
        else if (s.naoAbate) add('alerta', 'Não abatida em campo', `${r.codigo} está "Para Corte" no SISFLORA e foi marcada como não abatida (${s.naoAbate.motivo}).`, a.plaqueta);
        continue;
      }
      const chave = `${r.plaqueta}${r.secao}`; visto.add(chave);
      const t = torasApp[chave];
      if (!t) { add('grave', 'Tora no SISFLORA sem registro de campo', `${r.codigo} (${r.volume.toFixed(4)} m³, ${r.situacao}) não tem repique no app. Pode ser tora lançada sem existir.`, a.plaqueta); continue; }
      if (Math.abs((t.volume || 0) - r.volume) > 0.0005) add('alerta', 'Volume diferente', `${r.codigo}: SISFLORA ${r.volume.toFixed(4)} m³, campo ${(+t.volume).toFixed(4)} m³.`, a.plaqueta);
      if (/vendid/i.test(r.situacao) && !carregadas.has(t.id)) add('grave', 'Vendida sem carga registrada', `${r.codigo} está "Vendida" no SISFLORA e não saiu em nenhum romaneio do app.`, a.plaqueta);
      if (!/vendid/i.test(r.situacao) && carregadas.has(t.id)) add('alerta', 'Carregada e não vendida no SISFLORA', `${r.codigo} saiu num romaneio do app e ainda está "${r.situacao}" no SISFLORA.`, a.plaqueta);
    }
    // tora do campo que não está no SISFLORA (quando a árvore ainda está "Para Corte" lá, o aviso já saiu acima)
    for (const [k, t] of Object.entries(torasApp)) if (!visto.has(k) && !visto.has(String(t.plaqueta))) add('alerta', 'Tora do campo fora do SISFLORA', `Tora ${t.codigo} (${(+t.volume).toFixed(4)} m³) não aparece na planilha do SISFLORA.`, t.plaqueta);
    const ordem = { grave: 0, alerta: 1 };
    return { resumo, itens: R.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || a.regra.localeCompare(b.regra)) };
  }

  return { comissao, ATIV_COMISSAO, SIS_ABA, SIS_CAB, codToraSis, linhasSisflora, lerSisflora, conciliar, PARAMETROS, FUNCOES, volumeTora, volumesTora, letra, codigoTora, situacoes, ETAPAS, noRestritivo, ehCentral, patio, lerEtiqueta, textoQr, etiquetaGerada, proximaEtiqueta,
    autorizadoPorEspecie, balanco, producao, auditar, dentroPoligonos, CAB_TORAS, linhasToras };
})();
if (typeof module !== 'undefined') module.exports = EXP;
