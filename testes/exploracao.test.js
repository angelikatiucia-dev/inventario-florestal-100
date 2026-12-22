// Testes dos cálculos da exploração e do monitoramento: node testes/exploracao.test.js
const EXP = require('../exploracao-calc.js');
const MON = require('../monitoramento.js');
const assert = require('assert');
const p = { ...EXP.PARAMETROS(), formulaVolume: 'smalian' };
// Smalian: D pé 60 cm, ponta 50 cm, 5 m
const v = EXP.volumeTora({ d1: 60, d2: 60, d3: 50, d4: 50, compComercial: 5 }, p);
assert(Math.abs(v - (Math.PI*0.36/4 + Math.PI*0.25/4)/2*5) < 1e-9, v);
assert(Math.abs(EXP.volumeTora({ d1: 60, d2: 60, d3: 50, d4: 50, compComercial: 5 }, { ...p, formulaVolume: 'media4' }) - Math.PI*0.55*0.55/4*5) < 1e-9);
assert.equal(EXP.letra(0), 'A'); assert.equal(EXP.letra(25), 'Z'); assert.equal(EXP.letra(26), 'AA'); assert.equal(EXP.codigoTora(123, 2), '123C');
assert.equal(EXP.lerEtiqueta('FLOREST-TORA:000123'), 123); assert.equal(EXP.lerEtiqueta('45'), 45); assert.equal(EXP.lerEtiqueta('abc'), null);
assert(EXP.noRestritivo('2027-02-15T12:00:00', p)); assert(!EXP.noRestritivo('2027-04-02T12:00:00', p)); assert(EXP.noRestritivo('2027-01-10T12:00:00', { ...p, restritivoIni: '12-01', restritivoFim: '03-31' }));
const pe = { ...p, etiquetas: [{ de: 1, ate: 100 }, { de: 501, ate: 600 }] };
assert.equal(EXP.proximaEtiqueta([], pe), 1); assert.equal(EXP.proximaEtiqueta([{ etiqueta: 100 }], pe), 501); assert.equal(EXP.proximaEtiqueta([{ etiqueta: 7 }], pe), 8);
// cenário: 3 árvores
const arv = [
  { id: 'a', plaqueta: 1, codEsp: 'X', categoria: 'Corte', vcc: 3, vsc: 2.7, altura: 15, E: 0, N: 0 },
  { id: 'b', plaqueta: 2, codEsp: 'X', categoria: 'Remanescente', vcc: 2, altura: 12, E: 100, N: 0 },
  { id: 'c', plaqueta: 3, codEsp: 'Y', categoria: 'Corte', vcc: 1, altura: 10, E: 5000, N: 0 },
];
const g = (E, N) => ({ lat: N, lon: E, prec: 5 }), utm = (lat, lon) => [lon, lat];
const ev = [
  { id: 'e1', tipo: 'abate', arvoreId: 'a', plaqueta: 1, data: '2026-08-01T10:00:00Z', gps: g(5, 0), login: 'joao', nome: 'João' },
  { id: 'e2', tipo: 'abate', arvoreId: 'b', plaqueta: 2, data: '2026-08-01T10:05:00Z', gps: g(400, 0), login: 'joao', nome: 'João' },
  { id: 'e3', tipo: 'abate', arvoreId: 'c', plaqueta: 3, data: '2026-08-01T10:10:00Z', gps: g(5000, 0), login: 'joao', nome: 'João' },
  { id: 'e4', tipo: 'arraste', arvoreId: 'a', plaqueta: 1, data: '2026-08-01T12:00:00Z', patio: 'p1', login: 'ze', nome: 'Zé' },
];
const toras = [
  { id: 't1', arvoreId: 'a', plaqueta: 1, codEsp: 'X', etiqueta: 10, codigo: '1A', volume: 2.5, compFlorestal: 6, patio: 'p1', data: '2026-08-02T09:00:00Z', login: 'rep', nome: 'Rep' },
  { id: 't2', arvoreId: 'a', plaqueta: 1, codEsp: 'X', etiqueta: 12, codigo: '1B', volume: 2.0, compFlorestal: 5, patio: 'p1', data: '2026-08-02T09:00:00Z', login: 'rep', nome: 'Rep' },
];
const rom = [{ id: 'r1', numero: 1, data: '2027-02-10T10:00:00Z', toras: ['t1'], login: 'rom', nome: 'Rom', patioOrigem: { t1: 'p1' } }];
const P = { ...p, patios: [{ id: 'p1', nome: 'E1', tipo: 'secundaria' }, { id: 'pc', nome: 'C', tipo: 'central' }], autex: { X: 4 } };
const upa = [[[-50, -50], [1000, -50], [1000, 50], [-50, 50]]];
const R = EXP.auditar({ arvores: arv, eventos: ev, toras, romaneios: rom, p: P, upaAneis: upa, utm });
const regras = R.map(r => r.regra);
console.log(regras);
for (const x of ['Abate de árvore que não é de corte', 'Abate registrado longe da árvore', 'Árvore abatida fora da UPA', 'Volume das toras acima do inventariado', 'Etiquetas fora de sequência', 'Carga fora da esplanada central no período restritivo', 'Volume acima do autorizado', 'Deslocamento impossível entre abates', 'Repique sem arraste'].filter(x => x !== 'Repique sem arraste'))
  assert(regras.includes(x), 'faltou ' + x);
