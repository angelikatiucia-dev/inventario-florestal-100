# App de coleta do Inventário Florestal 100%

Versão 1 (19/12/2026). Segue a especificação aprovada da ficha de campo.

## Abas
- **Mapa**: imagem do projeto, limite do imóvel, UPA, UT, faixas numeradas, esplanadas, estradas, parcelas e as árvores já coletadas, com a posição do GPS ao vivo. Mostra em que UT e faixa a pessoa está, e o X e Y. "Coletar árvore aqui" abre a ficha já com UT, faixa, X e Y. "Gravar trilha" registra o percurso (a tela fica ligada enquanto grava). Exporta trilhas, árvores e faixas em KMZ.
- **Coleta**: ficha da árvore. Plaqueta sugerida em sequência, espécie, categoria, CAP, altura, fuste, sanidade, X e Y na faixa, GPS automático. Calcula DAP, AB, VCC e VSC na hora. Erros em vermelho bloqueiam; alertas em amarelo pedem confirmação.
- **Árvores**: lista, totais por categoria, volume de corte, editar e apagar. Avisa plaquetas repetidas.
- **Identificar**: identificação botânica assistida. "Ensinar o app" cadastra referências de espécies conhecidas (características de casca, tronco, exsudato, cheiro e folha + fotos). Na coleta, o botão "Não sei a espécie" abre a ficha de características e o app sugere as espécies mais parecidas. Se ninguém souber, a árvore fica "a confirmar" com fotos, e a RT confirma depois. Cada confirmação vira nova referência. O ArquivoInventario.csv só sai quando não há árvores a confirmar.
- **Cubagem**: Huber em seções de 2 m sobre as árvores abatidas. FF por espécie e total, CV. Só libera aplicar o FF na próxima UPA com CV < 15%.
- **Projeto**: imóvel, UPAs com FF, importação das faixas (CSV), lista de espécies (CSV), limites de alerta.
- **Exportar**: ArquivoInventario.csv (padrão SEMA), Ficha de Campo, KML, Resumo por UT, Cubagem. Backup para juntar as equipes.

## Arquivos CSV de entrada (separador ponto e vírgula)
- Faixas: `UPA;UT;Faixa;E inicial;N inicial;Azimute;Comprimento`
- Espécies: adicionadas pela busca na Tabela de Essências da SEMA (aba Projeto).

## Observações
- Espécies: Tabela de Essências da SEMA-MT (19.842 registros). A lista inicial do projeto traz as 80 essências usadas nos projetos aprovados. DMC padrão 50 cm, editável por espécie. Castanheira (Bertholletia) e seringueira (Hevea) já vêm como protegidas.
- Os dados ficam no aparelho. Exporte o backup todo dia.
- Para instalar no Android com GPS, o app precisa estar publicado num endereço https.

## Mapa do projeto
O pacote de mapa (.json) é gerado no escritório com `ferramentas/gerar_pacote_mapa.py`, a partir da imagem GeoTIFF e dos shapefiles (os mesmos do Avenza). Os pacotes ficam só na pasta do computador e não vão para o GitHub, porque têm os limites do imóvel. Para levar ao celular, mande o arquivo por WhatsApp ou cabo e carregue na aba Mapa.

## Instalar no celular e no computador
Endereço: https://angelikatiucia-dev.github.io/inventario-florestal-100/

- **Android (Chrome):** abra o endereço e toque em **⬇ Instalar app** no topo (ou menu ⋮ → "Instalar app"). O ícone Florest aparece na tela inicial e o app funciona sem internet.
- **iPhone/iPad (Safari):** Compartilhar → "Adicionar à Tela de Início".
- **Computador (Chrome ou Edge, Windows ou Mac):** abra o endereço e clique em **⬇ Instalar app** (ou no ícone de instalar na barra de endereço). Ele abre em janela própria, como um programa, com a tela larga para o mapa e as tabelas.
- Abra o app uma vez com internet depois de cada atualização para baixar a versão nova.

## Login e senha
- No primeiro acesso em cada aparelho, crie a conta de **administrador** (ou importe o arquivo de usuários de outro aparelho).
- A administradora cadastra a equipe na aba **Projeto → Usuários** (papel Campo ou Administrador), troca senhas e desativa usuários.
- Usuário de **Campo** não vê a aba Projeto nem o botão de apagar dados.
- Cada árvore, trilha e foto grava quem coletou (`coletor`).
- Para levar os logins para outro celular: **Exportar usuários (.json)** e importar na tela de primeiro acesso. O backup também leva os usuários.
- As senhas ficam só no aparelho, protegidas (PBKDF2), nunca em texto. Esqueceu a senha: outra pessoa administradora troca. Tenha sempre 2 administradores.

## Tipo de projeto e parcelas (aba Parcelas)
Na aba **Projeto** escolha **PMFS** ou **PEF** e informe a área (AMF no PMFS, área do PEF).

