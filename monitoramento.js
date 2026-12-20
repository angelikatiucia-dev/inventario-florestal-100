// Monitoramento por satélite da exploração: compara uma imagem de antes com uma de depois e acha a abertura de dossel
// (queda de NDVI/NBR). O que abriu fora da UPA vira alerta de exploração fora do limite.
// Duas fontes: Sentinel-2 L2A (grátis, 10 m, revisita ~5 dias; baixado pelo programa de computador)
// e PlanetScope (pago, ~3 m, quase diário; a usuária baixa o GeoTIFF Analytic SR na conta Planet e importa aqui).

const MON = (() => {
  const PARAMETROS = () => ({ ndviFloresta: 0.6, quedaNdvi: 0.12, quedaNbr: 0.15, bufferM: 300, minAreaM2: 400 });

  // a, b: { red, nir, swir?, nuvem? } Float32Array na mesma grade; upa: Uint8Array (1 = dentro); area: Uint8Array (UPA + faixa em volta)
  function mudanca(g, a, b, upa, area, p = PARAMETROS()) {
    const n = g.nx * g.ny, mud = new Uint8Array(n), ha = g.cel * g.cel / 10000;
    const nd = (x, y) => (x - y) / (x + y);
    let validos = 0, nuvem = 0;
    for (let k = 0; k < n; k++) {
      if (!area[k]) continue;
      if (a.nuvem?.[k] || b.nuvem?.[k] || !(a.red[k] > 0) || !(b.red[k] > 0) || !(a.nir[k] > 0) || !(b.nir[k] > 0)) { nuvem++; continue; }
      validos++;
      const n0 = nd(a.nir[k], a.red[k]), n1 = nd(b.nir[k], b.red[k]);
      if (n0 < p.ndviFloresta) continue;           // só floresta no antes
      let caiu = n0 - n1 >= p.quedaNdvi;
      if (a.swir && b.swir && a.swir[k] > 0 && b.swir[k] > 0) caiu = caiu || nd(a.nir[k], a.swir[k]) - nd(b.nir[k], b.swir[k]) >= p.quedaNbr;
      if (caiu) mud[k] = 1;
    }
    // manchas (8 vizinhos), descartando ruído menor que a área mínima
    const rot = new Int32Array(n), manchas = [], minPx = Math.max(1, Math.round(p.minAreaM2 / (g.cel * g.cel)));
    for (let k0 = 0; k0 < n; k0++) {
      if (!mud[k0] || rot[k0]) continue;
      const pilha = [k0], px = []; rot[k0] = manchas.length + 1;
      while (pilha.length) {
        const k = pilha.pop(), i = k % g.nx, j = (k - i) / g.nx; px.push(k);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
          const kk = jj * g.nx + ii; if (mud[kk] && !rot[kk]) { rot[kk] = rot[k0]; pilha.push(kk); }
        }
      }
      if (px.length < minPx) { px.forEach(k => mud[k] = 0); continue; }
      let sx = 0, sy = 0, fora = 0; for (const k of px) { const i = k % g.nx, j = (k - i) / g.nx; sx += g.x0 + (i + 0.5) * g.cel; sy += g.y0 - (j + 0.5) * g.cel; if (!upa[k]) fora++; }
      manchas.push({ E: sx / px.length, N: sy / px.length, ha: px.length * ha, foraHa: fora * ha, fora: fora / px.length > 0.5 });
    }
    const r = { dentroHa: 0, foraHa: 0, validoPct: validos / Math.max(1, validos + nuvem) * 100 };
    for (let k = 0; k < n; k++) if (mud[k]) { if (upa[k]) r.dentroHa += ha; else r.foraHa += ha; }
    return { mud, manchas: manchas.sort((x, y) => y.foraHa - x.foraHa), resumo: r };
  }
  return { PARAMETROS, mudanca };
})();
if (typeof module !== 'undefined') module.exports = MON;