const sit = EXP.situacoes(ev, toras); assert.equal(sit.a.etapa, 'repicada'); assert.equal(sit.c.etapa, 'abatida');
const pr = EXP.producao(arv, ev, toras, rom, '2026-01-01', '2027-12-31');
const joao = pr.find(x => x.login === 'joao'); assert.equal(joao.abates, 3); assert.equal(pr.find(x => x.login === 'rep').toras, 2);
const bal = EXP.balanco(arv, sit, toras, rom, P); const lx = bal.find(l => l.codEsp === 'X'); assert.equal(lx.autorizado, 4); assert(lx.passou); assert.equal(lx.volCarregado, 2.5);
// anulação: abate desfeito não conta
const ev2 = ev.map(e => e.id === 'e2' ? { ...e, anulado: true } : e);
assert.equal(EXP.producao(arv, ev2, toras, rom).find(x => x.login === 'joao').abates, 2);
// MON: grade 10x10, floresta, um bloco abre fora da UPA
const G = { x0: 0, y0: 100, cel: 10, nx: 10, ny: 10 }, n = 100;
const mk = f => Float32Array.from({ length: n }, (_, k) => f(k));
const a = { red: mk(() => 300), nir: mk(() => 3000) }, b = { red: mk(k => (k % 10 >= 7 && k < 30) ? 1200 : 300), nir: mk(() => 3000) };
const up = Uint8Array.from({ length: n }, (_, k) => k % 10 < 6 ? 1 : 0), area = new Uint8Array(n).fill(1);
const m = MON.mudanca(G, a, b, up, area, { ...MON.PARAMETROS(), minAreaM2: 300 });
assert.equal(m.manchas.length, 1); assert(m.manchas[0].fora); assert(Math.abs(m.resumo.foraHa - 0.09) < 1e-9, m.resumo.foraHa);
console.log('ok');

// rascunho NFA-e / GF1
{
  const DOC = require('../documentos.js');
  const P = { detentorNome: 'Fulano', detentorDoc: '111', inscricaoEstadual: '13.1', autexNumero: '123/2026', ccsemaDetentor: 'CC1', fiscal: { natureza: 'Venda', cfopInterno: '5101', cfopInterestadual: '6101', ncm: '4403', precos: { 1: 500 } } };
  const m = { numero: 7, destino: 'Serraria', destinoCcsema: 'CC2', motoristaCpf: '9', placa: 'AAA1', cliente: { nome: 'Serraria', doc: '22', ie: '33', uf: 'MT', lat: -11, lon: -56 }, veiculo: { placa: 'AAA1' }, gps: { lat: -11.5, lon: -56.1 } };
  const toras = [{ codEsp: 1, volume: 1.25 }, { codEsp: 1, volume: 0.75 }, { codEsp: 2, volume: 1 }];
  const R = DOC.montar(m, toras, P, { imovel: 'Faz', municipio: 'X' }, () => ({ cientifico: 'Sp' }), c => 'Esp' + c);
  assert.strictEqual(R.volume, 3); assert.strictEqual(R.total, 1000); assert.strictEqual(R.interestadual, false);
  assert.ok(R.nfa.operacao.some(l => l[1] === '5101'));
  assert.deepStrictEqual(R.pendencias, ['Preço por m³ de Esp2']);
  const R2 = DOC.montar({ ...m, cliente: { ...m.cliente, uf: 'PA' } }, toras, P, {}, () => null, c => 'E' + c);
  assert.ok(R2.interestadual && R2.nfa.operacao.some(l => l[1] === '6101') && /\+ 10 dias/.test(R2.gf.find(l => l[0] === 'Validade')[1]));
  console.log('doc ok');
}

