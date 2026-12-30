// Mapa offline (tipo Avenza): imagem do projeto, limites, faixas, árvores, GPS ao vivo e trilha.
// Tudo é desenhado em UTM (SIRGAS 2000), o mesmo sistema da imagem e dos shapefiles.

const MAPA = { canvas: null, ctx: null, vista: null, img: null, toques: new Map(), seguir: false };   // vista: { E, N, mpp (m por pixel), rot (giro em radianos) }
const CORES_CAT = { 'Corte': '#ff3b30', 'Remanescente': '#34c759', 'Porta Sementes': '#ffcc00', 'Proibida de corte': '#af52de' };
const CORES_ETAPA = { inventariada: '#ff3b30', abatida: '#ff9500', nao_abatida: '#8e8e93', arrastada: '#007aff', repicada: '#5a3a1a' };

// ---------- faixas a partir das picadas do pacote ----------
function numerarFaixas(pacote, opcoes) {
  const cam = pacote.camadas.find(c => c.id === 'faixas'); if (!cam) return [];
  const rad = Math.PI / 180, dot = (p, v) => p[0] * v[0] + p[1] * v[1];
  const dif = (x, y) => { const d = Math.abs(x - y) % 180; return Math.min(d, 180 - d); };
  const segs = cam.feicoes.flatMap(f => f.partes).filter(p => p.length >= 2).map(p => {
    const a = p[0], b = p[p.length - 1], az = ((Math.atan2(b[0] - a[0], b[1] - a[1]) / rad) + 360) % 180;
    return { a, b, az, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  }).filter(s => s.len > 5);
  // 1) junta segmentos da mesma picada (mesma direção, mesma linha, sem buraco grande)
  const faixas = [];
  for (const sg of segs.sort((x, y) => y.len - x.len)) {
    const hit = faixas.find(f => {
      if (dif(f.az, sg.az) > 4) return false;
      const u = f.u, n = f.n, off = dot([(sg.a[0] + sg.b[0]) / 2, (sg.a[1] + sg.b[1]) / 2], n);
      if (Math.abs(off - f.off) > 12) return false;
      const al = [dot(sg.a, u), dot(sg.b, u)].sort((x, y) => x - y);
      return al[0] < f.max + 400 && al[1] > f.min - 400;
    });
    if (hit) { const al = [dot(sg.a, hit.u), dot(sg.b, hit.u)]; hit.min = Math.min(hit.min, ...al); hit.max = Math.max(hit.max, ...al); }
    else {
      const az = sg.az * rad, u = [Math.sin(az), Math.cos(az)], n = [Math.cos(az), -Math.sin(az)];
      const al = [dot(sg.a, u), dot(sg.b, u)];
      faixas.push({ az: sg.az, u, n, off: dot([(sg.a[0] + sg.b[0]) / 2, (sg.a[1] + sg.b[1]) / 2], n), min: Math.min(...al), max: Math.max(...al) });
    }
  }
  // 2) agrupa faixas vizinhas e paralelas em blocos
  const pai = faixas.map((_, i) => i), raiz = i => pai[i] === i ? i : (pai[i] = raiz(pai[i]));
  const ponto = (f, al) => [f.off * f.n[0] + al * f.u[0], f.off * f.n[1] + al * f.u[1]];
  faixas.forEach((f, i) => faixas.forEach((g, j) => {
    if (j <= i || dif(f.az, g.az) > 10) return;
    const offG = dot(ponto(g, (g.min + g.max) / 2), f.n), alG = [dot(ponto(g, g.min), f.u), dot(ponto(g, g.max), f.u)].sort((x, y) => x - y);
    if (Math.abs(offG - f.off) < 80 && alG[0] < f.max + 100 && alG[1] > f.min - 100) pai[raiz(j)] = raiz(i);
  }));
  const blocos = {};
  faixas.forEach((f, i) => (blocos[raiz(i)] = blocos[raiz(i)] || []).push(f));
  const centro = f => ponto(f, (f.min + f.max) / 2);
  const lista = Object.values(blocos).map(b => ({ b, N: Math.max(...b.map(f => centro(f)[1])), E: Math.min(...b.map(f => centro(f)[0])) }))
    .sort((x, y) => (y.N - x.N) || (x.E - y.E));
  // 3) numera: faixas leste-oeste de norte para sul; norte-sul de oeste para leste
  const ut = pacote.camadas.find(c => c.id === 'ut'), upa = pacote.camadas.find(c => c.id === 'upa');
  const saida = []; let num = 1;
  for (const { b } of lista) {
    const eo = b[0].az > 45 && b[0].az < 135;
    b.sort((x, y) => eo ? centro(y)[1] - centro(x)[1] : centro(x)[0] - centro(y)[0]);
    if (opcoes.ordemInversa) b.reverse();
    for (const f of b) {
      // X = 0 na ponta oeste (faixas leste-oeste) ou norte (faixas norte-sul); opção inverte
      let ini = ponto(f, f.min), az = f.az, fim = ponto(f, f.max);
      const trocar = eo ? ini[0] > fim[0] : ini[1] < fim[1];
      if (trocar !== !!opcoes.inicioInverso) { [ini, fim] = [fim, ini]; az = (az + 180) % 360; }
      saida.push({ upa: numeroDe(upa, centro(f), ['COD_UPA', 'UPA']) || 1, ut: numeroDe(ut, centro(f), ['COD_UT', 'UT', 'NUM_UT']) || 1, faixa: num++,
        e0: +ini[0].toFixed(2), n0: +ini[1].toFixed(2), azimute: +az.toFixed(3), comprimento: Math.round(f.max - f.min) });
    }
  }
  return saida;
}

function dentro(p, anel) {
  let c = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function numeroDe(camada, p, campos) {
  if (!camada) return null;
  const i = camada.feicoes.findIndex(f => f.partes.some(a => dentro(p, a)));
  if (i < 0) return null;
  const at = camada.feicoes[i].atrib; for (const c of campos) if (at[c] != null && at[c] !== '') return +at[c];
  return i + 1;
}

// UTM -> faixa, X e Y (o inverso de CALC.posicaoNaFaixa)
function localizarNaFaixa(E, N) {
  const P = S.projeto, lado = +P.ladoY || 1;
  let melhor = null;
  for (const f of P.faixas) {
    const az = f.azimute * Math.PI / 180, dE = E - f.e0, dN = N - f.n0;
    const x = dE * Math.sin(az) + dN * Math.cos(az), y = lado * (dE * Math.cos(az) - dN * Math.sin(az));
    if (y >= 0 && y <= P.larguraFaixa && x >= -10 && x <= (f.comprimento || 1e9) + 10) {
      const d = Math.abs(y - P.larguraFaixa / 2); if (!melhor || d < melhor.d) melhor = { f, x, y, d };
    }
  }
  return melhor && { upa: melhor.f.upa, ut: melhor.f.ut, faixa: melhor.f.faixa, x: Math.max(0, Math.round(melhor.x)), y: Math.round(melhor.y) };
}

// ---------- trilha ----------
const TRILHA = { ativa: null, wake: null };
async function iniciarTrilha() {
  TRILHA.ativa = { id: uid(), nome: `Trilha ${new Date().toLocaleString('pt-BR')}`, equipe: S.sessao.equipe, coletor: S.usuario?.login, inicio: new Date().toISOString(), pontos: [] };
  await DB.salvar('trilhas', TRILHA.ativa); S.trilhas.push(TRILHA.ativa);
  try { TRILHA.wake = await navigator.wakeLock?.request('screen'); } catch (e) { /* sem wake lock */ }
  iniciarGps(); telaMapa();
}
async function pararTrilha() {
  if (!TRILHA.ativa) return;
  TRILHA.ativa.fim = new Date().toISOString(); await DB.salvar('trilhas', TRILHA.ativa);
  avisar(`Trilha salva: ${TRILHA.ativa.pontos.length} pontos, ${br(comprimentoTrilha(TRILHA.ativa) / 1000, 2)} km.`);
  TRILHA.ativa = null; try { await TRILHA.wake?.release(); } catch (e) { } TRILHA.wake = null; telaMapa();
}
function registrarPontoTrilha(g) {
  const t = TRILHA.ativa; if (!t || g.prec > 30) return;
  const ult = t.pontos[t.pontos.length - 1];
  if (ult) { const a = CALC.geoParaUtm(ult[0], ult[1], +S.projeto.zonaUtm), b = CALC.geoParaUtm(g.lat, g.lon, +S.projeto.zonaUtm); if (CALC.distancia(a, b) < 3) return; }
  t.pontos.push([+g.lat.toFixed(7), +g.lon.toFixed(7), Date.now(), g.prec]);
  if (t.pontos.length % 5 === 0) DB.salvar('trilhas', t);
}
function comprimentoTrilha(t) {
  let s = 0; for (let i = 1; i < t.pontos.length; i++) {
    const a = CALC.geoParaUtm(t.pontos[i - 1][0], t.pontos[i - 1][1], 21), b = CALC.geoParaUtm(t.pontos[i][0], t.pontos[i][1], 21); s += CALC.distancia(a, b);
  } return s;
}

// ---------- navegação até uma árvore (distância, rumo e bússola) ----------
const NAV = { alvo: null, rumo: null, chegou: false };
function navegarAte(id) {
  NAV.alvo = id; NAV.chegou = false; S.mapaSel = id; MAPA.seguir = true;
  const a = S.arvores.find(x => x.id === id), r = a && calcular(a);
  if (r?.calc) MAPA.vista = { ...(MAPA.vista || {}), E: r.calc.E, N: r.calc.N, mpp: 0.8 };
  ligarBussola(); mostrarAba('mapa');
}
function ligarBussola() {
  if (NAV.bussola) return; NAV.bussola = true;
  const ao = e => {
    const h = BUSSOLA.rumoTela(e, screen.orientation?.angle ?? window.orientation ?? 0); if (h == null) return;
    NAV.filtro = BUSSOLA.suavizar(NAV.filtro, h);
    const v = (NAV.filtro + (S.gps ? BUSSOLA.declinacao(S.gps.lat, S.gps.lon) : 0) + 360) % 360;
    if (NAV.rumo != null && Math.abs(BUSSOLA.giro(NAV.rumo, v)) < 1) return;   // só redesenha quando a direção muda
    NAV.rumo = v; if ($('#m-nav')) { navAtualizar(); mostrarDirecao(); }
  };
  if (!NAV.ouvindo) { NAV.ouvindo = true; addEventListener('deviceorientationabsolute', ao); addEventListener('deviceorientation', e => { if (e.webkitCompassHeading != null) ao(e); }); }
  // o iPhone só libera a bússola depois de um toque: se negar agora, tenta de novo no próximo toque no mapa
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then(x => { NAV.bussola = x === 'granted'; }).catch(() => { NAV.bussola = false; });
}
// Direção para onde a pessoa está virada (0 = norte): bússola do aparelho ou, sem ela, o rumo do GPS andando.
const direcaoAtual = () => NAV.rumo ?? S.gps?.curso ?? null;
// Seta do ponto do GPS. Fica por cima do mapa, para girar sem redesenhar a imagem.
function mostrarDirecao() {
  const el = $('#m-eu'), v = MAPA.vista, c = MAPA.canvas; if (!el) return;
  el.hidden = !S.gps || !v || !c; if (el.hidden) return;
  const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm), a = (u.E - v.E) / v.mpp, b = (v.N - u.N) / v.mpp, co = Math.cos(v.rot || 0), si = Math.sin(v.rot || 0), d = direcaoAtual();
  el.classList.toggle('sem-direcao', d == null);
  el.style.transform = `translate(${a * co - b * si + c.clientWidth / 2}px, ${a * si + b * co + c.clientHeight / 2}px) rotate(${(d || 0) + (v.rot || 0) * 180 / Math.PI}deg)`;
  const t = $('#m-rumo'); if (t) t.textContent = d != null ? ` · virado para ${CARDEAIS[Math.round(d / 45) % 8]} (${Math.round(d) % 360}°)` : navigator.maxTouchPoints ? ' · sem bússola: a seta aparece quando você anda' : '';
}
const CARDEAIS = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
function navAtualizar() {
  const el = $('#m-nav'); if (!el) return;
  const a = NAV.alvo && S.arvores.find(x => x.id === NAV.alvo), r = a && calcular(a);
  if (!a || !r?.calc) { el.innerHTML = ''; el.hidden = true; return; }
  el.hidden = false;
  if (!S.gps) { el.innerHTML = `<div><b>Indo até a plaqueta ${a.plaqueta}</b> · esperando o GPS… <button class="link" id="m-navfim">parar</button></div>`; $('#m-navfim').onclick = navParar; return; }
  const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm), dE = r.calc.E - u.E, dN = r.calc.N - u.N, d = Math.hypot(dE, dN);
  const az = (Math.atan2(dE, dN) * 180 / Math.PI + 360) % 360, seta = NAV.rumo != null ? (az - NAV.rumo + 360) % 360 : az + (MAPA.vista?.rot || 0) * 180 / Math.PI;
  if (d <= Math.max(8, S.gps.prec) && !NAV.chegou) { NAV.chegou = true; navigator.vibrate?.([200, 100, 200]); }
  el.innerHTML = `<div class="nav-seta" style="transform:rotate(${seta.toFixed(0)}deg)">➤</div>
    <div class="nav-txt"><b>Plaqueta ${a.plaqueta}</b> · ${esc(especie(a.codEsp)?.nome || '')} · ${esc(a.categoria)}<br>
      <span class="nav-dist">${d < 1000 ? d.toFixed(0) + ' m' : br(d / 1000, 2) + ' km'}</span> rumo ${az.toFixed(0)}° (${CARDEAIS[Math.round(az / 45) % 8]})${NAV.rumo == null ? ' <small>(seta aponta para o norte do mapa; sem bússola)</small>' : ''}<br>
      <small>GPS ±${S.gps.prec} m</small>${NAV.chegou ? '<div class="aviso">Você chegou. Confira o número da plaqueta na árvore.</div>' : ''}</div>
    <button class="link" id="m-navfim">parar</button>`;
  $('#m-navfim').onclick = navParar;
}
function navParar() { NAV.alvo = null; NAV.chegou = false; navAtualizar(); desenhar(); }

