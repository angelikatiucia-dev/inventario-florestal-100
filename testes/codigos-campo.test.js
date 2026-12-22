// Testes do vínculo entre a lista da equipe e a tabela da SEMA: node testes/codigos-campo.test.js
const { CAMPO, LISTA_CAMPO } = require('../codigos-campo.js');
const assert = require('assert');
const { T, P } = new Function(require('fs').readFileSync(__dirname + '/../especies.js', 'utf8') + '; return { T: TABELA_SEMA, P: ESPECIES_PADRAO };')();
assert.equal(LISTA_CAMPO.length, 182); assert.equal(new Set(LISTA_CAMPO.map(x => x[0])).size, 182);
const L = CAMPO.listaPadrao();
// 3 digitado é o da equipe; "3 - ..." escolhido na lista é o da SEMA
assert.deepEqual(CAMPO.doTexto(L, '3'), { codEsp: 'C3', codCampo: '3', especieFixa: false });
assert.deepEqual(CAMPO.doTexto(L, 'C3 - Angelim pedra (lista da equipe)'), { codEsp: 'C3', codCampo: '3', especieFixa: false });
assert.deepEqual(CAMPO.doTexto(L, '3 - Fava-amargosa (Abarema jupunba)'), { codEsp: '3', codCampo: null, especieFixa: false, especieConferida: true });
assert(!CAMPO.doTexto(L, '3 - Fava-amargosa (Abarema jupunba)', { codEsp: '3' }).especieConferida);
assert.equal(CAMPO.doTexto(L, 'angelim-pedra').codEsp, 'C3'); assert.equal(CAMPO.doTexto(L, '20503').codEsp, '20503');
assert.equal(CAMPO.doTexto(L, 'C999').codEsp, ''); assert.equal(CAMPO.doTexto(L, '').codEsp, '');
// vínculo, troca e desfazer
const a = { codEsp: 'C3', codCampo: '3' }, x = CAMPO.item(L, 3);
assert(!CAMPO.aplicar(L, a)); x.codSema = '100'; assert(CAMPO.aplicar(L, a)); assert.equal(a.codEsp, '100');
x.codSema = '200'; CAMPO.aplicar(L, a); assert.equal(a.codEsp, '200'); x.codSema = null; CAMPO.aplicar(L, a); assert.equal(a.codEsp, 'C3');
// árvore com espécie própria não muda; árvore antiga (sem codCampo) também não
const f = { codEsp: '200', ...CAMPO.doTexto(L, '300 - Outra (Sp)', a) }; assert.deepEqual(f, { codEsp: '300', codCampo: '3', especieFixa: true });
x.codSema = '100'; assert(!CAMPO.aplicar(L, f)); assert(!CAMPO.aplicar(L, { codEsp: '3' })); assert(!CAMPO.aplicar(L, { codEsp: '', pendenteId: true }));
// reimportar o backup do celular não desfaz a decisão, mas aceita correção do campo
assert.equal(CAMPO.mesclar(f, { codEsp: 'C3', codCampo: '3', cap: 200 }).codEsp, '300'); assert.equal(CAMPO.mesclar(f, { codEsp: 'C3', codCampo: '3', cap: 200 }).cap, 200);
assert.equal(CAMPO.mesclar(f, { codEsp: 'C9', codCampo: '9' }).codEsp, 'C9');
assert.equal(CAMPO.mesclar({ codEsp: 'C3', codCampo: '3', codEspAntigo: '3' }, { codEsp: '3' }).codEsp, 'C3');
assert.equal(CAMPO.mesclar({ codEsp: '55', identificadoEm: 'x', pendenteId: false }, { codEsp: '', pendenteId: true }).codEsp, '55');
assert.equal(CAMPO.item(CAMPO.mesclarLista(L, CAMPO.listaPadrao()), 3).codSema, '100');
// proteção no campo antes da decisão
assert(CAMPO.provisoria(L, 124).protegida); assert(CAMPO.provisoria(L, 93).protegida); assert(!CAMPO.provisoria(L, 3).protegida);
// sugestões: grafia parecida e tudo com candidatas, salvo os nomes sem equivalente
const s = (n, k = 8) => CAMPO.sugerir(T, P, n, k);
assert(/Hymenolobium/.test(s('Angelim pedra')[0].cientifico)); assert(s('Quaiquara').length); assert(s('Agelim Macho').length);
const t0 = Date.now(), vazios = LISTA_CAMPO.filter(([, n]) => !s(n).length); console.log('sem sugestão:', vazios.map(v => v.join(' ')).join(', '), '|', Date.now() - t0, 'ms');
assert(vazios.length < 25);
console.log('ok');
