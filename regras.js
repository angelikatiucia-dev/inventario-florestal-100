// Regras de espécies e porta-sementes.
// Ameaçadas: Portaria MMA nº 148/2022 (lista nacional da flora). CR e EN: proibidas de corte.
// VU: corte permitido com regra mais rígida de porta-sementes (15% e 4 árv./100 ha — IN SEMA 06/2023, art. 11-A, §1º, IV (IN SEMA 01/2025)).
// Castanheira (Bertholletia) e seringueira (Hevea): proibidas de corte (Decreto federal 5.975/2006).
// Porta-sementes (Resolução CONAMA 406/2009): pelo menos 10% das árvores da espécie (corte + PS) e
// no mínimo 3 árv./100 ha. Densidade mínima para explorar a espécie: igual à sua planilha DIAGNÓSTICO (0,05 árv./ha).

const AMEACADAS = {
  CR: ['Handroanthus grandiflorus', 'Mezilaurus glabriantha', 'Mezilaurus microphylla', 'Mezilaurus navalium', 'Ocotea duplocolorata', 'Ocotea grandifructa',
    'Ocotea hypoglauca', 'Ocotea sperata', 'Ocotea thinicola', 'Tachigali acrensis'],
  EN: ['Aniba ferrea', 'Aniba rosiodora', 'Aniba santalodora', 'Aspidosperma auriculatum', 'Aspidosperma castroanum', 'Aspidosperma confertiflorum', 'Aspidosperma formosanum',
    'Aspidosperma huberianum', 'Aspidosperma nigricans', 'Aspidosperma obscurinervium', 'Aspidosperma occidentale', 'Aspidosperma oliganthum', 'Aspidosperma parvifolium',
    'Aspidosperma rizzoanum', 'Aspidosperma salgadense', 'Aspidosperma thomasii', 'Astronium balansae', 'Astronium glaziovii', 'Cariniana ianeirensis', 'Cariniana legalis',
    'Cariniana parvifolia', 'Cordia blanchetii', 'Cordia candida', 'Cordia fusca', 'Cordia gardneri', 'Cordia latiloba', 'Cordia ochnacea', 'Cordia restingae', 'Cordia ulei',
    'Couratari asterotricha', 'Couratari pyramidata', 'Dalbergia ernest-ulei', 'Dalbergia glaziovii', 'Handroanthus arianeae', 'Handroanthus botelhensis', 'Handroanthus cristatus',
    'Handroanthus riodocensis', 'Handroanthus spongiosus', 'Hevea camargoana', 'Mezilaurus decurrens', 'Mezilaurus duckei', 'Mezilaurus micrantha', 'Ocotea adamantina',
    'Ocotea basicordatifolia', 'Ocotea bragai', 'Ocotea calliscypha', 'Ocotea ciliata', 'Ocotea cryptocarpa', 'Ocotea douradensis', 'Ocotea estrellensis', 'Ocotea felix',
    'Ocotea fragrantissima', 'Ocotea itatiaiae', 'Ocotea kostermanniana', 'Ocotea marcescens', 'Ocotea marumbiensis', 'Ocotea odorata', 'Ocotea odorifera', 'Ocotea paranaensis',
    'Ocotea pluridomatiata', 'Ocotea porosa', 'Ocotea ramosissima', 'Ocotea revolutifolia', 'Ocotea rohweri', 'Ocotea schwackeana', 'Ocotea serrana', 'Ocotea tabacifolia',
    'Ocotea virgultosa', 'Parkia bahiae', 'Peltogyne altissima', 'Peltogyne chrysopis', 'Peltogyne gracilipes', 'Peltogyne mattosiana', 'Tabebuia nodosa', 'Tachigali beaurepairei',
    'Tachigali candelabrum', 'Tachigali denudata', 'Tachigali duckei', 'Tachigali prancei', 'Tachigali spathulipetala', 'Virola bicuhyba', 'Virola crebrinervia',
    'Virola guggenheimii', 'Vouacapoua americana'],
  VU: ['Amburana acreana', 'Apuleia leiocarpa', 'Astronium pumilum', 'Bertholletia excelsa', 'Cedrela fissilis', 'Cedrela odorata', 'Copaifera majorina', 'Cordia hatschbachii',
    'Dalbergia nigra', 'Hymenaea parvifolia', 'Hymenolobium excelsum', 'Mezilaurus itauba', 'Mezilaurus vanderwerffii', 'Ocotea arenicola', 'Ocotea beulahiae', 'Ocotea beyrichii',
    'Ocotea catharinensis', 'Ocotea citrosmoides', 'Ocotea mosenii', 'Ocotea sulcata', 'Ocotea vegrandis', 'Peltogyne discolor', 'Peltogyne excelsa', 'Peltogyne maranhensis',
    'Peltogyne paradoxa', 'Swietenia macrophylla', 'Tabebuia cassinoides', 'Virola malmei', 'Virola parvifolia', 'Virola surinamensis', 'Virola urbaniana'],
};
const AMEACA_POR_NOME = {};
for (const [cat, lista] of Object.entries(AMEACADAS)) for (const n of lista) AMEACA_POR_NOME[n.toLowerCase()] = cat;