// ---------- KMZ (zip sem compressão) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipar(arquivos) {
  const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
  for (const { nome, dados } of arquivos) {
    const n = enc.encode(nome), d = typeof dados === 'string' ? enc.encode(dados) : dados, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, c, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, pos, true);
    central.push(new Uint8Array(ch.buffer), n); pos += 30 + n.length + d.length;
  }
  const tam = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22)); fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tam, true); fim.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], { type: 'application/vnd.google-earth.kmz' });
}

function exportarKmz() {
  const P = S.projeto, z = +P.zonaUtm;
  const geo = ([E, N]) => { const g = CALC.utmParaGeo(E, N, z, P.sul); return `${g.lon.toFixed(7)},${g.lat.toFixed(7)},0`; };
  const estilos = `<Style id="trilha"><LineStyle><color>ff00ffff</color><width>3</width></LineStyle></Style>
    ${CATEGORIAS.map(c => `<Style id="c${c.tipo}"><IconStyle><color>${{ 1: 'ff3b30ff', 6: 'ff59c734', 3: 'ff00ccff', 2: 'ffde52af' }[c.tipo]}</color><scale>0.6</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>`).join('')}
    <Style id="amostra"><IconStyle><color>ffbec700</color><scale>0.6</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_square.png</href></Icon></IconStyle></Style>
    <Style id="foto"><IconStyle><color>ff952dff</color><Icon><href>http://maps.google.com/mapfiles/kml/shapes/camera.png</href></Icon></IconStyle></Style>
    <Style id="faixa"><LineStyle><color>ffffffff</color><width>1</width></LineStyle></Style>`;
  const trilhas = S.trilhas.filter(t => t.pontos.length > 1).map(t => `<Placemark><name>${esc(t.nome)}</name><description>${esc(t.equipe || '')} · ${br(comprimentoTrilha(t) / 1000, 2)} km</description><styleUrl>#trilha</styleUrl>
    <LineString><tessellate>1</tessellate><coordinates>${t.pontos.map(p => `${p[1]},${p[0]},0`).join(' ')}</coordinates></LineString></Placemark>`).join('\n');
  const arvores = [...S.arvores].sort((a, b) => a.plaqueta - b.plaqueta).map(a => { const r = calcular(a); if (!r.geo) return '';
    return `<Placemark><name>${a.plaqueta}</name><styleUrl>#c${categoria(a.categoria)?.tipo}</styleUrl><description>${esc(a.pendenteId ? 'A confirmar' : especie(a.codEsp)?.nome)} | ${a.categoria} | CAP ${a.cap} | H ${a.altura}</description><Point><coordinates>${r.geo.lon.toFixed(7)},${r.geo.lat.toFixed(7)},0</coordinates></Point></Placemark>`; }).join('\n');
  const amostras = amostrasNoMapa().map(({ a, p, pos }) => `<Placemark><name>P${esc(p.numero)}-${esc(a.plaqueta)}</name><styleUrl>#amostra</styleUrl><description>${esc(nomeAmostra(a))} | ${a.cap != null ? `CAP ${a.cap} | H ${a.altura}` : a.sf === 9 ? 'morta' : SAIDAS[a.saida] || 'falta medir'}${a.x != null && a.y != null ? ` | X ${a.x} Y ${a.y}` : ''}</description><Point><coordinates>${pos.geo.lon.toFixed(7)},${pos.geo.lat.toFixed(7)},0</coordinates></Point></Placemark>`).join('\n');
  const faixas = P.faixas.map(f => { const az = f.azimute * Math.PI / 180, fim = [f.e0 + f.comprimento * Math.sin(az), f.n0 + f.comprimento * Math.cos(az)];
    return `<Placemark><name>Faixa ${f.faixa}</name><styleUrl>#faixa</styleUrl><LineString><coordinates>${geo([f.e0, f.n0])} ${geo(fim)}</coordinates></LineString></Placemark>`; }).join('\n');
  const fotos = S.fotosMapa.map((f, i) => `<Placemark><name>${esc(f.tipo)}</name><styleUrl>#foto</styleUrl><description><![CDATA[<img src="fotos/foto_${i + 1}.jpg" width="480"><br>${esc(f.obs || '')}<br>${new Date(f.data).toLocaleString('pt-BR')} · ${esc(f.equipe || '')}${f.faixa ? ` · UT ${f.ut} faixa ${f.faixa} X ${f.x} Y ${f.y}` : ''}]]></description><Point><coordinates>${f.lon.toFixed(7)},${f.lat.toFixed(7)},0</coordinates></Point></Placemark>`).join('\n');
  const kml = `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${esc(P.imovel || 'Inventário')}</name>${estilos}
    <Folder><name>Trilhas</name>${trilhas}</Folder><Folder><name>Árvores</name>${arvores}</Folder><Folder><name>Árvores das parcelas</name>${amostras}</Folder><Folder><name>Faixas</name>${faixas}</Folder><Folder><name>Fotos</name>${fotos}</Folder></Document></kml>`;
  const bin = src => Uint8Array.from(atob(src.split(',')[1]), c => c.charCodeAt(0));
  const blob = zipar([{ nome: 'doc.kml', dados: kml }, ...S.fotosMapa.map((f, i) => ({ nome: `fotos/foto_${i + 1}.jpg`, dados: bin(f.img) }))]);
  baixar(nomeArq('Trilhas_Arvores') + '.kmz', blob, 'application/vnd.google-earth.kmz');
}

