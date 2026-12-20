// Armazenamento offline no aparelho (IndexedDB). Tudo fica no celular até exportar.
const DB = (() => {
  const NOME = 'inventario100', VERSAO = 8;
  let conexao;

  function abrir() {
    if (conexao) return Promise.resolve(conexao);
    return new Promise((ok, erro) => {
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        const tem = n => db.objectStoreNames.contains(n);
        if (!tem('config')) db.createObjectStore('config');
        if (!tem('arvores')) db.createObjectStore('arvores', { keyPath: 'id' }).createIndex('plaqueta', 'plaqueta');
        if (!tem('cubagens')) db.createObjectStore('cubagens', { keyPath: 'id' });
        if (!tem('referencias')) db.createObjectStore('referencias', { keyPath: 'id' });
        if (!tem('trilhas')) db.createObjectStore('trilhas', { keyPath: 'id' });
        if (!tem('fotos')) db.createObjectStore('fotos', { keyPath: 'id' });
        if (!tem('parcelas')) db.createObjectStore('parcelas', { keyPath: 'id' });
        if (!tem('amostras')) db.createObjectStore('amostras', { keyPath: 'id' });
        if (!tem('exploracao')) db.createObjectStore('exploracao', { keyPath: 'id' });   // abate, não abate, arraste, baldeio
        if (!tem('toras')) db.createObjectStore('toras', { keyPath: 'id' });
        if (!tem('romaneios')) db.createObjectStore('romaneios', { keyPath: 'id' });
        if (!tem('clientes')) db.createObjectStore('clientes', { keyPath: 'id' });   // destinatários da madeira (NF e GF)
        if (!tem('veiculos')) db.createObjectStore('veiculos', { keyPath: 'id' });
        if (!tem('usuarios')) db.createObjectStore('usuarios', { keyPath: 'login' });
      };
      req.onsuccess = () => {
        conexao = req.result;
        // se outra aba abrir uma versão mais nova do app, esta fecha e recarrega (não trava a atualização)
        conexao.onversionchange = () => { conexao.close(); conexao = null; location.reload(); };
        ok(conexao);
      };
      req.onblocked = () => {
        const t = document.getElementById('toast');
        if (t) { t.textContent = 'Atualizando o app: feche as outras abas ou janelas do Inventário abertas e recarregue esta página.'; t.className = 'toast erro'; }
      };
      req.onerror = () => erro(req.error);
    });
  }

  async function tx(loja, modo, fn) {
    const db = await abrir();
    return new Promise((ok, erro) => {
      const t = db.transaction(loja, modo);
      const r = fn(t.objectStore(loja));
      t.oncomplete = () => ok(r && 'result' in r ? r.result : undefined);
      t.onerror = () => erro(t.error);
    });
  }

  return {
    obterConfig: chave => tx('config', 'readonly', s => s.get(chave)),
    salvarConfig: (chave, valor) => tx('config', 'readwrite', s => s.put(valor, chave)),
    listar: loja => tx(loja, 'readonly', s => s.getAll()),
    salvar: (loja, obj) => tx(loja, 'readwrite', s => s.put(obj)),
    apagar: (loja, id) => tx(loja, 'readwrite', s => s.delete(id)),
    limpar: loja => tx(loja, 'readwrite', s => s.clear()),
  };
})();
