// Programa de computador (Windows/Mac): abre o mesmo app, com os dados guardados no computador.
// Só no computador: módulo de Planejamento, que baixa dados públicos e lê a matrícula (OCR).
const { app, BrowserWindow, Menu, shell, ipcMain, net } = require('electron');
const path = require('path'), fs = require('fs'), http = require('http');

// endereços que o Planejamento pode consultar (só leitura de dados públicos)
const HOSTS = ['storage.googleapis.com', 'sentinel-cogs.s3.us-west-2.amazonaws.com', 's3.amazonaws.com', 'terrabrasilis.dpi.inpe.br', 'overpass-api.de', 'geo.sema.mt.gov.br', 'basegeo-api.sema.mt.gov.br'];

function criarJanela() {
  const win = new BrowserWindow({
    width: 1366, height: 900, minWidth: 900, minHeight: 600, title: 'Florest Inventário',
    ...(fs.existsSync(path.join(__dirname, '..', 'build', 'icon.png')) ? { icon: path.join(__dirname, '..', 'build', 'icon.png') } : {}),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'www', 'index.html'));
  // links externos abrem no navegador
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
}

ipcMain.handle('baixar', async (_e, { url, inicio, fim }) => {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) throw new Error('Endereço não permitido: ' + u.hostname);
  const headers = { 'User-Agent': 'FlorestInventario/' + app.getVersion() };
  if (inicio != null) headers.Range = `bytes=${inicio}-${fim}`;
  let ultimo;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      const r = await net.fetch(url, { headers });
      if (!r.ok) { ultimo = new Error(`HTTP ${r.status} em ${u.hostname}`); if (r.status < 500 && r.status !== 429) break; }
      else return { status: r.status, tipo: r.headers.get('content-type') || '', dados: new Uint8Array(await r.arrayBuffer()) };
    } catch (e) { ultimo = e; }
    await new Promise(ok => setTimeout(ok, 800 * (tentativa + 1)));
  }
  throw ultimo;
});

// OCR (tesseract.js, português) no processo principal; os arquivos ficam fora do .asar (asarUnpack)
let trabalhador = null; const andamento = { pagina: 0, total: 0, sender: null };
const fora = p => p.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
ipcMain.handle('ocr', async (e, imagens) => {
  const { createWorker } = require('tesseract.js');
  if (!trabalhador) {
    // No Electron o tesseract.js só carrega o idioma por URL: serve o arquivo local num endereço interno (127.0.0.1)
    const pasta = fora(path.join(path.dirname(require.resolve('@tesseract.js-data/por/package.json')), '4.0.0_best_int'));
    const srv = http.createServer((q, r) => { const f = path.join(pasta, path.basename(decodeURIComponent(q.url.split('?')[0]))); fs.readFile(f, (err, b) => { if (err) { r.statusCode = 404; r.end(); } else r.end(b); }); });
    await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
    trabalhador = await createWorker('por', 1, {
      langPath: `http://127.0.0.1:${srv.address().port}`, cacheMethod: 'none', gzip: true,
      workerPath: fora(require.resolve('tesseract.js/src/worker-script/node/index.js')),
      logger: m => { if (m.status === 'recognizing text' && andamento.sender && !andamento.sender.isDestroyed()) andamento.sender.send('ocr-progresso', { pagina: andamento.pagina, total: andamento.total, progresso: m.progress }); },
    });
    srv.close();
  }
  const textos = []; Object.assign(andamento, { pagina: 0, total: imagens.length, sender: e.sender });
  for (const img of imagens) { andamento.pagina++; const { data } = await trabalhador.recognize(Buffer.from(img)); textos.push({ texto: data.text, confianca: data.confidence }); }
  return textos;
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(criarJanela);
  app.on('window-all-closed', async () => { if (trabalhador) await trabalhador.terminate().catch(() => {}); app.quit(); });
}