// ---------- desenho ----------
function vistaInicial() {
  const m = S.mapa; let xs = [], ys = [];
  if (m?.imagem) { xs.push(m.imagem.x0, m.imagem.x0 + m.imagem.w * m.imagem.px); ys.push(m.imagem.y0, m.imagem.y0 - m.imagem.h * m.imagem.px); }
  const foco = m?.camadas.find(c => c.id === 'upa') || m?.camadas[0];
  if (foco) { xs = []; ys = []; foco.feicoes.forEach(f => f.partes.forEach(p => p.forEach(([x, y]) => { xs.push(x); ys.push(y); }))); }
  if (!xs.length) {   // sem pacote de mapa: enquadra o que já foi coletado, ou a posição do GPS
    const z = +S.projeto.zonaUtm, pts = [...S.arvores.map(a => calcular(a).calc), ...amostrasNoMapa().map(x => x.pos)].filter(Boolean);
    if (!pts.length && S.gps) pts.push(CALC.geoParaUtm(S.gps.lat, S.gps.lon, z));
    if (!pts.length) return { E: 0, N: 0, mpp: 1 };
    for (const p of pts) { xs.push(p.E - 30, p.E + 30); ys.push(p.N - 30, p.N + 30); }
  }
  const c = MAPA.canvas, w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  return { E: (Math.max(...xs) + Math.min(...xs)) / 2, N: (Math.max(...ys) + Math.min(...ys)) / 2, mpp: Math.max(w / c.clientWidth, h / c.clientHeight) * 1.1 };
}

