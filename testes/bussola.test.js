// Testes da bússola do mapa: node testes/bussola.test.js
const assert = require('assert'), { BUSSOLA: B } = require('../bussola.js');
const perto = (a, b, tol = 0.01) => assert(Math.abs(B.giro(a, b)) <= tol, `${a} devia ser ${b}`);

// Android: celular deitado, inclinado na mão e em pé, virado para leste (alpha 270)
for (const beta of [0, 40, 80, 90, 110]) perto(B.rumoTela({ absolute: true, alpha: 270, beta, gamma: 0 }), 90);
perto(B.rumoTela({ absolute: true, alpha: 0, beta: 10, gamma: 0 }), 0);
// tela deitada: o alto da tela é o lado direito do aparelho
perto(B.rumoTela({ absolute: true, alpha: 0, beta: 0, gamma: 0 }, 90), 90); perto(B.rumoTela({ absolute: true, alpha: 0, beta: 0, gamma: 0 }, 270), 270);
perto(B.rumoTela({ absolute: true, alpha: 0, beta: 0, gamma: -60 }, 90), 90);
// sensor sem referência ao norte não serve
assert.equal(B.rumoTela({ absolute: false, alpha: 10, beta: 0, gamma: 0 }), null); assert.equal(B.rumoTela({ absolute: true, alpha: null }), null);
// iPhone
perto(B.rumoTela({ webkitCompassHeading: 350 }, 90), 80); assert.equal(B.rumoTela({ webkitCompassHeading: 10, webkitCompassAccuracy: -1 }), null);

// a suavização passa pelo norte sem dar a volta
perto(B.suavizar(350, 10, 0.5), 0); assert.equal(B.suavizar(null, 42), 42); assert.equal(B.giro(350, 10), 20);

// declinação conferida com o WMM2025 (dez/2026)
for (const [lat, lon, d] of [[-11.44, -56.53, -18.85], [-15.6, -56.1, -18.81], [-7.35, -58, -18.14], [-18, -60, -16.02]]) assert(Math.abs(B.declinacao(lat, lon, 2026.98) - d) < 0.4);
assert.equal(B.declinacao(40, -100), 0);
console.log('bussola ok');