const REGRAS_PADRAO = () => ({ psPct: 10, psPor100ha: 3, psPctVU: 15, psPor100haVU: 4, densMinCorte: 0.05 });

// "Mezilaurus itauba (Meissn.) Taub." -> "mezilaurus itauba"
const binomio = cient => String(cient || '').replace(/[×x]\s/g, '').trim().split(/\s+/).slice(0, 2).join(' ').toLowerCase();

function statusEspecie(e) {
  if (!e) return { ameaca: null, proibida: false, vulneravel: false, motivo: '' };
  const ameaca = e.ameacaManual || AMEACA_POR_NOME[binomio(e.cientifico)] || null;
  const proibidaGenero = /^(Bertholletia|Hevea)\b/.test(e.cientifico || '');
  const proibida = !!(e.protegida || proibidaGenero || ameaca === 'CR' || ameaca === 'EN');
  const motivo = ameaca === 'CR' || ameaca === 'EN' ? `Ameaçada ${ameaca} (Portaria MMA 148/2022): proibida de corte.`
    : proibidaGenero ? 'Castanheira/seringueira: proibida de corte (Decreto 5.975/2006).'
    : e.protegida ? 'Marcada como protegida no projeto: proibida de corte.' : '';
  return { ameaca, proibida, vulneravel: ameaca === 'VU', motivo };
}

function seloEspecie(e) {
  const s = statusEspecie(e);
  if (s.proibida) return `<span class="selo vermelho">${s.ameaca || 'Protegida'} · proibida de corte</span>`;
  if (s.vulneravel) return '<span class="selo laranja">VU · vulnerável</span>';
  return '';
}

function areaUpa(n) { const u = upa(n); return +(u?.areaHa) || +S.projeto.areaPlano || 0; }

// Análise de porta-sementes e densidade por UPA e espécie (igual às abas DEN e PS da planilha DIAGNÓSTICO).
function analisePortaSementes(nUpa) {
  const P = { ...REGRAS_PADRAO(), ...S.projeto }, area = areaUpa(nUpa);
  const grupos = {};
  for (const a of S.arvores) {
    if (+a.upa !== +nUpa || !a.codEsp) continue;
    const g = grupos[a.codEsp] ||= { codEsp: a.codEsp, corte: 0, ps: 0, rem: 0, proib: 0, total: 0 };
    g.total++;
    if (a.categoria === 'Corte') g.corte++; else if (a.categoria === 'Porta Sementes') g.ps++;
    else if (a.categoria === 'Remanescente') g.rem++; else g.proib++;
  }
  return Object.values(grupos).map(g => {
    const e = especie(g.codEsp), st = statusEspecie(e), vu = st.vulneravel;
    const pct = vu ? P.psPctVU : P.psPct, por100 = vu ? P.psPor100haVU : P.psPor100ha;
    const base = g.corte + g.ps;
    const psNec = g.corte ? Math.ceil(Math.max(base * pct / 100, area * por100 / 100)) : 0;
    const dens = area ? g.total / area : null;
    const densOk = dens == null || dens >= P.densMinCorte;
    let situacao = 'ok';
    if (st.proibida && (g.corte || g.ps)) situacao = 'proibida';
    else if (g.corte && !densOk) situacao = 'densidade';
    else if (g.corte && g.ps < psNec) situacao = 'faltam';
    return { ...g, nome: e?.nome || g.codEsp, cientifico: e?.cientifico || '', ameaca: st.ameaca, proibida: st.proibida, vulneravel: vu,
      pct, por100, psNec, faltam: Math.max(0, psNec - g.ps), dens, densOk, situacao, area };
  }).sort((a, b) => a.nome.localeCompare(b.nome));
}

