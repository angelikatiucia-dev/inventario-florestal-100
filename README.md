# App de coleta do Inventário Florestal 100%

Versão 1 (19/12/2026). Segue a especificação aprovada da ficha de campo.

## Abas
- **Mapa**: imagem do projeto, limite do imóvel, UPA, UT, faixas numeradas, esplanadas, estradas, parcelas e as árvores já coletadas, com a posição do GPS ao vivo. Mostra em que UT e faixa a pessoa está, e o X e Y. O mapa é livre: um dedo arrasta; dois dedos arrastam, dão zoom e giram. **Centralizar** volta para a posição do GPS com o norte para cima, a bússola só volta o norte e **Seguir** faz o mapa acompanhar a pessoa. "Coletar árvore aqui" abre a ficha já com UT, faixa, X e Y. "Gravar trilha" registra o percurso (a tela fica ligada enquanto grava). Exporta trilhas, árvores e faixas em KMZ. O ponto do GPS tem uma seta que mostra para onde a pessoa está virada (norte do mapa, já com a declinação magnética). Em celular sem bússola, a seta aparece só andando.
- **Coleta**: ficha da árvore. Plaqueta sugerida em sequência, espécie, categoria, CAP, altura, fuste, sanidade, X e Y na faixa, GPS automático. Calcula DAP, AB, VCC e VSC na hora. Erros em vermelho bloqueiam; alertas em amarelo pedem confirmação.
- **Vincular espécies** (só administrador): a equipe lança a árvore pelo código dela (só nome popular) e o escritório escolhe aqui o nome científico da SEMA para cada código. O app sugere as espécies pelo nome popular e corrige todas as árvores do código. Sem decisão, os arquivos da SEMA não saem. Código digitado sozinho é o da equipe; o da SEMA é escolhido na lista de sugestões.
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
O pacote de mapa (.json ou .txt; para o Android, prefira .txt) é gerado no escritório com `ferramentas/gerar_pacote_mapa.py`, a partir da imagem GeoTIFF e dos shapefiles (os mesmos do Avenza). Os pacotes ficam só na pasta do computador e não vão para o GitHub, porque têm os limites do imóvel. Para levar ao celular, mande o arquivo por WhatsApp ou cabo e carregue na aba Mapa.

**Shape direto (1.0.23):** em Projeto → Mapa do projeto também entra shapefile, em .zip ou com o .shp, o .dbf e o .prj escolhidos juntos. A AEP do desmate ocupa o lugar da UPA no mapa. Picadas, imóvel, estradas e APP são reconhecidos pelo nome, e a numeração das faixas segue o campo FAIXA do shape. Se o shape for de outra fazenda, o app pergunta antes de trocar o mapa.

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
- Para levar os logins para outro celular: **Exportar usuários (.txt)** e importar na tela de primeiro acesso. No Android, também dá para tocar no arquivo no WhatsApp e escolher **Florest**. O backup também leva os usuários.
- As senhas ficam só no aparelho, protegidas (PBKDF2), nunca em texto. Esqueceu a senha: outra pessoa administradora troca. Tenha sempre 2 administradores.

## Tipo de projeto e parcelas (aba Parcelas)
Na aba **Projeto** escolha **PMFS** ou **PEF** e informe a área (AMF no PMFS, área do PEF).

**PMFS: parcelas permanentes (TR 02, item 4)**
- 1 parcela a cada 200 ha de AMF (mínimo 1). O app mostra quantas faltam.
- 10 × 250 m (ou 50 × 50 m), área mínima de 0,25 ha. Inclusão a partir de DAP ≥ 10 cm (CAP 31,4), configurável.
- Cada árvore da parcela tem X (ao longo da linha início → fim), Y (para o lado, como nas faixas) e a coordenada do GPS, e aparece no mapa ao ser salva. Editar uma árvore não troca a coordenada gravada.
- GPS de início e fim da parcela. Cada árvore tem número próprio na parcela e, se tiver, a plaqueta do IF 100%.
- **Remedição (2ª, 3ª medição...):** carregue a ficha da medição anterior (.xlsx ou .csv: a do SIMLAM ou outra com parcela, placa, espécie, CAP e altura) em "Ficha da medição anterior". O app cria as parcelas e as árvores e abre a medição seguinte. A equipe lança só CAP e altura novos, marca as mortas, cortadas ou não encontradas e inclui as árvores novas em "+ Árvore nova (ingresso)". O app mostra a medida anterior e pede conferência quando o CAP diminui ou cresce demais.
- **Corrigir a 1ª medição:** o botão "Corrigir a 1ª medição" deixa mudar nome, CAP e altura, incluir a árvore que faltou na ficha e marcar "Não encontrada". O valor original da ficha fica guardado (coluna CORRECAO na planilha das árvores das parcelas). Nome, número e posição mudam também nas medições seguintes; medida já lançada não muda.
- Exportar traz "Remedição das parcelas": crescimento por árvore, mortalidade e ingressos por parcela.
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

