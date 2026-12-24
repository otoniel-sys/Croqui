# Plano do Croqui

**Status:** editor (Etapas 0 a 3) aprovado em 2026-12-03. Nova ordem, com o gerador de mapas, aprovada em 2026-12-04. A proposta do gerador está em `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`.

## Onde paramos (atualizado em 2026-12-24)

**As Etapas 1 a 7 e a 7B estão concluídas. A Etapa 8 e as melhorias do gerador (props no chão e tokens espalhados) estão no `main`; as melhorias foram testadas pelo usuário em 2026-12-24.** Já dá para criar um mapa (cor, textura ou battlemap), ver a grade, dar zoom e mover a câmera. A biblioteca importa pastas de mapas, tokens e props, mostra miniaturas, busca, favorita e lembra tudo ao reabrir; clicar num mapa abre o Novo mapa com ele. Tokens e props vão da biblioteca para o mapa arrastando, e dá para mover, girar, redimensionar, duplicar, excluir, ordenar, editar as propriedades e organizar as camadas, tudo com desfazer. O mapa é salvo num arquivo `.mapa.json` com as imagens copiadas ao lado, abre de novo mesmo depois de mudar de pasta, avisa antes de perder alterações e aparece em Meus mapas e nos recentes. Gerar mapa (Ctrl+G) escolhe um local lido do banco, põe props e tokens e abre o resultado no editor.

**Rumo do projeto:** o Croqui vai **gerar e povoar mapas a partir de uma descrição**, usando a IA do próprio usuário (Claude, Gemini ou GPT) e um banco de mapas e tokens. O editor serve para conferir e ajustar o resultado antes de mandar para o TTS.

### Ao voltar, comece por aqui

**1. Melhorias do gerador: testadas pelo usuário e juntadas no `main` em 2026-12-24.** O prompt do teste (sala suja de terra, círculo de ritual com sangue e 3 zumbis de sangue) saiu com o círculo e o sangue como props do banco e os zumbis espalhados. Plano em `docs/superpowers/plans/2026-12-24-melhorias-do-gerador.md`.

**Também da Etapa 8, ainda sem teste do usuário:** Gerar de novo, cancelar durante o pedido, dois lugares ligados lado a lado, a Rever leitura (clique direito num mapa lido) e "Importar outra pasta" abaixo da busca.

**2. O que só o usuário pode fazer:**
- 8 das 16 leituras ficaram com a grade estimada: conferir na Rever leitura ou pôr o tamanho no nome da pasta e ler de novo. Um local deu erro na última leitura ("Tentar de novo os que falharam" em Ler o banco).
- Decidir o que apagar de `descartes/`, inclusive a pasta 6. Nada foi apagado.
- Se quiser, comprar o pack de tokens de personagens. Sem ele, o gerador usa o token genérico (círculo com a cor da categoria e a inicial) quando faltar imagem.

**Antes da Etapa 9:** o usuário confere a identidade visual nova no app (ramo `identidade-visual`) e diz se junta no `main`.

**3. Depois: Etapa 9 (exportar para o TTS). O plano está escrito e espera a aprovação do usuário:** `docs/superpowers/plans/2026-12-24-exportar-para-o-tts.md` (ramo `etapa-9-exportar-tts`). Antes de construir:
- o usuário aprova o plano e as 4 decisões dele (fundo em JPEG 90 em vez de PNG, lado máximo de 8.192 px, fundo como `Custom_Tile` travado, 1 unidade do TTS por quadrado);
- o usuário cria a conta e o projeto grátis no Supabase (ou autoriza criar pelo conector) e o bucket público `croqui`; a chave secreta ele digita só no Croqui, nunca no chat;
- no meio da construção (Tarefa 4) há uma calibração no TTS com o usuário: carregar "Croqui - calibracao" e dizer quanto o tile e os tokens medem. É a única parada.

O GPT pela assinatura ficou para depois. Para conferir o formato, `matanlurey/tts-save-format` (GitHub) tem o JSON Schema dos saves do TTS; serve de referência, não substitui o arquivo real.

**Ferramentas novas (2026-12-24):** `npm run checar` roda tsc, lint, testes e cargo juntos (`-- --rapido` pula o cargo). A skill do projeto `conferir-no-app` (`.claude/skills/`) abre o app com a depuração do WebView2, tira foto, roda código na janela e guarda e devolve as configurações do usuário.

### O que foi feito em 2026-12-24

- Identidade visual (ramo `identidade-visual`, ainda fora do `main`): o símbolo é um marcador de evidência amarelo com um olho vermelho, escolhido pelo usuário entre 3 versões. Ele virou o ícone do app (todos os tamanhos saem de `src-tauri/icons/croqui.svg` com `npx tauri icon`; depois de trocar os ícones, rodar `cargo clean -p croqui` em `src-tauri`, porque o Cargo não percebe a troca e o app continua com o ícone velho) e aparece na barra de cima e em destaque na tela sem mapa, onde a planta ganhou um marcador ao lado do círculo de ritual. Proposta em `docs/superpowers/specs/2026-12-24-identidade-visual-design.md`. Falta o usuário ver no app e dar o OK para juntar no `main`.
- Plano da Etapa 9 escrito. O usuário deixou ler os Saved Objects deste PC como modelo (só ler); os campos estão em "Anotações para a exportação". Ele joga online, então as imagens vão por link (Supabase), e ainda não tem conta no Supabase.
- O usuário testou a geração: a 1ª pelo Gemini com a chave estourou o tempo (180 s, causa desconhecida); pela assinatura com o Opus funcionou. Importou `mapas/battlemaps`, `tokens/prontos` e `mapas/props` e leu 12 locais (16 lidos ao todo).
- Melhorias do gerador, em 4 tarefas (testadas pelo usuário e juntadas no `main` no mesmo dia): tokens espalhados pelo cômodo e longe das paredes; a IA pede props do banco (vocabulário de até 15 palavras por pasta); props postos no chão antes dos tokens, com os que não são de piso virando obstáculo; interruptor "Decorar com props". Revisão final (Opus) com 2 achados importantes, corrigidos: prop com nome fora do vocabulário agora é achado pelas etiquetas, e o `config.mjs` da skill nunca sobrescreve as configurações do usuário. 462 testes TS e 116 Rust.
- **Ficou para depois (da revisão das melhorias, não atrapalha o uso):** espalhar num mapa 100×100 aberto com 30 props e 40 tokens leva cerca de 1,7 s; falta um teste do prop grande indo para o cômodo vizinho; o prefixo `cinz` tira "cinzas" do vocabulário; o aviso "1 de X foram para Y" sem concordância; `cdp.mjs` sem prazo de conexão; arrastar um prop à mão usa 140 px por quadrado e deixa os props do pack (200 px) 1,43 vez maiores.