// ---------- tela (dentro de Exploração → Monitoramento) ----------
const MN = { antes: null, depois: null, g: null, res: null, ocupado: false };

function monGrade() {
  const cam = S.mapa?.camadas?.find(c => c.id === 'upa'); if (!cam) return null;
  const p = { ...MON.PARAMETROS(), ...(S.projeto.monitor || {}) };
  if (!MN.g || MN.gCel !== MN.cel) {
    MN.g = GEO.novaGrade(GEO.limites(cam.feicoes), +S.projeto.zonaUtm, MN.cel || 10, 2500000, p.bufferM + 50); MN.gCel = MN.cel;
    MN.upa = GEO.rasterizarPoligonos(MN.g, cam.feicoes);
    MN.area = GEO.buffer ? GEO.buffer(MN.g, MN.upa, p.bufferM) : new Uint8Array(MN.upa.length).fill(1);
  }
  return MN.g;
}
function monDataInicio() {
  const ab = (S.eventos || []).filter(e => e.tipo === 'abate' && !e.anulado).map(e => e.data).sort()[0];
  const d = ab ? new Date(ab) : new Date(Date.now() - 120 * 864e5); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10);
}

function monTela(el) {
  if (!el) return;
  if (MN.salvo === undefined) { MN.salvo = null; DB.obterConfig('monitoramento').then(r => { MN.salvo = r || null; if (r && el.isConnected) monTela(el); }); }
  const P = S.projeto, p = { ...MON.PARAMETROS(), ...(P.monitor || {}) }, desk = !!window.florestDesktop, salvo = MN.salvo;
  MN.dataAntes = MN.dataAntes || monDataInicio(); MN.dataDepois = MN.dataDepois || new Date().toISOString().slice(0, 10);
  const fonte = (f, nome) => f ? `<b>${esc(nome)}</b> ${esc(f.data || '')} · ${esc(f.fonte)}` : '<i>não carregada</i>';
  el.innerHTML = `
    ${!S.mapa?.camadas?.some(c => c.id === 'upa') ? '<div class="alerta">Carregue o pacote de mapa com a camada da UPA para usar o monitoramento.</div>' : ''}
    <p class="dica">O app compara uma imagem de antes da exploração com uma de depois e marca onde o dossel abriu. O que abriu fora da UPA é alerta de exploração fora do limite. Estradas, esplanadas e clareiras grandes aparecem bem; a queda de uma árvore isolada nem sempre aparece, principalmente nos 10 m do Sentinel-2.</p>
    <details open><summary>Sentinel-2 (grátis, 10 m, a cada ~5 dias)</summary>
      ${desk ? `<div class="linha2"><label>Antes (até)<input type="date" id="mn-da" value="${MN.dataAntes}"></label><label>Depois (até)<input type="date" id="mn-dd" value="${MN.dataDepois}"></label></div>
      <button class="grande" id="mn-s2">Baixar Sentinel-2 e comparar</button>` : '<p class="dica">O download do Sentinel-2 é feito pelo programa de computador (Windows ou Mac).</p>'}
    </details>
    <details><summary>PlanetScope (pago, ~3 m, quase diário)</summary>
      <p class="dica">Na conta Planet (Planet Insights Platform / Planet Explorer), recorte a UPA e baixe duas cenas <b>PlanetScope Analytic Surface Reflectance</b> (4 ou 8 bandas, GeoTIFF): uma de antes e uma de depois da exploração. A imagem "Visual" (RGB) não serve, porque falta o infravermelho.</p>
      <div class="linha2"><label>Imagem de antes (.tif)<input type="file" id="mn-pa" accept=".tif,.tiff"></label><label>Imagem de depois (.tif)<input type="file" id="mn-pd" accept=".tif,.tiff"></label></div>
      <button class="grande" id="mn-planet">Comparar as imagens PlanetScope</button>
    </details>
    <details><summary class="dica">Parâmetros</summary><div class="linha2">
      <label>NDVI mínimo de floresta<input id="mnp-f" type="number" step="0.01" value="${p.ndviFloresta}"></label><label>Queda de NDVI<input id="mnp-q" type="number" step="0.01" value="${p.quedaNdvi}"></label>
      <label>Queda de NBR (Sentinel)<input id="mnp-n" type="number" step="0.01" value="${p.quedaNbr}"></label><label>Faixa em volta da UPA (m)<input id="mnp-b" type="number" value="${p.bufferM}"></label>
      <label>Área mínima da mancha (m²)<input id="mnp-a" type="number" value="${p.minAreaM2}"></label></div></details>
    <div id="mn-prog" class="aviso" hidden></div>
    <div id="mn-res">${salvo ? monHtmlResultado(salvo) : ''}</div>`;
  const salvarPar = async () => { P.monitor = { ndviFloresta: num($('#mnp-f').value), quedaNdvi: num($('#mnp-q').value), quedaNbr: num($('#mnp-n').value), bufferM: num($('#mnp-b').value), minAreaM2: num($('#mnp-a').value) }; MN.g = null; await salvarProjeto(); };
  el.querySelectorAll('[id^="mnp-"]').forEach(i => i.onchange = salvarPar);
  if ($('#mn-s2')) $('#mn-s2').onclick = () => monTarefa('Sentinel-2', async () => {
    MN.dataAntes = $('#mn-da').value; MN.dataDepois = $('#mn-dd').value; MN.cel = 10; MN.g = null; const g = monGrade(); if (!g) throw new Error('Sem a UPA no mapa.');
    const a = await monSentinel(g, MN.dataAntes, false), b = await monSentinel(g, MN.dataDepois, true);
    if (a.data >= b.data) throw new Error(`As duas imagens encontradas são da mesma data (${a.data}). Escolha datas mais distantes.`);
    await monComparar(a, b);
  });
  $('#mn-planet').onclick = () => monTarefa('PlanetScope', async () => {
    const fa = $('#mn-pa').files[0], fd = $('#mn-pd').files[0]; if (!fa || !fd) throw new Error('Escolha as duas imagens.');
    MN.cel = 3; MN.g = null; const g = monGrade(); if (!g) throw new Error('Sem a UPA no mapa.');
    const a = await monPlanet(g, fa), b = await monPlanet(g, fd); await monComparar(a, b);
  });
  const res = $('#mn-res'); res.querySelectorAll('[data-mnkml]').forEach(b => b.onclick = monKml);
}
async function monTarefa(nome, fn) {
  if (MN.ocupado) return avisar('Aguarde a tarefa em andamento.', 'erro');
  MN.ocupado = true; monProg(nome + '…');
  try { await fn(); avisar('Comparação pronta.'); } catch (e) { console.error(e); avisar(nome + ': ' + (e.message || e), 'erro'); }
  finally { MN.ocupado = false; monProg(''); }
}
function monProg(t) { const e = $('#mn-prog'); if (e) { e.textContent = t; e.hidden = !t; } }
const monInflar = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer().then(x => new Uint8Array(x));

