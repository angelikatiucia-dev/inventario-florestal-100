// Copia os arquivos do app web (pasta acima) para nativo/www, usados pelo APK e pelo programa de computador.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), destino = path.join(__dirname, 'www');
fs.rmSync(destino, { recursive: true, force: true }); fs.mkdirSync(destino);
for (const f of fs.readdirSync(raiz)) if (/\.(html|js|css|png|svg|json)$/.test(f) && f !== 'package.json') fs.copyFileSync(path.join(raiz, f), path.join(destino, f));
// bibliotecas de terceiros (leitor de PDF do módulo de Planejamento)
fs.cpSync(path.join(raiz, 'vendor'), path.join(destino, 'vendor'), { recursive: true });
console.log('www:', fs.readdirSync(destino).join(', '));