function desenhar() {
  const c = MAPA.canvas; if (!c || !c.isConnected) return;
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
  const g = MAPA.ctx, v = MAPA.vista; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#20301f'; g.fillRect(0, 0, W, H);
  const co = Math.cos(v.rot || 0), si = Math.sin(v.rot || 0);
  const pt = (E, N) => { const a = (E - v.E) / v.mpp, b = (v.N - N) / v.mpp; return [a * co - b * si + W / 2, a * si + b * co + H / 2]; };
  const m = S.mapa;
  if (m?.imagem && MAPA.img?.complete) {
    const im = m.imagem; g.save(); g.translate(W / 2, H / 2); g.rotate(v.rot || 0);
    g.drawImage(MAPA.img, (im.x0 - v.E) / v.mpp, (v.N - im.y0) / v.mpp, im.w * im.px / v.mpp, im.h * im.px / v.mpp); g.restore();
  }
  const caminho = (pts, fechar) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(...pt(x, y)) : g.moveTo(...pt(x, y))); if (fechar) g.closePath(); };
  for (const cam of m?.camadas || []) {
    if (cam.id === 'faixas' || S.camadasOcultas?.[cam.id]) continue;
    g.strokeStyle = cam.cor; g.lineWidth = cam.id === 'imovel' ? 3 : cam.id === 'upa' ? 2.5 : 1.5;
    cam.feicoes.forEach(f => f.partes.forEach(p => { caminho(p, cam.tipo === 'poligono'); g.stroke(); }));
  }
  // faixas numeradas do projeto (ou as linhas cruas do pacote)
  if (!S.camadasOcultas?.faixas) {
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1; g.fillStyle = '#fff'; g.font = 'bold 12px system-ui';
    g.strokeStyle = 'rgba(255,255,255,.45)';
    m?.camadas.find(c => c.id === 'faixas')?.feicoes.forEach(f => f.partes.forEach(p => { caminho(p); g.stroke(); }));
    g.strokeStyle = 'rgba(255,255,255,.9)';
    S.projeto.faixas.forEach(f => {
      const az = f.azimute * Math.PI / 180, b = [f.e0 + f.comprimento * Math.sin(az), f.n0 + f.comprimento * Math.cos(az)];
      caminho([[f.e0, f.n0], b]); g.stroke();
      if (v.mpp < 6) { const [x, y] = pt(f.e0, f.n0); g.fillText(f.faixa, x - 4, y - 4); }
    });
  }
  // árvores coletadas
  // na exploração, as árvores de corte ganham a cor da etapa (para abater, abatida, na esplanada, repicada, não abatida)
  const explo = !S.camadasOcultas?.exploracao && (S.eventos?.length || S.toras?.length) ? EXP.situacoes(S.eventos || [], S.toras || []) : null;
  MAPA.pontos = [];
  if (!S.camadasOcultas?.arvores) for (const a of S.arvores) {
    const r = calcular(a); if (!r.calc) continue;
    const [x, y] = pt(r.calc.E, r.calc.N), et = explo && a.categoria === 'Corte' ? explo[a.id]?.etapa || 'inventariada' : null;
    MAPA.pontos.push([x, y, a.id]);
    g.fillStyle = a.pendenteId ? '#fff' : et ? CORES_ETAPA[et] : CORES_CAT[a.categoria] || '#fff';
    g.beginPath(); g.arc(x, y, v.mpp < 2 ? 5 : 3, 0, 7); g.fill();
    if (et && et !== 'inventariada') { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    if (S.mapaSel === a.id) { g.strokeStyle = '#00e5ff'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke(); }
    if (v.mpp < 0.8) { g.fillStyle = '#fff'; g.font = '11px system-ui'; g.fillText(a.plaqueta, x + 6, y + 4); }
  }
  // parcelas medidas em campo: a linha início → fim e a largura para o lado do Y
  if (!S.camadasOcultas?.parcelasCampo) for (const p of S.parcelas || []) {
    if (!p.ini) continue;
    const a = CALC.geoParaUtm(p.ini.lat, p.ini.lon, +S.projeto.zonaUtm), b = p.fim ? CALC.geoParaUtm(p.fim.lat, p.fim.lon, +S.projeto.zonaUtm) : a;
    const eixo = eixoParcela(p), canto = (x, y) => { const q = CALC.posicaoNaFaixa(eixo, x, y, +S.projeto.ladoY || 1); return [q.E, q.N]; };
    g.strokeStyle = '#ff9800'; g.lineWidth = 2;
    if (eixo) { const comp = CALC.distancia(a, b); caminho([canto(0, 0), canto(comp, 0), canto(comp, p.largura), canto(0, p.largura)], true); g.fillStyle = 'rgba(255,152,0,.22)'; g.fill(); g.stroke(); }
    else { g.beginPath(); g.arc(...pt(a.E, a.N), 6, 0, 7); g.stroke(); }
    g.fillStyle = '#ff9800'; g.font = 'bold 13px system-ui'; const [x, y] = pt(a.E, a.N); g.fillText('P' + p.numero, x + 6, y - 6);
  }
  // árvores das parcelas (quadrado; o inventário é círculo)
  MAPA.pontosAm = [];
  if (!S.camadasOcultas?.amostras) for (const { a, pos } of amostrasNoMapa()) {
    const [x, y] = pt(pos.E, pos.N), t = v.mpp < 2 ? 5 : 3; MAPA.pontosAm.push([x, y, a.id]);
    g.fillStyle = REMED.saiu(a) || a.saida ? '#8e8e93' : REMED.pendente(a) ? '#ff9500' : '#00c7be'; g.fillRect(x - t, y - t, 2 * t, 2 * t); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(x - t, y - t, 2 * t, 2 * t);
    if (S.mapaSelAm === a.id) { g.strokeStyle = '#00e5ff'; g.lineWidth = 3; g.strokeRect(x - 10, y - 10, 20, 20); }
    if (v.mpp < 0.3) { g.fillStyle = '#fff'; g.font = '11px system-ui'; g.fillText(a.plaqueta, x + 8, y + 4); }
  }
  // fotos
  if (!S.camadasOcultas?.fotos) for (const f of S.fotosMapa) {
    const u = CALC.geoParaUtm(f.lat, f.lon, +S.projeto.zonaUtm), [x, y] = pt(u.E, u.N);
    g.fillStyle = '#ff2d95'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fillRect(x - 6, y - 5, 12, 10); g.strokeRect(x - 6, y - 5, 12, 10);
  }
  // trilhas
  for (const t of S.trilhas) {
    if (t.pontos.length < 2 || (S.camadasOcultas?.trilhas && t !== TRILHA.ativa)) continue;
    g.strokeStyle = t === TRILHA.ativa ? '#00e5ff' : '#ffeb3b'; g.lineWidth = 3;
    caminho(t.pontos.map(p => { const u = CALC.geoParaUtm(p[0], p[1], +S.projeto.zonaUtm); return [u.E, u.N]; })); g.stroke();
  }
  // linha de navegação até a árvore escolhida
  if (NAV.alvo && S.gps) {
    const a = S.arvores.find(x => x.id === NAV.alvo), r = a && calcular(a);
    if (r?.calc) { const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm); g.setLineDash([8, 6]); g.strokeStyle = '#00e5ff'; g.lineWidth = 3; caminho([[u.E, u.N], [r.calc.E, r.calc.N]]); g.stroke(); g.setLineDash([]); }
  }
  // GPS
  if (S.gps) {
    const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm), [x, y] = pt(u.E, u.N);
    g.fillStyle = 'rgba(0,122,255,.18)'; g.beginPath(); g.arc(x, y, Math.max(6, S.gps.prec / v.mpp), 0, 7); g.fill();
  }
  mostrarDirecao();
  // bússola: mostra o norte e volta para ele ao tocar
  const bus = $('#m-norte i'); if (bus) bus.style.transform = `rotate(${(v.rot || 0) * 180 / Math.PI}deg)`;
  // escala
  const alvo = 100 * v.mpp, passo = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(s => s >= alvo / 2) || 5000;
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(8, H - 28, passo / v.mpp + 16, 22); g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(16, H - 12); g.lineTo(16 + passo / v.mpp, H - 12); g.stroke(); g.fillStyle = '#fff'; g.font = '11px system-ui';
  g.fillText(passo >= 1000 ? passo / 1000 + ' km' : passo + ' m', 18, H - 16);
}

