// Testes da remedição das parcelas: node testes/remedicao.test.js
const assert = require('assert'), fs = require('fs');
const { CAMPO } = require('../codigos-campo.js'); global.CAMPO = CAMPO; global.GEO = require('../geodados.js');
const { REMED } = require('../remedicao.js');
const T = new Function(fs.readFileSync(__dirname + '/../especies.js', 'utf8') + '; return TABELA_SEMA;')(), L = CAMPO.listaPadrao();

(async () => {
  // coordenadas do SIMLAM e números com vírgula
  assert(Math.abs(REMED.graus('56°3\'16,178"W ') + 56.0544939) < 1e-6); assert(Math.abs(REMED.graus('11°3\'29,821"S') + 11.0582836) < 1e-6);
  assert.equal(REMED.graus('-56,5'), -56.5); assert.equal(REMED.numero('75,5'), 75.5); assert.equal(REMED.numero('1.234,5'), 1234.5); assert.equal(REMED.numero('10.18'), 10.18);

  // modelo SIMLAM: aba de coordenadas e aba de árvores
  const abas = [{ nome: 'COORDENADAS', linhas: [['Parcelas permanentes', 'X', 'Y', 'X', 'Y'], [1, '56°3\'16,178"W', '11°3\'29,821"S ', '56°3\'15,786"W', '11°3\'21,62"S']] },
    { nome: 'AMOSTRAS', linhas: [['FAIXA', 'PLAQUETA', 'COD_ESP', 'NOME_POP', 'CAP', 'DAP', 'ALTURA', 'VSC', 'VCC'], [1, 1, 28, 'Guanandi', 32, 10.18, 4, 0.02, 0.02], [1, 2, 42, 'NI', 53, 16.8, 8], [1, 3, 9999, 'Pau estranho', null, 20, 9], [], [2, 1, 156, 'Uxirana', 75, null, 10]] }];
  const f = REMED.interpretar(abas);
  assert.deepEqual(f.parcelas.map(p => p.numero), [1, 2]); assert.deepEqual(f.semCoord, [2]); assert.equal(f.arvores.length, 4); assert.equal(f.arvores[2].cap, 62.8);
  const esp = f.arvores.map(a => REMED.especie(L, T, a)?.codEsp);
  assert.deepEqual(esp, ['C28', 'C42', undefined, 'C156']);
  const sema = T.find(r => !CAMPO.item(L, r[0]));   // código da SEMA reconhecido pelo nome ao lado
  assert.equal(REMED.especie(L, T, { cod: String(sema[0]), nome: sema[2] }).codEsp, String(sema[0]));
  assert.equal(REMED.especie(L, T, { cod: '', nome: 'UXIRANA' }).codEsp, 'C156');

  // nome diferente do da lista: palpite para conferir; plaqueta do inventário não entra na sequência
  assert.equal(REMED.palpite(L, { cod: '62', nome: 'Ingá' }), '62'); assert.equal(REMED.palpite(L, { cod: '', nome: 'CUPIUBA' }), '127'); assert.equal(REMED.palpite(L, { cod: '212', nome: 'Zzz' }), null); assert.equal(REMED.palpite(L, { cod: '70', nome: 'Guarapari' }), null);
  assert.equal(REMED.proximoNumero([{ plaqueta: 18 }, { plaqueta: 42753 }]), 19); assert.equal(REMED.proximoNumero([]), 1); assert.equal(REMED.proximoNumero([{ plaqueta: 5000 }]), 5001);

  // ficha com X e Y, títulos fora da 1ª linha, várias colunas de CAP e célula de parcela mesclada, em CSV
  const g = REMED.interpretar(REMED.deTexto('Fazenda X\n\nAmostra;Placa;Espécie;CAP 1;CAP 2;Alt (m);X (m);Y (m);Situação\n3;1;Uxirana;70;75,5;10;12,5;4;\n;2;Pindaíba;30;32;11;20;8;morta\n'));
  assert.deepEqual(g.arvores.map(a => [a.parcela, a.plaqueta, a.cap, a.x, a.y, a.sf]), [[3, 1, 75.5, 12.5, 4, 1], [3, 2, 32, 20, 8, 9]]);
  assert.throws(() => REMED.interpretar([{ nome: 'x', linhas: [['A', 'B'], [1, 2]] }]), /linha de títulos/);
  assert.throws(() => REMED.interpretar([{ nome: 'x', linhas: [['FAIXA', 'PLAQUETA', 'CAP', 'CATEGORIA'], [1, 2, 200, 'Corte']] }]), /inventário/);

  // cópia para a medição nova: só vivas, mesmo id em todo celular, sem repetir
  const p = { id: 'p1', medicoes: [{ n: 1, data: '2016-01-01' }, { n: 2, data: '2026-01-01' }] };
  const am = [{ id: 'a', parcelaId: 'p1', plaqueta: 1, cap: 50, altura: 9, x: 30, sf: 1, medicao: 1 }, { id: 'b', parcelaId: 'p1', plaqueta: 2, cap: 60, altura: 9, x: 10, sf: 9 }, { id: 'c', parcelaId: 'p1', plaqueta: 3, cap: 70, altura: 9, x: 20, sf: 2, medicao: 1 }];
  const c2 = REMED.copias(am, p, 2, 'agora'); am.push(...c2);
  assert.deepEqual(c2.map(a => [a.id, a.cap, a.origem]), [['a-m2', null, 'a'], ['c-m2', null, 'c']]); assert.equal(REMED.copias(am, p, 2, '').length, 0);
  assert.equal(REMED.proxima(c2).plaqueta, 3); assert.equal(REMED.proxima(c2, c2[1]).plaqueta, 1); assert.equal(REMED.proxima([c2[0]], c2[0]), null);
  // não encontrada na 2ª volta na 3ª e compara com a 1ª
  Object.assign(c2[0], { saida: 'naoachada' }); Object.assign(c2[1], { saida: 'cortada' }); p.medicoes.push({ n: 3, data: '2029-01-01' });
  const c3 = REMED.copias(am, p, 3, ''); am.push(...c3); assert.deepEqual(c3.map(a => a.id), ['a-m3']); assert(REMED.pendente(c3[0]));
  assert.equal(REMED.anterior(Object.fromEntries(am.map(a => [a.id, a])), c3[0]).cap, 50); assert(Math.abs(REMED.anosEntre(p, 1, 3) - 13) < 0.02);
  assert.deepEqual(REMED.resumo(am, p, 2), { n: 2, anteriores: 2, medidas: 0, faltam: 0, ingressos: 0, mortas: 0, cortadas: 1, naoAchadas: 1 });
  assert.equal(REMED.conferir(am[0], 45, 9, 10).length, 1); assert.equal(REMED.conferir(am[0], 60, 10, 10).length, 0); assert.equal(REMED.conferir(am[0], 200, 10, 10).length, 1);

  // backup de outra equipe com a árvore ainda sem medida não apaga a medida feita aqui
  const med = { id: 'a-m2', cap: 55, sf: 1 }, pend = { id: 'a-m2', cap: null, sf: 1 };
  assert.equal(REMED.mesclarAmostra(med, pend), med); assert.equal(REMED.mesclarAmostra(pend, med), med); assert.equal(REMED.mesclarAmostra({ ...pend, saida: 'cortada' }, pend).saida, 'cortada');
  const mp = REMED.mesclarParcela({ id: 'p', ini: 1, medicaoAtual: 2, medicoes: [{ n: 1 }, { n: 2 }] }, { id: 'p', ini: null, medicaoAtual: 1, medicoes: [{ n: 1 }] });
  assert.deepEqual([mp.ini, mp.medicaoAtual, mp.medicoes.length], [1, 2, 2]);
  console.log('remedicao ok');
})().catch(e => { console.error(e); process.exit(1); });