### O que foi feito em 2026-12-22

- Plano da Etapa 8 escrito e aprovado (inclusive o catálogo de nomes de Ordem Paranormal).
- Etapa 8 construída nas 10 tarefas: correções do teste da Etapa 7, fundo mosaico, catálogo e escolha de imagens, posicionar só em quadrados livres, montar o mapa, pedido à IA e conferência do plano, token genérico, a store que gera, a janela Gerar mapa (Ctrl+G) com Gerar de novo, e a tela Rever leitura (clique direito num mapa lido na biblioteca).
- Revisão final pelo Opus (o Fable passou a pedir créditos extras): 2 achados importantes e 1 menor reclassificado, corrigidos com teste.
- Segunda revisão, pedida pelo usuário, que não pôde testar no dia: corrigidos também 5 itens menores (cômodos de nome curto, andares da mesma pasta, token sem inicial, pincel contínuo em Rever leitura e login conferido de novo depois de um erro). 442 testes TS e 117 Rust passando; tsc, lint e clippy limpos.
- Juntada no `main` e enviada ao GitHub, sem o teste do usuário no app.
- Conferido pela tela: janela Gerar mapa, marcas "Lido", menu do clique direito e Rever leitura. `biblioteca.json` e `banco.json` do usuário ficaram iguais.

### O que foi feito em 2026-12-21

- Proposta e plano da Etapa 7B aprovados, com os pedidos do usuário: Opus disponível, cota em %, aviso em 65% e guia de modelos.
- Etapa 7B construída, revisada, testada pelo usuário no app, juntada no `main` e enviada ao GitHub.
- Tudo encerrado: nada pela metade, nenhum ramo aberto para continuar.

### Histórico das etapas

1. **Etapa 6 concluída.** Testada no app pelo usuário em 2026-12-19 (9 de 9 itens passaram) e juntada no `main`.
2. **Banco de imagens organizado (2026-12-19).** O pack ARSENAL PARANORMAL e as outras fontes (compradas ou de uso livre) foram avaliados um a um (4.779 arquivos) e reorganizados em três pastas na raiz do projeto, todas ignoradas no Git, cada uma com um `LEIA-ME.md`:
   - `mapas/battlemaps/<Local>/`: 47 locais, um por pasta, com as variações juntas (203 imagens);
   - `mapas/props/<Categoria>/`: 1.367 props em 34 categorias;
   - `mapas/texturas/`: 115 pisos e paredes;
   - `tokens/prontos/`: 430 tokens;
   - `tokens/kit-de-criacao/`: 2.297 partes para montar tokens (Em pé, Caído, Rostos), ainda sem uso;
   - `descartes/`: 379 arquivos em 5 grupos (repetidos, com grade repetida, metades do Roll20, fora do Croqui, sem utilidade), mais a pasta 6 descrita abaixo, **esperando o usuário decidir o que apagar**.

   Também foram extraídos 21 mapas dos zips e 256 assets que só existiam nos pacotes do Dungeondraft, montados 8 mapas inteiros a partir das metades do Roll20 e recortados 4 tokens de uma folha. `descartes/registro-da-organizacao.tsv` diz de onde veio cada arquivo. Nada foi apagado.
   Depois disso, o usuário acrescentou 55 criaturas de Ordem Paranormal. Elas ficaram em `tokens/prontos/Criaturas/` por elemento (Conhecimento, Energia, Morte, Sangue e Degolificada). Tirei o fundo branco de 12 delas, e os originais estão em `descartes/6 Originais com fundo branco`.
3. **Etapa 7 (Conectar a IA e ler o banco): testada no app pelo usuário em 2026-12-19, com o Gemini (`gemini-3.8-flash`).** Leu Cemitério, Igreja 13x26 e Igreja 13x26 - Porão (cerca de 1,5 min por local), o Parar funcionou, e ao reabrir nada foi lido de novo. Plano em `docs/superpowers/plans/2026-12-19-conectar-ia-e-ler-banco.md`. As 10 tarefas foram feitas no ramo `etapa-7-ia-e-banco`: chaves no cofre do Windows, janela Configurações de IA (Ctrl+,), adaptadores do Claude, Gemini e GPT, imagem com grade numerada, conferência da resposta com `zod`, `banco.json` e a janela Ler o banco (Ctrl+Shift+L) com confirmação, progresso e Parar. 306 testes TS e 79 Rust passando, depois da revisão final (3 achados importantes corrigidos). Juntada no `main` e enviada em 2026-12-19.
   - Do teste no app, para corrigir depois:
     - o botão "Importar pasta" some quando a aba já tem uma pasta; deixar "Importar outra pasta" sempre visível;
     - pasta com o tamanho de outro mapa no nome (`Igreja 13x26 - Porão`) dá grade errada (50×60 pelos pixels); renomear com o tamanho do porão e avisar quando o tamanho do nome não serve para a imagem;
     - Cemitério ficou com grade estimada (32×21): conferir e pôr o tamanho no nome da pasta;
     - a contagem de locais com `battlemaps` inteira (esperado ~52) não foi anotada no teste.
   - Os descartes, inclusive a pasta 6 (originais com fundo branco), esperam a decisão do usuário.
