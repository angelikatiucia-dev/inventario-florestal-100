// Biblioteca de dados geográficos do módulo de Planejamento (versão de computador).
// Sem dependências: ZIP, shapefile (ler e gravar), KML, GeoTIFF/COG por partes (HTTP Range),
// grade de análise em UTM, rasterização, buffers, vetorização, declividade, drenagem e caminho de menor custo.
// Funciona no navegador/Electron e no Node (testes).

const GEO = (() => {
  const RAD = Math.PI / 180;

  // ---------------- UTM (SIRGAS 2000 ≈ WGS 84, elipsoide GRS 80) ----------------
  const A = 6378137, F = 1 / 298.257222101, E2 = F * (2 - F), K0 = 0.9996;
  function geoParaUtm(lat, lon, zona) {
    zona = zona || Math.floor((lon + 180) / 6) + 1;
    const l0 = ((zona - 1) * 6 - 180 + 3) * RAD, la = lat * RAD, lo = lon * RAD;
    const ep2 = E2 / (1 - E2), N = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2), T = Math.tan(la) ** 2, C = ep2 * Math.cos(la) ** 2, AA = Math.cos(la) * (lo - l0);
    const M = A * ((1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256) * la - (3 * E2 / 8 + 3 * E2 ** 2 / 32 + 45 * E2 ** 3 / 1024) * Math.sin(2 * la)
      + (15 * E2 ** 2 / 256 + 45 * E2 ** 3 / 1024) * Math.sin(4 * la) - (35 * E2 ** 3 / 3072) * Math.sin(6 * la));
    const E = K0 * N * (AA + (1 - T + C) * AA ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * AA ** 5 / 120) + 500000;
    let Nn = K0 * (M + N * Math.tan(la) * (AA * AA / 2 + (5 - T + 9 * C + 4 * C * C) * AA ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * AA ** 6 / 720));
    if (lat < 0) Nn += 10000000;
    return [E, Nn];
  }
  function utmParaGeo(E, Nn, zona, sul = true) {
    const ep2 = E2 / (1 - E2), x = E - 500000, y = sul ? Nn - 10000000 : Nn, l0 = ((zona - 1) * 6 - 180 + 3) * RAD;
    const M = y / K0, mu = M / (A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256)), e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
    const N1 = A / Math.sqrt(1 - E2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep2 * Math.cos(p1) ** 2, R1 = A * (1 - E2) / (1 - E2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * K0);
    const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lon = l0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
    return [lon / RAD, lat / RAD];
  }
  const zonaDe = lon => Math.floor((lon + 180) / 6) + 1;

  // ---------------- ZIP (ler: deflate via função injetada; gravar: sem compressão) ----------------
  async function lerZip(bytes, inflarRaw) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let fim = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    if (fim < 0) throw new Error('Arquivo .zip inválido.');
    const n = dv.getUint16(fim + 10, true); let p = dv.getUint32(fim + 16, true);
    const saida = {};
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const metodo = dv.getUint16(p + 10, true), tamC = dv.getUint32(p + 20, true), lN = dv.getUint16(p + 28, true), lX = dv.getUint16(p + 30, true), lC = dv.getUint16(p + 32, true), ofs = dv.getUint32(p + 42, true);
      const flag = dv.getUint16(p + 8, true), nomeB = b.subarray(p + 46, p + 46 + lN);
      const nome = (flag & 0x800) ? new TextDecoder().decode(nomeB) : decodificarCp437(nomeB);
      p += 46 + lN + lX + lC;
      if (nome.endsWith('/') || /(^|\/)__MACOSX\//.test(nome) || /(^|\/)\._/.test(nome)) continue; // lixo do compactador do Mac
      const ini = ofs + 30 + dv.getUint16(ofs + 26, true) + dv.getUint16(ofs + 28, true), dados = b.subarray(ini, ini + tamC);
      saida[nome] = metodo === 0 ? dados : metodo === 8 ? await inflarRaw(dados) : null;
    }
    return saida;
  }
  function decodificarCp437(b) { // nomes de arquivo no zip do Windows (acentos)
    const t = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
    let s = ''; for (const c of b) s += c < 128 ? String.fromCharCode(c) : t[c - 128]; return s;
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function gravarZip(arquivos) { // [{nome, dados: Uint8Array|string}]
    const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
    for (const a of arquivos) {
      const nome = enc.encode(a.nome), d = typeof a.dados === 'string' ? enc.encode(a.dados) : a.dados, crc = crc32(d);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nome.length, true);
      partes.push(new Uint8Array(h.buffer), nome, d);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nome.length, true); c.setUint32(42, pos, true);
      central.push(new Uint8Array(c.buffer), nome);
      pos += 30 + nome.length + d.length;
    }
    const tamC = central.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22));
    f.setUint32(0, 0x06054b50, true); f.setUint16(8, arquivos.length, true); f.setUint16(10, arquivos.length, true); f.setUint32(12, tamC, true); f.setUint32(16, pos, true);
    return juntar([...partes, ...central, new Uint8Array(f.buffer)]);
  }
  function juntar(lista) { const t = new Uint8Array(lista.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of lista) { t.set(x, p); p += x.length; } return t; }

  // ---------------- Shapefile ----------------
  // Camada: { nome, tipo: 'poligono'|'linha'|'ponto', crs: {geo:true}|{zona}, campos:[nomes], feicoes:[{atrib, partes:[[[x,y],...]]}] }
  function lerDbf(b, cpg) {
    if (!b || b.length < 32) return { campos: [], registros: [] };
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), n = dv.getUint32(4, true), hl = dv.getUint16(8, true), rl = dv.getUint16(10, true);
    const utf8 = /utf-?8/i.test(cpg || ''), dec = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252');
    const campos = []; let i = 32;
    while (i < hl - 1 && b[i] !== 0x0D) { campos.push({ nome: dec.decode(b.subarray(i, i + 11)).replace(/\0.*$/, ''), tipo: String.fromCharCode(b[i + 11]), tam: b[i + 16] }); i += 32; }
    const registros = [];
    for (let r = 0; r < n; r++) {
      const o = hl + r * rl; if (o + rl > b.length) break;
      let p = o + 1; const at = {};
      for (const c of campos) {
        let v = dec.decode(b.subarray(p, p + c.tam)).trim(); p += c.tam;
        if (c.tipo === 'N' || c.tipo === 'F') v = v === '' ? null : +v;
        at[c.nome] = v;
      }
      registros.push(at);
    }
    return { campos: campos.map(c => c.nome), registros };
  }
  function lerShp(b) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), tipo = dv.getInt32(32, true), geoms = [];
    let p = 100;
    while (p + 8 <= b.length) {
      const len = dv.getInt32(p + 4, false) * 2, c = p + 8; p = c + len;
      const t = dv.getInt32(c, true);
      if (t === 0) { geoms.push(null); continue; }
      if (t === 1 || t === 11 || t === 21) { geoms.push([[[dv.getFloat64(c + 4, true), dv.getFloat64(c + 12, true)]]]); continue; }
      if (t === 8 || t === 18 || t === 28) { const np = dv.getInt32(c + 36, true), pts = []; for (let k = 0; k < np; k++) pts.push([dv.getFloat64(c + 40 + k * 16, true), dv.getFloat64(c + 48 + k * 16, true)]); geoms.push(pts.map(x => [x])); continue; }
      const nP = dv.getInt32(c + 36, true), nPts = dv.getInt32(c + 40, true), idx = [];
      for (let k = 0; k < nP; k++) idx.push(dv.getInt32(c + 44 + k * 4, true));
      idx.push(nPts); const base = c + 44 + nP * 4, partes = [];
      for (let k = 0; k < nP; k++) { const pts = []; for (let j = idx[k]; j < idx[k + 1]; j++) pts.push([dv.getFloat64(base + j * 16, true), dv.getFloat64(base + 8 + j * 16, true)]); partes.push(pts); }
      geoms.push(partes);
    }
    const nomeTipo = [3, 13, 23].includes(tipo) ? 'linha' : [5, 15, 25].includes(tipo) ? 'poligono' : 'ponto';
    return { tipo: nomeTipo, geoms };
  }
  function crsDePrj(prj, bbox) {
    if (prj) {
      const m = /UTM[_ ]?zone[_ ]?(\d+)\s*([NS])?/i.exec(prj) || /UTM.{0,10}?(\d{2})\s*([NS])/i.exec(prj);
      if (/^\s*PROJCS/i.test(prj) && m) return { zona: +m[1], sul: (m[2] || 'S').toUpperCase() === 'S' };
      const cm = /Central_Meridian["',\s]+(-?[\d.]+)/i.exec(prj);
      if (/^\s*PROJCS/i.test(prj) && cm) return { zona: Math.round((+cm[1] + 183) / 6), sul: true };
      if (/^\s*GEOGCS/i.test(prj)) return { geo: true };
    }
    return bbox && Math.abs(bbox[0]) <= 180 && Math.abs(bbox[1]) <= 90 ? { geo: true } : { zona: null, sul: true };
  }
  // arquivos: { 'X.shp': bytes, 'X.dbf': bytes, ... } -> lista de camadas
  function lerShapefiles(arquivos) {
    const grupos = {};
    for (const [nome, dados] of Object.entries(arquivos)) {
      const m = /^(.*)\.(shp|dbf|prj|cpg)$/i.exec(nome); if (!m || !dados) continue;
      const base = m[1]; (grupos[base] = grupos[base] || {})[m[2].toLowerCase()] = dados;
    }
    const camadas = [];
    for (const [base, g] of Object.entries(grupos)) {
      if (!g.shp) continue;
      const txt = x => x ? new TextDecoder('latin1').decode(x) : '';
      const s = lerShp(g.shp), d = lerDbf(g.dbf, txt(g.cpg));
      const feicoes = s.geoms.map((partes, i) => partes ? { atrib: d.registros[i] || {}, partes } : null).filter(Boolean);
      const bbox = feicoes.length ? limites(feicoes) : null;
      camadas.push({ nome: base.split('/').pop(), caminho: base, tipo: s.tipo, crs: crsDePrj(txt(g.prj), bbox), campos: d.campos, feicoes });
    }
    return camadas;
  }

  function gravarDbf(campos, registros) { // campos: [{nome, tipo:'C'|'N'|'D', tam, dec}]
    const enc = s => { const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); o[i] = c < 256 ? c : 63; } return o; }; // latin1
    const hl = 32 + 32 * campos.length + 1, rl = 1 + campos.reduce((s, c) => s + c.tam, 0);
    const b = new Uint8Array(hl + rl * registros.length + 1), dv = new DataView(b.buffer), hoje = new Date();
    b[0] = 3; b[1] = hoje.getFullYear() - 1900; b[2] = hoje.getMonth() + 1; b[3] = hoje.getDate();
    dv.setUint32(4, registros.length, true); dv.setUint16(8, hl, true); dv.setUint16(10, rl, true);
    campos.forEach((c, i) => { const o = 32 + i * 32; b.set(enc(c.nome.slice(0, 10)), o); b[o + 11] = c.tipo.charCodeAt(0); b[o + 16] = c.tam; b[o + 17] = c.dec || 0; });
    b[hl - 1] = 0x0D;
    registros.forEach((r, k) => {
      let o = hl + k * rl; b[o++] = 0x20;
      for (const c of campos) {
        let v = r[c.nome]; let s;
        if (c.tipo === 'N') s = v == null || v === '' || isNaN(v) ? ''.padStart(c.tam) : (+v).toFixed(c.dec || 0).slice(0, c.tam).padStart(c.tam);
        else if (c.tipo === 'D') s = (v || '').toString().replace(/\D/g, '').slice(0, 8).padEnd(8);
        else s = String(v ?? '').normalize('NFC').slice(0, c.tam).padEnd(c.tam);
        b.set(enc(s), o); o += c.tam;
      }
    });
    b[b.length - 1] = 0x1A;
    return b;
  }
  // feições em coordenadas do CRS de saída. tipo: 'poligono' | 'linha' | 'ponto'
  function gravarShp(tipo, feicoes) {
    const t = tipo === 'poligono' ? 5 : tipo === 'linha' ? 3 : 1;
    const regs = feicoes.map(f => {
      if (t === 1) { const [x, y] = f.partes[0][0], r = new DataView(new ArrayBuffer(20)); r.setInt32(0, 1, true); r.setFloat64(4, x, true); r.setFloat64(12, y, true); return { r: new Uint8Array(r.buffer), bb: [x, y, x, y] }; }
      const partes = f.partes, nPts = partes.reduce((s, p) => s + p.length, 0), r = new DataView(new ArrayBuffer(44 + 4 * partes.length + 16 * nPts));
      const bb = limites([f]);
      r.setInt32(0, t, true); bb.forEach((v, i) => r.setFloat64(4 + i * 8, v, true)); r.setInt32(36, partes.length, true); r.setInt32(40, nPts, true);
      let k = 0; partes.forEach((p, i) => { r.setInt32(44 + i * 4, k, true); k += p.length; });
      let o = 44 + 4 * partes.length; for (const [x, y] of partes.flat()) { r.setFloat64(o, x, true); r.setFloat64(o + 8, y, true); o += 16; }
      return { r: new Uint8Array(r.buffer), bb };
    });
    const bbT = regs.length ? regs.reduce((t, r) => [Math.min(t[0], r.bb[0]), Math.min(t[1], r.bb[1]), Math.max(t[2], r.bb[2]), Math.max(t[3], r.bb[3])], [Infinity, Infinity, -Infinity, -Infinity]) : [0, 0, 0, 0];
    const cab = (tamBytes) => { const h = new DataView(new ArrayBuffer(100)); h.setInt32(0, 9994, false); h.setInt32(24, tamBytes / 2, false); h.setInt32(28, 1000, true); h.setInt32(32, t, true); bbT.forEach((v, i) => h.setFloat64(36 + i * 8, v, true)); return new Uint8Array(h.buffer); };
    const shpPartes = [], shxPartes = []; let pos = 100;
    regs.forEach((g, i) => {
      const h = new DataView(new ArrayBuffer(8)); h.setInt32(0, i + 1, false); h.setInt32(4, g.r.length / 2, false);
      const x = new DataView(new ArrayBuffer(8)); x.setInt32(0, pos / 2, false); x.setInt32(4, g.r.length / 2, false);
      shpPartes.push(new Uint8Array(h.buffer), g.r); shxPartes.push(new Uint8Array(x.buffer)); pos += 8 + g.r.length;
    });
    return { shp: juntar([cab(pos), ...shpPartes]), shx: juntar([cab(100 + 8 * regs.length), ...shxPartes]) };
  }
  const prjUtm = zona => `PROJCS["SIRGAS_2000_UTM_Zone_${zona}S",GEOGCS["GCS_SIRGAS_2000",DATUM["D_SIRGAS_2000",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",10000000.0],PARAMETER["Central_Meridian",${(zona - 1) * 6 - 180 + 3}.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]`;
  const PRJ_GEO = 'GEOGCS["GCS_SIRGAS_2000",DATUM["D_SIRGAS_2000",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';
  // grava uma camada (coordenadas UTM da zona) como conjunto de arquivos do shapefile
  function arquivosShapefile(nome, tipo, campos, feicoes, zona) {
    const { shp, shx } = gravarShp(tipo, feicoes);
    return [{ nome: nome + '.shp', dados: shp }, { nome: nome + '.shx', dados: shx }, { nome: nome + '.dbf', dados: gravarDbf(campos, feicoes.map(f => f.atrib)) },
      { nome: nome + '.prj', dados: prjUtm(zona) }, { nome: nome + '.cpg', dados: 'ISO-8859-1' }];
  }

  // ---------------- KML (linhas e polígonos, para estradas existentes etc.) ----------------
  function lerKml(texto) {
    const feicoes = [], tiposVistos = new Set();
    const re = /<Placemark[\s\S]*?<\/Placemark>/g; let m;
    while ((m = re.exec(texto))) {
      const pm = m[0], nome = (/<name>([\s\S]*?)<\/name>/.exec(pm) || [])[1] || '';
      const coords = [...pm.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)].map(c => c[1].trim().split(/\s+/).map(t => t.split(',').map(Number)).filter(p => p.length >= 2 && !isNaN(p[0])).map(p => [p[0], p[1]]));
      if (!coords.length) continue;
      const tipo = /<Polygon/.test(pm) ? 'poligono' : /<LineString/.test(pm) ? 'linha' : 'ponto'; tiposVistos.add(tipo);
      feicoes.push({ atrib: { NOME: nome.replace(/<!\[CDATA\[|\]\]>/g, '').trim() }, partes: coords, tipo });
    }
    const tipo = tiposVistos.has('linha') ? 'linha' : tiposVistos.has('poligono') ? 'poligono' : 'ponto';
    return { nome: 'kml', tipo, crs: { geo: true }, campos: ['NOME'], feicoes: feicoes.filter(f => f.tipo === tipo) };
  }

  // camada -> coordenadas UTM da zona do projeto
  function paraUtm(camada, zona) {
    if (camada.crs?.geo) return { ...camada, crs: { zona, sul: true }, feicoes: camada.feicoes.map(f => ({ ...f, partes: f.partes.map(p => p.map(([x, y]) => geoParaUtm(y, x, zona))) })) };
    if (camada.crs?.zona && camada.crs.zona !== zona) return { ...camada, crs: { zona, sul: true }, feicoes: camada.feicoes.map(f => ({ ...f, partes: f.partes.map(p => p.map(([x, y]) => { const [lo, la] = utmParaGeo(x, y, camada.crs.zona, camada.crs.sul !== false); return geoParaUtm(la, lo, zona); })) })) };
    return camada;
  }

  // ---------------- medidas vetoriais ----------------
  const areaAnel = a => { let s = 0; for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += (a[j][0] + a[i][0]) * (a[j][1] - a[i][1]); return s / 2; }; // >0: horário (y para cima)
  const areaFeicao = f => Math.abs(f.partes.reduce((s, p) => s + areaAnel(p), 0)); // anéis internos em sentido inverso subtraem
  const comprimento = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };
  function dentro(p, anel) { let c = false; for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) { const [xi, yi] = anel[i], [xj, yj] = anel[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; }
  function limites(feicoes) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const f of feicoes) for (const p of f.partes) for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; }

  // ---------------- grade de análise (UTM) ----------------
  // g = { x0, y0 (canto superior esquerdo), cel, nx, ny, zona }
  function novaGrade(bbox, zona, celMin = 10, maxCelulas = 1500000, margem = 200) {
    const [a, b, c, d] = [bbox[0] - margem, bbox[1] - margem, bbox[2] + margem, bbox[3] + margem];
    let cel = celMin; while (((c - a) / cel) * ((d - b) / cel) > maxCelulas) cel *= 1.25;
    cel = Math.ceil(cel);
    const x0 = Math.floor(a / cel) * cel, y0 = Math.ceil(d / cel) * cel;
    return { x0, y0, cel, nx: Math.ceil((c - x0) / cel), ny: Math.ceil((y0 - b) / cel), zona };
  }
  const centro = (g, i, j) => [g.x0 + (i + 0.5) * g.cel, g.y0 - (j + 0.5) * g.cel];
  const celula = (g, x, y) => [Math.floor((x - g.x0) / g.cel), Math.floor((g.y0 - y) / g.cel)];

  // rasteriza polígonos (par-ímpar por feição, com buracos). valor: número ou função(feição)
  function rasterizarPoligonos(g, feicoes, alvo, valor = 1) {
    const out = alvo || new Uint8Array(g.nx * g.ny);
    for (const f of feicoes) {
      const v = typeof valor === 'function' ? valor(f) : valor; if (v == null) continue;
      const bb = limites([f]); const j0 = Math.max(0, Math.floor((g.y0 - bb[3]) / g.cel)), j1 = Math.min(g.ny - 1, Math.floor((g.y0 - bb[1]) / g.cel));
      for (let j = j0; j <= j1; j++) {
        const y = g.y0 - (j + 0.5) * g.cel, xs = [];
        for (const anel of f.partes) for (let i = 0, k = anel.length - 1; i < anel.length; k = i++) {
          const [xa, ya] = anel[k], [xb, yb] = anel[i];
          if ((ya > y) !== (yb > y)) xs.push(xa + (y - ya) * (xb - xa) / (yb - ya));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const i0 = Math.max(0, Math.ceil((xs[k] - g.x0) / g.cel - 0.5)), i1 = Math.min(g.nx - 1, Math.floor((xs[k + 1] - g.x0) / g.cel - 0.5));
          for (let i = i0; i <= i1; i++) out[j * g.nx + i] = v;
        }
      }
    }
    return out;
  }
  // rasteriza linhas (e pontos) com largura (m)
  function rasterizarLinhas(g, feicoes, alvo, valor = 1, largura = 0) {
    const out = alvo || new Uint8Array(g.nx * g.ny), r = Math.max(0, Math.ceil(largura / 2 / g.cel));
    const pinta = (i, j) => { for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (di * di + dj * dj > r * r + 0.5) continue; const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.nx && b < g.ny) out[b * g.nx + a] = valor; } };
    for (const f of feicoes) for (const p of f.partes) {
      if (p.length === 1) { const [i, j] = celula(g, p[0][0], p[0][1]); pinta(i, j); continue; }
      for (let k = 1; k < p.length; k++) {
        const [x0, y0] = p[k - 1], [x1, y1] = p[k], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (g.cel / 2)));
        for (let s = 0; s <= n; s++) { const [i, j] = celula(g, x0 + (x1 - x0) * s / n, y0 + (y1 - y0) * s / n); pinta(i, j); }
      }
    }
    return out;
  }
  // distância (m) até a célula marcada mais próxima — transformada exata (Felzenszwalb) em 2 passadas
  function distancia(g, mascara) {
    const { nx, ny } = g, INF = 1e20, d = new Float64Array(nx * ny);
    for (let k = 0; k < d.length; k++) d[k] = mascara[k] ? 0 : INF;
    const dt1 = (f, n) => { const dd = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < n; q++) { let s; while (true) { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; dd[q] = (q - v[k]) ** 2 + f[v[k]]; } return dd; };
    const col = new Float64Array(ny);
    for (let i = 0; i < nx; i++) { for (let j = 0; j < ny; j++) col[j] = d[j * nx + i]; const r = dt1(col, ny); for (let j = 0; j < ny; j++) d[j * nx + i] = r[j]; }
    const lin = new Float64Array(nx);
    for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) lin[i] = d[j * nx + i]; const r = dt1(lin, nx); for (let i = 0; i < nx; i++) d[j * nx + i] = Math.sqrt(r[i]) * g.cel; }
    return d;
  }
  const buffer = (g, mascara, metros) => { const d = distancia(g, mascara), o = new Uint8Array(d.length); for (let k = 0; k < d.length; k++) o[k] = d[k] <= metros ? 1 : 0; return o; };
  const contar = (m, cond = v => v) => { let n = 0; for (let k = 0; k < m.length; k++) if (cond(m[k], k)) n++; return n; };

  // ---------------- vetorização (máscara -> polígonos com buracos) ----------------
  function vetorizar(g, mascara, areaMinHa = 0) {
    const { nx, ny } = g, M = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && mascara[j * nx + i] ? 1 : 0;
    // arestas orientadas com o interior à direita (sentido horário com y para cima)
    const prox = new Map(), chave = (x, y) => y * (nx + 1) + x;
    const add = (a, b) => { const k = chave(a[0], a[1]); if (!prox.has(k)) prox.set(k, []); prox.get(k).push(b); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!M(i, j)) continue;
      // vértices em índices de grade (x para a direita, y para baixo)
      if (!M(i, j - 1)) add([i, j], [i + 1, j]);       // topo: esquerda -> direita
      if (!M(i + 1, j)) add([i + 1, j], [i + 1, j + 1]); // direita: desce
      if (!M(i, j + 1)) add([i + 1, j + 1], [i, j + 1]); // base: direita -> esquerda
      if (!M(i - 1, j)) add([i, j + 1], [i, j]);       // esquerda: sobe
    }
    const aneis = [];
    while (prox.size) {
      const [k0, lista] = prox.entries().next().value;
      const inicio = [k0 % (nx + 1), Math.floor(k0 / (nx + 1))]; let atual = inicio, dirAnt = null; const anel = [inicio];
      for (let guarda = 0; guarda < 4 * nx * ny + 8; guarda++) {
        const k = chave(atual[0], atual[1]), ops = prox.get(k); if (!ops || !ops.length) break;
        let idx = 0;
        if (ops.length > 1 && dirAnt) { // vértice em xadrez: vira para a direita (mantém regiões separadas)
          const dx = dirAnt[0], dy = dirAnt[1], dir = [-dy, dx];
          idx = Math.max(0, ops.findIndex(o => o[0] - atual[0] === dir[0] && o[1] - atual[1] === dir[1]));
        }
        const nxt = ops.splice(idx, 1)[0]; if (!ops.length) prox.delete(k);
        dirAnt = [nxt[0] - atual[0], nxt[1] - atual[1]]; atual = nxt;
        if (atual[0] === inicio[0] && atual[1] === inicio[1]) break;
        anel.push(atual);
      }
      // simplifica pontos colineares e converte para UTM
      const s = anel.filter((p, i) => { const a = anel[(i - 1 + anel.length) % anel.length], b = anel[(i + 1) % anel.length]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); })
        .map(([x, y]) => [g.x0 + x * g.cel, g.y0 - y * g.cel]);
      if (s.length >= 3) { s.push(s[0]); aneis.push(s); }
    }
    // o traçado já deixa os anéis externos em sentido horário (área > 0) e os buracos anti-horários, como pede o shapefile
    const ext = [], buracos = [];
    for (const a of aneis) (areaAnel(a) > 0 ? ext : buracos).push(a);
    const feicoes = ext.map(a => ({ partes: [a], area: Math.abs(areaAnel(a)) }));
    for (const h of buracos) { const pt = h[0], dono = feicoes.filter(f => dentro([pt[0] + g.cel / 2, pt[1] - g.cel / 2], f.partes[0]) || dentro([pt[0] - g.cel / 2, pt[1] + g.cel / 2], f.partes[0])).sort((p, q) => p.area - q.area)[0]; if (dono) { dono.partes.push(h); dono.area -= Math.abs(areaAnel(h)); } }
    return feicoes.filter(f => f.area / 10000 >= areaMinHa).map(f => ({ atrib: {}, partes: f.partes, areaHa: f.area / 10000 }));
  }

  // ---------------- relevo ----------------
  function declividade(g, dem) { // % (Horn)
    const { nx, ny, cel } = g, s = new Float32Array(nx * ny), z = (i, j) => dem[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = z(i - 1, j - 1), b = z(i, j - 1), c = z(i + 1, j - 1), d = z(i - 1, j), f = z(i + 1, j), gg = z(i - 1, j + 1), h = z(i, j + 1), k = z(i + 1, j + 1);
      const dx = ((c + 2 * f + k) - (a + 2 * d + gg)) / (8 * cel), dy = ((gg + 2 * h + k) - (a + 2 * b + c)) / (8 * cel);
      s[j * nx + i] = Math.hypot(dx, dy) * 100;
    }
    return s;
  }
  class Heap { constructor() { this.k = []; this.v = []; } get size() { return this.k.length; }
    push(c, v) { const k = this.k, vv = this.v; let i = k.length; k.push(c); vv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= c) break; k[i] = k[p]; vv[i] = vv[p]; i = p; } k[i] = c; vv[i] = v; }
    pop() { const k = this.k, vv = this.v, top = vv[0], tk = k[0], lk = k.pop(), lv = vv.pop(); if (k.length) { let i = 0; const n = k.length; while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; vv[i] = vv[c]; i = c; } k[i] = lk; vv[i] = lv; } this.ultimo = tk; return top; } }
  const VIZ = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  // preenche depressões (priority-flood com epsilon) e calcula a área de contribuição (ha) por D8
  function drenagem(g, dem) {
    const { nx, ny } = g, n = nx * ny, z = Float32Array.from(dem), feito = new Uint8Array(n), h = new Heap();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) { const k = j * nx + i; feito[k] = 1; h.push(z[k], k); }
    while (h.size) { const k = h.pop(), i = k % nx, j = (k / nx) | 0; for (const [di, dj] of VIZ) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const q = b * nx + a; if (feito[q]) continue; feito[q] = 1; if (z[q] <= z[k]) z[q] = z[k] + 1e-3; h.push(z[q], q); } }
    const dir = new Int32Array(n).fill(-1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let best = 0, bq = -1; for (const [di, dj] of VIZ) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const q = b * nx + a, s = (z[k] - z[q]) / Math.hypot(di, dj); if (s > best) { best = s; bq = q; } } dir[k] = bq; }
    const ordem = Array.from({ length: n }, (_, k) => k).sort((p, q) => z[q] - z[p]), acc = new Float32Array(n).fill(g.cel * g.cel / 10000);
    for (const k of ordem) if (dir[k] >= 0) acc[dir[k]] += acc[k];
    return { acc, dir, preenchido: z };
  }
  // caminho de menor custo (8 vizinhos). custo[k] = custo por metro (Infinity = proibido)
  function caminhoMenorCusto(g, custo, origem, destinos) {
    const { nx, ny } = g, n = nx * ny, dist = new Float64Array(n).fill(Infinity), de = new Int32Array(n).fill(-1), h = new Heap(), alvo = new Set(destinos);
    dist[origem] = 0; h.push(0, origem); let achou = -1;
    while (h.size) {
      const k = h.pop(), dk = h.ultimo; if (dk > dist[k]) continue; if (alvo.has(k)) { achou = k; break; }
      const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of VIZ) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const q = b * nx + a, c = custo[q]; if (!isFinite(c)) continue; const nd = dk + g.cel * Math.hypot(di, dj) * (c + custo[k]) / 2; if (nd < dist[q]) { dist[q] = nd; de[q] = k; h.push(nd, q); } }
    }
    if (achou < 0) return null;
    const cel = []; for (let k = achou; k >= 0; k = de[k]) cel.push(k);
    return cel.reverse();
  }
  // células -> linha UTM simplificada (Douglas-Peucker)
  function celulasParaLinha(g, cels, tol) {
    const pts = cels.map(k => centro(g, k % g.nx, (k / g.nx) | 0));
    return simplificar(pts, tol ?? g.cel);
  }
  function simplificar(pts, tol) {
    if (pts.length < 3) return pts;
    const marca = new Uint8Array(pts.length); marca[0] = marca[pts.length - 1] = 1; const pilha = [[0, pts.length - 1]];
    while (pilha.length) { const [a, b] = pilha.pop(); let dm = 0, im = -1; const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((x2 - x1) * (y1 - pts[i][1]) - (x1 - pts[i][0]) * (y2 - y1)) / L; if (d > dm) { dm = d; im = i; } }
      if (dm > tol) { marca[im] = 1; pilha.push([a, im], [im, b]); } }
    return pts.filter((_, i) => marca[i]);
  }

  // ---------------- GeoTIFF / COG por partes ----------------
  // ler(inicio, fim) -> Promise<Uint8Array> (HTTP Range). inflar(bytes) -> Promise<Uint8Array> (zlib)
  async function abrirTiff(ler, inflar) {
    let cab = await ler(0, 65535); const pedaco = async (o, n) => { if (o + n <= cab.length) return cab.subarray(o, o + n); return ler(o, o + n - 1); };
    const le = cab[0] === 0x49; const dvOf = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (dvOf(cab).getUint16(2, le) !== 42) throw new Error('Formato TIFF não suportado (BigTIFF).');
    const TAM = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };
    const ifds = []; let off = dvOf(cab).getUint32(4, le);
    while (off) {
      const b0 = await pedaco(off, 2), n = dvOf(b0).getUint16(0, le), b = await pedaco(off + 2, n * 12 + 4), dv = dvOf(b), tags = {};
      for (let i = 0; i < n; i++) { const t = dv.getUint16(i * 12, le), ty = dv.getUint16(i * 12 + 2, le), c = dv.getUint32(i * 12 + 4, le), tam = (TAM[ty] || 1) * c; tags[t] = { ty, c, inline: tam <= 4, pos: tam <= 4 ? null : dv.getUint32(i * 12 + 8, le), bruto: b.subarray(i * 12 + 8, i * 12 + 12) }; }
      ifds.push(tags); off = dv.getUint32(n * 12, le);
    }
    const valor = (b, ty, i) => { const dv = dvOf(b), t = TAM[ty]; return ty === 3 ? dv.getUint16(i * t, le) : ty === 4 ? dv.getUint32(i * t, le) : ty === 12 ? dv.getFloat64(i * t, le) : ty === 11 ? dv.getFloat32(i * t, le) : ty === 16 ? Number(dv.getBigUint64(i * t, le)) : b[i]; };
    async function tag(ifd, t, i0 = 0, i1) { const x = ifd[t]; if (!x) return null; i1 = i1 ?? x.c - 1; const tt = TAM[x.ty] || 1;
      const b = x.inline ? x.bruto : await pedaco(x.pos + i0 * tt, (i1 - i0 + 1) * tt); const o = []; for (let i = 0; i <= i1 - i0; i++) o.push(valor(b, x.ty, x.inline ? i0 + i : i)); return o; }
    const niveis = [];
    for (const ifd of ifds) {
      const v1 = async t => (await tag(ifd, t))?.[0];
      niveis.push({ ifd, w: await v1(256), h: await v1(257), bps: await v1(258) || 8, comp: await v1(259) || 1, spp: await v1(277) || 1, pred: await v1(317) || 1, sfmt: await v1(339) || 1,
        tw: await v1(322), th: await v1(323), rps: await v1(278) });
    }
    const base = niveis[0], esc = await tag(base.ifd, 33550), tie = await tag(base.ifd, 33922), nd = base.ifd[42113] ? new TextDecoder().decode(base.ifd[42113].inline ? base.ifd[42113].bruto : await pedaco(base.ifd[42113].pos, base.ifd[42113].c)).replace(/\0/g, '') : null;
    const geo = esc && tie ? { x0: tie[3] - tie[0] * esc[0], y0: tie[4] + tie[1] * esc[1], px: esc[0], py: esc[1] } : null;
    const geokeys = await tag(base.ifd, 34735); let epsg = null;
    if (geokeys) for (let i = 4; i < geokeys.length; i += 4) if ((geokeys[i] === 3072 || geokeys[i] === 2048) && geokeys[i + 1] === 0) epsg = geokeys[i + 3];
    niveis.forEach(n => { n.px = geo.px * base.w / n.w; n.py = geo.py * base.h / n.h; });

    async function descomprimir(nv, dados, w, h) {
      let b = nv.comp === 1 ? dados : nv.comp === 5 ? lzw(dados) : (nv.comp === 8 || nv.comp === 32946) ? await inflar(dados) : null;
      if (!b) throw new Error('Compressão TIFF não suportada: ' + nv.comp);
      const bytes = nv.bps / 8, nAm = nv.spp;
      let arr = nv.bps === 8 ? new Uint8Array(b.buffer, b.byteOffset, w * h * nAm) : nv.bps === 16 ? (nv.sfmt === 2 ? new Int16Array(b.slice(0, w * h * nAm * 2).buffer) : new Uint16Array(b.slice(0, w * h * nAm * 2).buffer))
        : nv.sfmt === 3 ? new Float32Array(b.slice(0, w * h * nAm * 4).buffer) : nv.sfmt === 2 ? new Int32Array(b.slice(0, w * h * nAm * 4).buffer) : new Uint32Array(b.slice(0, w * h * nAm * 4).buffer);
      if (!le && bytes > 1) throw new Error('TIFF big-endian não suportado.');
      if (nv.pred === 2) for (let r = 0; r < h; r++) for (let c = nAm; c < w * nAm; c++) arr[r * w * nAm + c] += arr[r * w * nAm + c - nAm];
      return arr;
    }
    // lê janela [x, y, w, h] em pixels do nível; devolve {dados, w, h, spp}
    async function janela(nv, x, y, w, h) {
      x = Math.max(0, x); y = Math.max(0, y); w = Math.min(nv.w - x, w); h = Math.min(nv.h - y, h);
      const saida = new (nv.bps === 8 ? Uint8Array : nv.bps === 16 ? (nv.sfmt === 2 ? Int16Array : Uint16Array) : nv.sfmt === 3 ? Float32Array : Int32Array)(Math.max(0, w * h * nv.spp));
      if (w <= 0 || h <= 0) return { dados: saida, w: 0, h: 0, spp: nv.spp };
      const blocos = [];
      if (nv.tw) {
        const nt = Math.ceil(nv.w / nv.tw), c0 = Math.floor(x / nv.tw), c1 = Math.floor((x + w - 1) / nv.tw), r0 = Math.floor(y / nv.th), r1 = Math.floor((y + h - 1) / nv.th);
        for (let r = r0; r <= r1; r++) { const offs = await tag(nv.ifd, 324, r * nt + c0, r * nt + c1), cnts = await tag(nv.ifd, 325, r * nt + c0, r * nt + c1);
          for (let c = c0; c <= c1; c++) blocos.push({ off: offs[c - c0], n: cnts[c - c0], bx: c * nv.tw, by: r * nv.th, bw: nv.tw, bh: nv.th }); }
      } else {
        const rps = nv.rps || nv.h, s0 = Math.floor(y / rps), s1 = Math.floor((y + h - 1) / rps), offs = await tag(nv.ifd, 273, s0, s1), cnts = await tag(nv.ifd, 279, s0, s1);
        for (let s = s0; s <= s1; s++) blocos.push({ off: offs[s - s0], n: cnts[s - s0], bx: 0, by: s * rps, bw: nv.w, bh: Math.min(rps, nv.h - s * rps) });
      }
      // agrupa leituras próximas numa só requisição
      const ord = blocos.filter(b => b.n > 0).sort((a, b) => a.off - b.off), grupos = [];
      for (const b of ord) { const gr = grupos[grupos.length - 1]; if (gr && b.off - gr.fim < 65536 && b.off + b.n - gr.ini < 32 * 1048576) { gr.itens.push(b); gr.fim = Math.max(gr.fim, b.off + b.n); } else grupos.push({ ini: b.off, fim: b.off + b.n, itens: [b] }); }
      for (const gr of grupos) {
        const bytes = await ler(gr.ini, gr.fim - 1);
        for (const b of gr.itens) {
          const arr = await descomprimir(nv, bytes.subarray(b.off - gr.ini, b.off - gr.ini + b.n), b.bw, b.bh);
          const ya = Math.max(y, b.by), yb = Math.min(y + h, b.by + b.bh), xa = Math.max(x, b.bx), xb = Math.min(x + w, b.bx + b.bw);
          for (let yy = ya; yy < yb; yy++) for (let xx = xa; xx < xb; xx++) for (let s = 0; s < nv.spp; s++) saida[((yy - y) * w + (xx - x)) * nv.spp + s] = arr[((yy - b.by) * b.bw + (xx - b.bx)) * nv.spp + s];
        }
      }
      return { dados: saida, w, h, spp: nv.spp };
    }
    return { niveis, geo, epsg, nodata: nd != null && nd !== '' ? +nd : null, janela };
  }
  function lzw(dados) { // TIFF LZW (MSB, early change)
    const saida = []; let tab = [], pos = 0, tamCod = 9, ant = null;
    const reset = () => { tab = []; for (let i = 0; i < 256; i++) tab.push([i]); tab.push(null, null); tamCod = 9; };
    const ler = () => { let v = 0; for (let i = 0; i < tamCod; i++) { const byte = dados[(pos + i) >> 3]; if (byte === undefined) return 257; v = (v << 1) | ((byte >> (7 - ((pos + i) & 7))) & 1); } pos += tamCod; return v; };
    reset();
    while (true) {
      const c = ler(); if (c === 257) break;
      if (c === 256) { reset(); const c2 = ler(); if (c2 === 257) break; for (const x of tab[c2]) saida.push(x); ant = tab[c2]; continue; }
      let ent; if (c < tab.length) { ent = tab[c]; tab.push(ant.concat([ent[0]])); } else { ent = ant.concat([ant[0]]); tab.push(ent); }
      for (const x of ent) saida.push(x); ant = ent;
      if (tab.length + 1 >= (1 << tamCod) && tamCod < 12) tamCod++;
    }
    return Uint8Array.from(saida);
  }

  // amostra um TIFF aberto na grade (vizinho mais próximo). transf(x,y UTM grade) -> [X,Y] no CRS do TIFF
  async function amostrarNaGrade(tif, g, transf, nivelMaxPx) {
    const cantos = [[0, 0], [g.nx, 0], [0, g.ny], [g.nx, g.ny], [g.nx / 2, 0], [0, g.ny / 2], [g.nx, g.ny / 2], [g.nx / 2, g.ny]].map(([i, j]) => transf(g.x0 + i * g.cel, g.y0 - j * g.cel));
    let nv = tif.niveis[0]; for (const n of tif.niveis) if (n.px <= (nivelMaxPx || g.cel)) nv = n; // nível mais grosso ainda ≤ célula
    const X = cantos.map(p => p[0]), Y = cantos.map(p => p[1]);
    const px0 = Math.floor((Math.min(...X) - tif.geo.x0) / nv.px) - 2, py0 = Math.floor((tif.geo.y0 - Math.max(...Y)) / nv.py) - 2;
    const px1 = Math.ceil((Math.max(...X) - tif.geo.x0) / nv.px) + 2, py1 = Math.ceil((tif.geo.y0 - Math.min(...Y)) / nv.py) + 2;
    const jan = await tif.janela(nv, px0, py0, px1 - px0, py1 - py0), x0 = Math.max(0, px0), y0 = Math.max(0, py0);
    const saidas = Array.from({ length: jan.spp }, () => new Float32Array(g.nx * g.ny).fill(NaN));
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const [X1, Y1] = transf(g.x0 + (i + 0.5) * g.cel, g.y0 - (j + 0.5) * g.cel), c = Math.floor((X1 - tif.geo.x0) / nv.px) - x0, r = Math.floor((tif.geo.y0 - Y1) / nv.py) - y0;
      if (c < 0 || r < 0 || c >= jan.w || r >= jan.h) continue;
      for (let s = 0; s < jan.spp; s++) { const v = jan.dados[(r * jan.w + c) * jan.spp + s]; saidas[s][j * g.nx + i] = tif.nodata != null && v === tif.nodata ? NaN : v; }
    }
    return saidas;
  }

  // ---------------- MGRS (quadrícula de 100 km dos tiles Sentinel-2) ----------------
  function tilesMgrs(lat, lon) {
    const zona = zonaDe(lon), [E, N] = geoParaUtm(lat, lon, zona), banda = 'CDEFGHJKLMNPQRSTUVWX'[Math.floor((lat + 80) / 8)];
    const set = ((zona - 1) % 6) + 1, colL = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'][(set - 1) % 3], linL = 'ABCDEFGHJKLMNPQRSTUV';
    const out = [];
    for (const dc of [0, -1]) for (const dr of [0, -1]) {
      const col = Math.floor(E / 100000) + dc, lin = Math.floor(N / 100000) + dr;
      if (col < 1 || col > 8) continue;
      const l = linL[((lin + (set % 2 === 0 ? 5 : 0)) % 20 + 20) % 20];
      out.push({ zona, banda, quad: colL[col - 1] + l, id: `${zona}${banda}${colL[col - 1]}${l}` });
    }
    return out;
  }

  // ---------------- tiles de relevo (Terrarium, Web Mercator) ----------------
  const lonParaTile = (lon, z) => (lon + 180) / 360 * 2 ** z;
  const latParaTile = (lat, z) => (1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2 * 2 ** z;

  // modelo de elevação na grade a partir de tiles Terrarium (elev = R*256 + G + B/256 - 32768), interpolação bilinear
  // obterTile(z, x, y) -> Promise<Uint8ClampedArray RGBA 256x256 | null>
  async function demTerrario(g, obterTile, z) {
    const geo = (i, j) => { const [lo, la] = utmParaGeo(g.x0 + i * g.cel, g.y0 - j * g.cel, g.zona); return [lonParaTile(lo, z) * 256, latParaTile(la, z) * 256]; };
    const c = [geo(0, 0), geo(g.nx, 0), geo(0, g.ny), geo(g.nx, g.ny)], X = c.map(p => p[0]), Y = c.map(p => p[1]);
    const tx0 = Math.floor(Math.min(...X) / 256) , tx1 = Math.floor(Math.max(...X) / 256), ty0 = Math.floor(Math.min(...Y) / 256), ty1 = Math.floor(Math.max(...Y) / 256);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) > 400) throw new Error('Área grande demais para o relevo nesse nível.');
    const tiles = {};
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) tiles[tx + ',' + ty] = await obterTile(z, tx, ty);
    const elev = (px, py) => { const tx = Math.floor(px / 256), ty = Math.floor(py / 256), t = tiles[tx + ',' + ty]; if (!t) return NaN; const k = ((py - ty * 256) * 256 + (px - tx * 256)) * 4; return t[k] * 256 + t[k + 1] + t[k + 2] / 256 - 32768; };
    const dem = new Float32Array(g.nx * g.ny);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const [px, py] = geo(i + 0.5, j + 0.5), x = px - 0.5, y = py - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      dem[j * g.nx + i] = elev(x0, y0) * (1 - fx) * (1 - fy) + elev(x0 + 1, y0) * fx * (1 - fy) + elev(x0, y0 + 1) * (1 - fx) * fy + elev(x0 + 1, y0 + 1) * fx * fy;
    }
    return dem;
  }

  return { demTerrario, geoParaUtm, utmParaGeo, zonaDe, lerZip, gravarZip, lerShapefiles, lerDbf, lerShp, gravarDbf, gravarShp, arquivosShapefile, prjUtm, PRJ_GEO, lerKml, paraUtm,
    areaAnel, areaFeicao, comprimento, dentro, limites, novaGrade, centro, celula, rasterizarPoligonos, rasterizarLinhas, distancia, buffer, contar, vetorizar,
    declividade, drenagem, caminhoMenorCusto, celulasParaLinha, simplificar, abrirTiff, lzw, amostrarNaGrade, tilesMgrs, lonParaTile, latParaTile, crc32, Heap };
})();
if (typeof module !== 'undefined') module.exports = GEO;
