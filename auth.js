// Login e senha guardados só neste aparelho (sem servidor).
// A senha nunca é guardada: guardamos um resumo PBKDF2-SHA256 com sal aleatório.
// Papéis: 'admin' (gerencia usuários, projeto e limpeza) e 'campo' (coleta, mapa, exportar).
const AUTH = (() => {
  const ITER = 120000;
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const deHex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
  const normLogin = l => String(l || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, '.');

  async function resumo(senha, salHex) {
    const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deHex(salHex), iterations: ITER }, chave, 256);
    return hex(bits);
  }
  async function novoHash(senha) { const sal = hex(crypto.getRandomValues(new Uint8Array(16))); return { sal, hash: await resumo(senha, sal) }; }

  function validarSenha(s) {
    if (!s || s.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
    return null;
  }

  async function usuarios() { return DB.listar('usuarios'); }

  async function criar({ login, nome, papel, senha, funcao }) {
    login = normLogin(login);
    if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw new Error('Login: 3 a 30 letras, números, ponto, hífen ou _ (sem espaço nem acento).');
    if (!nome?.trim()) throw new Error('Informe o nome.');
    const e = validarSenha(senha); if (e) throw new Error(e);
    if ((await usuarios()).find(u => u.login === login)) throw new Error('Já existe um usuário com esse login.');
    const u = { login, nome: nome.trim(), papel: papel === 'admin' ? 'admin' : 'campo', funcao: funcao || '', ativo: true, ...(await novoHash(senha)), criadoEm: new Date().toISOString(), alteradoEm: new Date().toISOString() };
    await DB.salvar('usuarios', u); return u;
  }

  async function trocarSenha(login, senha) {
    const e = validarSenha(senha); if (e) throw new Error(e);
    const u = (await usuarios()).find(x => x.login === login); if (!u) throw new Error('Usuário não encontrado.');
    Object.assign(u, await novoHash(senha), { alteradoEm: new Date().toISOString() }); await DB.salvar('usuarios', u);
  }

  async function alterar(login, campos) {
    const lista = await usuarios(); const u = lista.find(x => x.login === login); if (!u) return;
    const ficaria = lista.map(x => x.login === login ? { ...x, ...campos } : x);
    if (!ficaria.some(x => x.ativo && x.papel === 'admin')) throw new Error('Precisa ficar pelo menos um administrador ativo.');
    Object.assign(u, campos, { alteradoEm: new Date().toISOString() }); await DB.salvar('usuarios', u);
  }

  async function entrar(login, senha) {
    const u = (await usuarios()).find(x => x.login === normLogin(login));
    if (!u || !(await resumo(senha, u.sal) === u.hash)) throw new Error('Login ou senha incorretos.');
    if (!u.ativo) throw new Error('Usuário desativado. Fale com a administradora.');
    const sessao = { login: u.login, nome: u.nome, papel: u.papel, funcao: u.funcao || '', desde: new Date().toISOString() };
    await DB.salvarConfig('login', sessao); return sessao;
  }

  async function atual() {
    const s = await DB.obterConfig('login'); if (!s) return null;
    const u = (await usuarios()).find(x => x.login === s.login);
    return u && u.ativo ? { ...s, nome: u.nome, papel: u.papel, funcao: u.funcao || '' } : null;
  }

  async function sair() { await DB.salvarConfig('login', null); }

  // Junta usuários vindos de outro aparelho (backup ou arquivo de usuários): o mais recente vence.
  async function mesclar(lista) {
    let n = 0; const meus = await usuarios();
    for (const u of lista || []) {
      if (!u?.login || !u.hash || !u.sal) continue;
      const m = meus.find(x => x.login === u.login);
      if (!m || (u.alteradoEm || '') > (m.alteradoEm || '')) { await DB.salvar('usuarios', u); n++; }
    }
    return n;
  }

  return { criar, trocarSenha, alterar, entrar, atual, sair, usuarios, mesclar, validarSenha };
})();

// ---------- telas de login ----------
// Aparelho ainda sem usuários: o arquivo de usuários, um backup ou o pacote de abertura traz os logins.
async function importarPrimeiroAcesso(d) {
  if (d.tipo === 'florest-abertura') { avisar(await abAplicarPacote(d) + ' Entre com seu login.'); return telaLogin(); }
  const n = await AUTH.mesclar(d.usuarios);
  if (!n) throw new Error('Esse arquivo não tem usuários.');
  // aparelho novo: o backup traz também o projeto e as árvores, de uma vez
  if (d.tipo === 'inventario100-backup') { await importarBackupDados(d, aparelhoVazio()); avisar(`Projeto ${S.projeto.imovel || ''} e ${n} usuários importados. Entre com seu login.`); return telaLogin(); }
  avisar(`${n} usuários importados. Entre com seu login.`); telaLogin();
}

