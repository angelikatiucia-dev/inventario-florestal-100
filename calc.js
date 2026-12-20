// Cálculos do inventário 100% e da cubagem — regras da especificação aprovada (19/12/2026).
const CALC = (() => {
  const PI = Math.PI;

  const dap = cap => cap / PI;                         // cm
  const ab = dapCm => PI * dapCm * dapCm / 40000;      // m²
  const vcc = (abM2, h, ff) => abM2 * h * ff;          // m³
  const vsc = v => v * 0.9;                            // desconto de casca 10%

  function volumes(cap, altura, ff) {
    const d = dap(cap), g = ab(d), v = vcc(g, altura, ff);
    return { dap: d, ab: g, vcc: v, vsc: vsc(v) };
  }

  // ---------- UTM <-> geográfica (elipsoide GRS80 / SIRGAS 2000) ----------
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);

  function utmParaGeo(E, N, zona, sul = true) {
    const x = E - 500000, y = sul ? N - 10000000 : N;
    const lon0 = ((zona - 1) * 6 - 180 + 3) * PI / 180;
    const M = y / k0;
    const mu = M / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
    const phi1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
      + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const s = Math.sin(phi1), c = Math.cos(phi1), t = Math.tan(phi1);
    const N1 = a / Math.sqrt(1 - e2 * s * s);
    const T1 = t * t, C1 = ep2 * c * c;
    const R1 = a * (1 - e2) / Math.pow(1 - e2 * s * s, 1.5);
    const D = x / (N1 * k0);
    const lat = phi1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24
      + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = lon0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6
      + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / c;
    return { lat: lat * 180 / PI, lon: lon * 180 / PI };
  }

  function geoParaUtm(latDeg, lonDeg, zona) {
    const lat = latDeg * PI / 180, lon = lonDeg * PI / 180;
    const lon0 = ((zona - 1) * 6 - 180 + 3) * PI / 180;
    const s = Math.sin(lat), c = Math.cos(lat), t = Math.tan(lat);
    const N = a / Math.sqrt(1 - e2 * s * s), T = t * t, C = ep2 * c * c, A = c * (lon - lon0);
    const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * lat
      - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * lat)
      + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * lat)
      - (35 * e2 ** 3 / 3072) * Math.sin(6 * lat));
    const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
    let Nn = k0 * (M + N * t * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24
      + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
    if (latDeg < 0) Nn += 10000000;
    return { E, N: Nn };
  }

  // Posição na faixa -> UTM. X = ao longo da picada a partir do início; Y = lateral.
  // ladoY: +1 = à direita de quem caminha no sentido do azimute, -1 = à esquerda.
  function posicaoNaFaixa(faixa, X, Y, ladoY = 1) {
    const az = faixa.azimute * PI / 180;
    return {
      E: faixa.e0 + X * Math.sin(az) + ladoY * Y * Math.cos(az),
      N: faixa.n0 + X * Math.cos(az) - ladoY * Y * Math.sin(az),
    };
  }

  const distancia = (p, q) => Math.hypot(p.E - q.E, p.N - q.N);

  // -56.12 -> "-56:7:7,542" (formato do ArquivoInventario.csv)
  function gms(dec) {
    const sinal = dec < 0 ? '-' : '';
    let v = Math.abs(dec);
    let g = Math.floor(v), m = Math.floor((v - g) * 60);
    let s = ((v - g) * 60 - m) * 60;
    s = Math.round(s * 1000) / 1000;
    if (s >= 60) { s -= 60; m += 1; }
    if (m >= 60) { m -= 60; g += 1; }
    return `${sinal}${g}:${m}:${s.toFixed(3).replace('.', ',')}`;
  }

  // ---------- Cubagem rigorosa (Huber, seções de 2 m) ----------
  // Igual à planilha "Selecao_20_Arvores_Abatidas_Por_Especie para o FF.xlsx":
  // VR = Σ (π/4)(Di/100)²·2 + (π/4)(CP/100)²·DP ; VC = (π/4)(D1/100)²·comprimento ; FF = VR/VC
  // incluirPonta=false reproduz a planilha aprovada da Faz. São Paulo, cuja fórmula troca DP e CP
  // e na prática não soma a ponta. true = Huber completo com a ponta.
  function cubagem(comprimento, diametros, diamPonta, incluirPonta = false) {
    const ds = diametros.filter(d => d > 0);
    const n = ds.length;
    // Ponta: comprimento menos a posição da última medida (D1, D3... = 2n-1 m), como na planilha aprovada
    const dp = n ? Math.max(0, comprimento - (2 * n - 1)) : 0;
    let vr = ds.reduce((s, d) => s + PI / 4 * (d / 100) ** 2 * 2, 0);
    if (incluirPonta && diamPonta > 0 && dp > 0) vr += PI / 4 * (diamPonta / 100) ** 2 * dp;
    const vc = n ? PI / 4 * (ds[0] / 100) ** 2 * comprimento : 0;
    return { dp, vr, vc, ff: vc ? vr / vc : 0 };
  }

  function estatisticas(valores) {
    const n = valores.length;
    if (!n) return { n: 0, media: 0, dp: 0, cv: 0 };
    const media = valores.reduce((s, v) => s + v, 0) / n;
    const dp = n > 1 ? Math.sqrt(valores.reduce((s, v) => s + (v - media) ** 2, 0) / (n - 1)) : 0;
    return { n, media, dp, cv: media ? dp / media * 100 : 0 };
  }

  return { dap, ab, volumes, utmParaGeo, geoParaUtm, posicaoNaFaixa, distancia, gms, cubagem, estatisticas };
})();

if (typeof module !== 'undefined') module.exports = CALC;