function atualizarInfoMapa() {
  const el = $('#m-info'); if (!el) return;
  if (!S.gps) { el.innerHTML = S.gpsErro ? `<span class="alerta">GPS: ${esc(S.gpsErro)}</span>` : 'Buscando GPS…'; return; }
  const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm), loc = localizarNaFaixa(u.E, u.N);
  S.posicaoFaixa = loc;
  el.innerHTML = `<div>${loc ? `UT <b>${loc.ut}</b> · Faixa <b>${loc.faixa}</b> · X <b>${loc.x}</b> m · Y <b>${loc.y}</b> m` : 'Fora das faixas cadastradas'}</div>
    <div class="dica">GPS ±${S.gps.prec} m · ${u.E.toFixed(0)} E ${u.N.toFixed(0)} N<span id="m-rumo"></span>${TRILHA.ativa ? ` · gravando: ${TRILHA.ativa.pontos.length} pts, ${br(comprimentoTrilha(TRILHA.ativa), 0)} m` : ''}</div>`;
  $('#m-coletar').disabled = !loc; mostrarDirecao();
}

function aoMudarGps() {
  if (S.gps) registrarPontoTrilha(S.gps);
  if (!MAPA.canvas?.isConnected) return;
  if (MAPA.seguir && S.gps) { const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm); MAPA.vista.E = u.E; MAPA.vista.N = u.N; }
  atualizarInfoMapa(); navAtualizar(); desenhar();
}

