// Testes da aba Exportar: node testes/exportar.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8'), exp = fs.readFileSync(path.join(__dirname, '../exploracao.js'), 'utf8');
const trecho = (t, ini, fim) => { const i = t.indexOf(ini), f = t.indexOf(fim, i); assert(i >= 0 && f > i, 'trecho não encontrado: ' + ini); return t.slice(i, f); };

(async () => {
  // o clique nunca passa o evento para a função (ele valeria como "só gerar"), e todo erro vira aviso
  const S = { arvores: [], amostras: [{}] }, avisos = [];
  const { exportarCom, resumoColeta } = new Function('S', 'avisar', 'console', trecho(app, 'function resumoColeta', 'function telaExportar') + '; return { exportarCom, resumoColeta };')(S, m => avisos.push(m), { error() {} });
  let args; await exportarCom((...a) => { args = a; })({ type: 'click' }); assert.deepEqual(args, []);
  await exportarCom(async () => { throw new Error('falhou'); })(); assert.match(avisos.pop(), /falhou/);
  args = null; await exportarCom((...a) => { args = a; }, true)(); assert.equal(args, null); assert.match(avisos.pop(), /parcelas/);
  S.arvores.push({}); await exportarCom((...a) => { args = a; }, true)(); assert.deepEqual(args, []);
  assert.equal(resumoColeta({ amostras: Array(13), parcelas: [1] }), '13 árvores de parcelas, 1 parcela'); assert.equal(resumoColeta({}), 'nenhum dado coletado');

  // trilha da equipe do inventário não conta como registro da exploração
  const pend = funcao => new Function('S', 'exFuncao', trecho(exp, 'function exPendentes', 'function exAvisoRede') + '; return exPendentes();')({ trilhas: [{ fim: 'x' }] }, () => funcao);
  assert.equal(pend(''), 0); assert.equal(pend('arraste'), 1);
  console.log('exportar ok');
})();