4. **Etapa 7B (IA pelas assinaturas): concluída.** Testada no app pelo usuário em 2026-12-21 (tudo passou) e juntada no `main`. Proposta em `docs/superpowers/specs/2026-12-19-ia-pelas-assinaturas-design.md` e plano em `docs/superpowers/plans/2026-12-21-ia-pelas-assinaturas.md` (10 tarefas feitas).
   - **O que faz:** lê o banco pela assinatura do Claude Pro (Claude Code) ou do Google AI Pro (Antigravity), sem custo extra. Cada provedor escolhe entre Assinatura e Chave de API. O GPT continua só pela chave.
   - **Cota em %** nas Configurações de IA, em Ler o banco e na barra de status. Em 65% informa, em 75% avisa, em 90% pausa e pergunta, em 100% para.
   - **Guia de modelos** com vantagem, desvantagem, tempo e gasto. O padrão do Claude é o Opus; o do Gemini, o Helium (Low).
   - **Gasto menor:** imagem de até 1.568 px, sem gravar cache, sem ferramentas; dá para escolher quantos locais ler; três erros seguidos param a fila.
   - **Testado de verdade pela tela:** Casa Dupla 14x18 com o Opus e Plantação Assombrada 38x26 com o Helium, menos de 1% da sessão cada uma. As configurações do usuário foram devolvidas como estavam, então essas duas leituras não ficaram guardadas.
   - 360 testes TS e 113 Rust passando, depois da revisão final (5 achados importantes corrigidos).
   - A janela Ler o banco agora mostra há quanto tempo o local atual está sendo lido (era uma correção pedida no teste da Etapa 7).

**Ficou para depois (da revisão, não atrapalha o uso):**
- botões da barra ativos mesmo sem seleção (`Comando` já tem `ativo?: () => boolean` desde a Etapa 8; falta usar nos botões de edição);
- aviso visual quando o `NumberInput` corta um número;
- marcar "(oculta)" ou "(travada)" na lista de camadas de Propriedades;
- segurar Alt ao redimensionar também redimensiona a partir do centro (é do Konva);
- conferir no app se Esc ao renomear camada grava o nome mesmo assim.

**Ficou para depois (da revisão da Etapa 6, não atrapalha o uso):**
- gravar com `fsync` antes de renomear e apagar o `.tmp` se a gravação falhar no meio;
- Ctrl+S com o mapa aberto depois de mover a pasta dele recria a pasta antiga só com o JSON (o certo seria cair em "Salvar como");
- a estrela de um mapa em Meus mapas depende da caixa de letras do caminho;
- fechar pelo X com a janela Novo mapa aberta troca a janela pelo aviso, e Cancelar perde o que foi preenchido;
- uma imagem de origem sem permissão de leitura impede salvar o mapa inteiro (poderia virar "faltando");
- um mapa salvo dentro de uma pasta da biblioteca faz as cópias de `X_arquivos` aparecerem na biblioteca;
- cada Ctrl+S relê e recalcula o hash de todas as imagens de origem (lento com battlemaps grandes);
- miniatura do mapa em Meus mapas (vem com a exportação, na Etapa 9) e "Abrir recente" no menu Arquivo (o `ContextMenu` não tem submenu).

**Ficou para depois (da revisão da Etapa 7, não atrapalha o uso):**
- reduzir o battlemap para a IA com `thumbnail_exact` em vez de `resize_exact` (pico de ~650 MB num mapa de 12.000 px);
- `limpar_mensagem` troca "sk-" no meio de palavras ("task-type");
- `Requisicao` tem `Debug` automático com a chave nos cabeçalhos (esconder num `Debug` próprio);
- a tela de resultado de Ler o banco não cita os locais que nem foram tentados depois de uma interrupção;
- `banco.corrompido.json` é sobrescrito se o banco se danificar de novo;

**Ficou para depois (da revisão da Etapa 7B, não atrapalha o uso):**
- se o app fechar no meio de uma leitura do Gemini, a imagem reduzida fica em `C:\ProgramData\Croqui\leituras`; apagar as sobras ao abrir;
- o Claude Code roda na pasta temporária do usuário, com as ferramentas desligadas; a proposta pede uma pasta vazia só para a chamada;
- o teste de tempo limite não confere que os processos filhos morreram;
- mensagens de limite: a do Claude pelo Antigravity fala em Gemini, a hora de renovar não aparece, e qualquer erro com "limit" vira "a cota acabou";
- se o cofre do Windows falhar, as Configurações de IA escondem também as assinaturas;
- Testar tira o foco do teclado;
- a cota do Antigravity leva uns 8 segundos depois de cada local (é o tempo do programa).

**Ficou para depois (da revisão da Etapa 8, não atrapalha o uso):**
- quando os dois locais têm um cômodo com o mesmo nome, um `onde` com esse nome cai no do primeiro local (a IA vê os nomes originais);
- Rever leitura fecha sem perguntar se houver correção não salva;
- Rever leitura e Ler o banco no mesmo local ao mesmo tempo podem se sobrescrever;
- cancelar a geração não para o programa da IA, que segue gastando a cota até responder (ou 180 s);
- não há escolha do modelo para gerar nas Configurações de IA, só na janela Gerar mapa.

**Pendente da Etapa 4 (fica para depois, a pedido do usuário):** importar uma pasta real de battlemaps e uma de tokens no app. O teste com 300 imagens geradas passou. Battlemaps, props e tokens reais já existem e estão organizados nas pastas `mapas/` e `tokens/` da raiz do projeto (ignoradas no Git). Para testar, importe `mapas/battlemaps` como Mapas, `mapas/props` como Props e `tokens/prontos` como Tokens.

### Roteiro

