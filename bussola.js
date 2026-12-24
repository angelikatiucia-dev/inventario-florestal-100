// Bússola do mapa: direção para onde a pessoa está virada, a partir dos sensores do celular.
const BUSSOLA = (() => {
  const rad = Math.PI / 180, volta = g => ((g % 360) + 360) % 360;
  const giro = (de, para) => volta(para - de + 180) - 180;   // menor giro entre dois rumos, de -180 a 180

  // Rumo magnético do alto da tela, com o celular deitado, inclinado ou em pé. angulo = giro da tela (0, 90, 180, 270).
  function rumoTela(e, angulo = 0) {
    if (e.webkitCompassHeading != null) return e.webkitCompassHeading < 0 || e.webkitCompassAccuracy < 0 ? null : volta(e.webkitCompassHeading + angulo);
    if (!e.absolute || e.alpha == null) return null;
    const a = e.alpha * rad, b = (e.beta || 0) * rad, g = (e.gamma || 0) * rad, t = angulo * rad;
    const x = [Math.cos(a) * Math.cos(g) - Math.sin(a) * Math.sin(b) * Math.sin(g), Math.sin(a) * Math.cos(g) + Math.cos(a) * Math.sin(b) * Math.sin(g)];   // lado direito do aparelho, no chão (leste, norte)
    const y = [-Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b)];   // alto do aparelho
    const costas = [-Math.cos(a) * Math.sin(g) - Math.sin(a) * Math.sin(b) * Math.cos(g), -Math.sin(a) * Math.sin(g) + Math.cos(a) * Math.sin(b) * Math.cos(g)];   // para onde a câmera olha: vale quando o celular está em pé
    const v = [0, 1].map(i => Math.cos(t) * y[i] + Math.sin(t) * x[i] + costas[i]);
    return Math.hypot(...v) < 0.05 ? null : volta(Math.atan2(v[0], v[1]) / rad);
  }
  const suavizar = (antes, novo, peso = 0.2) => antes == null ? novo : volta(antes + giro(antes, novo) * peso);

  // Declinação magnética (graus, negativa = oeste): ajuste do modelo mundial WMM2025 para o Brasil, com erro de até 0,4 grau.
  // Em Mato Grosso passa de 15 graus: sem ela a seta não bate com o mapa.
  const K = [-20.01, -9.05, 6.747, 0.378, -0.992, 0.092, -0.796, 5.886, 0.574, -0.212, 0.25, 4.184, 0.426, -0.329, 0.118, -1.543, -0.857, -0.224, -0.233, 0.121, 0.251];
  function declinacao(lat, lon, ano = Date.now() / 31557600000 + 1970) {
    if (lat < -34 || lat > 6 || lon < -74 || lon > -34) return 0;
    const a = (lat + 14) / 20, b = (lon + 54) / 20, c = ano - 2027; let s = 0, k = 0;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6 - i; j++) s += K[k++] * a ** i * b ** j;
    return s + c * (-0.084 + 0.035 * a + 0.175 * b);
  }
  return { rumoTela, suavizar, giro, declinacao };
})();

if (typeof module !== 'undefined') module.exports = { BUSSOLA };