// comissão por m³
{
  const E = require('../exploracao-calc.js');
  const arv = [{ id: 'a', plaqueta: 1, codEsp: 1, vcc: 3 }, { id: 'b', plaqueta: 2, codEsp: 1, vcc: 2 }];
  const ev = [
    { id: 'e1', tipo: 'abate', arvoreId: 'a', data: '2026-12-01T10:00', login: 'cel', operador: 'm1' },
    { id: 'e2', tipo: 'abate', arvoreId: 'b', data: '2026-12-01T11:00', login: 'cel', operador: 'm1' },
    { id: 'e3', tipo: 'arraste', arvoreId: 'a', data: '2026-12-02T10:00', login: 'cel', operador: 't1', patio: 'p' },
    { id: 'e4', tipo: 'abate', arvoreId: 'x', data: '2026-12-02T10:00', login: 'cel', operador: 'm1', anulado: true },
  ];
  const toras = [{ id: 't1', arvoreId: 'a', plaqueta: 1, codigo: '1A', volume: 1.5, data: '2026-12-03T10:00', login: 'rep' }, { id: 't2', arvoreId: 'a', plaqueta: 1, codigo: '1B', volume: 1, data: '2026-12-03T10:00', login: 'rep' }];
  const cols = [{ id: 'm1', nome: 'Motosserrista', valores: { motosserra: 10 } }, { id: 't1', nome: 'Tratorista', valores: { arraste: 5 } }, { id: 'r1', nome: 'Repicador', login: 'rep', valores: { repique: 4 } }];
  const { lista } = E.comissao(arv, ev, toras, cols, '2026-12-01', '2026-12-31');
  const by = Object.fromEntries(lista.map(p => [p.nome, p]));
  // árvore a medida 2,5 m³; árvore b ainda pelo VCC 2 (provisório)
  assert.strictEqual(by.Motosserrista.ativ.motosserra.m3, 4.5); assert.strictEqual(by.Motosserrista.ativ.motosserra.m3Prov, 2); assert.strictEqual(by.Motosserrista.total, 45);
  assert.strictEqual(by.Tratorista.total, 12.5);
  assert.strictEqual(by.Repicador.total, 10);   // operador achado pelo login
  console.log('comissao ok');
}

// fórmula MT: florestal = Dm4² × Cf × π × 0,7 / 40000; comercial = Dponta² × Cc × 0,7854 / 10000
{
  const pm = EXP.PARAMETROS(), t = { d1: 62, d2: 60, d3: 55, d4: 53, compFlorestal: 5.2, compComercial: 5 };
  const v = EXP.volumesTora(t, pm), dm = (62 + 60 + 55 + 53) / 4, dp = 54;
  assert(Math.abs(v.florestal - dm * dm * 5.2 * Math.PI * 0.7 / 40000) < 1e-12);
  assert(Math.abs(v.comercial - dp * dp * 5 * 0.7854 / 10000) < 1e-12);
  assert.strictEqual(EXP.volumeTora(t, pm), v.comercial);
  assert.strictEqual(EXP.volumeTora(t, { ...pm, volumeRomaneio: 'florestal' }), v.florestal);
  console.log('formula mt ok', v.florestal.toFixed(4), v.comercial.toFixed(4));
}

// código da tora no SISFLORA: igual na planilha geral e na aba do romaneio, com e sem letra; anulada não conta
{
  const pm = { ...EXP.PARAMETROS(), codigoSisflora: '51.4014.2024' };
  const arv = [{ id: 'a', plaqueta: 1, codEsp: 1, categoria: 'Corte' }, { id: 'b', plaqueta: 2, codEsp: 1, categoria: 'Corte' }];
  const ts = [{ id: 't1', arvoreId: 'a', plaqueta: 1, secao: 'A', volume: 1 }, { id: 't2', arvoreId: 'b', plaqueta: 2, secao: 'A', volume: 1 }, { id: 't3', arvoreId: 'b', plaqueta: 2, secao: 'B', volume: 1 }];
  const cods = EXP.linhasSisflora(arv, { a: { toras: [ts[0]] }, b: { toras: [ts[1], ts[2]] } }, ts, new Set(), pm, () => null, () => '').map(l => l[0]);
  assert.deepStrictEqual(ts.map(t => EXP.codToraSis(pm, t, ts)), ['51.4014.2024.1', '51.4014.2024.2A', '51.4014.2024.2B']);
  assert.deepStrictEqual([...cods].sort(), ts.map(t => EXP.codToraSis(pm, t, ts)).sort());
  console.log('codigo sisflora ok');
}