| Etapa | O que entrega | Situação |
|---|---|---|
| 1. Projeto base | Janela, tema escuro, layout do editor | Pronta |
| 2. Modelo e histórico | Formato do mapa, operações, desfazer/refazer | Pronta |
| 3. Novo mapa, grade e câmera | Criar mapa por cor, textura ou battlemap; zoom e câmera | Pronta |
| 4. Biblioteca | Banco de mapas, tokens e props com miniaturas, busca e favoritos | Pronta |
| 5. Objetos no mapa | Arrastar da biblioteca, mover, girar, camadas, propriedades | Pronta (no `main` desde 2026-12-15) |
| 6. Salvar e abrir | Arquivo `.mapa.json`, recentes, Meus mapas | Pronta (no `main` desde 2026-12-19) |
| 7. Conectar a IA e ler o banco | Chave da IA no cofre do Windows; a IA descreve cada mapa | Pronta (no `main` desde 2026-12-19) |
| 7B. IA pelas assinaturas | Ler o banco com o Claude Pro e o Google AI Pro, cota em % e avisos | Pronta |
| 8. Gerar do banco e povoar | Descrever a cena e receber o mapa com tokens posicionados | No `main` desde 2026-12-22; falta o teste do usuário |
| 9. Exportar para o TTS | Mapa e tokens na mesa, com ou sem grade | A fazer |
| 10. Gerar com IA | Mapas e tokens novos criados pela IA de imagem | A fazer |
| 11. Névoa | Áreas escurecidas | A fazer |
| 12. Fechamento | Revisão, instalador e teste completo | A fazer |
| Fase 3. Modo ao vivo | Editar e ver na mesa aberta do TTS | Depois de tudo |

### Ao voltar

1. Se o app for necessário, veja antes se a porta 1420 está livre. O app não abre se ela estiver ocupada.
   ```powershell
   Get-NetTCPConnection -LocalPort 1420 -State Listen
   ```
   - **Deu erro dizendo que não encontrou nada:** a porta está livre.
   - **Apareceu uma linha:** rode `Stop-Process -Id NÚMERO`, com o número da coluna `OwningProcess`.
2. Rode `npm run tauri dev`. A partir de agora abre mais rápido, porque o Rust já foi compilado uma vez.
3. Continue pela primeira etapa que ainda tiver itens sem marcar.

**Frase para começar a conversa:** "Leia o CLAUDE.md e o docs/plano.md e continue de onde paramos."

### Situação em 2026-12-04

| Item | Situação |
|---|---|
| Rust, Build Tools (C++), Node e WebView2 | Instalados |
| Código em Rust (`cargo check`) | Passou sem erros |
| Tipos e lint | Passaram |
| Testes automáticos | 248 de 248 (TypeScript) e 29 de 29 (Rust), em 2026-12-19 |
| Janela do app | Abre; cria mapa com cor, textura ou battlemap; biblioteca funcionando |
| Git | Etapas 1 a 8 e as melhorias do gerador em `main` (da Etapa 8, a geração foi testada; Gerar de novo e Rever leitura ainda não); tudo em https://github.com/otoniel-sys/Croqui |

O botão de névoa continua apagado de propósito: ganha função na Etapa 11. Abrir e salvar funcionam a partir da Etapa 6.

### O que falta

- **Editor e banco:** Etapa 6.
- **Gerador:** Etapas 7, 8 e 10.
- **Exportar para o TTS:** Etapa 9.
- **Névoa e fechamento:** Etapas 11 e 12.
- **Modo ao vivo:** Fase 3, depois de tudo.

### Anotações para a exportação (Etapa 9)

- O programa do TTS fica em `C:/Program Files (x86)/Steam/steamapps/common/Tabletop Simulator`.
- Os dados do TTS ficam em `C:/Users/Usuario/Documents/My Games/Tabletop Simulator/Saves`. Essa pasta **existe** neste PC.
- Ela já tem exemplos reais. Os caminhos abaixo partem de `Saves`:

| Objeto | Exemplo |
|---|---|
| `Custom_Board` | `Saved Objects/Altar final.json` |
| `Custom_Tile` | `Saved Objects/Kit SODTL.json` |
| `Custom_Token` | `Saved Objects/4  reis/5 players.json` (a pasta tem dois espaços no nome) |
| `FogOfWar` | `Os 4 reis/TS_Save_36.json` |
| `FogOfWarTrigger` | `SODL/TS_Save_70.json` |

- O usuário deixou usá-los como modelo em 2026-12-24. Só ler; nunca alterar.
- **Campos estudados em 2026-12-24** (lista completa na tabela do plano da Etapa 9):
  - todo objeto tem `GUID` (6 hex), `Name`, `Transform` (posição, rotação e escala em X, Y e Z), `Nickname`, `Description`, `GMNotes`, `Locked` e um bloco fixo de opções (`Grid`, `Snap`, `Tooltip` etc.);
  - `Custom_Tile` e `Custom_Token` levam a imagem em `CustomImage.ImageURL`, com `CustomTile` (`Type`, `Thickness` 0,2, `Stretch`) ou `CustomToken` (`Thickness` 0,2, `MergeDistancePixels` 15, `StandUp` false);
  - `Custom_Board` usa `ImageScalar` e `WidthScale`;
  - `FogOfWarTrigger` (Hidden Zone) é uma caixa com posição e escala, mais `FogColor`, `FogHidePointers`, `FogReverseHiding` e `FogSeethrough`;
  - a miniatura é um PNG de 256×256 com o mesmo nome do `.json`;
  - a grade é do save inteiro, não do Saved Object: o Croqui não muda a grade da mesa.
- **O que os arquivos não dizem:** quantas unidades um tile ou token de escala 1 cobre, o lado da rotação e a orientação da imagem. Isso vem da calibração (Tarefa 4 do plano).

## Como usar este plano

1. Leia o `CLAUDE.md` e depois este arquivo, a partir de "Onde paramos".
2. Faça a primeira etapa que ainda tiver itens sem marcar. Uma etapa por vez.
3. Antes de começar uma etapa, escreva o passo a passo dela em `docs/superpowers/plans/` e mostre ao usuário.
4. Em telas, use as skills `frontend-design` e `design-system`.
5. Antes de fechar a etapa, rode `npx tsc --noEmit`, `npm run lint` e `npm test`. Depois abra o app e teste os itens de "Pronto quando".
6. Marque os itens feitos, atualize "Onde paramos" e avise o usuário.
7. Se precisar mudar uma decisão deste plano, pergunte antes.

## O que entra e o que fica de fora

**Entra:** editor (criar mapa, fundo, grade, câmera, biblioteca, props, tokens, camadas, desfazer/refazer, névoa, salvar e abrir), banco de mapas e tokens com favoritos, gerador com a IA do usuário e exportação para o TTS com ou sem grade.

