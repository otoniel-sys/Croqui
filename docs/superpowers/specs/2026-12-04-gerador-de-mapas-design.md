# Gerador de mapas — proposta

**Situação:** APROVADA pelo usuário em 2026-12-04.
**Relação com `docs/plano.md`:** muda a prioridade do projeto. O editor manual (Fase 1) continua, mas passa a servir o gerador: é onde o usuário confere e ajusta o mapa gerado antes de mandar para o TTS.

## Por que

O usuário não quer ter o trabalho de **criar o mapa nem de povoá-lo com tokens**. Ele quer descrever a cena ("porão de mansão com círculo ritual e 3 zumbis de sangue") e receber o mapa pronto para jogar no TTS.

## O que o usuário decidiu

- **A IA é do usuário.** Ele conecta a própria chave do **Claude, Gemini ou GPT**. O Croqui entrega à IA o banco e instruções detalhadas escritas por nós.
- **O usuário escolhe a origem do mapa:** **só o banco** ou **gerar com IA**. Também pode deixar a IA decidir.
  - **Do banco:** um battlemap pronto da coleção do usuário, ou **dois lado a lado** numa grade maior (ex.: térreo e porão). Nada de recortar e colar cômodos nem de fundir imagens.
  - **Gerado com IA:** uma imagem nova, criada por uma IA de imagem.
- **O mapa sai povoado** com tokens de NPCs, criaturas e itens.
- **Banco de tokens:** os tokens vêm prontos do banco ou são gerados pela IA, como os mapas. A primeira versão é só para **Ordem Paranormal**.
- **Nada se perde:** todo mapa e token gerado fica guardado para usar depois, com **favoritos** e uma tela para ver e organizar o que já existe.
- **Exportar com ou sem grade:** na exportação, o usuário escolhe se a grade vai desenhada na imagem.
- **Sem fichas de personagem.** Atributos, vida e perícias são responsabilidade do mestre. O Croqui não cria nem guarda fichas.
- **Gerar com IA vem por último**, quando o resto estiver pronto.

## Objetivos

1. Do texto ao mapa povoado, aberto no editor, em um passo.
2. Funcionar com qualquer um dos três provedores; o que só alguns fazem (gerar imagem) aparece só quando um deles estiver conectado.
3. O resultado é um mapa comum do Croqui: dá para mover, apagar, desfazer, salvar e exportar como qualquer outro.
4. Cada mapa do banco é lido pela IA **uma vez só**; a leitura fica guardada.
5. Tudo o que foi gerado continua disponível, organizado e com favoritos.

## Fora do escopo

- Recortar cômodos de um mapa e colar em outro; fundir imagens com IA.
- Fichas de personagem (atributos, vida, perícias).
- Pôr névoa automaticamente.
- Espalhar props automaticamente ("mobiliar cômodos"). Num battlemap pronto a mobília já vem desenhada. Pode voltar depois dos mapas gerados.
- Outros sistemas além de Ordem Paranormal na primeira versão do banco de tokens.
- Servidor próprio do Croqui ou assinatura paga por nós. Modelos locais (Ollama etc.) podem vir depois.

## O que seria um fracasso, mesmo funcionando

- Token caído dentro de parede ou fora do mapa.
- Chave da IA vazando: no arquivo do mapa, em log, na tela ou no código da interface.
- Gasto surpresa: ler 300 mapas ou gerar imagens sem o usuário saber quantas chamadas vai fazer.
- Perder um mapa ou token gerado (pago pela chave do usuário).
- Resultado que não dá para ajustar à mão.
- Depender de um único provedor.

## Restrições

- App de Windows (Tauri). Toda chamada à IA sai do **lado Rust**; a chave nunca chega à interface.
- Mapas e tokens comprados (Patreon etc.) são de uso pessoal: ficam no PC do usuário e só vão para a IA **que o próprio usuário conectou**. Nunca embutidos no app.
- **Ordem Paranormal é marca com dono.** O app não traz arte oficial do sistema. O banco de tokens de Ordem Paranormal é feito com a pasta do usuário e com tokens gerados pela IA dele. Nomes de criaturas e de categorias podem ser usados como etiquetas.
- O TTS só carrega imagens por URL (Supabase, Fase 2). Mapas e tokens gerados passam pelo mesmo caminho.
- IAs de imagem entregam cerca de 1.000 a 2.000 px por lado. Um mapa gerado fica com menos pixels por quadrado que o padrão de 140. O modelo já aceita outro `pxPorQuadrado`, então não precisa esticar.
- Imagem final até 14.000 px por lado (limite do WebView2).

