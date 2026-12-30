// Shapefile direto em "Mapa do projeto": node testes/mapa-shape.test.js (coordenadas inventadas)
const assert = require('assert'), fs = require('fs'), path = require('path');
const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), GEO = require('../geodados.js');
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
const { camadasDoShape, faixasDoShape } = new Function('GEO', 'S', 'num', ler('mapa.js') + ler('abertura.js') + '; return { camadasDoShape, faixasDoShape };')(GEO, { projeto: { zonaUtm: 21 } }, num);

(async () => {
  const N = nome => ({ nome, tipo: 'N', tam: 10 }), quad = (x, y, l) => [[x, y], [x, y + l], [x + l, y + l], [x + l, y], [x, y]];
  const zip = async (...cj) => GEO.lerShapefiles(await GEO.lerZip(GEO.gravarZip(cj.flat())));
  const area = nome => GEO.arquivosShapefile(nome, 'poligono', [N('ID')], [{ atrib: { ID: 1 }, partes: [quad(700000, 8600000, 1000)] }], 22);
  // picadas numeradas de sul para norte
  const picadas = GEO.arquivosShapefile('PICADAS', 'linha', [N('FAIXA')], [1, 2, 3, 4].map(i => ({ atrib: { FAIXA: i }, partes: [[[700000, 8600000 + i * 50], [701000, 8600000 + i * 50]]] })), 22);

  // extensão maiúscula (SIMLAM) e a mesma AEP duas vezes: uma área só, no lugar da UPA e na zona do shape
  const maiusc = area('AEP').map(a => ({ ...a, nome: a.nome.toUpperCase() }));
  let r = camadasDoShape(await zip(maiusc, area('PERIMETRO_AEP_UTM22S'), picadas), null);
  assert.equal(r.zona, 22); assert.deepEqual(r.camadas.map(c => [c.id, c.feicoes.length]), [['upa', 1], ['faixas', 4]]);
  assert.equal(Math.round(GEO.areaFeicao(r.camadas[0].feicoes[0]) / 10000), 100);
  // a numeração segue o campo FAIXA do shape
  assert.deepEqual(faixasDoShape({ camadas: r.camadas }).map(f => [f.faixa, f.n0]), [[1, 8600050], [2, 8600100], [3, 8600150], [4, 8600200]]);
  // nome desconhecido, sozinho, é a área; sem .prj avisa
  r = camadasDoShape(await zip(area('talhao novo').filter(a => !/prj$/.test(a.nome))), null);
  assert.equal(r.camadas[0].id, 'upa'); assert.equal(r.semZona, true); assert.equal(r.zona, 21);
  // só pontos: explica
  const pts = await zip(GEO.arquivosShapefile('ARVORES', 'ponto', [N('ID')], [{ atrib: { ID: 1 }, partes: [[[700000, 8600000]]] }], 22));
  assert.throws(() => camadasDoShape(pts, null), /só tem pontos/);
  console.log('mapa-shape ok');
})();