## Ordem das abas (1.0.12)
Projeto, Planejamento, 1ª fase, Mapa, Coleta, Árvores, Identificar, Parcelas, Cubagem, Exportar, Pós-inventário e Exploração.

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

## Exploração e monitoramento (aba nova na versão 1.0.12)
A aba **Exploração** abre no celular de cada pessoa da equipe, sem internet. Cada usuário tem uma **função** (Projeto → Usuários): motosserrista, operador de arraste, repique, baldeio, romaneador ou encarregado. A administradora vê tudo.

**Abertura da exploração (administradora, Exploração → Configurar).** Antes de começar, o app pede:
- Dados da AUTEX e do detentor: número e validade da AUTEX, prefixo do código das árvores no SISFLORA (vem com a AUTEX), nome, CPF ou CNPJ, inscrição estadual (para a NF) e CC-SEMA do detentor.
- Os arquivos aprovados pela SEMA em shape (.zip ou .shp/.dbf/.prj): UPA, UT, estradas, esplanadas, faixas e o inventário aprovado (INVENTARIO.shp, pontos, colunas do modelo SEMA: NUM_ARVORE, COD_UPA, COD_UT, FAIXA, CATEGORIA, COD_ESSEN, CAP, ALTURA, VCC, VSC…). O app reconhece cada arquivo pelo nome e a administradora confere antes de aplicar. As esplanadas viram os pátios (a que tem "central" ou "principal" no nome já fica como central). O volume aprovado (VCC/VSC do shape) passa a valer no saldo e nas comparações.
- Um checklist mostra o que falta. Depois, o **pacote de abertura** (.txt) leva configuração, mapa, inventário aprovado e logins para os celulares: no primeiro acesso, ele é importado na tela de login.

**Árvores (motosserrista e arraste).** Lista e mapa com todas as árvores do inventário. Tocar numa árvore (na lista ou no mapa) abre a ficha de campo do inventário: espécie, categoria, CAP, DAP, altura, VCC, VSC, UT, faixa, X e Y e a distância de quem está com o celular. O mapa mostra a infraestrutura do pacote de mapa (UPA, UT, faixas, estradas e esplanadas) e pinta as árvores de corte pela etapa: para abater, abatida, na esplanada, repicada, não abatida.
- Árvore de corte: o motosserrista confere a plaqueta e marca **Abatida**. Se não abater, marca o motivo (oca, morta, danificada, rachada, inacessível, outro).
- Remanescente, porta-sementes e proibida: o app mostra **NÃO CORTAR** e não pede nada.
- O operador de arraste vê as abatidas e marca **Arrastada** com a esplanada de chegada.
- Cada registro grava quem fez, a hora e o GPS. Quem registrou pode desfazer em até 30 minutos; depois, só a administradora. Registro desfeito fica no histórico.

**Repique (cadeia de custódia).** Na esplanada, a equipe abre a árvore pela plaqueta e lança todas as toras de uma vez, do pé para a ponta: 123A, 123B, 123C… Para cada tora: etiqueta QR (lida pela câmera ou digitada), D1 e D2 no pé, D3 e D4 na ponta, comprimento florestal e comercial. O volume é calculado por Smalian ou pela média dos 4 diâmetros (escolha em Configurar). O app sugere a próxima etiqueta da sequência, não aceita etiqueta repetida e avisa quando o volume passa do inventariado ou as toras ficam mais compridas que a árvore.