// ---------- tela ----------
function telaMapa() {
  const el = $('#aba-mapa');
  // sem o pacote de mapa, a tela funciona do mesmo jeito, só sem a imagem e os limites
  el.innerHTML = `
    ${S.mapa ? '' : `<div class="aviso">Sem a imagem do projeto neste aparelho. As árvores coletadas aparecem mesmo assim. Para ver imagem, limites e faixas, carregue o pacote de mapa (.txt) ou o shape (.zip): <input type="file" id="m-pacote" multiple></div>`}
    <div class="mapa-barra">
      <button id="m-trilha" class="${TRILHA.ativa ? 'gravando' : ''}">${TRILHA.ativa ? '■ Parar trilha' : '● Gravar trilha'}</button>
      <button id="m-seguir" class="${MAPA.seguir ? 'sel' : ''}">◎ Seguir</button>
      <button id="m-tudo">⤢</button><button id="m-mais">+</button><button id="m-menos">−</button>
    </div>
    <div id="m-nav" class="m-nav" hidden></div>
    <div class="mapa-caixa"><canvas id="m-canvas"></canvas>
      <div id="m-eu" hidden><svg viewBox="-30 -30 60 60"><path class="feixe" d="M0 0 L-15 -27 A31 31 0 0 1 15 -27 Z"/><path class="seta" d="M0 -23 L9 -8 A12 12 0 1 1 -9 -8 Z"/><circle r="4"/></svg></div>
      <button id="m-norte" title="Voltar o norte para cima"><i><b>N</b>▲</i></button>
      <button id="m-centro" title="Voltar para a minha posição, com o norte para cima">⌖ Centralizar</button></div>
    <div id="m-info" class="calc"></div>
    <p class="dica">${S.arvores.length} árvores do inventário (círculo) · ${amostrasNoMapa().length} árvores das parcelas (quadrado; laranja = falta remedir). Toque numa árvore para ver os dados.</p>
    ${S.eventos?.length || S.toras?.length ? `<div class="legenda-explo">${[['inventariada', 'para abater'], ['abatida', 'abatida'], ['arrastada', 'na esplanada'], ['repicada', 'repicada'], ['nao_abatida', 'não abatida']].map(([k, t]) => `<span><i style="background:${CORES_ETAPA[k]}"></i>${t}</span>`).join('')}</div>` : ''}
    <div id="m-arv"></div>
    <div class="linha2 mapa-acoes">
      <label class="botao-foto">📷 Foto aqui<input id="m-foto" type="file" accept="image/*" capture="environment" hidden></label>
      <button class="principal" id="m-coletar" disabled>Coletar árvore aqui</button>
    </div>
    <div class="linha2"><select id="m-tipofoto">${['Vista geral', 'Árvore', 'Trilha / picada', 'Esplanada', 'Estrada', 'Curso d\'água / APP', 'Ocorrência', 'Outro'].map(t => `<option>${t}</option>`).join('')}</select>
      <input id="m-obsfoto" placeholder="observação da foto (opcional)"></div>
    <div id="m-fotosel"></div>
    <details class="camadas"><summary>Camadas e trilhas</summary>
      ${[...((S.mapa?.camadas || []).map(c => [c.id, c.nome])), ['arvores', 'Árvores do inventário'], ['amostras', 'Árvores das parcelas'], ['exploracao', 'Situação da exploração'], ['fotos', 'Fotos'], ['parcelasCampo', 'Parcelas medidas'], ['trilhas', 'Trilhas salvas']].map(([id, nome]) =>
        `<label class="confirma"><input type="checkbox" data-cam="${id}" ${S.camadasOcultas?.[id] ? '' : 'checked'}> ${esc(nome)}</label>`).join('')}
      <p class="dica">${S.trilhas.length} trilhas, ${br(S.trilhas.reduce((s, t) => s + comprimentoTrilha(t), 0) / 1000, 2)} km no total.</p>
      <button class="grande" id="m-kmz">Exportar trilhas e árvores (.kmz)</button>
    </details>`;
  MAPA.canvas = $('#m-canvas'); MAPA.ctx = MAPA.canvas.getContext('2d');
  if ($('#m-pacote')) $('#m-pacote').onchange = importarPacoteMapa;
  if (S.mapa?.imagem && (!MAPA.img || MAPA.img.src !== S.mapa.imagem.src)) { MAPA.img = new Image(); MAPA.img.onload = desenhar; MAPA.img.src = S.mapa.imagem.src; }
  if (!MAPA.vista) MAPA.vista = vistaInicial();
  ligarBussola();
  ligarGestos(MAPA.canvas);
  $('#m-trilha').onclick = () => TRILHA.ativa ? pararTrilha() : iniciarTrilha();
  $('#m-seguir').onclick = () => { MAPA.seguir = !MAPA.seguir; $('#m-seguir').classList.toggle('sel', MAPA.seguir); aoMudarGps(); };
  $('#m-tudo').onclick = () => { MAPA.seguir = false; MAPA.vista = vistaInicial(); telaMapa(); };
  $('#m-norte').onclick = () => { MAPA.vista.rot = 0; desenhar(); navAtualizar(); };
  $('#m-centro').onclick = centralizarMapa;
  $('#m-mais').onclick = () => { MAPA.vista.mpp /= 1.6; desenhar(); };
  $('#m-menos').onclick = () => { MAPA.vista.mpp *= 1.6; desenhar(); };
  $('#m-kmz').onclick = exportarKmz;
  $('#m-foto').onchange = async e => {
    if (!S.gps) return avisar('Aguarde o GPS para marcar a foto no mapa.', 'erro');
    const loc = S.posicaoFaixa || {};
    for (const f of e.target.files) {
      const foto = { id: uid(), tipo: $('#m-tipofoto').value, obs: $('#m-obsfoto').value, img: await reduzirFoto(f), lat: S.gps.lat, lon: S.gps.lon, prec: S.gps.prec,
        ut: loc.ut ?? null, faixa: loc.faixa ?? null, x: loc.x ?? null, y: loc.y ?? null, equipe: S.sessao.equipe, coletor: S.usuario?.login, data: new Date().toISOString() };
      await DB.salvar('fotos', foto); S.fotosMapa.push(foto);
    }
    $('#m-obsfoto').value = ''; avisar('Foto salva no ponto do GPS.'); desenhar();
  };
  el.querySelectorAll('[data-cam]').forEach(i => i.onchange = () => { S.camadasOcultas = { ...S.camadasOcultas, [i.dataset.cam]: !i.checked }; desenhar(); });
  $('#m-coletar').onclick = () => {
    const l = S.posicaoFaixa; if (!l) return;
    S.editando = null;
    S.rascunho = { id: uid(), criadoEm: new Date().toISOString(), upa: l.upa, ut: l.ut, faixa: l.faixa, x: l.x, y: l.y, plaqueta: proximaPlaqueta() };
    mostrarAba('coleta');
  };
  requestAnimationFrame(() => { desenhar(); atualizarInfoMapa(); navAtualizar(); if (S.mapaSel && window.exTocarArvoreMapa) window.exTocarArvoreMapa(S.mapaSel); });
}
function mostrarAmostraNoMapa(id) {
  const el = $('#m-arv'), a = S.amostras.find(x => x.id === id), p = a && S.parcelas.find(x => x.id === a.parcelaId); if (!el || !p) return;
  const q = posicaoAmostra(a, p);
  el.innerHTML = `<div class="calc"><b>Parcela ${esc(p.numero)} · árvore ${esc(a.plaqueta)}</b> ${esc(nomeAmostra(a))}<br>${a.sf === 9 ? 'Morta' : a.saida ? SAIDAS[a.saida] : REMED.pendente(a) ? `Falta medir${(q0 => q0 ? ` · antes CAP ${br(q0.cap)} · H ${br(q0.altura)}` : '')(anteriorDe(a))}` : `CAP ${br(a.cap)} · H ${br(a.altura)}`}${a.x != null && a.y != null ? ` · X ${br(a.x)} · Y ${br(a.y)}` : ''}<br>
    <small>Posição por ${q.origem}: ${q.geo.lat.toFixed(6)}, ${q.geo.lon.toFixed(6)}</small> <button class="link" id="m-amed">${REMED.pendente(a) ? 'medir' : 'editar'}</button></div>`;
  $('#m-amed').onclick = () => { S.parcelaAtual = p.id; S.amostraEditando = a; mostrarAba('parcelas'); scrollTo(0, 0); };
}
function verParcelaNoMapa(p) {
  const pts = amostrasNoMapa().filter(x => x.p.id === p.id).map(x => x.pos), z = +S.projeto.zonaUtm;
  for (const q of [p.ini, p.fim]) if (q) pts.push(CALC.geoParaUtm(q.lat, q.lon, z));
  if (!pts.length) return avisar('A parcela ainda não tem coordenada.', 'erro');
  const xs = pts.map(q => q.E), ys = pts.map(q => q.N), lado = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 20);
  MAPA.seguir = false; MAPA.vista = { E: (Math.max(...xs) + Math.min(...xs)) / 2, N: (Math.max(...ys) + Math.min(...ys)) / 2, mpp: lado * 1.3 / 340 };
  mostrarAba('mapa');
}
// toque curto numa árvore: abre a ficha dela (dados do inventário e situação da exploração)
function tocarNoMapa(x, y) {
  ligarBussola();
  let melhor = null;
  for (const [px, py, id] of MAPA.pontos || []) { const d = Math.hypot(px - x, py - y); if (d < 22 && (!melhor || d < melhor.d)) melhor = { d, id }; }
  let am = null;
  for (const [px, py, id] of MAPA.pontosAm || []) { const d = Math.hypot(px - x, py - y); if (d < 22 && (!am || d < am.d)) am = { d, id }; }
  if (am && (!melhor || am.d < melhor.d)) { S.mapaSel = null; S.mapaSelAm = am.id; mostrarAmostraNoMapa(am.id); desenhar(); return; }
  S.mapaSelAm = null;
  if (melhor && window.exTocarArvoreMapa) { window.exTocarArvoreMapa(melhor.id); desenhar(); }
}