**PMFS: parcelas permanentes (TR 02, item 4)**
- 1 parcela a cada 200 ha de AMF (mínimo 1). O app mostra quantas faltam.
- 10 × 250 m (ou 50 × 50 m), área mínima de 0,25 ha. Inclusão a partir de DAP ≥ 10 cm (CAP 31,4), configurável.
- GPS de início e fim da parcela. Cada árvore tem número próprio na parcela e, se tiver, a plaqueta do IF 100%.
- Medições: 1ª antes da exploração, 2ª logo após, 3ª três anos depois e depois a cada 5 anos. "+ Nova medição" copia as árvores vivas para remedir.

**PEF: inventário amostral para lenha (TR 03, item 2.6, e TR 12, item 3.2)**
- Parcelas de lenha de 10 × 100 m (0,1 ha), DAP ≥ 15 cm (CAP ≥ 47,1). Ao escolher PEF o app já ajusta o tamanho.
- Estatística em tempo real (amostragem casual simples): média em m³/ha e st/ha, variância, desvio-padrão, CV, t de Student a 95%, erro-padrão, erro de amostragem absoluto e relativo, intervalo de confiança, volume total e número de parcelas necessárias para erro ≤ 10%.
- Fator m³ → st de 1,3 (Decreto 1.375/2008). Alerta quando mais de 20% dos indivíduos estão sem identificação.

**Exportar**
- Planilha SIMLAM (.xlsx) no mesmo modelo da PARCELA PERMANENTE.xlsx aprovada: abas COORDENADAS e AMOSTRAS (FAIXA, PLAQUETA, COD_ESP, NOME_POP, CAP, DAP, ALTURA, VSC, VCC).
- PEF: relatório estatístico (.xlsx), com o quadro por parcela.

## Espécies ameaçadas, proibidas de corte e porta-sementes
- **Proibidas de corte (marcação automática):** espécies CR e EN da Portaria MMA 148/2022, castanheira e seringueira (Decreto 5.975/2006) e as marcadas como protegidas no projeto. Ao escolher a espécie, o app já seleciona a categoria "Proibida de corte" e não deixa salvar como Corte.
- **Vulneráveis (VU):** recebem um selo laranja. O corte é permitido, mas com a regra de porta-sementes mais rígida.
- **Porta-sementes:** a aba Árvores mostra, por UPA e espécie, quantas são necessárias e quantas faltam. A regra geral é 10% de (corte + PS) e no mínimo 3 árv./100 ha (Resolução CONAMA 406/2009). Para VU, 15% e 4 árv./100 ha.
- **Densidade:** espécie com menos de 0,05 árv./ha na UPA aparece como "não abater", como na planilha DIAGNÓSTICO.
- Todos os limites são ajustáveis no projeto. Informe a área de cada UPA na aba Projeto.

## Arquivos para SEMA e SIMLAM (aba Exportar)
- ArquivoInventario.csv: no modelo ModeloInventarioFlorestal.csv do SIMLAM.
- Shapefile INVENTARIO (.zip): pontos em SIRGAS 2000 / UTM, com as mesmas colunas do INVENTARIO.SHP da SEMA.
- Diagnóstico de porta-sementes e densidade (.xlsx).
- Planilha primitiva (.xlsx).
- Parcelas no modelo SIMLAM (.xlsx).

## Ordem das abas (1.0.11)
Projeto, Planejamento, 1ª fase, Mapa, Coleta, Árvores, Identificar, Parcelas, Cubagem, Exportar e Pós-inventário.

## 1ª fase (aba nova na versão 1.0.11, só para administrador)
A Licença Florestal pode ser protocolada antes do inventário 100%, o que adianta a aprovação. A aba reúne os dados do imóvel e das partes, o histórico de exploração seletiva e fogo vindo da dinâmica do Planejamento, o checklist da pasta E-SAC (01 a 21), o pacote `.zip` da 1ª fase, o ofício das partes, a súmula de publicação e a resposta a notificação da 1ª fase.

**Histórico da área (dinâmica do Planejamento):** o app guarda, por área, quantas explorações seletivas e quantos fogos aconteceram. Duas seletivas na mesma área: a área não pode entrar no manejo (sai da AMF/UPA). Seletiva e fogo na mesma área: o app inclui o relatório técnico de fogo (item 22) para a RT completar. A camada `RESTRICAO_HISTORICO` vai no DINAMICA.zip. Regra informada pela RT; a norma exata ainda precisa ser confirmada.

## Pós-inventário (aba nova na versão 1.0.11, só para administrador)
Depois do levantamento 100%, a aba **Pós-inventário** faz o processamento, preenche os termos de referência e organiza os arquivos para o protocolo no SIMLAM.

**Dados:** as árvores coletadas no app ou um **ArquivoInventario.csv** no modelo do importador do SIMLAM feito em outro programa. Escolha a UPA, informe a área líquida e o ciclo de corte. A área de cada UT é opcional e serve para conferir a intensidade por UT.

