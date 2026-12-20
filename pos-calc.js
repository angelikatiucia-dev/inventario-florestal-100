// Pós-inventário: processamento do inventário 100% para o POA (Formulário II do TR 02/CRF/SUGF/SEMA-MT).
// Funções puras (sem tela), testáveis no Node. Entrada: lista de árvores já normalizada:
// { upa, ut, faixa, plaqueta, categoria, codEsp, nome, cientifico, cap, dap, altura, vcc, vsc, ab, dmc, proibida, vulneravel, E, N }
//
// Bases (ver LEIA-ME):
// - TR 02 SUGF (atualizado em 03/08/2026): quadros "a" a "h", CAP de corte/remanescente/porta-semente, intensidade em área basal,
//   volume com e sem casca, estoque futuro = volume remanescente (m³/ha) + ciclo × 0,86; infraestrutura até 2% da UPA.
// - Resolução CONAMA 406/2009, art. 4º: intensidade máxima de 30 m³/ha (com máquinas); manter 10% das árvores por espécie
//   e no mínimo 3 árv./100 ha por UT; espécie com até 3 árv./100 ha não é cortada; DMC padrão 50 cm (art. 6º).
// - IN SEMA 06/2023 e TR 08 SUGF: resíduo sem vistoria até 0,5 st por m³ de tora autorizada.
// - TR 09 SUGF: remanescentes medidas a partir do DMM, pelo menos 15 cm abaixo do DMC.
const POS = (() => {
  // Espécies cuja ocorrência a CRF já pediu para comprovar (NP 165771 e 165782).
  const OCORRENCIA_QUESTIONADA = ['Cordia trichotoma', 'Nectandra lanceolata', 'Vantanea paniculata'];
  // IN Ibama 28/2024 (espécies do Anexo II da CITES, bioma Amazônia): DMC e intensidade máxima por tipologia (arts. 3º a 5º).
  const CITES = [
    { genero: /^(Handroanthus|Tabebuia)\b/i, nome: 'Ipê (Handroanthus/Tabebuia)', dmc: { aberta: 60, densa: 70 }, intens: { aberta: 70, densa: 70 } },
    { genero: /^Dipteryx\b/i, nome: 'Cumaru (Dipteryx)', dmc: { aberta: 60, densa: 80 }, intens: { aberta: 75, densa: 75 } },
    { genero: /^Cedrela\b/i, nome: 'Cedro (Cedrela)', dmc: { aberta: 55, densa: 70 }, intens: { aberta: 70, densa: 50 } },
  ];
  // art. 24: proibidas de exploração
  const CITES_PROIBIDAS = ['Cedrela fissilis', 'Dipteryx ferrea', 'Dipteryx micrantha', 'Dipteryx charapilla', 'Dipteryx rosea', 'Handroanthus obscurus', 'Handroanthus uleanus', 'Tabebuia fluviatilis', 'Tabebuia pilosa'];
  // arts. 9º, 10 e 12 com a redação da IN Ibama 5/2025 (revogou o art. 9º, I; exsicatas: 3% até 3 UPAs, 1% acima, mínimo 2 por UT)
  const CITES_P = { retPct: 15, retPor100ha: 4, densMinPor100ha: 5, densDapMin: 20, exsicataPct: 3, exsicataPctMuitasUpas: 1, exsicataMinUt: 2 };
  const pctExsicata = upasPmfs => (+upasPmfs > 3 ? CITES_P.exsicataPctMuitasUpas : CITES_P.exsicataPct);
  const citesDe = c => CITES.find(x => x.genero.test(String(c || '').trim()));
  const citesProibida = c => CITES_PROIBIDAS.some(n => String(c || '').toLowerCase().startsWith(n.toLowerCase()));

  const ORDEM = ['Corte', 'Porta Sementes', 'Remanescente', 'Proibida de corte', 'Toco'];
  // Categorias que entram nos quadros de volume e área basal (o toco não tem volume em pé).
  const COM_VOLUME = ['Corte', 'Porta Sementes', 'Remanescente', 'Proibida de corte'];

  const PARAMS = () => ({
    ciclo: 25,            // anos (o do PMFS aprovado; CONAMA 406: ciclo inicial de 25 a 35 anos com máquinas)
    ima: 0.86,            // m³/ha/ano (TR 02 / CONAMA 406)
    intensMax: 30,        // m³/ha (CONAMA 406, art. 4º, I)
    residuoStPorM3: 0.5,  // st por m³ de tora autorizada (IN SEMA 06/2023; TR 08)
    residuoBase: 'vcc',   // volume que multiplica o 0,5 (os Anexos II aprovados usam o VCC de corte)
    infraMaxPct: 2,       // % da UPA (TR 02)
    psPct: 10, psPor100ha: 3, psPctVU: 15, psPor100haVU: 4, // CONAMA 406; IN SEMA 06/2023, art. 11-A, §1º, III e IV (IN SEMA 01/2025), por UT
    utMaxHaCites: 150, cicloCites: 35, // IN SEMA 06/2023, art. 11-A (IN SEMA 01/2025): UT de ~100 ha, até 150 ha; ciclo inicial de 35 anos com arraste mecanizado
    abundMinPor100ha: 3,  // CONAMA 406, art. 4º, III: até 3 árv./100 ha acima do DMC = manter todas
    raraPor100ha: 5,      // Decreto MT 1.313/2022, art. 37, §2º: menos de 5 árv./100 ha (todas as inventariadas) = rara, extração vedada
    remPct: 10,           // Decreto MT 1.313/2022, art. 37, §1º: 10% de remanescentes por espécie
    upasPmfs: 1,          // nº de UPAs do PMFS (IN Ibama 5/2025: exsicatas de 3% até 3 UPAs, 1% acima)
    tipologia: 'aberta',  // IN Ibama 28/2024: 'aberta' (aberta, estacional, savana, campinarana) ou 'densa'
    dmcPadrao: 50,        // cm (CONAMA 406, art. 6º)
    dmmMenos: 15,         // DMM pelo menos 15 cm abaixo do DMC (TR 09)
    dapMinInventario: 25, // cm: DAP abaixo disso no IF 100% gera pedido de esclarecimento (NP: 3,82 a 8,9 cm)
    psDapMin: 50,         // cm: porta-semente com DAP >= 50 cm (Decreto Estadual 1.313/2022, art. 37, II; cobrado nas NP 165771 e 165782)
    alturaMin: 4,         // m: altura comercial abaixo disso gera pedido de esclarecimento (NP 165782: árvores com 1 m)
    classe: 10,           // cm, classes de diâmetro (TR 02, item h)
  });

  const soma = (l, k) => l.reduce((s, a) => s + (+a[k] || 0), 0);
  const vazio = () => ({ n: 0, vcc: 0, vsc: 0, ab: 0 });
  const add = (o, a) => { o.n++; o.vcc += +a.vcc || 0; o.vsc += +a.vsc || 0; o.ab += +a.ab || 0; };
  const porNome = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

  function cientificoIncompleto(c) {
    const p = String(c || '').trim().split(/\s+/);
    return !c || p.length < 2 || /^(sp|spp|sp\.|spp\.|cf\.?|aff\.?)$/i.test(p[1]) || /indet|desconhec/i.test(c);
  }

  // area: área da UPA (ha). areasUt: { [ut]: ha } (área de efetiva exploração de cada UT, se a RT informar).
  function processar(lista, area, areasUt = {}, opcoes = {}) {
    const p = { ...PARAMS(), ...opcoes };
    const arv = lista.filter(a => a && a.categoria);
    const cats = ORDEM.filter(c => arv.some(a => a.categoria === c));
    const catsVol = cats.filter(c => COM_VOLUME.includes(c));
    const uts = [...new Set(arv.map(a => +a.ut))].sort((a, b) => a - b);

    // b) espécies
    const esp = {};
    for (const a of arv) {
      const k = a.nome || String(a.codEsp);
      const e = esp[k] ||= { nome: k, cientifico: a.cientifico || '', codEsp: a.codEsp, cat: {}, total: vazio(), porUt: {}, classes: {} };
      add(e.cat[a.categoria] ||= vazio(), a);
      if (COM_VOLUME.includes(a.categoria)) add(e.total, a);
      const u = e.porUt[+a.ut] ||= {}; add(u[a.categoria] ||= vazio(), a);
      if (a.categoria === 'Corte' && a.dap > 0) { const c = Math.floor(a.dap / p.classe) * p.classe; e.classes[c] = (e.classes[c] || 0) + 1; }
    }
    const especies = Object.values(esp).sort((a, b) => porNome(a.nome, b.nome));

    // por UT e no total
    const porUt = {}, total = {};
    for (const a of arv) {
      add((porUt[+a.ut] ||= {})[a.categoria] ||= vazio(), a);
      add(total[a.categoria] ||= vazio(), a);
    }
    const tot = k => catsVol.reduce((s, c) => s + (total[c]?.[k] || 0), 0);
    const g = c => total[c] || vazio();
    const classes = [...new Set(especies.flatMap(e => Object.keys(e.classes).map(Number)))].sort((a, b) => a - b);

    // indicadores do Formulário II (TR 02)
    const capMin = c => { const v = arv.filter(a => a.categoria === c && a.cap > 0).map(a => +a.cap); return v.length ? Math.min(...v) : null; };
    const capMax = c => { const v = arv.filter(a => a.categoria === c && a.cap > 0).map(a => +a.cap); return v.length ? Math.max(...v) : null; };
    const ha = v => area > 0 ? v / area : null;
    const abTotal = tot('ab');
    const remHa = ha(g('Remanescente').vsc);
    const residuoBaseVol = g('Corte')[p.residuoBase] || 0;
    const ind = {
      area, ciclo: p.ciclo, ima: p.ima,
      capCorteMin: capMin('Corte'), capPsMin: capMin('Porta Sementes'), capRemMax: capMax('Remanescente'),
      dapCorteMin: capMin('Corte') != null ? capMin('Corte') / Math.PI : null,
      n: Object.fromEntries(cats.map(c => [c, g(c).n])), ab: Object.fromEntries(catsVol.map(c => [c, g(c).ab])),
      abTotal, intensAbPct: abTotal ? g('Corte').ab / abTotal * 100 : null,
      corteVcc: g('Corte').vcc, corteVsc: g('Corte').vsc, corteVscHa: ha(g('Corte').vsc), corteVccHa: ha(g('Corte').vcc),
      remVscHa: remHa,
      estoqueFuturoHa: remHa != null ? remHa + p.ciclo * p.ima : null,
      estoqueFuturoTotal: remHa != null ? (remHa + p.ciclo * p.ima) * area : null,
      residuoSt: residuoBaseVol * p.residuoStPorM3, residuoStHa: ha(residuoBaseVol * p.residuoStPorM3), residuoBase: p.residuoBase, residuoBaseVol,
      nEspecies: especies.length, nArvores: arv.length,
    };

    const quadros = {
      especies: especies.map(e => [e.nome, e.cientifico]),
      cats: catsVol, catsTodas: cats, uts, classes, area,
      volume: especies.map(e => [e.nome, ...catsVol.map(c => e.cat[c]?.vsc || 0), e.total.vsc]),
      volumeTotal: ['Total Geral', ...catsVol.map(c => g(c).vsc), tot('vsc')],
      abasal: especies.map(e => [e.nome, ...catsVol.map(c => e.cat[c]?.ab || 0), e.total.ab]),
      abasalTotal: ['Total Geral', ...catsVol.map(c => g(c).ab), abTotal],
      individuos: especies.map(e => [e.nome, ...cats.map(c => e.cat[c]?.n || 0), cats.reduce((s, c) => s + (e.cat[c]?.n || 0), 0)]),
      individuosTotal: ['Total Geral', ...cats.map(c => g(c).n), arv.length],
      // só espécies de interesse comercial (com indivíduos de corte), categorias corte, PS e remanescente (NP 165771/165782)
      comerciais: especies.filter(e => e.cat.Corte).map(e => [e.nome, e.cat.Corte?.n || 0, e.cat['Porta Sementes']?.n || 0, e.cat.Remanescente?.n || 0, (e.cat.Corte?.n || 0) + (e.cat['Porta Sementes']?.n || 0) + (e.cat.Remanescente?.n || 0)]),
      porUt: uts.map(u => ({ ut: u, area: +areasUt[u] || null, cat: Object.fromEntries(cats.map(c => [c, porUt[u][c] || vazio()])) })),
      classesCorte: especies.filter(e => e.cat.Corte).map(e => [e.nome, ...classes.map(c => e.classes[c] || ''), e.cat.Corte.n]),
      classesTotal: ['Total Geral', ...classes.map(c => especies.reduce((s, e) => s + (e.classes[c] || 0), 0)), g('Corte').n],
      // espécies ameaçadas (Portaria MMA 148/2022): VU pode ser cortada com 15% e 4 árv./100 ha de porta-sementes (IN SEMA 06/2023, art. 11-A, §1º, IV, incluído pela IN SEMA 01/2025); CR/EN ficam
      vulneraveis: especies.filter(e => arv.some(a => a.nome === e.nome && (a.vulneravel || a.ameaca))).map(e => {
        const a0 = arv.find(a => a.nome === e.nome), corte = e.cat.Corte?.n || 0, ps = e.cat['Porta Sementes']?.n || 0, rem = e.cat.Remanescente?.n || 0;
        const exig = corte && area > 0 ? Math.ceil(Math.max((corte + ps) * p.psPctVU / 100, area * p.psPor100haVU / 100)) : null;
        return { nome: e.nome, cientifico: e.cientifico, ameaca: a0.ameaca || 'VU', proibida: !!a0.proibida, corte, ps, rem, exigidos: exig, ok: a0.proibida ? !corte : exig == null || ps >= exig };
      }),
      toras: uts.map(u => ({ ut: u, area: +areasUt[u] || null,
        linhas: especies.filter(e => e.porUt[u]?.Corte).map(e => ({ cientifico: e.cientifico, nome: e.nome, vsc: e.porUt[u].Corte.vsc, n: e.porUt[u].Corte.n })) })),
    };

    return { p, ind, quadros, especies, verificacoes: verificar(arv, especies, quadros, ind, area, areasUt, p) };
  }

  // Regras da IN Ibama 28/2024 para ipê, cumaru e cedro (obrigatórias nos POA autorizados a partir de 25/11/2025, art. 21)
  function cites(arv, area, areasUt, p) {
    const out = [], N = 'IN Ibama 28/2024 com a IN Ibama 5/2025', tip = p.tipologia === 'densa' ? 'densa' : 'aberta', C = CITES_P;
    const add = (nivel, regra, detalhe, norma) => out.push({ nivel, regra, detalhe, norma: `${N}, ${norma}` });
    const doGrupo = arv.filter(a => citesDe(a.cientifico));
    if (!doGrupo.length) return out;
    const prob = [...new Set(doGrupo.filter(a => a.categoria === 'Corte' && citesProibida(a.cientifico)).map(a => a.cientifico))];
    add(prob.length ? 'erro' : 'ok', 'CITES: espécies proibidas', prob.length ? `Marcadas para corte e proibidas: ${prob.join('; ')}.` : 'Nenhuma espécie CITES proibida marcada para corte.', 'art. 24');
    const semEsp = [...new Set(doGrupo.filter(a => a.categoria === 'Corte' && !/^\S+\s+[a-z]/.test(String(a.cientifico).trim())).map(a => a.nome))];
    if (semEsp.length) add('erro', 'CITES: identificação só no gênero', `Identifique a espécie (não só o gênero): ${semEsp.join(', ')}.`, 'art. 29');
    const porEsp = {};
    for (const a of doGrupo) (porEsp[a.cientifico || a.nome] ||= []).push(a);
    const dmc = [], intens = [], ret = [], dens = [], semUt = [];
    for (const [esp, L] of Object.entries(porEsp)) {
      const g = citesDe(esp), dmcE = g.dmc[tip], corte = L.filter(a => a.categoria === 'Corte');
      if (!corte.length) continue;
      const finos = corte.filter(a => a.dap > 0 && a.dap < dmcE); if (finos.length) dmc.push(`${esp}: ${finos.length} abaixo de ${dmcE} cm (ex.: nº ${finos.slice(0, 4).map(a => a.plaqueta).join(', ')})`);
      const aptas = L.filter(a => a.dap >= dmcE && a.categoria !== 'Toco' && a.categoria !== 'Proibida de corte');
      const cA = aptas.filter(a => a.categoria === 'Corte').length;
      if (aptas.length && cA / aptas.length * 100 > g.intens[tip] + 1e-9) intens.push(`${esp}: ${cA} de ${aptas.length} aptas (${fmt(cA / aptas.length * 100, 1)}%; máx. ${g.intens[tip]}%)`);
      // por UT: densidade mínima (DAP ≥ 20 cm) e retenção de 15% com mínimo de 4/100 ha
      const uts = [...new Set(L.map(a => a.ut))];
      for (const ut of uts) {
        const aU = +areasUt[ut] || (uts.length === 1 ? area : 0); if (!aU) { semUt.push(ut); continue; }
        const LU = L.filter(a => a.ut === ut), cU = LU.filter(a => a.categoria === 'Corte').length; if (!cU) continue;
        const d20 = LU.filter(a => a.dap >= C.densDapMin).length / aU * 100;
        if (d20 < C.densMinPor100ha) { dens.push(`${esp} UT ${ut} (${fmt(d20, 2)}/100 ha)`); continue; }
        const apt = LU.filter(a => a.dap >= dmcE && a.categoria !== 'Toco'), mant = apt.filter(a => a.categoria !== 'Corte').length;
        const nec = Math.min(apt.length, Math.ceil(Math.max(apt.length * C.retPct / 100, aU * C.retPor100ha / 100)));
        if (mant < nec) ret.push(`${esp} UT ${ut} (mantidas ${mant} de ${nec})`);
      }
    }
    add(dmc.length ? 'erro' : 'ok', `CITES: DMC (floresta ${tip})`, dmc.length ? dmc.join('; ') + '.' : `Corte de ipê, cumaru e cedro respeita o DMC da tipologia ${tip}.`, 'arts. 3º a 5º');
    add(intens.length ? 'erro' : 'ok', 'CITES: intensidade por espécie', intens.length ? intens.join('; ') + '.' : 'Intensidade de corte das espécies CITES dentro do máximo.', 'arts. 3º a 5º e 7º');
    add(dens.length ? 'erro' : 'ok', 'CITES: densidade mínima', dens.length ? `Menos de ${C.densMinPor100ha} árv./100 ha (DAP ≥ ${C.densDapMin} cm), corte vedado: ${dens.join('; ')}.` : `Densidade de ${C.densMinPor100ha} árv./100 ha atendida.`, 'art. 10');
    add(ret.length ? 'erro' : 'ok', 'CITES: árvores mantidas por UT', ret.length ? `Manter ${C.retPct}% e ${C.retPor100ha} árv./100 ha por UT: ${ret.join('; ')}.` : `Mantidas ${C.retPct}% e ${C.retPor100ha} árv./100 ha por UT.`, 'art. 9º');
    if (semUt.length) add('alerta', 'CITES: área das UT', `Informe a área das UT ${[...new Set(semUt)].join(', ')} para conferir a retenção por UT.`, 'art. 9º');
    const nCorte = doGrupo.filter(a => a.categoria === 'Corte'), utsC = [...new Set(nCorte.map(a => a.ut))];
    if (nCorte.length) add('alerta', 'CITES: exsicatas', `Coletar material botânico de ${exsicatasCites(arv, p.upasPmfs).total} árvore(s) de corte (${pctExsicata(p.upasPmfs)}% por ter ${+p.upasPmfs > 3 ? 'mais de' : 'até'} 3 UPAs no PMFS, no mínimo ${C.exsicataMinUt} por UT, em ${utsC.length} UT) e depositar em herbário da Rede Brasileira de Herbários. A lista sai na relação de exsicatas.`, 'art. 12, §2º');
    return out;
  }
  // amostras de exsicata exigidas por UT: 3% das árvores selecionadas para corte, no mínimo 4 por UT
  function exsicatasCites(arv, upasPmfs) {
    const pct = pctExsicata(upasPmfs);
    const corte = arv.filter(a => a.categoria === 'Corte' && citesDe(a.cientifico)), porUt = {};
    for (const a of corte) (porUt[a.ut] ||= []).push(a);
    const uts = Object.entries(porUt).map(([ut, L]) => ({ ut, n: Math.min(L.length, Math.max(CITES_P.exsicataMinUt, Math.ceil(L.length * pct / 100))), arvores: L }));
    return { uts, total: uts.reduce((s, u) => s + u.n, 0) };
  }

  function verificar(arv, especies, q, ind, area, areasUt, p) {
    const v = [];
    const add = (nivel, regra, detalhe, norma) => v.push({ nivel, regra, detalhe, norma });
    if (!arv.length) { add('erro', 'Árvores', 'Nenhuma árvore nesta UPA.', ''); return v; }
    if (!(area > 0)) add('erro', 'Área da UPA', 'Informe a área líquida da UPA (ha) para calcular os valores por hectare, a intensidade e o estoque futuro.', 'TR 02');

    // plaquetas repetidas
    const vistas = {}, rep = new Set();
    for (const a of arv) { const k = String(a.plaqueta); if (vistas[k]) rep.add(k); vistas[k] = 1; }
    add(rep.size ? 'erro' : 'ok', 'Plaquetas', rep.size ? `Plaquetas repetidas: ${[...rep].slice(0, 15).join(', ')}${rep.size > 15 ? '…' : ''}.` : 'Nenhuma plaqueta repetida.', 'TR 02 (número único por árvore)');

    // corte abaixo do DMC
    const abaixo = arv.filter(a => a.categoria === 'Corte' && a.dap > 0 && a.dap < (+a.dmc || p.dmcPadrao));
    add(abaixo.length ? 'erro' : 'ok', 'Corte abaixo do DMC', abaixo.length ? `${abaixo.length} árvore(s) de corte abaixo do DMC da espécie (ex.: plaqueta ${abaixo.slice(0, 8).map(a => a.plaqueta).join(', ')}).` : 'Nenhuma árvore de corte abaixo do DMC.', 'CONAMA 406/2009, art. 6º; TR 09');

    // proibidas marcadas para corte
    const proib = arv.filter(a => a.categoria === 'Corte' && a.proibida);
    add(proib.length ? 'erro' : 'ok', 'Espécies proibidas de corte', proib.length ? `${proib.length} árvore(s) de espécie proibida/ameaçada marcadas para corte (ex.: ${[...new Set(proib.map(a => a.nome))].slice(0, 5).join(', ')}).` : 'Nenhuma espécie proibida marcada para corte.', 'Portaria MMA 148/2022; Decreto 5.975/2006');

    // intensidade
    if (area > 0) {
      const i = ind.corteVscHa;
      add(i > p.intensMax ? 'erro' : 'ok', 'Intensidade de corte na UPA', `${fmt(i, 4)} m³/ha (sem casca); máximo ${p.intensMax} m³/ha.`, 'CONAMA 406/2009, art. 4º, I');
    }
    const semAreaUt = q.porUt.filter(u => !u.area).map(u => u.ut);
    // com espécies CITES para comercializar vale o art. 11-A da IN SEMA 06/2023 (IN SEMA 01/2025)
    const comCites = arv.some(a => a.categoria === 'Corte' && citesDe(a.cientifico)), IN11A = (par = '') => `IN SEMA 06/2023, art. 11-A${par} (incluído pela IN SEMA 01/2025)`;
    for (const u of q.porUt.filter(x => x.area)) {
      const i = (u.cat.Corte?.vsc || 0) / u.area;
      if (i > p.intensMax) {
        if (comCites) add((ind.corteVscHa || 0) > p.intensMax ? 'erro' : 'alerta', `Intensidade de corte na UT ${u.ut}`, `${fmt(i, 4)} m³/ha em ${fmt(u.area, 4)} ha; máximo ${p.intensMax} m³/ha por UT. Admitida a compensação entre UTs da mesma UPA desde que a UPA fique em até ${p.intensMax} m³/ha.`, IN11A(', §1º, I e §2º'));
        else add('erro', `Intensidade de corte na UT ${u.ut}`, `${fmt(i, 4)} m³/ha em ${fmt(u.area, 4)} ha; máximo ${p.intensMax} m³/ha.`, 'CONAMA 406/2009, art. 4º, I (por UT)');
      }
    }
    if (comCites) {
      const grandes = q.porUt.filter(u => u.area > p.utMaxHaCites);
      add(grandes.length ? 'erro' : (semAreaUt.length ? 'alerta' : 'ok'), 'Tamanho das UT (CITES)', grandes.length ? `UT acima de ${p.utMaxHaCites} ha: ${grandes.map(u => `UT ${u.ut} (${fmt(u.area, 2)} ha)`).join(', ')}. Com ipê, cumaru ou cedro a UT deve ter cerca de 100 ha.` : semAreaUt.length ? `Informe a área das UT ${semAreaUt.join(', ')}: com ipê, cumaru ou cedro a UT deve ter cerca de 100 ha, no máximo ${p.utMaxHaCites} ha.` : `Todas as UT com até ${p.utMaxHaCites} ha.`, IN11A());
      if (+p.ciclo < p.cicloCites) add('alerta', 'Ciclo de corte (CITES)', `Ciclo de ${p.ciclo} anos. Com espécies CITES e arraste mecanizado, o ciclo inicial é de ${p.cicloCites} anos.`, IN11A(', §1º, I'));
      add('alerta', 'Controle do volume explorado (CITES)', `O detentor e a RT controlam o volume explorado em campo em banco de dados próprio até lançar no SISFLORA, sem passar da intensidade aprovada na AUTEX. Passar do limite gera penalidade pela Lei 9.605/1998.`, 'IN SEMA 06/2023, art. 16, §§4º e 5º (IN SEMA 01/2025)');
    }
    if (semAreaUt.length && q.uts.length > 1) add('alerta', 'Intensidade por UT', `Informe a área de efetiva exploração das UT ${semAreaUt.join(', ')} para conferir a intensidade em cada UT.`, 'CONAMA 406/2009, art. 4º');

    // porta-sementes e abundância por espécie (na UPA)
    if (area > 0) {
      const falta = [], rara = [], faltaRem = [];
      for (const e of especies) {
        const corte = e.cat.Corte?.n || 0, ps = e.cat['Porta Sementes']?.n || 0; if (!corte) continue;
        const vu = arv.some(a => a.nome === e.nome && a.vulneravel);
        const pct = vu ? p.psPctVU : p.psPct, por100 = vu ? p.psPor100haVU : p.psPor100ha;
        const nec = Math.ceil(Math.max((corte + ps) * pct / 100, area * por100 / 100));
        if (ps < nec) falta.push(`${e.nome} (${ps} de ${nec})`);
        const aptas = arv.filter(a => a.nome === e.nome && a.dap >= (+a.dmc || p.dmcPadrao)).length;
        const todas = arv.filter(a => a.nome === e.nome && a.categoria !== 'Toco').length;
        if (aptas / area * 100 <= p.abundMinPor100ha) rara.push(`${e.nome} (${fmt(aptas / area * 100, 2)}/100 ha acima do DMC)`);
        else if (todas / area * 100 < p.raraPor100ha) rara.push(`${e.nome} (${fmt(todas / area * 100, 2)}/100 ha no total)`);
        const rem = e.cat.Remanescente?.n || 0, necRem = Math.ceil((corte + ps + rem) * p.remPct / 100);
        if (rem < necRem) faltaRem.push(`${e.nome} (${rem} de ${necRem})`);
      }
      // mínimo por UT (art. 11-A, §1º, III e IV): 3 árv./100 ha, ou 4 para CITES e vulneráveis, mantidas em cada UT
      const faltaUt = [];
      for (const u of q.porUt.filter(x => x.area)) for (const e of especies) {
        const L = arv.filter(a => a.ut === u.ut && a.nome === e.nome); if (!L.some(a => a.categoria === 'Corte')) continue;
        const forte = L.some(a => a.vulneravel) || L.some(a => citesDe(a.cientifico)), min = Math.ceil(u.area * (forte ? p.psPor100haVU : p.psPor100ha) / 100);
        const mant = L.filter(a => a.categoria === 'Porta Sementes').length;
        if (mant < min) faltaUt.push(`${e.nome} UT ${u.ut} (${mant} de ${min})`);
      }
      if (q.porUt.some(x => x.area)) add(faltaUt.length ? 'erro' : 'ok', 'Porta-sementes por UT', faltaUt.length ? `Mínimo de ${p.psPor100ha} árv./100 ha (${p.psPor100haVU} para vulneráveis e CITES) em cada UT: ${faltaUt.slice(0, 12).join('; ')}${faltaUt.length > 12 ? '…' : ''}.` : `Todas as UT mantêm o mínimo de porta-sementes por espécie.`, 'IN SEMA 06/2023, art. 11-A, §1º, III e IV (IN SEMA 01/2025); CONAMA 406/2009, art. 4º, II');
      add(falta.length ? 'erro' : 'ok', 'Porta-sementes por espécie', falta.length ? `Faltam porta-sementes: ${falta.slice(0, 12).join('; ')}${falta.length > 12 ? '…' : ''}.` : `Todas as espécies de corte mantêm ${p.psPct}% e ${p.psPor100ha} árv./100 ha.`, 'CONAMA 406/2009, art. 4º, II');
      add(rara.length ? 'erro' : 'ok', 'Espécies raras com corte', rara.length ? `Espécies raras marcadas para corte (até ${p.abundMinPor100ha} árv./100 ha acima do DMC ou menos de ${p.raraPor100ha} árv./100 ha no total): ${rara.slice(0, 12).join('; ')}.` : `Nenhuma espécie de corte com até ${p.abundMinPor100ha} árv./100 ha acima do DMC nem com menos de ${p.raraPor100ha} árv./100 ha no total.`, 'Decreto MT 1.313/2022, art. 37, §2º; CONAMA 406/2009, art. 4º, III');
      add(faltaRem.length ? 'erro' : 'ok', 'Remanescentes por espécie', faltaRem.length ? `Faltam ${p.remPct}% de remanescentes: ${faltaRem.slice(0, 12).join('; ')}${faltaRem.length > 12 ? '…' : ''}.` : `Todas as espécies de corte mantêm ${p.remPct}% de remanescentes.`, 'Decreto MT 1.313/2022, art. 37, §1º');
    }

    // espécies vulneráveis com corte: regra própria de porta-sementes
    const vuCorte = q.vulneraveis.filter(x => !x.proibida && x.corte);
    if (vuCorte.length) { const f = vuCorte.filter(x => !x.ok);
      add(f.length ? 'erro' : 'alerta', 'Espécies vulneráveis (VU)', f.length ? `Vulneráveis sem porta-sementes suficientes (${p.psPctVU}% e ${p.psPor100haVU} árv./100 ha): ${f.map(x => `${x.nome} (${x.ps} de ${x.exigidos})`).join('; ')}.` : `${vuCorte.length} espécie(s) vulnerável(is) com corte e porta-sementes suficientes: ${vuCorte.map(x => x.nome).join(', ')}. Vão no quadro de vulneráveis e na relação de exsicatas.`, 'IN SEMA 06/2023, art. 11-A, §1º, IV (IN SEMA 01/2025); Portaria MMA 148/2022');
    }

    // espécies CITES (IN Ibama 28/2024)
    for (const x of cites(arv, area, areasUt, p)) add(x.nivel, x.regra, x.detalhe, x.norma);

    // porta-sementes com DAP abaixo de 50 cm (Decreto 1.313/2022, art. 37, II)
    const psFino = arv.filter(a => a.categoria === 'Porta Sementes' && a.dap > 0 && a.dap < p.psDapMin);
    add(psFino.length ? 'erro' : 'ok', 'DAP dos porta-sementes', psFino.length ? `${psFino.length} porta-semente(s) com DAP abaixo de ${p.psDapMin} cm (ex.: plaqueta ${lista(psFino)}).` : `Todos os porta-sementes com DAP de ${p.psDapMin} cm ou mais.`, 'Decreto Estadual 1.313/2022, art. 37, II');

    // DAP muito baixo no IF 100% (a SEMA pediu esclarecimento de DAP de 3,82, 4,45 e 8,9 cm)
    const finas = arv.filter(a => a.categoria !== 'Toco' && a.dap > 0 && a.dap < p.dapMinInventario);
    add(finas.length ? 'erro' : 'ok', 'DAP muito baixo', finas.length ? `${finas.length} árvore(s) com DAP abaixo de ${p.dapMinInventario} cm, ex.: ${finas.slice(0, 8).map(a => `nº ${a.plaqueta} (${fmt(a.dap, 2)} cm)`).join(', ')}. Corrija ou justifique.` : `Nenhuma árvore com DAP abaixo de ${p.dapMinInventario} cm.`, 'NP 165771 e 165782');
    const rem = arv.filter(a => a.categoria === 'Remanescente' && a.dap > 0);
    if (rem.length) { const menor = Math.min(...rem.map(a => a.dap)), lim = p.dmcPadrao - p.dmmMenos;
      if (menor > lim) add('alerta', 'DMM das remanescentes', `Menor DAP de remanescente medido: ${fmt(menor, 1)} cm. As remanescentes devem ser medidas a partir de ${fmt(lim, 0)} cm (DMC − ${p.dmmMenos} cm).`, 'TR 09 SUGF'); }

    // altura muito baixa
    const baixas = arv.filter(a => a.categoria !== 'Toco' && a.altura != null && a.altura < p.alturaMin);
    add(baixas.length ? 'erro' : 'ok', 'Altura', baixas.length ? `${baixas.length} árvore(s) com altura abaixo de ${p.alturaMin} m, ex.: ${baixas.slice(0, 8).map(a => `nº ${a.plaqueta} (${fmt(a.altura, 1)} m)`).join(', ')}. Corrija ou justifique.` : `Nenhuma árvore com altura abaixo de ${p.alturaMin} m.`, 'NP 165782 (altura de 1 m)');

    // espécies cuja ocorrência a SEMA já questionou (REFLORA/Plantminer: fora do domínio Floresta ou de MT)
    const quest = [...new Set(arv.filter(a => OCORRENCIA_QUESTIONADA.some(n => String(a.cientifico || '').toLowerCase().startsWith(n.toLowerCase()))).map(a => a.cientifico))];
    if (quest.length) add('alerta', 'Ocorrência das espécies', `A SEMA já questionou a ocorrência em floresta de MT de: ${quest.join('; ')}. Confira no REFLORA ou junte manifestação técnica.`, 'NP 165771 e 165782 (REFLORA / Plantminer)');

    // UT sem árvores de corte
    const utSemCorte = q.porUt.filter(u => !(u.cat.Corte?.n)).map(u => u.ut);
    if (utSemCorte.length) add('alerta', 'UT sem corte', `UT ${utSemCorte.join(', ')} sem árvores de corte. Justifique a inclusão na UPA.`, 'NP 165771, item 8');

    // nome científico
    const incompl = [...new Set(arv.filter(a => cientificoIncompleto(a.cientifico)).map(a => a.nome || a.codEsp))];
    add(incompl.length ? 'erro' : 'ok', 'Nome científico', incompl.length ? `Sem nome científico completo: ${incompl.slice(0, 12).join(', ')}.` : 'Todas as espécies com gênero e espécie.', 'TR 02 (nome científico completo, sem sinônimos)');

    // coordenadas
    const semPos = arv.filter(a => a.E == null);
    add(semPos.length ? 'erro' : 'ok', 'Coordenadas', semPos.length ? `${semPos.length} árvore(s) sem coordenada (ex.: ${semPos.slice(0, 8).map(a => a.plaqueta).join(', ')}).` : 'Todas as árvores com coordenada.', 'TR 02 (coordenada GMS por árvore)');

    // valores fora de faixa
    const vol40 = arv.filter(a => a.vcc > 40);
    if (vol40.length) add('alerta', 'Volume por árvore', `${vol40.length} árvore(s) com mais de 40 m³ (ex.: plaqueta ${vol40.slice(0, 6).map(a => a.plaqueta).join(', ')}). Confira CAP e altura.`, 'Critério de auditoria do Ibama');
    return v;
  }

  // Infraestrutura (TR 02): itens { tipo, qtd, largura, comprimento } ou { tipo, qtd, areaHa }
  function infraestrutura(itens, areaUpa, p = PARAMS()) {
    const linhas = itens.map(i => ({ ...i, areaHa: i.areaHa != null ? +i.areaHa : (+i.largura || 0) * (+i.comprimento || 0) * (i.qtd == null ? 1 : +i.qtd) / 10000 }));
    const totalHa = linhas.reduce((s, l) => s + l.areaHa, 0);
    const pct = areaUpa > 0 && totalHa > 0 ? totalHa / areaUpa * 100 : null;
    return { linhas, totalHa, pct, ok: pct == null || pct <= p.infraMaxPct };
  }

  // Lê o ArquivoInventario.csv do SIMLAM (separador ;, vírgula decimal). Devolve linhas como objetos.
  function lerArquivoInventario(texto) {
    const linhas = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    const cab = linhas.shift().split(';').map(s => s.trim().toUpperCase());
    const ix = n => cab.indexOf(n);
    const need = ['COD_UPA', 'COD_UT', 'NUM_ARVORE', 'CATEGORIA', 'COD_ESSEN', 'CAP', 'ALTURA'];
    const faltam = need.filter(n => ix(n) < 0);
    if (faltam.length) throw new Error('Não é um ArquivoInventario.csv do SIMLAM: faltam as colunas ' + faltam.join(', '));
    const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(x) ? null : x; };
    return linhas.map(l => {
      const c = l.split(';'), g = k => ix(k) >= 0 ? c[ix(k)] : '';
      return { codInvent: g('COD_INVENT'), upa: n(g('COD_UPA')), ut: n(g('COD_UT')), faixa: n(g('FAIXA')), plaqueta: g('NUM_ARVORE').trim(), categoria: g('CATEGORIA').trim(),
        codEsp: g('COD_ESSEN').trim(), cap: n(g('CAP')), dap: n(g('DAP')), altura: n(g('ALTURA')), vcc: n(g('VCC')), vsc: n(g('VSC')), ab: n(g('AB')),
        sf: g('SF'), qf: g('QF'), finalidade: g('FINALIDADE'), lonGms: g('LONGITUDE(GMS)'), latGms: g('LATITUDE(GMS)') };
    });
  }

  // "-56:4:29,306" -> -56.07480...
  function gmsParaDec(s) {
    const m = String(s || '').trim().match(/^(-?)(\d+):(\d+):([\d.,]+)$/); if (!m) return null;
    const v = +m[2] + +m[3] / 60 + parseFloat(m[4].replace(',', '.')) / 3600;
    return m[1] ? -v : v;
  }

  const lista = l => l.slice(0, 8).map(a => a.plaqueta).join(', ');
  const fmt = (v, casas = 2) => v == null || !isFinite(v) ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

  return { CITES, CITES_PROIBIDAS, CITES_P, citesDe, citesProibida, exsicatasCites, OCORRENCIA_QUESTIONADA, ORDEM, COM_VOLUME, PARAMS, processar, infraestrutura, lerArquivoInventario, gmsParaDec, cientificoIncompleto, fmt, soma };
})();

if (typeof module !== 'undefined') module.exports = POS;
