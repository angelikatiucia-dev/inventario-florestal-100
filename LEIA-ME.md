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

## Planejamento pré-inventário (só no programa de computador, Windows e Mac)
Aba **Planejamento** (só administrador). Os dados públicos são baixados da internet; os do imóvel ficam só no computador.

1. **CAR do imóvel**: o .zip do SIMCAR/SICAR (AIR, APP, ARL, AVN, hidrografia, nascentes…). Mostra o quadro de áreas e define a área de manejo (vegetação nativa, reserva legal, imóvel menos consolidada, ou AMF/UPA importada).
   - **Base da SEMA-MT**: baixa do geoportal da SEMA (WFS de geo.sema.mt.gov.br) só a região do imóvel, com 2 km de margem, e guarda no banco local: CAR validado e em análise dos vizinhos, APP/ARL/nascentes do CAR validado, AUTEX, AEF, AD, embargos e autos (SEMA e SIGA), desmatamento SEMA 2012–2018, cursos e massas d'água (SEMA e SFB 1:25.000), UC, terras indígenas e zonas de amortecimento. Avisa embargo, auto, UC/TI e sobreposição de CAR sobre o imóvel, lista as autorizações com link do PDF e soma o desmatamento SEMA na dinâmica. Os mosaicos anuais da SEMA (Landsat 1984–2018, SPOT 2008, Resourcesat 2012, Sentinel-2 2016–2025) aparecem no mapa para conferir a dinâmica ano a ano. CPF, CNPJ e nomes de pessoas não são guardados.
2. **Dinâmica de desmatamento 2000 até hoje**: perda anual de floresta do Hansen/UMD Global Forest Change (Landsat, 2001–2025) cruzada com PRODES e DETER do INPE (corte raso, corte seletivo, cicatriz de queimada) e com o NDVI atual. Gera `DESMATE`, `EXP_SELETIVA` e `EXP_EVENTUAL` com os mesmos campos da dinâmica entregue à SEMA. Avisa desmate após 22/07/2008, em APP e em reserva legal. A causa sugerida (corte raso, seletiva ou fogo) deve ser conferida pela RT; camadas interpretadas no QGIS ou do MapBiomas Fogo podem ser somadas.
3. **Matrícula**: lê o PDF (digital ou escaneado, com OCR em português) e aponta averbação de manejo (TRMFM, termo de manejo, utilização limitada), reserva legal, servidão, ônus, embargo e transmissões, com o trecho de cada ato.
4. **Declividade, hidrografia e índices**: relevo SRTM (classes Embrapa, APP > 45°, uso restrito 25–45°), canais de drenagem pelo relevo cruzados com a hidrografia do CAR (trechos que faltam no CAR), Sentinel-2 da última seca com NDVI, NDWI e NBR cruzados com APP, reserva legal e hidrografia.
5. **Logística**: estradas existentes (shapefile/KML ou OpenStreetMap), estrada principal pelo caminho de menor custo, secundárias a cada 400 m, esplanadas 20 × 25 m a cada 400 m fora de APP, faixas de 50 m, travessias de APP listadas, quadro de infraestrutura (% da UPA, limite de 2% do TR 02) e distância de arraste. Exporta os shapefiles e manda o mapa e as faixas direto para o app de campo.
6. **Relatório**: resumo de tudo em .html (imprime em PDF), com fontes, parâmetros e a norma de cada limite.