**Processamento (TR 02 SUGF, Formulário II):** nº de árvores e área basal por categoria, CAP de corte e de porta-semente, intensidade em área basal, volume de corte com e sem casca (total e por ha), estoque futuro = volume remanescente (m³/ha) + ciclo × 0,86, resíduo sem vistoria = 0,5 st × VCC de corte (como no Anexo II aprovado). Conferido com os Quadros de A a H aprovados da Faz. São Paulo (mesmos valores).

**Conferência antes do protocolo:** plaquetas repetidas, corte abaixo do DMC, espécie proibida marcada para corte, intensidade acima de 30 m³/ha (UPA e UT), porta-sementes por espécie (10% e 3 árv./100 ha), espécies com até 3 árv./100 ha marcadas para corte, nome científico incompleto, árvores sem coordenada e infraestrutura acima de 2% da UPA. Decreto MT 1.313/2022, art. 37: 10% de remanescentes e 10% de porta-sementes por espécie (mínimo 3 árv./100 ha) e espécie com menos de 5 árv./100 ha no total é rara, com corte vedado. Ipê, cumaru e cedro (CITES): IN SEMA 06/2023, art. 11-A, incluído pela IN SEMA 01/2025 (UT de ~100 ha até 150 ha, 30 m³/ha por UT com compensação entre UTs da UPA, ciclo inicial de 35 anos, 10% e 3 árv./100 ha por UT, 15% e 4 árv./100 ha por UT para CITES e vulneráveis, controle do volume explorado pela RT) e IN Ibama 28/2024: DMC e intensidade por tipologia (aberta ou densa), espécies proibidas, densidade mínima de 5 árv./100 ha, retenção de 15% e 4 árv./100 ha por UT e exsicatas de 3% das árvores de corte, ou 1% com mais de 3 UPAs, mínimo 2 por UT (IN Ibama 5/2025, que alterou a 28/2024 e revogou o "todas mantidas até 4/100 ha"). Espécies vulneráveis (VU, Portaria MMA 148/2022) com corte precisam de 15% e 4 árv./100 ha de porta-sementes e saem num quadro próprio; as ameaçadas, as de ocorrência questionada e as de nome incompleto entram na relação de exsicatas para herbário. Também confere o que a SEMA já cobrou nas notificações das fazendas Vale do Verde: porta-semente com DAP abaixo de 50 cm (Decreto 1.313/2022, art. 37, II), DAP abaixo de 25 cm, altura abaixo de 4 m, espécies com ocorrência questionada no REFLORA, UT sem corte e, com o mapa carregado, árvore fora da UPA, árvore em APP e porta-semente/remanescente dentro de esplanada.

**Termos de referência (Word editável):** Formulário II (roteiro do POA), Quadros de A a H (também em .xlsx, com o quadro das espécies comerciais por categoria), quadros de volume de toras por UT, Anexo II (pedido de aproveitamento de resíduo, sempre incluído na 2ª fase e nas respostas de NP da 2ª fase: 0,5 st por m³ de tora autorizada, mais a casca, IN SEMA 06/2023 e TR 08), declaração de eventos naturais e exploração incidente, ofício das partes e da relação jurídica e a publicação para DOE e jornal. Os números do inventário entram sozinhos; o que o app não sabe sai em amarelo como PREENCHER. Os dados do proprietário, do detentor e da RT ficam salvos no projeto.

**Exportação para o protocolo (.zip), no modelo das pastas da Vale do Verde XX e XXII:**
- **2ª fase (POA/AUTEX):** `Manejo <IMÓVEL>/2ª FASE/PROTOCOLO/` com os documentos numerados de 01 a 18+ na ordem do protocolo (os gerados pelo app já em .docx; os que vêm de fora como `NN. nome - FALTA.txt`, que somem quando marcados como prontos no checklist), `SIMLAM/` (ArquivoInventario.csv, quadros, diagnóstico, planilha primitiva, parcelas), `MAPA DIGITAL/` (shapefile do inventário e das parcelas em SIRGAS 2000) e `INFRAESTRUTURA/` (do Planejamento, no computador).
- **1ª fase (Licença Florestal/e-SAC):** na aba 1ª fase. `1ª FASE/E-SAC/` de 01 a 21 (ofício e publicação gerados; 22 relatório de fogo quando houver), `WORD MANEJO/` e `mapa digital/` (dinâmica, do Planejamento).
- **Resposta a notificação (NP):** cole os itens da NP; o app monta o ofício de atendimento item por item com a resposta sugerida (e o que ainda está pendente em amarelo) e junta só os documentos refeitos que cada item pede.

O app não assina nem protocola: a RT revisa os .docx, salva em PDF numerado, assina (.p7s) e protocola no SIMLAM/e-SAC.