**Etiquetas QR.** Geradas no escritório (Configurar), com número sequencial, em folhas A4 de 12, 24 ou 40 etiquetas. Ler a etiqueta em qualquer tela (📷 Ler etiqueta) mostra tudo sobre a tora: árvore, espécie, diâmetros, comprimentos, volume, UT, esplanada e romaneio.

**Esplanadas e baldeio.** As esplanadas vêm do mapa (Configurar → Trazer do mapa); marque qual é a central. O baldeio para a central é registrado lendo a etiqueta ou pela plaqueta (todas as toras da árvore). No período restritivo (padrão 01/02 a 01/04, informado pela RT; conferir na Resolução CTF 10/2017 e na AUTEX) só entra no romaneio a tora que está na esplanada central.

**Romaneio de carga.** O romaneador lê a etiqueta de cada tora que sobe no caminhão. Ao fechar, o app gera a planilha (.xlsx) com o cabeçalho do romaneio, as toras e o resumo por espécie, e a folha para imprimir. O lançamento no SISFLORA 2.0 e a emissão da GF e da NF ficam com o operador, que usa o certificado digital. O layout de importação do SISFLORA não é público: as colunas seguem o romaneio de campo e precisam ser conferidas com o modelo oficial antes do primeiro lançamento.

**Modelo do SISFLORA.** A planilha segue o "Acompanhamento de Árvores" que o SISFLORA 2.0 exporta (ExportArvores.xlsx): Código, Essência, UT, Faixa, Longitude, Latitude, Esplanada, Volume (M3) e Situação. O código é o prefixo do projeto no SISFLORA (informado com a AUTEX) + a plaqueta + a letra da tora (51.4014.2024.185A); árvore que deu uma tora só fica sem letra. Árvore em pé sai como "Para Corte", tora no pátio como "Em Esplanada" e tora carregada como "Vendida". O romaneio leva uma aba nesse modelo com as toras da carga.

**Conferência com o SISFLORA.** No Monitoramento, importe a planilha exportada do SISFLORA. O app avisa se o prefixo da planilha não for o da AUTEX do projeto e compara com o campo: tora no SISFLORA sem repique no app (possível crédito sem madeira), "Vendida" sem carga registrada, volume ou espécie diferente, árvore que não é de corte, repique ainda não lançado e tora do campo que não está no SISFLORA.

**Volume autorizado.** A regra de tolerância do decreto foi retirada: o app não bloqueia nada por volume. Ele mostra o saldo por espécie (AUTEX digitada em Configurar ou, sem ela, o VCC de corte do inventário) e avisa quando o volume medido nas toras passa do autorizado.

**Clientes e veículos.** Cadastro dos destinatários da madeira e dos veículos transportadores, com uma pasta para cada um:
- Cliente: razão social, CNPJ/CPF, inscrição estadual, CC-SEMA, endereço, município, Licença de Operação (número e validade), documentos anexados (cartão CNPJ, IE, CC-SEMA, LO, parecer técnico da LO, em PDF ou foto) e fotos da fachada e do pátio tiradas pelo app, carimbadas com data, hora e coordenadas.
- Veículo: placa (e do reboque), tipo, RENAVAM, proprietário, motorista padrão com CPF, capacidade e documentos (CRLV, CNH).
- No romaneio, o romaneador escolhe o cliente e o veículo e tira a foto do caminhão carregado (com data e coordenadas). O romaneio não fecha sem CNPJ, IE, CC-SEMA e LO válida do cliente, fotos da fachada e do pátio, e a foto da carga. Foto do cliente com mais de 180 dias, falta do parecer da LO ou do CRLV geram alerta.
- O romaneio guarda uma cópia dos dados do cliente e do veículo no dia da carga, com as coordenadas do destino (foto do pátio) e da carga. A pasta de cada um pode ser baixada em .zip.

**Produção.** Por pessoa e por período: abates e arrastes (com o VCC do inventário), toras e volume do repique, baldeio, romaneios e dias trabalhados. Planilha para o pagamento por produção com o detalhe de cada registro.

**Envio ao escritório.** Não há servidor: cada celular guarda os registros. Quando pega internet, o app avisa e a pessoa toca em **Enviar**, que gera um pacote (.txt) para mandar por WhatsApp ou e-mail. No escritório, a administradora recebe os pacotes na mesma tela. O backup geral também leva a exploração.

