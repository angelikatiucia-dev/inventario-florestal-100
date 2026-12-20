// Ponte segura entre a tela do app e o programa de computador (só o que o módulo de Planejamento precisa).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('florestDesktop', {
  plataforma: process.platform,
  // baixa dados públicos (Hansen, Sentinel-2, relevo, INPE, OpenStreetMap). inicio/fim: pedaço do arquivo (HTTP Range)
  baixar: (url, inicio, fim) => ipcRenderer.invoke('baixar', { url, inicio, fim }),
  // lê o texto de imagens (páginas da matrícula escaneada). imagens: lista de PNG (Uint8Array)
  ocr: imagens => ipcRenderer.invoke('ocr', imagens),
  aoProgressoOcr: fn => { ipcRenderer.removeAllListeners('ocr-progresso'); ipcRenderer.on('ocr-progresso', (_e, p) => fn(p)); },
});