function htmlPortaSementes() {
  const upas = [...new Set(S.arvores.map(a => +a.upa))].sort((a, b) => a - b);
  if (!upas.length) return '';
  const P = { ...REGRAS_PADRAO(), ...S.projeto };
  return upas.map(n => {
    const lista = analisePortaSementes(n), area = areaUpa(n);
    const prob = lista.filter(l => l.situacao !== 'ok');
    const txt = { ok: '<span class="bom">ok</span>', faltam: l => `<span class="ruim">faltam ${l.faltam}</span>`, densidade: '<span class="ruim">densidade baixa: não abater</span>', proibida: '<span class="ruim">proibida de corte</span>' };
    return `<h3>Porta-sementes e densidade · UPA ${n}</h3>
      ${area ? '' : '<div class="alerta">Informe a área da UPA na aba Projeto para calcular o mínimo de 3 árv./100 ha e a densidade.</div>'}
      <p class="dica">Mínimo por espécie: ${P.psPct}% (corte + PS) e ${P.psPor100ha} árv./100 ha; vulneráveis (VU): ${P.psPctVU}% e ${P.psPor100haVU} árv./100 ha. Espécie com menos de ${br(P.densMinCorte, 2)} árv./ha não é abatida.${area ? ` Área: ${br(area, 2)} ha.` : ''}</p>
      ${prob.length ? `<div class="erro">${prob.length} espécie(s) com pendência.</div>` : '<div class="aviso">Todas as espécies atendem.</div>'}
      <table class="lista"><thead><tr><th>Espécie</th><th>Corte</th><th>PS</th><th>PS mín.</th><th>Árv./ha</th><th>Situação</th></tr></thead><tbody>
      ${lista.map(l => `<tr><td>${esc(l.nome)} ${l.ameaca ? `<small class="${l.proibida ? 'ruim' : ''}">${l.ameaca}</small>` : ''}</td><td>${l.corte}</td><td>${l.ps}</td><td>${l.psNec}</td>
        <td class="${l.densOk ? '' : 'ruim'}">${l.dens == null ? '—' : br(l.dens, 3)}</td><td>${typeof txt[l.situacao] === 'function' ? txt[l.situacao](l) : txt[l.situacao]}</td></tr>`).join('')}
      </tbody></table>`;
  }).join('');
}

// Linha curta para a tela de coleta: como está a espécie escolhida na UPA.
function resumoEspecieColeta(codEsp, nUpa) {
  if (!codEsp) return '';
  const l = analisePortaSementes(nUpa).find(x => String(x.codEsp) === String(codEsp));
  if (!l) return '';
  return `<div class="dica">${esc(l.nome)} na UPA ${nUpa}: ${l.corte} corte · ${l.ps} porta-sementes${l.psNec ? ` (mínimo ${l.psNec}${l.faltam ? `, <b class="ruim">faltam ${l.faltam}</b>` : ' ✓'})` : ''}${l.densOk ? '' : ' · <b class="ruim">densidade abaixo do mínimo: não abater</b>'}</div>`;
}