**Monitoramento (administradora).**
- Inconsistências: abate de árvore que não é de corte; abate marcado longe da árvore (GPS de quem marcou x posição do inventário, para pegar árvore marcada sem a equipe ter chegado ao local); exploração e árvore abatida fora da UPA; deslocamento impossível entre dois abates; arraste ou repique sem abate; toras de árvore não abatida; espécie da tora diferente da árvore; volume acima do inventariado, acima de 40 m³ ou toras mais compridas que o dobro da altura; volume das toras quase igual ao do inventário em muitas árvores; etiqueta repetida, fora das faixas geradas ou fora de sequência; tora em dois romaneios; carga fora da esplanada central no período restritivo; espécie acima do autorizado ou sem autorização. Os critérios de volume vêm das auditorias do Ibama e são alertas, não limites legais.
- Imagens de satélite: compara uma imagem de antes com uma de depois e marca onde o dossel abriu, separando dentro e fora da UPA (com uma faixa de 300 m em volta). Duas fontes: **Sentinel-2** (grátis, 10 m, revisita de ~5 dias), baixado automaticamente pelo programa de computador; e **PlanetScope** (pago, ~3 m, quase diário), importando duas cenas Analytic Surface Reflectance (4 ou 8 bandas, GeoTIFF) baixadas na conta Planet. Manchas fora da UPA saem em KML para o Google Earth.

Bibliotecas de QR em `vendor/qr`: qrcode-generator (MIT) e jsQR (Apache 2.0).

## Novidades da versão 1.0.13 (Exploração)

- **Abertura (shapes aprovados)** virou uma aba própria dentro da Exploração, só para a administradora. É a primeira tela que ela vê enquanto a abertura não foi feita: shapes da UPA, UT, infraestrutura e inventário aprovados pela SEMA, AUTEX, prefixo e inscrição estadual.
- **Mapa dentro da Exploração**: o botão Mapa abre o mapa com as árvores coloridas pela etapa (inventariada, abatida, arrastada, repicada), faixas, estradas, esplanadas, UPA e UT.
- **Navegar até a árvore**: na ficha da árvore, o botão "🧭 Navegar até a árvore (GPS)" mostra seta, distância, rumo e uma linha no mapa do GPS até a árvore. O celular vibra ao chegar. Usa a bússola do celular quando ela existe.
- **Trilha (rastreamento opcional)**: "● Gravar trilha" no mapa grava o caminho de quem quiser. As trilhas encerradas vão no pacote "Enviar ao escritório", e quem recebe o pacote vê no mapa onde a exploração está acontecendo.
- **Etiqueta impressa no escritório**: no repique, o campo "Nº da etiqueta pregada na tora" começa vazio. A equipe digita (ou lê pelo QR) o número da etiqueta da tora A, e as toras seguintes recebem os próximos números em sequência, que podem ser corrigidos. Etiqueta fora das faixas impressas no escritório ou já usada bloqueia o salvamento. Depois de salvar, ler o QR (ou digitar o número em "📷 Ler etiqueta") mostra todos os dados da tora: árvore, espécie, UT, diâmetros, comprimentos, volume, esplanada e romaneio. A etiqueta de papel não muda; quem se atualiza é o cadastro ligado ao número dela.
- **Rascunho da NFA-e e da GF1**: em Romaneio, o botão "GF/NF" de cada romaneio monta o rascunho da NFA-e (nota avulsa da Sefaz-MT, emitida de graça na Sefaz Digital) e da GF1 do SISFLORA, com emitente, destinatário, produtos por espécie, transporte, informações complementares, coordenadas, CC-SEMA e validade da GF. Cada campo tem "copiar". A lista "Falta preencher" mostra o que falta. Natureza da operação, CFOP, NCM e preço por m³ são informados pelo escritório, conforme o contador; o app não sugere esses valores. Depois de emitir nos sites oficiais, o operador anota os números da NF e da GF, que aparecem na lista de romaneios e vão no pacote de envio. O app não emite nem entra no SISFLORA ou na Sefaz.
- **Monitoramento com imagens dentro do app**: com internet, o app procura sozinho cada passagem nova do Sentinel-2 (a cada ~5 dias), baixa só o recorte da UPA (celular, navegador ou computador) e compara com a imagem de antes da exploração. As imagens ficam numa linha do tempo; tocando numa delas aparece o resultado. Cenas com nuvem acima do limite (padrão 20%) são puladas, e cenas que mudam em mais de 30% da área de uma vez são marcadas como fumaça ou névoa, sem alerta. São no máximo 6 imagens por busca (cerca de 8 MB cada); a busca automática pode ser desligada. Para a PlanetScope (paga), o app baixa a área da UPA em GeoJSON e abre a plataforma da Planet, onde vocês pagam e baixam as cenas para importar aqui.