async function telaLogin() {
  const caixa = document.getElementById('login');
  const lista = await AUTH.usuarios();
  document.body.classList.add('bloqueado'); caixa.hidden = false;
  const primeiro = !lista.length;
  caixa.innerHTML = `<div class="login-cartao">
    <img src="logo.png" alt="Florest" class="login-logo">
    <div class="login-sub">Inventário Florestal 100%</div>
    ${primeiro ? `
      <h3>Primeiro acesso neste aparelho</h3>
      <p class="dica">Crie a conta de administrador. Depois você cadastra a equipe na aba Projeto.</p>
      <label>Nome<input id="l-nome" autocomplete="name"></label>
      <label>Login<input id="l-login" autocomplete="username" autocapitalize="none" placeholder="ex.: angeli"></label>
      <label>Senha<input id="l-senha" type="password" autocomplete="new-password"></label>
      <label>Repita a senha<input id="l-senha2" type="password" autocomplete="new-password"></label>
      <button class="principal" id="l-criar">Criar administrador e entrar</button>
      <p class="dica">Já tem os usuários em outro aparelho? Importe o arquivo de usuários, um backup ou o pacote de abertura da exploração:</p>
      <input type="file" id="l-importar">` : `
      <label>Login<input id="l-login" autocomplete="username" autocapitalize="none"></label>
      <label>Senha<input id="l-senha" type="password" autocomplete="current-password"></label>
      <button class="principal" id="l-entrar">Entrar</button>
      <p class="dica">Esqueceu a senha? Peça para a administradora trocar na aba Projeto.</p>`}
    <div id="l-msg"></div></div>`;
  const msg = t => { document.getElementById('l-msg').innerHTML = t ? `<div class="erro">${esc(t)}</div>` : ''; };
  const v = id => document.getElementById(id).value;
  const ok = async sessao => { caixa.hidden = true; caixa.innerHTML = ''; document.body.classList.remove('bloqueado'); await aposLogin(sessao); };
  if (primeiro) {
    document.getElementById('l-criar').onclick = async () => {
      try {
        if (v('l-senha') !== v('l-senha2')) throw new Error('As senhas não são iguais.');
        await AUTH.criar({ login: v('l-login'), nome: v('l-nome'), papel: 'admin', senha: v('l-senha') });
        await ok(await AUTH.entrar(v('l-login'), v('l-senha')));
      } catch (e) { msg(e.message); }
    };
    document.getElementById('l-importar').onchange = async e => {
      try {
        await importarPrimeiroAcesso(lerPacote(await lerArquivoTexto(e.target)));
      } catch (err) { msg(err.message); }
    };
  } else {
    const entrar = async () => { try { await ok(await AUTH.entrar(v('l-login'), v('l-senha'))); } catch (e) { msg(e.message); } };
    document.getElementById('l-entrar').onclick = entrar;
    document.getElementById('l-senha').onkeydown = e => { if (e.key === 'Enter') entrar(); };
  }
  (document.getElementById(primeiro ? 'l-nome' : 'l-login')).focus();
}

function mostrarUsuarioNoTopo() {
  const u = S.usuario, el = document.getElementById('usuario-topo');
  if (!el) return;
  el.innerHTML = u ? `<span>${esc(u.nome)}${u.papel === 'admin' ? ' · admin' : ''}</span> <button class="link" id="btn-sair">Sair</button>` : '';
  if (u) document.getElementById('btn-sair').onclick = async () => {
    if (TRILHA.ativa) return avisar('Pare a gravação da trilha antes de sair.', 'erro');
    await AUTH.sair(); S.usuario = null; mostrarUsuarioNoTopo(); pararGps(); telaLogin();
  };
  const ehAdmin = u?.papel === 'admin';
  document.querySelector('nav button[data-aba="projeto"]').hidden = !ehAdmin;
  // Planejamento: só no programa de computador (Windows e Mac) e para administrador
  document.querySelector('nav button[data-aba="planejamento"]').hidden = !(ehAdmin && window.florestDesktop);
  // Pós-inventário: administrador (melhor no computador, mas funciona em qualquer aparelho)
  document.querySelector('nav button[data-aba="posinventario"]').hidden = !ehAdmin;
  // Vincular espécies: o escritório liga o código da equipe ao nome científico da SEMA
  document.querySelector('nav button[data-aba="vincular"]').hidden = !ehAdmin;
  // 1ª fase: pode ser protocolada antes do inventário 100%
  document.querySelector('nav button[data-aba="primeirafase"]').hidden = !ehAdmin;
  // Exploração: todos (cada um vê o que a sua função registra)
  // Exploração: administradora e quem tem função na exploração; a equipe do inventário (sem função) não vê
  document.querySelector('nav button[data-aba="exploracao"]').hidden = !(ehAdmin || u?.funcao);
  // Cubagem saiu do menu: a medição das toras é feita em Exploração → Lançamento das toras
  document.querySelector('nav button[data-aba="cubagem"]').hidden = true;
  // equipe da exploração (usuário de campo com função) vê só o Mapa e a Exploração
  const soExplo = u && !ehAdmin && !!u.funcao;
  for (const ab of ['coleta', 'arvores', 'identificar', 'parcelas', 'exportar']) document.querySelector(`nav button[data-aba="${ab}"]`).hidden = soExplo;
}