**Fica de fora:**
- Fichas de personagem (atributos, vida, perícias). São responsabilidade do mestre.
- Recortar e colar cômodos entre mapas; fundir mapas com IA. Dois mapas só ficam lado a lado.
- Arte oficial de Ordem Paranormal embutida no app. O banco de tokens usa a pasta do usuário e tokens gerados pela IA dele.
- Servidor ou assinatura do Croqui. A IA é sempre a do usuário.
- Pintar o piso quadrado por quadrado. O fundo é um só para o mapa inteiro (ou dois, lado a lado).
- Névoa em polígono. Só retângulos.
- Alinhar um battlemap cuja grade desenhada não começa na borda. A imagem é esticada para cobrir a grade toda.

## Decisões

| Assunto | Decisão | Motivo |
|---|---|---|
| Medidas | Posição e tamanho em **quadrados**, não em pixels | Mudar a resolução não estraga o mapa, e a conversão para o TTS fica simples |
| Ponto de referência | O **centro** do objeto | Girar não muda a posição |
| Eixos | (0, 0) é o canto superior esquerdo; x cresce para a direita, y para baixo | Igual ao Konva |
| Rotação | Graus, sentido horário, de 0 até menos de 360 | Igual ao Konva |
| Escala | Guardada como `w` e `h` em quadrados | Evita guardar a mesma informação duas vezes |
| Imagens | Ao salvar, **copiar** para uma pasta ao lado do mapa | O mapa continua abrindo se a pasta original sumir |
| Desfazer | Código próprio, guardando versões anteriores do mapa | É pequeno e fácil de testar; dispensa dependência |
| Leitura do arquivo | Validar com `zod` | Um arquivo estragado gera um erro claro em vez de travar |
| Tamanho do mapa | De 1 a 100 quadrados por lado | 100 × 140 = 14.000 px, perto do limite de imagem do navegador interno (16.384 px) |
| Cor de destaque | **Vermelho-sangue** | Combina com Ordem Paranormal |
| Git | Repositório local nesta pasta | `/commit` e `/review-pr` precisam dele |
| TypeScript | Usar a **6.0.3**, não a 7 | O `typescript-eslint` 8.74 só aceita versões abaixo de 6.1 |
| Pedido inválido | Operação que quebraria uma regra (imagem ou camada inexistente, id repetido, excluir a última camada) é ignorada e devolve o mesmo mapa | Nada chega ao arquivo quebrado, e o histórico não grava passo vazio |
| Tamanho mínimo | 0,1 quadrado para objetos e névoa | Redimensionar até zero não quebra o mapa |
| Duplicar | A cópia fica logo à frente do original, 1 quadrado para a direita e para baixo | A cópia aparece visível, sem cobrir o original |
| Gesto contínuo | `previa` a cada movimento e `confirmarPrevia` ao soltar; `cancelarPrevia` volta ao início (Esc) | Um arrasto inteiro vira um passo só |
| Biblioteca: onde fica | Pastas e favoritos em `biblioteca.json` na pasta de configuração do app (`%APPDATA%/com.croqui.app`); miniaturas de 256 px no cache do app | A biblioteca é do PC, não de um mapa; nunca mexe nos arquivos do usuário |
| Biblioteca: caminhos | Sempre com `/`, também no Windows | Um formato só na configuração e na comparação de pasta repetida |
| Biblioteca: remover pasta | Pede confirmação; os arquivos continuam no PC | Não tem desfazer |
| Biblioteca: arquivo quebrado | Fica fora da lista, sem aviso | Uma imagem ruim não pode travar a pasta inteira |
| Biblioteca: pasta dentro de pasta | Não importa uma pasta que contém ou fica dentro de outra já importada; acentos contam (`Porão` ≠ `Porao`) | Sem isso, as mesmas imagens aparecem duas vezes |
| Biblioteca: memória | Imagens que passam de 128 MB abertas abrem uma de cada vez | Três battlemaps de 14.000 px juntos passariam de 2 GB |
| Levar ao mapa | Tokens e props vão **arrastando** da biblioteca; mapas abrem o Novo mapa com um clique | Clique e arraste fazem coisas diferentes, sem confusão |
| Categoria do token | Sai das pastas e do nome: Criaturas/Monstros → criatura; Agentes/Jogadores → jogador; Itens → item; o resto → NPC | O usuário não precisa preencher nada para começar |
| Soltar fora do mapa | O objeto entra inteiro, na borda mais próxima | Nada fica perdido fora do mapa |
| Prop em camada travada ou oculta | Aviso e nada entra | Evita objeto que não dá para ver ou selecionar |
| Confirmação | Nenhuma ação de objetos ou camadas pergunta antes; tudo tem desfazer | Regra da skill design-system |
| Seleção de vários | Shift+clique (sem retângulo de seleção, por enquanto) | Suficiente para a Etapa 5; o retângulo pode vir depois |
| Meus mapas | Quarta aba da Biblioteca, numa linha própria; favoritos de mapa no mesmo conjunto das imagens; os 5 mais recentes na tela inicial | Painel estreito não cabe quatro abas lado a lado; caminhos de mapa e de imagem nunca coincidem |
| Não salvo | Um mapa novo só conta como não salvo depois da primeira mudança; desfazer até o ponto salvo tira a marca | Nada a perder antes de mexer |
| Imagem faltando ao salvar | Não impede salvar; vira "faltando" com um aviso. Se a origem sumiu depois de um salvamento, usa a cópia já feita | O mapa não se perde por uma imagem |
| Salvar como por cima | Se o app acrescentou `.mapa.json` e esse arquivo já existe, pergunta antes de substituir | A janela do Windows só confere o nome digitado |
| Chave da IA | Só no Gerenciador de Credenciais do Windows (serviço `Croqui`); todas as chamadas saem do Rust; nenhum comando devolve a chave; o Gemini recebe a chave no cabeçalho, nunca na URL | O JS só envia a chave uma vez, ao guardar, e limpa o campo; ela não fica em arquivo nem em log |
| Modelo da IA | Claude já vem com `claude-opus-5-5`; Gemini e GPT o usuário escolhe da lista do botão Testar | Os nomes desses modelos mudam rápido |
| Recusa do Claude | O pedido leva `fallbacks: "default"` nos modelos que aceitam | A própria API tenta outro modelo, sem outra chamada |
| Configuração da IA | Provedor e modelos ficam em `biblioteca.json` (campo `ia`); as leituras ficam em `banco.json`, na mesma pasta, pelo id do local | Aproveita a fila de gravação da biblioteca; o id é o que a Etapa 8 cita |
| Local do banco | Mesma pasta, mesmo andar (`1A`, `1 Andar`, `Térreo`, `Porão`, `Subsolo`) e mesma proporção (até 2%); a IA lê a variação sem grade quando houver | O mesmo mapa vem em resoluções diferentes; erro conhecido: no `Avião`, dentro e fora ficam juntos (separar à mão na Etapa 8) |
| Imagem para a IA | Reduzida ao limite do Claude (lado até 2.576 px, até 4.784 blocos de 28 px), com grade magenta de 1 px e números das colunas e linhas numa margem de 32 px; JPEG 85 | A IA conta os quadrados pelos números, e a mesma imagem serve aos três provedores |
| Resposta da IA | Sempre conferida com `zod`; ocupação com até 2 linhas ou colunas a mais ou a menos é corrigida com aviso; mais que isso deixa o local "não lido" | Uma resposta ruim não entra no banco nem trava a leitura |
| Ordem da leitura | Um local por vez; Parar espera o local atual; chave recusada ou limite de uso param a fila na hora | Não bate no limite de uso nem erra 30 vezes seguidas |
| Gasto da IA | Ler o banco sempre passa pela janela de confirmação, que diz quantos locais e imagens, o provedor e o modelo | Nada gasta da conta do usuário sem ele ver antes |