// ---------- shapefile de pontos (modelo INVENTARIO.SHP da SEMA) ----------
function shapefilePontos(pontos, campos, prj) {
  // pontos: [{x, y, atrib: [...]}]; campos: [{nome, tipo:'N'|'F'|'C', tam, dec}]
  const n = pontos.length;
  const xs = pontos.map(p => p.x), ys = pontos.map(p => p.y);
  const bbox = n ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [0, 0, 0, 0];
  const cab = (tamBytes) => { const b = new DataView(new ArrayBuffer(100)); b.setInt32(0, 9994); b.setInt32(24, tamBytes / 2); b.setInt32(28, 1000, true); b.setInt32(32, 1, true);
    bbox.forEach((v, i) => b.setFloat64(36 + i * 8, v, true)); return new Uint8Array(b.buffer); };
  const shp = new Uint8Array(100 + n * 28), shx = new Uint8Array(100 + n * 8);
  shp.set(cab(shp.length)); shx.set(cab(shx.length));
  const dv = new DataView(shp.buffer), dx = new DataView(shx.buffer);
  pontos.forEach((p, i) => {
    const o = 100 + i * 28; dv.setInt32(o, i + 1); dv.setInt32(o + 4, 10); dv.setInt32(o + 8, 1, true); dv.setFloat64(o + 12, p.x, true); dv.setFloat64(o + 20, p.y, true);
    dx.setInt32(100 + i * 8, o / 2); dx.setInt32(100 + i * 8 + 4, 10);
  });
  // DBF (dBase III) em latin-1
  const latin1 = s => Uint8Array.from(String(s), c => { const k = c.charCodeAt(0); return k < 256 ? k : 63; });
  const tamReg = 1 + campos.reduce((s, c) => s + c.tam, 0), tamCab = 32 + campos.length * 32 + 1;
  const dbf = new Uint8Array(tamCab + n * tamReg + 1), db = new DataView(dbf.buffer), hoje = new Date();
  dbf[0] = 3; dbf[1] = hoje.getFullYear() - 1900; dbf[2] = hoje.getMonth() + 1; dbf[3] = hoje.getDate();
  db.setUint32(4, n, true); db.setUint16(8, tamCab, true); db.setUint16(10, tamReg, true); dbf[29] = 0x57; // código de página ANSI (latin-1)
  campos.forEach((c, i) => { const o = 32 + i * 32; dbf.set(latin1(c.nome.slice(0, 10)), o); dbf[o + 11] = c.tipo.charCodeAt(0); dbf[o + 16] = c.tam; dbf[o + 17] = c.dec || 0; });
  dbf[tamCab - 1] = 0x0d;
  pontos.forEach((p, i) => {
    let o = tamCab + i * tamReg; dbf[o++] = 0x20;
    campos.forEach((c, j) => {
      let v = p.atrib[j];
      let txt = v == null || v === '' ? '' : c.tipo === 'C' ? String(v) : (typeof v === 'number' ? (c.dec ? v.toFixed(c.dec) : String(Math.round(v))) : String(v));
      txt = c.tipo === 'C' ? txt.slice(0, c.tam).padEnd(c.tam, ' ') : txt.slice(0, c.tam).padStart(c.tam, ' ');
      dbf.set(latin1(txt), o); o += c.tam;
    });
  });
  dbf[dbf.length - 1] = 0x1a;
  return { shp, shx, dbf, prj, cpg: 'ISO-8859-1' };
}

function prjSirgasUtm(zona) {
  return `PROJCS["SIRGAS 2000 / UTM zone ${zona}S",GEOGCS["SIRGAS 2000",DATUM["D_SIRGAS_2000",SPHEROID["GRS_1980",6378137,298.257222101]],PRIMEM["Greenwich",0],UNIT["Degree",0.017453292519943295]],PROJECTION["Transverse_Mercator"],PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",${-183 + 6 * zona}],PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],PARAMETER["false_northing",10000000],UNIT["Meter",1]]`;
}

function exportarShapeSema() {
  if (avisoVincular(S.arvores)) return avisar(avisoVincular(S.arvores), 'erro');
  const P = S.projeto, z = +P.zonaUtm;
  const campos = [['ID', 'N', 35], ['COD_INVENT', 'N', 35], ['COD_APRT', 'N', 10], ['COD_UPA', 'N', 10], ['COD_UT', 'N', 10], ['FAIXA', 'N', 10], ['NUM_ARVORE', 'N', 10],
    ['CATEGORIA', 'C', 20], ['COD_ESSEN', 'N', 10], ['QF', 'C', 10], ['CAP', 'F', 18, 12], ['ALTURA', 'F', 18, 12], ['DAP', 'F', 18, 12], ['VCC', 'F', 18, 12], ['AB', 'F', 18, 12],
    ['FINALIDADE', 'C', 20], ['NM_CIENTIF', 'C', 200], ['NM_POPULAR', 'C', 200], ['VSC', 'F', 18, 12], ['SF', 'C', 10], ['LONGITUDE', 'C', 13], ['LATITUDE', 'C', 13],
    ['TIPO', 'N', 2], ['COD_AEP', 'N', 10], ['PROJETO_DI', 'N', 10]].map(([nome, tipo, tam, dec]) => ({ nome, tipo, tam, dec }));
  const semPos = [];
  const pontos = ordenadas().map((a, i) => {
    const r = calcular(a), e = especie(a.codEsp) || {};
    if (!r.calc) { semPos.push(a.plaqueta); return null; }
    return { x: r.calc.E, y: r.calc.N, atrib: [i + 1, i + 1, null, a.upa, a.ut, a.faixa, a.plaqueta, a.categoria, +(e.codSema || a.codEsp) || null, String(a.qf ?? ''),
      a.cap, a.altura, r.dap, r.vcc, r.ab, a.finalidade, e.cientifico || '', e.nome || '', r.vsc, String(a.sf ?? ''),
      r.geo ? CALC.gms(r.geo.lon) : '', r.geo ? CALC.gms(r.geo.lat) : '', categoria(a.categoria)?.tipo ?? null, null, null] };
  }).filter(Boolean);
  if (!pontos.length) return avisar('Nenhuma árvore com posição (faixa ou GPS) para gerar o shape.', 'erro');
  const s = shapefilePontos(pontos, campos, prjSirgasUtm(z));
  const blob = zipar([{ nome: 'INVENTARIO.shp', dados: s.shp }, { nome: 'INVENTARIO.shx', dados: s.shx }, { nome: 'INVENTARIO.dbf', dados: s.dbf },
    { nome: 'INVENTARIO.prj', dados: s.prj }, { nome: 'INVENTARIO.cpg', dados: s.cpg }]);
  baixar(nomeArq('Shape_Inventario') + '.zip', blob, 'application/zip');
  if (semPos.length) avisar(`${semPos.length} árvore(s) sem posição ficaram fora do shape: ${semPos.slice(0, 10).join(', ')}${semPos.length > 10 ? '…' : ''}`, 'erro');
}