## Novidades da versão 1.0.14: comissão por m³

- Nova aba **Colaboradores (R$/m³)** na Exploração, só para a administradora: nome, CPF, telefone, PIX, usuário do app (opcional) e o valor pago por m³ em cada atividade (motosserra, arraste, repique).
- Ao marcar **Abatida**, **Arrastada** ou salvar o **repique**, o celular pede o operador entre os colaboradores daquela atividade. O último escolhido fica pré-selecionado.
- A aba **Produção** mostra a comissão de cada colaborador no período: quantidade, m³, R$/m³ e total. Abate e arraste pagam pelo volume medido nas toras da árvore; antes do repique usam o VCC do inventário, marcado com * (provisório). Repique paga pelo volume das toras medidas. Registros anulados não pagam.
- A planilha de produção ganhou as abas COMISSAO (com CPF e PIX) e COMISSAO_DETALHE (árvore por árvore, tora por tora).
- A lista de colaboradores vai para os celulares no pacote da abertura e no backup do projeto.

### Lançamento da tora no repique (1.0.14)

Cada tora tem etiqueta (número ou QR), árvore-mãe, seção (A, B, C… do pé para a ponta), D1 e D2 no pé, D3 e D4 na ponta (cm), comprimento florestal e comprimento comercial (m). O app calcula:

- **Volume florestal** = (média de D1, D2, D3, D4)² × comprimento florestal × π × 0,7 ÷ 40.000
- **Volume comercial** = (média de D3 e D4)² × comprimento comercial × 0,7854 ÷ 10.000

O fator de forma (0,7) e o volume que vale no romaneio, no SISFLORA, na NF e na comissão (comercial, por padrão) ficam em Configurar. As planilhas trazem as colunas VOL_FLORESTAL_M3 e VOL_COMERCIAL_M3.

## 1.0.15

- A aba Repique passou a se chamar **🪵 Lançamento das toras** e mostra a lista de todas as toras lançadas (etiqueta, árvore-mãe, seção, D1 a D4, comprimentos, volume florestal e comercial).
- No escritório, a administradora pode lançar as toras de qualquer árvore de corte, mesmo sem o abate marcado no campo; o app registra o abate e o arraste junto (sem operador, fora da comissão).
- Os instaladores saem mesmo quando o GitHub fica sem máquina Mac; o .dmg entra na mesma versão depois.

## 1.0.20

- **Romaneio, aba do SISFLORA:** árvore que deu uma tora só (código sem letra) agora entra na planilha da carga.
- **Romaneio impresso:** a coluna m³ mostra o volume que vale no romaneio (antes saía o florestal) e a coluna Esplanada mostra o nome da esplanada.
- **Anular romaneio** (só administradora): devolve as toras para a esplanada e guarda quem anulou e o motivo. Não cancela NF nem GF nos sites oficiais.
- **Programa de computador:** desfazer registro, anular toras e trocar senha usam uma janela própria, porque o programa não abre a caixa de texto do navegador.

## 1.0.21

- **Exportar:** "Planilha primitiva" e "Diagnóstico" não faziam nada ao tocar (o mesmo acontecia com "Parcelas permanentes" até a 1.0.17). Agora todo botão gera o arquivo ou diz por que não gerou.
- **Exportar:** o backup passou para o topo da aba, com a contagem do que há no aparelho (árvores, parcelas, trilhas).
- **Aviso "Enviar agora":** só aparece para quem tem função na exploração. Antes, as trilhas da equipe do inventário abriam o envio da exploração, que não leva as árvores nem as parcelas.
- **Importar backup:** a mensagem mostra também as árvores de parcelas recebidas.