## Dependências

Versões conferidas no npm ao escrever este plano.

| Pacote | Versão | Para quê |
|---|---|---|
| `@tauri-apps/cli`, `@tauri-apps/api` | 2.13 | App desktop |
| `@tauri-apps/plugin-dialog` | 2.9 | Janelas de abrir e salvar |
| `react`, `react-dom` | 19.3 | Interface |
| `vite`, `@vitejs/plugin-react` | 8.4, 6.3 | Desenvolvimento |
| `konva`, `react-konva` | 10.12, 19.3 | Canvas |
| `zustand` | 5.1 | Estado |
| `zod` | 4.6 | Validar o `.mapa.json` |
| `lucide-react` | 1.87 | Ícones |
| `vitest` | 5.1 | Testes |
| `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks` | 10.16, 8.74, 7.1 | Lint |

Em Rust: `tauri`, `tauri-plugin-dialog`, `serde`, `serde_json` e `image` (cria as miniaturas; sem ela, pastas grandes deixariam o app lento).

## Modelo de dados

Fonte da verdade: `src/model/`. Os tipos saem dos esquemas do `zod`.

```ts
type Mapa = {
  versao: 1;
  nome: string;
  grid: { colunas: number; linhas: number; pxPorQuadrado: number }; // padrão 140
  background: Fundo;
  imagens: Record<ImagemId, Imagem>; // cada imagem usada aparece uma vez
  camadas: Camada[];                 // camadas de props, de baixo para cima
  props: Prop[];                     // a ordem decide quem fica na frente dentro da camada
  tokens: Token[];                   // sempre acima dos props
  fog: Nevoa[];                      // sempre acima dos tokens
};

type Fundo =
  | { tipo: 'cor'; cor: string }
  | { tipo: 'textura'; imagemId: ImagemId; quadrados: number } // a textura se repete a cada N quadrados
  | { tipo: 'imagem'; imagemId: ImagemId };                    // esticada para cobrir a grade

type Imagem = {
  id: ImagemId;
  arquivo: string; // no .mapa.json: caminho relativo; na memória: caminho completo
  larguraPx: number;
  alturaPx: number;
};

type Camada = { id: string; nome: string; visivel: boolean; travada: boolean };

type Objeto = {
  id: string;
  nome: string;
  imagemId: ImagemId;
  x: number; y: number; // centro, em quadrados
  w: number; h: number; // tamanho, em quadrados
  rotacao: number;
};

type Prop = Objeto & { camadaId: string };

type Token = Objeto & {
  categoria: 'jogador' | 'npc' | 'criatura' | 'item';
  descricao: string;
};

type Nevoa = { id: string; tipo: 'retangulo'; x: number; y: number; w: number; h: number };
// Na névoa, x e y são o canto superior esquerdo.
```

**Não vai no arquivo:** zoom, posição da câmera, seleção, ferramenta ativa e grade visível.

**Regras que o modelo garante:**
- Todo `imagemId` existe em `imagens`.
- Todo `camadaId` existe em `camadas`, e há sempre pelo menos uma camada.
- `w` e `h` são maiores que zero.
- Excluir uma camada exclui os props dela, com desfazer.

**Tamanhos iniciais:**
- Prop: `larguraPx / pxPorQuadrado` por `alturaPx / pxPorQuadrado`, reduzido se for maior que o mapa.
- Token: 1 × 1 quadrado.

**Encaixe na grade:** alinhar a borda do objeto às linhas e devolver o centro.
- `ocupado = max(1, arredondar(tamanho))`
- `centro = arredondar(centro - ocupado / 2) + ocupado / 2`
- Se a rotação estiver mais perto de 90° ou 270°, trocar `w` e `h` antes da conta.
- Segurar Alt desliga o encaixe enquanto arrasta.

## Arquivos no disco

```
Mansao.mapa.json
Mansao_arquivos/
  barril-3f2a9c.png     <- nome original + pedaço do hash do conteúdo
```

- O hash evita copiar a mesma imagem duas vezes e evita conflito de nomes.
- Ordem ao salvar: copiar imagens, gravar o JSON em arquivo temporário, renomear por cima do antigo. Uma falha no meio não destrói o mapa anterior.
- Salvar não apaga imagens que deixaram de ser usadas.
- Ao abrir, recusar caminhos absolutos ou com `..`.
- Imagem faltando: abrir o mapa mesmo assim, mostrar um marcador no lugar e listar as que faltam.
- A lista de pastas da biblioteca fica na configuração do app, não no mapa.

