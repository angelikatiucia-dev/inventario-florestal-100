// Acrescenta ao projeto Android gerado pelo Capacitor o "Abrir com Florest" e o "Compartilhar" (rodar depois do cap sync).
const fs = require('fs'), path = require('path');
const app = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const pacote = path.join(app, 'java', 'br', 'com', 'florest', 'inventario');
if (!fs.existsSync(path.join(pacote, 'MainActivity.java'))) throw new Error('MainActivity do Capacitor não encontrada em ' + pacote);
for (const f of ['MainActivity.java', 'ArquivoRecebidoPlugin.java']) fs.copyFileSync(path.join(__dirname, f), path.join(pacote, f));

// o WhatsApp e o e-mail nem sempre informam o tipo certo do arquivo, por isso o octet-stream
const tipos = ['text/plain', 'application/json', 'text/json', 'application/octet-stream'];
const filtro = (acao, dados) => `
            <intent-filter android:label="Florest">
                <action android:name="android.intent.action.${acao}" />
                <category android:name="android.intent.category.DEFAULT" />
${dados.map(d => `                <data ${d} />`).join('\n')}
            </intent-filter>
`;
const arq = path.join(app, 'AndroidManifest.xml'), antes = fs.readFileSync(arq, 'utf8');
if (antes.includes('android.intent.action.SEND')) process.exit(0);
const mimes = tipos.map(t => `android:mimeType="${t}"`);
const depois = antes.replace('</activity>', filtro('VIEW', ['android:scheme="content"', ...mimes]) + filtro('SEND', mimes) + '\n        </activity>');
if (depois === antes) throw new Error('AndroidManifest.xml sem </activity>');
fs.writeFileSync(arq, depois);
console.log('Abrir com / Compartilhar: ligado para', tipos.join(', '));