## Caminhos considerados

| Caminho | Como é | Ganha | Perde | Decisão |
|---|---|---|---|---|
| A. Banco de mapas | A IA escolhe o battlemap da coleção que mais combina e o povoa | Arte bonita, rápido, barato | Só tão variado quanto a coleção; "o mais parecido", não exato | **Escolhido** |
| B. Montado peça por peça | O programa desenha a planta com texturas e props | Fiel ao pedido | Cara de mapa montado; depende de bons props | Recusado por ora |
| C. Imagem criada por IA | IA de imagem desenha o mapa a partir do texto | O mais livre | Custo por mapa, qualidade variável, só GPT/Gemini | **Escolhido, junto com A** |
| Mesclar: lado a lado | Dois mapas numa grade maior | Simples, sempre fica bonito | Os mapas não se "conectam" no desenho | **Escolhido** |
| Mesclar: recortar e colar | Cômodo de um mapa dentro do outro | Mais flexível | Emendas visíveis, trabalho grande | Recusado |
| Mesclar: fundir com IA | Dois mapas como referência para um terceiro | Resultado único | Imprevisível, só GPT/Gemini | Recusado |
| IA: chave do usuário | O usuário conecta sua conta | Sem servidor nem custo para nós | Usuário precisa ter uma chave | **Escolhido** |
| IA: servidor do Croqui | Nós pagamos e revendemos | Mais fácil para o usuário | Custo, infraestrutura, contas | Recusado |

## Como funciona

### 1. Conectar a IA

Em **Configurações → IA**, o usuário escolhe o provedor, cola a chave e clica em **Testar**. Dá para conectar mais de um.

| Provedor | Ler mapas, escolher e povoar | Gerar imagem de mapa e de token |
|---|---|---|
| Claude | Sim | Não |
| Gemini | Sim | Sim |
| GPT | Sim | Sim |

- A chave fica no **Gerenciador de Credenciais do Windows** (crate `keyring`). O lado Rust lê a chave e faz a chamada HTTP (crate `reqwest`).
- O usuário escolhe qual provedor usa para texto e qual para imagem.
- Na primeira conexão, um aviso explica que os mapas do banco serão enviados a esse provedor e que cada chamada gasta da conta dele.

### 2. O banco

O banco é a **Biblioteca** da Etapa 4, com três categorias: **Mapas**, **Tokens** e **Props**. Cada item pode ser **favoritado**. As pastas importadas continuam sendo do usuário; o Croqui só guarda as anotações.

**Leitura do mapa:** para cada battlemap ainda não lido, a IA recebe a imagem reduzida, **com a grade e as coordenadas desenhadas por cima** pelo Croqui. Isso ajuda a IA a apontar quadrados exatos. Ela devolve:

```ts
type LeituraMapa = {
  hash: string;              // do conteúdo: mover ou renomear o arquivo não perde a leitura
  arquivo: string;
  larguraPx: number; alturaPx: number;
  grade: { colunas: number; linhas: number }; // de sugerirGrade, conferida pela IA
  descricao: string;         // "porão úmido de pedra com celas e um altar"
  etiquetas: string[];       // interior, porão, sombrio, ritual...
  comodos: { nome: string; x: number; y: number; w: number; h: number }[]; // em quadrados
  ocupacao: string[];        // uma linha por linha da grade: '.' livre, '#' parede ou obstáculo
  passagens: ('norte' | 'sul' | 'leste' | 'oeste')[]; // lados por onde dá para emendar outro mapa
};
```

- As leituras e os favoritos ficam na pasta de dados do app (`banco.json`), não no arquivo do mapa.
- **Antes de ler**, o Croqui mostra quantos mapas vai mandar e pede confirmação. A leitura roda em segundo plano, com progresso, e dá para parar.
- Uma resposta da IA é sempre conferida com `zod`. Se vier quebrada, o mapa fica marcado como "não lido" e o erro aparece.
- **Tokens** não gastam IA para entrar no banco: as etiquetas saem do nome do arquivo e das pastas (`tokens/criaturas/zumbi-de-sangue.png` → criatura, zumbi, sangue).