// Centralizar: volta para a posição do GPS com o norte para cima; sem GPS, mostra o mapa inteiro.
function centralizarMapa() {
  ligarBussola();
  if (S.gps) { const u = CALC.geoParaUtm(S.gps.lat, S.gps.lon, +S.projeto.zonaUtm); MAPA.vista = { ...MAPA.vista, E: u.E, N: u.N, rot: 0 }; }
  else { MAPA.vista = vistaInicial(); avisar('Sem GPS: mostrando o mapa inteiro.'); }
  desenhar(); navAtualizar();
}

// Leva o ponto que estava em (x0, y0) na tela para (x1, y1), aplicando zoom e giro. É o que prende o mapa aos dedos.
function moverVista(v, W, H, [x0, y0], [x1, y1], zoom = 1, giro = 0) {
  const solo = (x, y, mpp, rot) => { const a = x - W / 2, b = y - H / 2, c = Math.cos(rot), s = Math.sin(rot); return [(a * c + b * s) * mpp, (a * s - b * c) * mpp]; };
  const r0 = v.rot || 0, [e0, n0] = solo(x0, y0, v.mpp, r0), mpp = Math.min(500, Math.max(0.05, v.mpp * zoom)), rot = Math.atan2(Math.sin(r0 + giro), Math.cos(r0 + giro)), [e1, n1] = solo(x1, y1, mpp, rot);
  v.E += e0 - e1; v.N += n0 - n1; v.mpp = mpp; v.rot = rot;
}

function ligarGestos(c) {
  const v = () => MAPA.vista;
  let quadro = 0; const redesenhar = () => { if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; desenhar(); }); };   // um desenho por quadro: não engasga no celular
  const soltarSeguir = () => { if (MAPA.seguir) { MAPA.seguir = false; $('#m-seguir')?.classList.remove('sel'); } };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); MAPA.toques.set(e.pointerId, { x: e.clientX, y: e.clientY }); MAPA.inicioToque = MAPA.toques.size === 1 ? { x: e.clientX, y: e.clientY, t: Date.now() } : null; };
  c.onpointerup = c.onpointercancel = e => {
    const i = MAPA.inicioToque; MAPA.toques.delete(e.pointerId); MAPA.inicioToque = null;
    if (MAPA.giro && Math.abs(v().rot || 0) < 0.07) { v().rot = 0; redesenhar(); }   // quase no norte: encaixa
    MAPA.giro = null;
    if (e.type === 'pointerup' && i && Math.hypot(e.clientX - i.x, e.clientY - i.y) < 8 && Date.now() - i.t < 600) { const r = c.getBoundingClientRect(); tocarNoMapa(e.clientX - r.left, e.clientY - r.top); }
  };
  c.onpointermove = e => {
    const ant = MAPA.toques.get(e.pointerId); if (!ant) return;
    const r = c.getBoundingClientRect(), W = c.clientWidth, H = c.clientHeight;
    // dois dedos: arrasta, dá zoom e gira ao mesmo tempo, em volta do ponto entre os dedos
    const par = () => { const [a, b] = [...MAPA.toques.values()]; return { m: [(a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top], d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), ang: Math.atan2(b.y - a.y, b.x - a.x) }; };
    const antes = MAPA.toques.size === 2 ? par() : null;
    MAPA.toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (MAPA.toques.size === 1) moverVista(v(), W, H, [ant.x - r.left, ant.y - r.top], [e.clientX - r.left, e.clientY - r.top]);
    else if (antes) {
      const dep = par(), da = Math.atan2(Math.sin(dep.ang - antes.ang), Math.cos(dep.ang - antes.ang)), g = MAPA.giro ||= { soma: 0, livre: false };
      g.soma += da; const giro = g.livre ? da : 0; if (Math.abs(g.soma) > 0.12) g.livre = true;   // só gira depois de uns 7°, para o zoom comum não entortar
      moverVista(v(), W, H, antes.m, dep.m, antes.d / dep.d, giro);
    } else return;
    if (!MAPA.inicioToque || Math.hypot(e.clientX - MAPA.inicioToque.x, e.clientY - MAPA.inicioToque.y) >= 8) soltarSeguir();
    redesenhar();
  };
  c.onwheel = e => { e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY; const r = c.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top]; moverVista(v(), c.clientWidth, c.clientHeight, p, p, Math.exp(Math.max(-1, Math.min(1, d * 0.002)))); redesenhar(); }; // trackpad: proporcional e com limites
}

async function importarPacoteMapa(e) {
  try {
    if ([...e.target.files].some(f => /\.(zip|shp|shx|dbf|prj|cpg|sbn|sbx)$/i.test(f.name))) await importarShapeMapa(e.target);
    else await aplicarPacoteMapa(lerPacote(await lerArquivoTexto(e.target)));
  } catch (err) { console.error(err); avisar(err.message, 'erro'); }
  e.target.value = '';   // deixa escolher o mesmo arquivo de novo
}