// Seção de usuários (só administrador) — fica no topo da aba Projeto.
async function htmlUsuarios() {
  const lista = (await AUTH.usuarios()).sort((a, b) => a.nome.localeCompare(b.nome));
  return `<h3>Usuários</h3>
    <table class="lista"><thead><tr><th>Nome</th><th>Login</th><th>Papel</th><th>Função na exploração</th><th></th></tr></thead><tbody>
    ${lista.map(u => `<tr class="${u.ativo ? '' : 'inativo'}"><td>${esc(u.nome)}</td><td>${esc(u.login)}</td><td>${u.papel === 'admin' ? 'Admin' : 'Campo'}${u.ativo ? '' : ' (desativado)'}</td>
      <td><select data-ufuncao="${esc(u.login)}"><option value="">—</option>${EXP.FUNCOES.map(([v, t]) => `<option value="${v}" ${u.funcao === v ? 'selected' : ''}>${t}</option>`).join('')}</select></td>
      <td><button class="link" data-usenha="${esc(u.login)}">senha</button>
      <button class="link" data-upapel="${esc(u.login)}">${u.papel === 'admin' ? 'tornar campo' : 'tornar admin'}</button>
      <button class="link perigo" data-uativo="${esc(u.login)}">${u.ativo ? 'desativar' : 'reativar'}</button></td></tr>`).join('')}
    </tbody></table>
    <div class="rotulo">Novo usuário</div>
    <div class="linha2"><label>Nome<input id="u-nome" placeholder="ex.: João (Equipe 1)"></label><label>Login<input id="u-login" autocapitalize="none" placeholder="ex.: joao"></label></div>
    <div class="linha2"><label>Senha inicial<input id="u-senha" type="text" autocomplete="off"></label>
    <label>Papel<select id="u-papel"><option value="campo">Campo (coleta)</option><option value="admin">Administrador</option></select></label></div>
    <label>Função na exploração (para a produção)<select id="u-funcao"><option value="">— (inventário)</option>${EXP.FUNCOES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <button id="u-criar">+ Criar usuário</button>
    <p class="dica">Para usar os mesmos logins em outros celulares, exporte o arquivo de usuários e importe no primeiro acesso do outro aparelho (o backup também leva os usuários). As senhas vão protegidas, nunca em texto.</p>
    <button id="u-exportar">Exportar usuários (.txt)</button>`;
}

function ligarUsuarios() {
  const recarregar = () => telaProjeto();
  const tenta = fn => async ev => { try { await fn(ev); } catch (e) { avisar(e.message, 'erro'); } };
  $('#u-criar').onclick = tenta(async () => {
    await AUTH.criar({ nome: $('#u-nome').value, login: $('#u-login').value, senha: $('#u-senha').value, papel: $('#u-papel').value, funcao: $('#u-funcao').value });
    avisar('Usuário criado.'); recarregar();
  });
  $('#u-exportar').onclick = tenta(async () => {
    const usuarios = await AUTH.usuarios();
    baixar(nomeArq('Usuarios') + '.txt', JSON.stringify({ tipo: 'inventario100-usuarios', data: new Date().toISOString(), usuarios }), 'text/plain');
  });
  document.querySelectorAll('[data-usenha]').forEach(b => b.onclick = tenta(async () => {
    const login = b.dataset.usenha, nova = await perguntar(`Nova senha para ${login} (mínimo 6 caracteres):`);
    if (nova == null) return; await AUTH.trocarSenha(login, nova); avisar('Senha trocada.');
  }));
  document.querySelectorAll('[data-upapel]').forEach(b => b.onclick = tenta(async () => {
    const u = (await AUTH.usuarios()).find(x => x.login === b.dataset.upapel);
    await AUTH.alterar(u.login, { papel: u.papel === 'admin' ? 'campo' : 'admin' }); await revalidarSessao(); recarregar();
  }));
  document.querySelectorAll('[data-ufuncao]').forEach(sel => sel.onchange = tenta(async () => {
    await AUTH.alterar(sel.dataset.ufuncao, { funcao: sel.value }); await revalidarSessao(); avisar('Função alterada.');
  }));
  document.querySelectorAll('[data-uativo]').forEach(b => b.onclick = tenta(async () => {
    const u = (await AUTH.usuarios()).find(x => x.login === b.dataset.uativo);
    await AUTH.alterar(u.login, { ativo: !u.ativo }); await revalidarSessao(); recarregar();
  }));
}

async function revalidarSessao() {
  const s = await AUTH.atual();
  if (!s) { S.usuario = null; mostrarUsuarioNoTopo(); return telaLogin(); }
  S.usuario = s; S.sessao.equipe = s.nome; mostrarUsuarioNoTopo();
  if (s.papel !== 'admin' && !document.getElementById('aba-projeto').hidden) mostrarAba('coleta');
}