## Arquitetura

```
Interface React ──> Store (Zustand) ──> Modelo (funções puras)
       │
       └──> Plataforma (src/platform) ──> Comandos Rust ──> Disco
```

- `src/model` não importa React, Konva nem Tauri.
- Só `src/platform` conversa com o Tauri.
- Toda mudança no mapa passa por uma função de `src/model/operacoes.ts`: recebe um mapa e devolve outro.

```
src/
  model/       esquema, operacoes, encaixe, criar, serializar + testes
  store/       historico (puro, testado), mapaStore, uiStore, bibliotecaStore
  biblioteca/  itens (etiquetas, busca, pasta repetida) e fila de miniaturas, puros e testados
  platform/    arquivos, dialogos, imagens, biblioteca
  editor/      Canvas, CamadaFundo, CamadaGrade, CamadaObjetos, CamadaNevoa,
               Transformador, camera (pura, testada), useAtalhos
  panels/      BarraSuperior, Biblioteca, Camadas, Propriedades, BarraStatus
  dialogs/     NovoMapa, AlteracoesNaoSalvas
  components/ui/   componentes base da skill design-system
  theme/       tokens
src-tauri/src/
  lib.rs       inicia o app
  projeto.rs   ler e salvar projeto + testes
  biblioteca.rs   listar imagens, miniaturas, configuração + testes
```

**Comandos Rust:**

| Comando | Faz |
|---|---|
| `listar_imagens(pasta)` | Lista PNG, JPG e WebP da pasta e das subpastas, com tamanho |
| `miniatura(caminho)` | Cria (ou reaproveita) uma miniatura de 256 px no cache do app |
| `ler_projeto(caminho)` | Lê o JSON, completa os caminhos e informa imagens faltando |
| `salvar_projeto(caminho, mapa)` | Copia imagens e grava com segurança |
| `ler_config` / `salvar_config` | Pastas da biblioteca e mapas recentes |

**Histórico:** três listas: `passado`, `presente` e `futuro`, com até 100 passos. Arrastar, girar, redimensionar ou mexer num controle deslizante conta como **um** passo, gravado ao soltar.

**Cuidados técnicos:**
- Na janela do Tauri, usar `dragDropEnabled: false`. Sem isso, arrastar da biblioteca não funciona no Windows.
- Exibir imagens com `convertFileSrc`. O Rust libera só as pastas que o usuário escolheu, o projeto aberto e o cache.
- Carregar imagens com `crossOrigin = 'anonymous'`. Sem isso, a Fase 2 não consegue gerar o PNG.
- A tela do Konva tem o tamanho da janela, não o do mapa. A câmera move e amplia o conteúdo.
- Depois de redimensionar no Konva, converter `scaleX`/`scaleY` em `w`/`h` e voltar a escala para 1.
- Fechar a janela com mudanças não salvas abre um aviso: Salvar, Descartar ou Cancelar.
- Atalhos não funcionam enquanto o usuário digita num campo.

## Atalhos

| Tecla | Ação |
|---|---|
| Ctrl+N / O / S / Shift+S | Novo / abrir / salvar / salvar como |
| Ctrl+Z / Ctrl+Y | Desfazer / refazer |
| V / F | Selecionar / névoa |
| G | Mostrar ou ocultar a grade |
| R / Shift+R | Girar 90° para a direita / esquerda |
| Ctrl+D | Duplicar |
| Del | Excluir |
| [ / ] | Enviar para trás / trazer para frente |
| Espaço+arrastar | Mover a câmera |
| Roda | Zoom na posição do mouse |
| Ctrl+0 | Enquadrar o mapa |
| Ctrl+1 / Ctrl+2 | Mostrar ou ocultar painel esquerdo / direito |
| Shift+clique | Somar à seleção |
| Esc | Limpar a seleção (no meio de um arraste, desiste dele) |
| Alt (segurado) | Desliga o encaixe na grade ao arrastar, soltar ou redimensionar |

## Etapas

### Etapa 0 — Ferramentas do Windows (usuário)
- [x] Instalar o Build Tools C++
- [x] Instalar o Rust
- [x] `rustc --version` e `cargo --version` respondem num terminal novo

### Etapa 1 — Projeto base
- [x] Criar o projeto numa pasta temporária e mover, para não sobrescrever `CLAUDE.md`, `.claude/` e `docs/`
- [x] TypeScript strict, ESLint, Vitest e scripts `lint` e `test`
- [x] `git init` e `.gitignore` (aprovado)
- [x] Tokens do tema, componentes base e layout vazio: topo, esquerda, centro, direita e rodapé

- [x] Abrir o app com `npm run tauri dev` (janela abriu em 2026-12-04)

**Pronto quando:** `npm run tauri dev` abre a janela escura. **Avisar o usuário: é o primeiro momento em que dá para rodar.**

### Etapa 2 — Modelo e histórico
- [x] Esquemas, operações, encaixe e criação de mapa
- [x] Histórico
- [x] Testes escritos antes do código

**Pronto quando:** os testes cobrem encaixe (tamanhos 1, 2 e 1,5; rotação de 90°), operações, limite do histórico e arquivo inválido.

### Etapa 3 — Novo mapa, grade e câmera
- [x] Janela Novo mapa: nome, colunas, linhas e fundo
- [x] Com imagem: sugerir o tamanho da grade e avisar se a proporção for distorcer a imagem
- [x] Fundo por cor, textura ou imagem
- [x] Grade, zoom, mover a câmera, enquadrar e barra de status

**Pronto quando:** dá para criar um mapa de cada tipo de fundo, e o zoom segue o mouse.

### Etapa 4 — Biblioteca (banco de mapas, tokens e props)
- [x] Importar pasta como Mapas, Tokens ou Props
- [x] Miniaturas, busca, filtros Todos e Favoritos, favoritar e remover pasta; estados vazio, carregando e erro
- [x] Um mapa da biblioteca abre a janela Novo mapa já com a imagem escolhida
- [x] Lembrar as pastas e os favoritos ao reabrir
- [ ] Teste com uma pasta real de battlemaps e uma de tokens do usuário (adiado a pedido dele)