// ---------- shapefile direto no mapa do projeto (AEP do desmate, UPA, picadas, imóvel...) ----------
// A AEP ocupa o lugar da UPA: é ela que centraliza o mapa e que o monitoramento e o pós-inventário usam.
function papelNoMapa(c) {
  const n = abSem(c.nome);
  if (c.tipo === 'poligono' && (/(^|[^A-Z])AEP([^A-Z]|$)/.test(n) || (/DESMAT|SUPRESS/.test(n) && !c.campos.includes('COD_DESMAT')))) return 'aep';
  const p = abPapel(c);
  return p === 'faixas' && c.tipo === 'poligono' ? 'outra' : p;   // a numeração das faixas usa a linha da picada
}
// Camadas lidas do shapefile -> camadas do mapa em UTM. Devolve também o que ficou de fora.
function camadasDoShape(lidas, zonaAtual) {
  const cheias = lidas.filter(c => c.feicoes.length), desenho = cheias.filter(c => c.tipo !== 'ponto');
  if (!desenho.length) throw new Error(cheias.length ? 'Este shape só tem pontos. Aqui entram a área (AEP, UPA, imóvel) e as linhas (picadas, estradas).' : 'O shape está vazio: não tem nenhuma área desenhada.');
  const semZona = desenho.some(c => !c.crs.geo && !c.crs.zona);
  const geo = desenho.find(c => c.crs.geo);
  const zona = zonaAtual || desenho.find(c => c.crs.zona)?.crs.zona || (geo && GEO.zonaDe(geo.feicoes[0].partes[0][0][0]));
  const usar = desenho.map(c => ({ ...GEO.paraUtm(c, zona || +S.projeto.zonaUtm), papel: papelNoMapa(c) }));
  // um polígono só, com nome que o app não conhece: é a área do projeto
  const pol = usar.filter(c => c.tipo === 'poligono');
  if (pol.length === 1 && pol[0].papel === 'outra' && !/FAIXA|PICADA/.test(abSem(pol[0].nome))) pol[0].papel = 'aep';
  const camadas = [];
  for (const c of usar) {
    const aep = c.papel === 'aep', id = aep ? 'upa' : c.papel === 'outra' ? 'shape:' + c.nome : c.papel;
    const [, nome, , cor] = AB_PAPEIS.find(x => x[0] === (aep ? 'upa' : c.papel));
    let cam = camadas.find(x => x.id === id && x.tipo === c.tipo);
    if (!cam) camadas.push(cam = { id, nome: aep ? 'AEP (área do projeto)' : c.papel === 'outra' ? c.nome : nome, tipo: c.tipo, cor, origem: 'shapefile', feicoes: [] });
    for (const f of c.feicoes) {
      // a mesma área em UTM e em graus, ou repetida em outra pasta, entra uma vez só
      const b = GEO.limites([f]), igual = cam.feicoes.some(x => x.partes.length === f.partes.length && GEO.limites([x]).every((v, i) => Math.abs(v - b[i]) < 1));
      if (!igual) cam.feicoes.push({ atrib: f.atrib, partes: f.partes });
    }
  }
  return { camadas, zona: zona || +S.projeto.zonaUtm, semZona, pontos: cheias.length - desenho.length };
}
// Faixas das picadas, na ordem em que o shape já numera (campo FAIXA), para bater com a ficha de campo.
function faixasDoShape(mapa) {
  const cam = mapa.camadas.find(c => c.id === 'faixas'), normal = numerarFaixas(mapa, {}); if (!cam) return normal;
  const acertos = lista => lista.filter(f => {
    const az = f.azimute * Math.PI / 180, m = [f.e0 + f.comprimento / 2 * Math.sin(az), f.n0 + f.comprimento / 2 * Math.cos(az)];
    const perto = cam.feicoes.map(x => { const p = x.partes[0], q = p[p.length - 1]; return { x, d: Math.hypot((p[0][0] + q[0]) / 2 - m[0], (p[0][1] + q[1]) / 2 - m[1]) }; }).sort((a, b) => a.d - b.d)[0];
    return abNum(abAtrib(perto.x.atrib, 'FAIXA', 'NUM_FAIXA', 'COD_FAIXA')) === f.faixa;
  }).length;
  const inversa = numerarFaixas(mapa, { ordemInversa: true });
  return acertos(inversa) > acertos(normal) ? inversa : normal;
}
async function importarShapeMapa(input) {
  const lidas = GEO.lerShapefiles(await abLerArquivos(input));
  if (!lidas.length) throw new Error('Não achei o arquivo .shp. Escolha o .zip do shape ou selecione juntos o .shp, o .dbf e o .prj.');
  const centro = cams => { const l = GEO.limites((cams.find(c => c.id === 'upa') || cams[0]).feicoes); return [(l[0] + l[2]) / 2, (l[1] + l[3]) / 2]; };
  let r = camadasDoShape(lidas, S.mapa?.zona), dist = 0;
  if (S.mapa?.camadas?.length) { const a = centro(S.mapa.camadas), b = centro(r.camadas); dist = Math.hypot(a[0] - b[0], a[1] - b[1]) / 1000; }
  const outraArea = !S.mapa?.camadas?.length || dist > 30;
  if (outraArea) {
    if (S.mapa && !confirm(`Este shape fica${dist ? ` a ${Math.round(dist)} km do` : ' fora do'} mapa atual (${S.mapa.nome}). Trocar o mapa e as faixas deste aparelho pelo mapa novo? Os dados já coletados (${resumoColeta(S)}) continuam aqui: faça o backup em Exportar antes de começar outra fazenda.`)) return;
    r = camadasDoShape(lidas, null);
  }
  const nome = input.files[0].name.replace(/\.[^.]+$/, '');
  const mapa = outraArea ? { tipo: 'pacote-mapa', versao: 1, nome, zona: r.zona, sul: true, camadas: r.camadas }
    : { ...S.mapa, camadas: [...S.mapa.camadas.filter(c => !r.camadas.some(n => n.id === c.id)), ...r.camadas] };
  S.mapa = mapa; await DB.salvarConfig('mapa', mapa); MAPA.vista = null; MAPA.img = null;
  S.projeto.zonaUtm = mapa.zona || r.zona;
  if (outraArea || r.camadas.some(c => c.id === 'faixas')) S.projeto.faixas = faixasDoShape(mapa);
  await salvarProjeto();
  const area = r.camadas.find(c => c.id === 'upa'), ha = area && area.feicoes.reduce((s, f) => s + GEO.areaFeicao(f), 0) / 10000;
  mostrarAba('mapa');
  avisar(`No mapa: ${r.camadas.map(c => c.nome).join(', ')}.${ha ? ` Área: ${br(ha, 2)} ha.` : ''}${r.camadas.some(c => c.id === 'faixas') ? ` ${S.projeto.faixas.length} faixas.` : ''}${r.pontos ? ' Os pontos não entram por aqui.' : ''}${r.semZona ? ` Sem o arquivo .prj, usei a zona UTM ${r.zona}: confira a posição.` : ''}`);
}
async function aplicarPacoteMapa(p) {
  if (p.tipo !== 'pacote-mapa') throw new Error('Arquivo não é um pacote de mapa.');
  S.mapa = p; await DB.salvarConfig('mapa', p); MAPA.vista = null;
  if (p.zona) S.projeto.zonaUtm = p.zona;
  if (!S.projeto.imovel) S.projeto.imovel = p.nome;
  S.projeto.faixas = numerarFaixas(p, {});   // cada mapa novo gera as faixas dele
  await salvarProjeto();
  avisar(`Mapa carregado: ${p.nome}. ${S.projeto.faixas.length} faixas.`); mostrarAba('mapa');
}