**Banco de tokens de Ordem Paranormal:** uma lista, escrita por nós, com as categorias de criatura e de NPC do sistema (nomes e etiquetas, sem arte). Serve para dois fins:
- casar os pedidos da IA com os tokens da pasta do usuário;
- dizer à IA de imagem o que desenhar quando não houver token pronto.

### 3. Gerar um mapa

Janela **Gerar mapa** (Ctrl+G):

```
┌ Gerar mapa ─────────────────────────────────────────┐
│ Descreva a cena                                      │
│ ┌──────────────────────────────────────────────────┐ │
│ │ Porão de uma mansão abandonada. Um círculo ritual │ │
│ │ no centro, 3 zumbis de sangue e um cultista       │ │
│ │ ferido. Uma chave escondida numa das celas.       │ │
│ └──────────────────────────────────────────────────┘ │
│ Mapa     ( ) Só do meu banco  ( ) Gerar com IA        │
│          (•) A IA decide                              │
│ Tokens   (•) Só do meu banco  ( ) Gerar os que faltam │
│ [x] Povoar com tokens                                 │
│                              [Cancelar] [Gerar mapa]  │
└──────────────────────────────────────────────────────┘
```

"Gerar com IA" e "Gerar os que faltam" ficam desativadas sem um provedor de imagem conectado, com uma dica explicando por quê.

**Passo 1 — Planejar (IA de texto).** A IA recebe a descrição e um **resumo do banco**: as leituras sem as imagens. Se o banco for grande, o Croqui antes filtra os ~40 mapas que mais combinam com as palavras da descrição. A IA devolve um plano em JSON, conferido com `zod`:

```ts
type Plano = {
  mapa:
    | { origem: 'banco'; ids: [string] | [string, string]; lado?: 'leste' | 'sul' } // 2 = lado a lado
    | { origem: 'gerar'; descricaoImagem: string; colunas: number; linhas: number };
  tokens: {
    nome: string;            // "Zumbi de Sangue"
    categoria: 'jogador' | 'npc' | 'criatura' | 'item';
    quantidade: number;
    tamanho?: 1 | 2 | 3;     // em quadrados; sem o campo, 1
    descricao: string;       // uma ou duas frases para o mestre; sem ficha
    onde: string;            // nome de um cômodo da leitura, ou "qualquer"
    etiquetas: string[];     // para achar a imagem do token no banco
  }[];
};
```

**Passo 2a — Do banco.** Um mapa vira o fundo. Dois mapas viram um fundo **mosaico** lado a lado: a grade total é a soma das duas, e as leituras (cômodos e ocupação) são deslocadas junto.

**Passo 2b — Gerar com IA.** A IA de imagem recebe a descrição em instruções escritas por nós: vista de cima, sem grade desenhada, sem texto, proporção de colunas × linhas. A imagem é salva na pasta **Croqui/Gerados/Mapas** (em Documentos) e lida como qualquer mapa do banco. Ela passa a fazer parte do banco e pode ser favoritada. Antes de gerar, o Croqui avisa que essa chamada usa geração de imagem.

**Passo 3 — Povoar (código nosso, não a IA).** A IA diz **em que cômodo** cada token fica. O Croqui escolhe os quadrados com uma função pura e testada:
- só quadrados livres (`.`) da ocupação, dentro do cômodo pedido;
- sem dois tokens no mesmo quadrado; um grupo fica junto, mas espalhado;
- se o cômodo não tiver espaço, usa o vizinho mais próximo e avisa.

É assim que o anti-objetivo "token na parede" fica garantido por código, e não pela boa vontade da IA.

**Imagem do token, nesta ordem:**
1. O token do banco cujas etiquetas mais combinam (favoritos têm preferência).
2. Com "Gerar os que faltam": a IA de imagem cria um token redondo, vista de cima, fundo transparente. Ele é salvo em **Croqui/Gerados/Tokens** e entra no banco.
3. Sem nada disso: um **token genérico** desenhado pelo Croqui, um círculo com a cor da categoria e a inicial do nome.

**Resultado:** abre no editor como um mapa novo e normal. "Gerar de novo" reabre a janela com a mesma descrição.

### 4. Ver e organizar o que já existe

Na Biblioteca, cada categoria tem os filtros **Todos**, **Favoritos** e **Gerados**. Num item dá para favoritar, renomear, ver de onde veio (pasta do usuário ou gerado pela IA) e **excluir**, com confirmação, porque apagar um gerado não tem volta. Os **mapas povoados** que o usuário salvar (Etapa 7) aparecem em **Meus mapas**, também com favoritos.