// cena Sentinel-2 L2A mais limpa até a data (procura até 4 meses para trás)
async function monSentinel(g, ate, comCor) {
  const baixar_ = async (url, a, b) => (await window.florestDesktop.baixar(url, a, b)).dados, zona = g.zona;
  const B = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/', [lo, la] = GEO.utmParaGeo(g.x0 + g.nx * g.cel / 2, g.y0 - g.ny * g.cel / 2, zona), tiles = GEO.tilesMgrs(la, lo);
  const amostra = []; for (let j = 0; j < g.ny; j += 6) for (let i = 0; i < g.nx; i += 6) if (MN.upa[j * g.nx + i]) amostra.push(GEO.utmParaGeo(g.x0 + (i + 0.5) * g.cel, g.y0 - (j + 0.5) * g.cel, zona));
  const cobre = (c, pt) => c.aneis.some(a => GEO.dentro(pt, a)), cob = cs => amostra.length ? amostra.filter(pt => cs.some(c => cobre(c, pt))).length / amostra.length : 0;
  let melhor = null; const lim = ate.replace(/-/g, '');
  for (let k = 0; k < 4 && !(melhor && melhor.nuvem < 10); k++) {
    const d = new Date(ate + 'T12:00:00'); d.setMonth(d.getMonth() - k); const ano = d.getFullYear(), mes = d.getMonth() + 1, porData = {};
    for (const t of tiles) {
      monProg(`Procurando Sentinel-2 ${t.id} ${mes}/${ano}…`);
      const xml = new TextDecoder().decode(await baixar_(`${B}?list-type=2&prefix=sentinel-s2-l2a-cogs/${t.zona}/${t.banda}/${t.quad}/${ano}/${mes}/&delimiter=/`));
      for (const m of xml.matchAll(/<Prefix>([^<]+_L2A\/)<\/Prefix>/g)) {
        const nome = m[1].split('/').slice(-2)[0], dt = /_(\d{8})_/.exec(nome)[1]; if (dt > lim) continue;
        const c = { prefixo: m[1], nome, tile: t.id, data: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6)}` };
        try { const j = JSON.parse(new TextDecoder().decode(await baixar_(B + c.prefixo + c.nome + '.json'))); c.nuvem = j.properties['eo:cloud_cover']; c.epsg = j.properties['proj:epsg'];
          const ge = j.geometry; c.aneis = ge?.type === 'Polygon' ? [ge.coordinates[0]] : ge?.type === 'MultiPolygon' ? ge.coordinates.map(p => p[0]) : []; } catch { continue; }
        if (amostra.some(pt => cobre(c, pt))) (porData[c.data] = porData[c.data] || []).push(c);
      }
    }
    for (const [dd, cs] of Object.entries(porData)) {
      const x = { d: dd, cs, nuvem: Math.max(...cs.map(c => c.nuvem)), cob: cob(cs) }; if (x.cob < 0.9) continue;
      if (!melhor || x.nuvem < melhor.nuvem - 5 || (Math.abs(x.nuvem - melhor.nuvem) <= 5 && x.d > melhor.d)) melhor = x;
    }
  }
  if (!melhor) throw new Error(`Nenhuma cena Sentinel-2 cobre a UPA até ${ate}.`);
  const bandas = {};
  for (const c of melhor.cs.sort((a, b) => a.nuvem - b.nuvem)) {
    const zt = (c.epsg || 32700 + zona) % 100, transf = (x, y) => { const [lo2, la2] = GEO.utmParaGeo(x, y, zona); return GEO.geoParaUtm(la2, lo2, zt); };
    for (const b of ['B04', 'B08', 'B12', 'SCL', ...(comCor ? ['TCI'] : [])]) {
      monProg(`Baixando Sentinel-2 ${c.tile} ${c.data}: ${b}…`);
      const tif = await GEO.abrirTiff((a, z) => baixar_(B + c.prefixo + b + '.tif', a, z), monInflar);
      const arr = await GEO.amostrarNaGrade(tif, g, transf, b === 'SCL' || b === 'B12' ? 20 : 10);
      if (!bandas[b]) bandas[b] = arr; else arr.forEach((x, s) => { for (let k = 0; k < x.length; k++) if (isNaN(bandas[b][s][k]) || bandas[b][s][k] === 0) bandas[b][s][k] = x[k]; });
    }
  }
  const scl = bandas.SCL[0], nuvem = new Uint8Array(scl.length); for (let k = 0; k < scl.length; k++) nuvem[k] = [3, 8, 9, 10].includes(scl[k]) ? 1 : 0;
  return { fonte: 'Sentinel-2 L2A', data: melhor.d, red: bandas.B04[0], nir: bandas.B08[0], swir: bandas.B12[0], nuvem, cor: bandas.TCI ? { r: bandas.TCI[0], g: bandas.TCI[1], b: bandas.TCI[2], max: 255 } : null };
}

// GeoTIFF PlanetScope Analytic SR (4 bandas: B,G,R,NIR; 8 bandas: ... R = 6ª, NIR = 8ª)
async function monPlanet(g, arquivo) {
  monProg(`Lendo ${arquivo.name}…`);
  const tif = await GEO.abrirTiff(async (a, b) => new Uint8Array(await arquivo.slice(a, b + 1).arrayBuffer()), monInflar);
  const ep = tif.epsg || 0, zona = g.zona;
  const transf = ep === 4326 || ep === 4674 ? (x, y) => GEO.utmParaGeo(x, y, zona)
    : (ep >= 32601 && ep <= 32760) || (ep >= 31965 && ep <= 31985) ? (x, y) => { const zt = ep >= 32601 ? ep % 100 : ep - 31960; if (zt === zona) return [x, y]; const [lo, la] = GEO.utmParaGeo(x, y, zona); return GEO.geoParaUtm(la, lo, zt); }
    : null;
  if (!transf) throw new Error(`Sistema de coordenadas da imagem não reconhecido (EPSG ${ep || '?'}). Use a imagem em UTM ou em graus (WGS 84).`);
  const arr = await GEO.amostrarNaGrade(tif, g, transf, g.cel);
  if (arr.length < 4) throw new Error('A imagem não tem a banda do infravermelho. Baixe a PlanetScope Analytic SR (4 ou 8 bandas), não a Visual.');
  const [ir, in_, ib, ig] = arr.length >= 8 ? [5, 7, 1, 3] : [2, 3, 0, 1];
  const data = (/(\d{8})_/.exec(arquivo.name) || [])[1];
  return { fonte: 'PlanetScope ' + arr.length + ' bandas', data: data ? `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6)}` : arquivo.name, red: arr[ir], nir: arr[in_], cor: { r: arr[ir], g: arr[ig], b: arr[ib], max: 0 } };
}

async function monComparar(a, b) {
  const g = MN.g, p = { ...MON.PARAMETROS(), ...(S.projeto.monitor || {}) };
  monProg('Comparando…'); await new Promise(ok => setTimeout(ok, 20));
  const r = MON.mudanca(g, a, b, MN.upa, MN.area, p);
  // imagem: depois em cor real, abertura em vermelho (fora da UPA) e laranja (dentro), limite da UPA em amarelo
  const cv = document.createElement('canvas'); cv.width = g.nx; cv.height = g.ny; const cx = cv.getContext('2d'), im = cx.createImageData(g.nx, g.ny);
  const cor = b.cor; let mx = cor?.max || 0;
  if (cor && !mx) { const v = []; for (let k = 0; k < cor.r.length; k += 7) if (cor.r[k] > 0) v.push(cor.r[k], cor.g[k], cor.b[k]); v.sort((x, y) => x - y); mx = v[Math.floor(v.length * 0.98)] || 1; }
  for (let k = 0; k < g.nx * g.ny; k++) {
    let R = 30, G = 45, B = 30;
    if (cor && cor.r[k] > 0) { const f = c => Math.min(255, Math.max(0, c / mx * 255)); R = f(cor.r[k]); G = f(cor.g[k]); B = f(cor.b[k]); }
    if (!MN.area[k]) { R *= 0.35; G *= 0.35; B *= 0.35; }
    if (r.mud[k]) { if (MN.upa[k]) { R = 255; G = 150; B = 0; } else { R = 255; G = 0; B = 40; } }
    const i = k * 4; im.data[i] = R; im.data[i + 1] = G; im.data[i + 2] = B; im.data[i + 3] = 255;
  }
  cx.putImageData(im, 0, 0);
  cx.strokeStyle = '#ffd400'; cx.lineWidth = Math.max(1, g.nx / 600);
  for (const f of S.mapa.camadas.find(c => c.id === 'upa').feicoes) for (const parte of f.partes) { cx.beginPath(); parte.forEach(([x, y], i) => { const px = (x - g.x0) / g.cel, py = (g.y0 - y) / g.cel; i ? cx.lineTo(px, py) : cx.moveTo(px, py); }); cx.closePath(); cx.stroke(); }
  // árvores abatidas
  const sit = EXP.situacoes(S.eventos || [], S.toras || []); cx.fillStyle = '#00e5ff';
  for (const t of exArvores()) if (sit[t.id]?.abate && t.E != null) cx.fillRect((t.E - g.x0) / g.cel - 1, (g.y0 - t.N) / g.cel - 1, 3, 3);
  const res = { antes: { fonte: a.fonte, data: a.data }, depois: { fonte: b.fonte, data: b.data }, resumo: r.resumo, manchas: r.manchas.slice(0, 200), img: cv.toDataURL('image/jpeg', 0.85), feitoEm: new Date().toISOString(), cel: g.cel };
  MN.salvo = res; await DB.salvarConfig('monitoramento', res);   // fora do projeto: a imagem é grande e não precisa ir para os celulares
  $('#mn-res').innerHTML = monHtmlResultado(res); $('#mn-res').querySelectorAll('[data-mnkml]').forEach(x => x.onclick = monKml);
}

function monHtmlResultado(r) {
  const fora = r.manchas.filter(m => m.fora);
  return `<h3>Resultado</h3>
    <p class="dica">Antes: ${esc(r.antes.fonte)} ${esc(r.antes.data)} · Depois: ${esc(r.depois.fonte)} ${esc(r.depois.data)} · pixel ${r.cel} m · ${br(r.resumo.validoPct, 0)}% da área com imagem válida (sem nuvem)</p>
    <div class="cartoes"><div><b>${br(r.resumo.dentroHa, 2)}</b>ha abertos na UPA</div><div><b class="${r.resumo.foraHa > 0.1 ? 'ruim' : 'bom'}">${br(r.resumo.foraHa, 2)}</b>ha abertos fora</div><div><b>${fora.length}</b>manchas fora</div></div>
    ${fora.length ? `<div class="erro">Abertura de dossel fora da UPA. Confira em campo e na imagem: pode ser exploração fora do limite, estrada de acesso autorizada, desmate de terceiros ou nuvem não detectada.</div>` : '<div class="aviso">Nenhuma abertura relevante fora da UPA.</div>'}
    <img class="mn-img" src="${r.img}" alt="Comparação">
    <p class="dica">Vermelho: abriu fora da UPA. Laranja: abriu dentro. Amarelo: limite da UPA. Azul: árvores marcadas como abatidas.</p>
    ${fora.length ? `<table class="lista"><tr><th>#</th><th>E</th><th>N</th><th>ha fora</th></tr>${fora.slice(0, 50).map((m, i) => `<tr><td>${i + 1}</td><td>${m.E.toFixed(0)}</td><td>${m.N.toFixed(0)}</td><td>${br(m.foraHa, 3)}</td></tr>`).join('')}</table>
      <button class="grande" data-mnkml="1">Manchas fora da UPA no Google Earth (.kml)</button>` : ''}`;
}
function monKml() {
  const r = MN.salvo; if (!r) return; const z = +S.projeto.zonaUtm;
  const pm = r.manchas.filter(m => m.fora).map((m, i) => { const g = CALC.utmParaGeo(m.E, m.N, z, S.projeto.sul); return `<Placemark><name>Mancha ${i + 1}</name><description>${br(m.foraHa, 3)} ha fora da UPA · ${esc(r.antes.data)} → ${esc(r.depois.data)}</description><Point><coordinates>${g.lon.toFixed(7)},${g.lat.toFixed(7)},0</coordinates></Point></Placemark>`; }).join('');
  baixar(nomeArq('Monitoramento_fora_UPA') + '.kml', `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Abertura fora da UPA</name>${pm}</Document></kml>`, 'application/vnd.google-earth.kml+xml');
}