// Planilha DIAGNÓSTICO (densidade e porta-sementes) por UPA, para conferência antes do protocolo.
function exportarDiagnostico(soGerar) {
  const upas = [...new Set(S.arvores.map(a => +a.upa))].sort((a, b) => a - b);
  if (!upas.length) return soGerar ? null : avisar('Nenhuma árvore coletada.', 'erro');
  const abas = [];
  for (const n of upas) {
    const l = analisePortaSementes(n);
    abas.push({ nome: `UPA ${n}`, linhas: [['Espécie', 'Nome científico', 'Ameaça (MMA 148/2022)', 'Corte', 'Porta Sementes', 'Remanescente', 'Proibida de corte', 'Total',
      'Área (ha)', 'Densidade (árv./ha)', 'Situação densidade', '% mínimo PS', 'PS por 100 ha', 'PS necessárias', 'Faltam PS', 'Situação'],
      ...l.map(x => [x.nome, x.cientifico, x.ameaca || '', x.corte, x.ps, x.rem, x.proib, x.total, x.area, x.dens == null ? '' : +x.dens.toFixed(4),
        x.densOk ? 'abater' : 'não abater', x.pct, x.por100, x.psNec, x.faltam,
        { ok: 'ok', faltam: 'deixar mais P.S', densidade: 'densidade baixa', proibida: 'proibida de corte' }[x.situacao]])] });
  }
  if (soGerar) return xlsx(abas);
  baixar(nomeArq('Diagnostico_PS_Densidade') + '.xlsx', xlsx(abas));
}

// Planilha primitiva (mesmas colunas da PLANILHA_PRIMITIVA usada no escritório).
function exportarPrimitiva(soGerar) {
  const cab = ['TALHAO', 'FAIXA', 'PLAQUETA', 'COD_ESP', 'NOME_POP', 'DESTINAC', 'FINALIDADE', 'CAP', 'DAP', 'ALTURA', 'VSC', 'VCC', 'CLASSE', 'PONTO_X', 'PONTO_Y',
    'LATITUDE', 'LONGITUDE', 'PREC_GPS', 'DATA_COL', 'NOME_OPER', 'X', 'Y'];
  const gmsTxt = (v, eixo) => gmsSimlam(v, eixo);
  const linhas = ordenadas().map(a => {
    const r = calcular(a), e = especie(a.codEsp) || {};
    return [a.ut, a.faixa, a.plaqueta, +(e.codSema || a.codEsp) || a.codEsp, e.nome || '', categoria(a.categoria)?.tipo ?? '', a.categoria, a.cap, r.dap, a.altura,
      r.vsc != null ? +r.vsc.toFixed(4) : '', r.vcc != null ? +r.vcc.toFixed(4) : '', a.qf, a.x, a.y, r.geo ? +r.geo.lat.toFixed(6) : '', r.geo ? +r.geo.lon.toFixed(6) : '',
      a.gpsPrec ?? '', a.criadoEm ? new Date(a.criadoEm).toLocaleString('pt-BR') : '', a.equipe || '', r.geo ? gmsTxt(r.geo.lon, 'lon') : '', r.geo ? gmsTxt(r.geo.lat, 'lat') : ''];
  });
  const b = xlsx([{ nome: 'PLANILHA_PRIMITIVA', linhas: [cab, ...linhas] }]);
  if (soGerar) return linhas.length ? b : null;
  baixar(nomeArq('PLANILHA_PRIMITIVA') + '.xlsx', b);
}