### 5. Exportar com ou sem grade

Na exportação para o TTS (Fase 2), a opção **Desenhar a grade na imagem** liga ou desliga as linhas no PNG final. Sem as linhas, a mesa pode usar a grade do próprio TTS.

### Mudanças no modelo do mapa

- `Fundo` ganha a variante `mosaico`: `{ tipo: 'mosaico'; partes: { imagemId; x; y; colunas; linhas }[] }`, com posição e tamanho em quadrados, dentro da grade. Na exportação ele é achatado como os outros fundos.
- `Mapa` ganha `geracao?: { descricao: string }`, para "Gerar de novo".

### Onde fica cada parte

| Parte | Onde | Testada? |
|---|---|---|
| Instruções para a IA, montar pedidos, ler respostas (`zod`) | `src/gerador/` (TS puro) | Sim |
| Filtrar o banco, juntar lado a lado, posicionar tokens, casar etiquetas | `src/gerador/` (TS puro) | Sim |
| Lista de criaturas e NPCs de Ordem Paranormal (etiquetas) | `src/gerador/sistemas/ordemParanormal.ts` | — |
| Chamadas HTTP, um adaptador por provedor, cofre de chaves | `src-tauri/src/ia/` | Sim, com respostas gravadas |
| Leituras, favoritos, pastas de Gerados | `src-tauri/src/banco.rs` | Sim |
| Janelas Gerar mapa, Configurações → IA, progresso da leitura | `src/dialogs/` | Testar no app |

A interface manda ao Rust um pedido neutro (instruções, mensagens, imagens, formato esperado da resposta). Cada adaptador traduz esse pedido para a API do seu provedor.

## Ordem proposta

O gerador depende de peças do editor: a biblioteca (o banco), mover os tokens e salvar. Gerar com IA fica por último, como o usuário pediu.

1. **Etapa 4 — Biblioteca**, com Mapas, Tokens e Props e com favoritos.
2. **Etapa 5 — Objetos no mapa** (mover e ajustar tokens).
3. **Etapa 7 — Salvar e abrir**, com **Meus mapas**.
4. **Gerador 1 — Conectar IA e ler o banco.**
5. **Gerador 2 — Gerar do banco (um mapa ou lado a lado) e povoar**, com a tela "Rever leitura" e o banco de tokens de Ordem Paranormal.
6. **Fase 2 — Exportar para o TTS**, com ou sem grade. Daqui em diante já dá para jogar.
7. **Gerador 3 — Gerar com IA:** mapas e tokens novos, salvos no banco.
8. Etapa 6 (névoa), Etapa 8 (fechamento) e Fase 3 (modo ao vivo).

## Decisões tomadas pelo Claude (o usuário pode mudar)

- **Lado a lado com alturas diferentes:** os dois mapas ficam alinhados pelo topo (ou pela esquerda, se um ficar embaixo do outro). A sobra é preenchida com cor escura e marcada como ocupada.
- **Jogadores:** o gerador não cria tokens de jogador, a menos que a descrição peça. Cada jogador costuma ter o próprio token.
- **Tamanho dos tokens:** o plano aceita `tamanho` de 1, 2 ou 3 quadrados (criaturas grandes). Sem esse campo, vale 1.
- **Ler o banco:** nunca começa sozinho. Ao importar uma pasta de Mapas, o Croqui pergunta se quer ler agora e mostra quantos mapas são.
- **Leitura errada:** se a IA marcar parede onde é chão, o token pode cair no lugar errado. A tela "Rever leitura" mostra a ocupação por cima do mapa e deixa corrigir.
- **Excluir um gerado** apaga o arquivo da pasta Gerados, com confirmação. Excluir um item da pasta do usuário só o tira do banco; o arquivo dele nunca é apagado.

## Deixado para quem construir

- IDs exatos dos modelos de cada provedor. Conferir na hora de implementar (para o Claude, usar a skill `claude-api`).
- Texto das instruções para a IA, tamanho da imagem reduzida e o filtro do banco.
- A lista de criaturas e NPCs de Ordem Paranormal: conferir os nomes com o usuário antes de fechar.
- Visual das janelas, seguindo as skills `design-system` e `frontend-design`.
- Cores e desenho do token genérico.