**Pronto quando:** uma pasta com 300 imagens abre sem travar a interface, e os favoritos continuam lá depois de fechar e abrir o app. **Conferido no app em 2026-12-04**, junto com pasta renomeada (mostra erro com Tentar de novo e Remover), mapa de 12.000 px e arquivo quebrado.

### Etapa 5 — Objetos no mapa
- [x] Arrastar da biblioteca para o mapa
- [x] Selecionar um ou vários, mover com encaixe, girar, redimensionar, duplicar e excluir
- [x] Painel Propriedades
- [x] Painel Camadas: criar, renomear, ordenar, ocultar, travar e excluir
- [x] Revisão final do ramo (2026-12-15) e correções
- [ ] Testar as correções no app e juntar no `main`

**Pronto quando:** cada uma dessas ações pode ser desfeita e refeita. **Conferido no app pelo usuário em 2026-12-04.** O passo a passo está em `docs/superpowers/plans/2026-12-04-objetos-no-mapa.md`.

### Etapa 6 — Salvar e abrir
- [x] Comandos Rust com testes
- [x] Salvar, salvar como, abrir e mapas recentes
- [x] **Meus mapas:** lista dos mapas salvos, com favoritos
- [x] Aviso de mudanças não salvas
- [x] Mensagens de erro claras
- [x] Revisão final do ramo (2026-12-19) e correções
- [x] Testar no app e juntar no `main` (2026-12-19)

**Pronto quando:** salvar, mover a pasta para outro lugar e abrir devolve o mesmo mapa. Há um teste Rust que faz exatamente isso (`salvar_mover_a_pasta_e_abrir_devolve_o_mesmo_mapa`). O passo a passo está em `docs/superpowers/plans/2026-12-15-salvar-e-abrir.md`.

### Etapa 7 — Conectar a IA e ler o banco
- [x] Configurações → IA: Claude, Gemini e GPT; chave no cofre do Windows; botão Testar
- [x] Ler o banco: descrição, etiquetas, cômodos, ocupação e passagens de cada mapa, com confirmação, progresso e botão de parar
- [x] Um adaptador por provedor, testado com respostas gravadas
- [x] **Banco real (pack ARSENAL PARANORMAL), decidido em 2026-12-19:**
  - ler o tamanho da grade também pelo nome da pasta (`Base da Ordem 36x22`, `Igreja (13x26)`), e não só pelo nome do arquivo;
  - ~~esconder da aba Mapas as versões com grade e as partes para Roll20~~: deixou de ser preciso, porque o banco foi organizado e essas versões foram para `descartes/`;
  - agrupar as variações do mesmo local (Dia, Noite, Chuva, Sangue, Luz, porta aberta ou fechada, andares), para a IA ler o local uma vez e o gerador escolher a variação pedida.
- [x] Teste no app pelo usuário (2026-12-19, com o Gemini)

**Pronto quando:** ler 10 mapas guarda as leituras, e reabrir o app não lê de novo.

**Tokens de personagem:** o pack ARSENAL PARANORMAL não traz tokens de jogadores, NPCs nem criaturas (os "Corpo_…" são corpos caídos, ou seja, props). O usuário vai comprar um pack de tokens depois. Até lá, a Etapa 8 usa o token genérico (círculo com a cor da categoria e a inicial do nome).

### Etapa 8 — Gerar do banco e povoar
- [x] Janela Gerar mapa (Ctrl+G); plano da IA conferido com `zod`
- [x] Fundo mosaico: dois mapas lado a lado
- [x] Posicionar tokens só em quadrados livres; token genérico quando não houver imagem
- [x] Banco de tokens de Ordem Paranormal: nomes e etiquetas, conferidos com o usuário
- [x] Tela Rever leitura
- [x] Props do banco no mapa gerado e tokens espalhados (testado pelo usuário em 2026-12-24)
- [ ] Teste do usuário no app

**Pronto quando:** descrever uma cena gera um mapa povoado, sem token em parede, que dá para ajustar e desfazer.

### Etapa 9 — Exportar para o TTS
Plano: `docs/superpowers/plans/2026-12-24-exportar-para-o-tts.md`.
- [x] Estudar o Saved Object real do usuário (ver "Anotações para a exportação")
- [ ] Criar o projeto e o bucket no Supabase (usuário)
- [ ] Enviar imagens ao Supabase, com a chave no cofre do Windows
- [ ] Fundo achatado (JPEG 90, a confirmar), **com ou sem grade**; tokens como objetos separados
- [ ] Calibrar as medidas no TTS com o usuário
- [ ] Gravar em Saved Objects (`Croqui/`), com miniatura; janela Enviar ao TTS (Ctrl+E)

**Pronto quando:** um mapa gerado aparece no TTS com os tokens no lugar certo.

### Etapa 10 — Gerar com IA
- [ ] Mapas criados por IA de imagem (Gemini ou GPT), salvos em `Croqui/Gerados/Mapas` e lidos como os do banco
- [ ] Tokens criados para os que faltam, salvos em `Croqui/Gerados/Tokens`
- [ ] Filtro Gerados na biblioteca; excluir um gerado, com confirmação

**Pronto quando:** pedir uma cena com "Gerar com IA" cria mapa e tokens novos, e eles continuam no banco depois de fechar o app.

### Etapa 11 — Névoa
- [ ] Desenhar retângulos encaixados na grade e limitados ao mapa
- [ ] Selecionar, mover, redimensionar e excluir
- [ ] Ocultar ou mostrar a névoa
- [ ] Exportar a névoa como Hidden Zone (`FogOfWarTrigger`) no Saved Object

**Pronto quando:** cada ação pode ser desfeita e refeita.

### Etapa 12 — Fechamento
- [ ] `/review-pr` e correções
- [ ] `npm run tauri build` gera o instalador
- [ ] Teste completo com o usuário

### Fase 3 — Modo ao vivo
Depois de tudo. Ver "Modo ao vivo" no `CLAUDE.md`.
