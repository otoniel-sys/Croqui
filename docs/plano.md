# Plano do Croqui

**Status:** editor (Etapas 0 a 3) aprovado em 2026-12-03. Nova ordem, com o gerador de mapas, aprovada em 2026-12-04. A proposta do gerador está em `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`.

## Onde paramos (atualizado em 2026-12-04)

**As Etapas 1 a 3 estão concluídas.** Já dá para criar um mapa (cor, textura ou battlemap), ver a grade, dar zoom e mover a câmera.

**Rumo do projeto:** o Croqui vai **gerar e povoar mapas a partir de uma descrição**, usando a IA do próprio usuário (Claude, Gemini ou GPT) e um banco de mapas e tokens. O editor serve para conferir e ajustar o resultado antes de mandar para o TTS.

**Próximo passo:** **Etapa 4 (Biblioteca)**. O passo a passo está em `docs/superpowers/plans/2026-12-04-biblioteca.md`.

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
| Testes automáticos | 104 de 104 |
| Janela do app | Abre; cria mapa com cor, textura ou battlemap |
| Git | Etapas 1 a 3 enviadas para https://github.com/otoniel-sys/Croqui |

Os botões de selecionar, girar, duplicar, excluir, salvar e abrir continuam apagados de propósito: ganham função nas próximas etapas.

### O que falta

- **Editor e banco:** Etapas 4 a 6.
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

- Só vimos os **tipos** dos objetos. Os campos ainda não foram estudados.
- Antes de usar, **perguntar ao usuário** se esses arquivos servem de modelo. Só ler; nunca alterar.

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
  platform/    arquivos, dialogos, imagens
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
- [ ] Importar pasta como Mapas, Tokens ou Props
- [ ] Miniaturas, busca, filtros Todos e Favoritos, favoritar e remover pasta; estados vazio, carregando e erro
- [ ] Um mapa da biblioteca abre a janela Novo mapa já com a imagem escolhida
- [ ] Lembrar as pastas e os favoritos ao reabrir

**Pronto quando:** uma pasta com 300 imagens abre sem travar a interface, e os favoritos continuam lá depois de fechar e abrir o app.

### Etapa 5 — Objetos no mapa
- [ ] Arrastar da biblioteca para o mapa
- [ ] Selecionar um ou vários, mover com encaixe, girar, redimensionar, duplicar e excluir
- [ ] Painel Propriedades
- [ ] Painel Camadas: criar, renomear, ordenar, ocultar, travar e excluir

**Pronto quando:** cada uma dessas ações pode ser desfeita e refeita.

### Etapa 6 — Salvar e abrir
- [ ] Comandos Rust com testes
- [ ] Salvar, salvar como, abrir e mapas recentes
- [ ] **Meus mapas:** lista dos mapas salvos, com favoritos
- [ ] Aviso de mudanças não salvas
- [ ] Mensagens de erro claras

**Pronto quando:** salvar, mover a pasta para outro lugar e abrir devolve o mesmo mapa.

### Etapa 7 — Conectar a IA e ler o banco
- [ ] Configurações → IA: Claude, Gemini e GPT; chave no cofre do Windows; botão Testar
- [ ] Ler o banco: descrição, etiquetas, cômodos, ocupação e passagens de cada mapa, com confirmação, progresso e botão de parar
- [ ] Um adaptador por provedor, testado com respostas gravadas

**Pronto quando:** ler 10 mapas guarda as leituras, e reabrir o app não lê de novo.

### Etapa 8 — Gerar do banco e povoar
- [ ] Janela Gerar mapa (Ctrl+G); plano da IA conferido com `zod`
- [ ] Fundo mosaico: dois mapas lado a lado
- [ ] Posicionar tokens só em quadrados livres; token genérico quando não houver imagem
- [ ] Banco de tokens de Ordem Paranormal: nomes e etiquetas, conferidos com o usuário
- [ ] Tela Rever leitura

**Pronto quando:** descrever uma cena gera um mapa povoado, sem token em parede, que dá para ajustar e desfazer.

### Etapa 9 — Exportar para o TTS
- [ ] Estudar o Saved Object real do usuário (ver "Anotações para a exportação")
- [ ] Enviar imagens ao Supabase
- [ ] Fundo achatado em PNG, **com ou sem grade**; tokens como objetos separados
- [ ] Gravar em Saved Objects, com miniatura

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

**Pronto quando:** cada ação pode ser desfeita e refeita.

### Etapa 12 — Fechamento
- [ ] `/review-pr` e correções
- [ ] `npm run tauri build` gera o instalador
- [ ] Teste completo com o usuário

### Fase 3 — Modo ao vivo
Depois de tudo. Ver "Modo ao vivo" no `CLAUDE.md`.
