// Guarda os arquivos do app no aparelho para funcionar sem internet.
const CACHE = 'inventario100-v25';
const ARQS = ['./', 'index.html', 'estilo.css', 'app.js', 'calc.js', 'db.js', 'especies.js', 'botanica.js', 'mapa.js', 'auth.js', 'parcelas.js', 'regras.js', 'geodados.js', 'sema-mt.js', 'planejamento-calc.js', 'planejamento.js', 'pos-calc.js', 'docx.js', 'pos-inventario.js', 'protocolo.js', 'primeira-fase.js', 'exploracao-calc.js', 'exploracao.js', 'abertura.js', 'monitoramento.js', 'vendor/qr/qrcode.js', 'vendor/qr/jsQR.js', 'manifest.json', 'icone.svg', 'logo.png', 'favicon.png', 'apple-touch-icon.png', 'icone-192.png', 'icone-512.png', 'icone-maskable.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request))));
