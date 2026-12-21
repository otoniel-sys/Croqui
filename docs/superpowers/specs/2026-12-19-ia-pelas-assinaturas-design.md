# IA pelas assinaturas e leitura mais barata — proposta

**Situação:** aprovada pelo usuário e **construída em 2026-12-21** (Etapa 7B, já no `main`). Escrita em 2026-12-19 e atualizada em 2026-12-21 com o escopo decidido pelo usuário, os testes do Claude Code e do Antigravity e os pedidos daquele dia.
**Relação com outros documentos:**
- Muda a parte "Conectar a IA" de `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`. Lá a IA era só "a chave do usuário"; agora ela também pode ser a assinatura do usuário.
- Vale para o que a Etapa 7 já fez (ler o banco) e para o que a Etapa 8 vai fazer (gerar e povoar).

## Por que

O usuário testou a leitura do banco e concluiu que, do jeito que está, não faz sentido pagar tokens de API para usar o Croqui. A API do Claude é paga à parte, e as faixas gratuitas do Gemini e do GPT são limitadas.

Ele já paga o **Claude Pro** e o **Google AI Pro** (Gemini) e gostaria de poder usar também o **ChatGPT Plus**. Quer que o Croqui use a cota dessas assinaturas, e que a leitura dos mapas e a criação de mapas fiquem o mais baratas possível, sem perder qualidade.

O Croqui é só para uso pessoal do usuário, no PC dele.

## O que o usuário decidiu

- **Caminho misto** (escolhido entre três, ver "Caminhos considerados"):
  - as assinaturas são o caminho principal, pelos programas oficiais de linha de comando de cada empresa, já instalados e logados no PC;
  - a API continua como reserva, com padrões baratos;
  - a geração de mapas (Etapa 8) é planejada para gastar o mínimo.
- **Entram agora o Claude Pro e o Google AI Pro (Gemini). O ChatGPT Plus fica para depois** (decidido em 2026-12-21). Até lá, o GPT continua só por chave de API.
- **A cota aparece em % dentro do Croqui, com avisos quando o uso estiver alto** (pedido em 2026-12-21).
- **O Opus tem que ser uma opção** (perguntado em 2026-12-21).
- **Trocar de modelo com facilidade, com a explicação de cada um** (vantagens e desvantagens), no Claude e no Gemini.
- **Mais um aviso, em 65%, só para informar.**
- **Gastar o mínimo possível de tokens** no uso do Croqui.

## O que se sabe dos programas oficiais

### Claude Code (testado nesta máquina em 2026-12-21, versão 2.1.319)

Uma leitura curta de um mapa do banco funcionou pela assinatura, em 7 segundos:
- **Imagem direto na entrada:** com `--input-format stream-json`, a imagem vai em base64 junto do texto. Não precisa de arquivo temporário nem da ferramenta de leitura.
- **Todas as ferramentas desligadas:** `--tools ""`, `--safe-mode` e `--strict-mcp-config`. O programa confirmou que só sobrou a ferramenta interna da resposta estruturada.
- **Resposta em formato fixo:** `--json-schema` devolve o objeto pronto em `structured_output`.
- **Tipo de login, sem gastar cota:** `claude auth status` devolve JSON com `loggedIn`, `authMethod` ("claude.ai") e `subscriptionType` ("pro"). A resposta também traz e-mail e organização, que o Croqui não guarda nem mostra.
- **Cota:** a saída `stream-json` traz o evento `rate_limit_event`, com o uso da janela de 5 horas e da semana e a hora em que cada uma renova.
- **Cota sem gastar:** `claude -p "/usage" --output-format json` responde em 2 segundos, com zero tokens. O resultado é um texto em inglês ("Current session: 20% used · resets Dec 21, 12:50pm"), então o formato pode mudar entre versões. Chamar o programa direto, sem passar pelo Git Bash, que transforma `/usage` em caminho.

O teste não provocou o fim da cota, então o formato desse erro ainda não foi visto.

### Antigravity (testado nesta máquina em 2026-12-21, `agy` 1.6.1)

- **Permitido:** os termos citam como uso permitido o `agy` em modo automático e chamado por outro programa. É proibido tirar o login de dentro dele e usá-lo por fora. O Croqui só chama o programa.
- **Imagem: funciona.** O pedido manda abrir o arquivo que está na pasta de trabalho, e ele o abre com `read_file`. A entrada `stream-json` só aceita texto.
- **Resposta em formato fixo:** `--json-schema` com o esquema num arquivo devolve `structured_output`.
- **Travas por chamada, sem tocar nas configurações do usuário:** `--settings` com `permissions.deny`. Testado:
  - rodar comando: negado;
  - criar arquivo: negado;
  - abrir site: as ferramentas nem apareceram para o modelo;
  - ler fora da pasta: **permitido por padrão**. Só foi negado com `read_file(C:/Users)` em `deny`. Como negar vale mais que permitir, a pasta de trabalho precisa ficar fora de `C:\Users` (testado em `C:\ProgramData`).
- **Login:** `agy login --status` (saída 0 quando logado). **Cota:** `agy usage --json`, sem gastar.
- **Cobrança extra:** só com `useG1Credits` ligado. O padrão é desligado, e o Croqui manda `false` em toda chamada.
- **Tempo:** cerca de 30 segundos só para abrir e fechar. Uma das duas leituras completas (`gemini-4-carbon-medium`) não terminou em 150 segundos. Com `--print-timeout`, ele encerra sozinho, com saída 3 e `DEADLINE_EXCEEDED`.
- **Onde fica:** `%LOCALAPPDATA%\agy\bin\agy.exe`; pode não estar no PATH do Croqui.
- **Guarda as conversas** em `~/.gemini/antigravity-cli`, e não há opção para desligar isso.

### Leitura completa comparada

Mesmo mapa (`Igreja 13x26`), com o pedido e o esquema reais do Croqui, a grade numerada e a imagem reduzida para 1.568 px. Uma tentativa de cada, então os números são uma indicação:

| Caminho | Tempo | Resultado |
|---|---|---|
| Claude, Opus | 21 s | 26 × 13 sem ajustes; a melhor de todas, com os bancos e a escadaria mais fiéis |
| Claude, Opus com esforço baixo | 11 s | boa; parte do vitral virou chão |
| Claude, Sonnet | 26 s | 26 × 13 sem ajustes; boa |
| Claude, Sonnet com esforço baixo | 7 s | ruim: bancos fora do lugar e a parede do vitral como chão |
| Claude, Haiku | 54 s | 26 × 13 sem ajustes; escreve muito mais para chegar à resposta |
| Gemini, `gemini-helium-low` | 53 s | 26 × 13 sem ajustes; alguns quadrados do palco errados |
| Gemini, `gemini-4-carbon-low` | 57 s | bancos bons; parte da parede do vitral virou chão |
| Gemini, `gemini-4-neon-medium` | 105 s | boa, melhor que o Helium; pensa bem mais (7.700 tokens) |
| Gemini, `gemini-4-carbon-medium` | mais de 150 s | não terminou |
| Gemini, `gemini-4-neon-xhigh` (o mais potente) | 6 min 30 s | muito boa, perto do Opus; pensou 48.800 tokens. Com outros testes rodando junto, não terminou em 225 s |
| Claude Sonnet dentro do Antigravity | 56 s | boa; gasta 5% de uma cota de 5 horas separada da do Gemini |

- Opus, Sonnet e Haiku no esforço padrão e o Gemini Helium marcaram a parede do vitral (linhas 0 a 4) como parede. A leitura da Etapa 7, pela API com `gemini-3.8-flash`, tinha marcado parte dela como chão.
- **Cota do Gemini:** as duas leituras juntas gastaram cerca de 1,3% da janela de 5 horas e 0,3% da semana. Nesse ritmo, os ~52 locais gastam por volta de um terço da janela de 5 horas.
- **Cota do Claude:** não deu para isolar, porque esta conversa usa a mesma cota. Todos os testes e a conversa somados levaram a janela de 5 horas de 14% para 20%. Pelo preço de tabela, uma leitura com o Opus pesa cerca de 1,5 vez uma com o Sonnet. Estimativa: os ~52 locais com o Opus gastam menos da metade de uma janela de 5 horas.

### Codex (ChatGPT Plus), para depois

`codex exec` com `-i` (imagem) e `--output-schema`, segundo guias de terceiros. Conferir quando o usuário assinar e instalar.

## Objetivos

1. Ler o banco e gerar mapas **sem custo além das assinaturas** que o usuário já paga.
2. Quando a cota acabar, a leitura para e continua depois, sem perder nada e sem passar sozinha para algo pago.
3. Quem usar a API gasta o mínimo: os ~52 locais por cerca de US$ 0,35 (a leitura do teste com o Haiku custaria US$ 0,006).
4. Gerar um mapa (Etapa 8) faz no máximo uma chamada pequena de texto à IA.
5. Os três provedores continuam possíveis; nenhum é obrigatório.

## Fora do escopo

- A ponte do Codex (ChatGPT Plus). Vira uma etapa pequena quando o usuário assinar; a estrutura já fica pronta para ela.
- Pedidos em lote da API (50% mais baratos). Com modelos baratos, a leitura do banco já custa centavos; pode voltar depois.
- Gerar imagens pelas assinaturas (Etapa 10). Fica para quando a Etapa 10 for planejada.
- Modelos locais (Ollama etc.).
- Entrar no site de chat das empresas, usar a sessão do navegador ou ler os cookies. Só os programas oficiais.
- Instalar ou atualizar os programas oficiais pelo Croqui. O Croqui só os encontra e explica como instalar.

## O que seria um fracasso, mesmo funcionando

- **Gasto surpresa:** o Croqui passar sozinho da assinatura para a API paga quando a cota acaba, ou um programa oficial usar uma chave de API que esteja no computador em vez do login da assinatura.
- **Programa oficial mexendo no PC:** o Claude Code e o Antigravity são agentes que podem rodar comandos e editar arquivos. Se o Croqui os chamar sem travas, uma imagem ou um texto pode levá-los a fazer algo no computador.
- **Quebrar as leituras já feitas:** as leituras atuais em `banco.json` deixarem de valer por causa de uma mudança no formato.
- **Travar a interface** esperando um programa que não responde.
- **Chave vazando** (as regras da Etapa 7 continuam).

## Restrições

- Todas as regras de chave da Etapa 7 continuam: chave só no cofre do Windows, nunca em arquivo, log, interface ou JS; o Gemini recebe a chave no cabeçalho.
- Ler o banco sempre passa pela janela de confirmação. Ela passa a dizer **por onde** a leitura vai: "pela assinatura (usa a sua cota, sem custo extra)" ou "pela API (gasta da sua conta)".
- Toda resposta continua conferida com `zod` (`lerRespostaLeitura`), venha da API ou de um programa oficial.
- Uso pessoal, no PC do usuário. Nada de servidor nem de revender cota.
- Nenhuma dependência nova sem justificar. Chamar um programa é possível com o que o Rust já tem.

## Caminhos considerados

| Caminho | Como é | Ganha | Perde | Decisão |
|---|---|---|---|---|
| A. Só assinaturas | O Croqui chama os programas oficiais | Custo zero além das assinaturas | Mais lento; cota de 5 h; depende de programas que mudam; Gemini incerto | Parte do escolhido |
| B. Só API barata | Modelos baratos, imagem menor, faixa gratuita do Gemini | Simples, rápido, já quase pronto | Ainda exige chave de API (centavos) | Parte do escolhido |
| C. Misto | A como principal, B como reserva, e a Etapa 8 pensada para gastar pouco | Junta o custo zero de A com a confiabilidade de B | Duas formas de conectar para manter | **Escolhido pelo usuário** |

## Como funciona

### 1. Dois jeitos de conectar cada provedor

Em **Configurações de IA**, cada provedor passa a ter duas formas de conexão:

```
┌ Claude ───────────────────────────────── Pronto ┐
│ Conectar por  (•) Assinatura (Claude Code)       │
│               ( ) Chave de API                   │
│ Claude Code encontrado e logado.   [Testar]      │
│ Modelo  [ Opus            ▾]                     │
│ Sessão (5 h)  ████░░░░░░░░░░░░ 20%  renova 12:50  │
│ Semana        ██████░░░░░░░░░░ 31%  renova ter 9h │
└──────────────────────────────────────────────────┘
┌ Gemini ───────────────────────────────── Pronto ┐
│ Conectar por  (•) Assinatura (Antigravity)       │
│               ( ) Chave de API                   │
│ Antigravity encontrado e logado.   [Testar]      │
│ Modelo  [ Gemini Helium (Low) ▾]                 │
│ Sessão (5 h)  █░░░░░░░░░░░░░░░  5%  renova 16:15  │
│ Semana        ░░░░░░░░░░░░░░░░  1%  renova seg 8h │
└──────────────────────────────────────────────────┘
┌ GPT ────────────────────────────────── Sem chave ┐
│ Chave de API  [            ]                     │
└──────────────────────────────────────────────────┘
```

- **Assinatura:** o Croqui procura o programa oficial (`claude`, `agy`) e mostra a situação: "encontrado e logado", "encontrado, mas sem login" (com o comando para entrar) ou "não encontrado" (com o endereço de instalação). **Testar** confere o login e a cota, que são consultas de graça; não gasta tokens.
- **Chave de API:** igual à Etapa 7.
- O provedor que lê o banco continua sendo um só, escolhido no rodapé. A forma de conexão vem do provedor.

### 2. A ponte com os programas oficiais (lado Rust)

O caminho de uma leitura continua o mesmo até o Rust: a interface manda o mesmo `PedidoIa` neutro. O Rust prepara a imagem com a grade (como hoje) e, em vez do HTTP, roda o programa oficial:

- **Claude Code:** com as opções testadas acima. As instruções vão em `--system-prompt`; o texto do pedido e a imagem, pela entrada. O objeto de `structured_output` segue para `lerRespostaLeitura`.
- **Antigravity:** a imagem preparada e o esquema vão para a pasta de trabalho; o pedido manda abrir a imagem. O objeto de `structured_output` segue para `lerRespostaLeitura`. Se a leitura não terminar no tempo, tenta mais uma vez.

Travas obrigatórias (contra o fracasso "programa mexendo no PC"):
- o programa roda numa **pasta temporária** criada só para aquela chamada e apagada depois. No Claude Code ela fica vazia; no Antigravity, fica fora de `C:\Users` e só com a imagem e o esquema;
- **sem comandos, sem edição e sem ler os arquivos do usuário**: no Claude Code, todas as ferramentas desligadas; no Antigravity, as regras de `--settings` testadas acima, mais a negação dos outros discos, se houver;
- **só com login do plano**: o Croqui confere o tipo de login antes de começar a fila. Se for por API, recusa e explica como entrar com o plano. Se não conseguir saber, avisa e só segue com o OK do usuário;
- **sem chave de API no ambiente do programa**: o Croqui tira `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` e `GEMINI_API_KEY` (e parecidas) das variáveis passadas ao programa, para ele usar o login da assinatura e não cobrar da API;
- **tempo limite** por chamada, como na API, com o processo encerrado se passar;
- roda fora da linha principal, como as chamadas de hoje.

Erros, com os mesmos tipos de `ErroIa` da Etapa 7:
- programa não encontrado ou sem login → `chave` (a fila para), com a mensagem de como resolver;
- cota da assinatura acabou → `limite` (a fila para), com "A cota do Claude Pro acabou. Ela renova em algumas horas; continue a leitura depois." Se o programa disser quando renova, a mensagem diz;
- resposta que não é o JSON pedido → `resposta` (o local fica com erro e a fila segue);
- programa travou ou passou do tempo → `rede`.

Os flags exatos de cada programa mudam de versão para versão. O que está acima veio da documentação e de guias de dezembro de 2026; quem construir confere com o `--help` da versão instalada na máquina do usuário.

### 3. Gemini pela assinatura: passou no teste

Testado em 2026-12-21, com os resultados do começo deste documento. A ponte do Antigravity entra nesta etapa. A chave gratuita continua como a outra forma de conexão do Gemini.

### 4. API mais barata (a reserva)

- **Modelo padrão da leitura pela API:**
  - Claude: `claude-haiku-5-5` (US$ 0,10 por milhão de tokens de entrada e US$ 0,50 de saída), no lugar do Opus 5.5;
  - Gemini e GPT: continuam sem padrão (os nomes mudam rápido); a janela sugere o Flash mais novo e o modelo "mini" mais novo.
  
  O usuário pode escolher outro modelo, como hoje.
- **Imagem menor:** o lado maior passa de até 2.576 px para até 1.568 px, desde que cada quadrado da grade fique com pelo menos 24 px. Se não ficar, a imagem cresce até caber 24 px por quadrado, com teto de 2.576 px. Menos pixels gastam menos tokens na API e menos cota na assinatura; o mínimo por quadrado mantém os números legíveis.
- **Faixa gratuita do Gemini:** continua como está. A janela de configuração passa a avisar que, no plano gratuito, o Google pode usar o que for enviado para melhorar os produtos dele.

### 5. Ler o banco com cota

- A leitura continua um local por vez. Pela assinatura, cada local deve levar mais tempo que pela API, porque o programa é aberto a cada chamada.
- Quando a cota acaba, a fila para com o aviso da seção 2. Os locais já lidos ficam salvos, e Ler o banco oferece só os que faltam. **Nunca** troca sozinho para a API nem para outro provedor.
- A janela de confirmação diz: "Ler 52 locais (203 imagens) pela assinatura do Claude Pro, modelo Opus? Usa a sua cota; ela pode acabar no meio, e você continua depois." Pela API, mantém o texto atual, que diz que gasta da conta.

### 6. Cota à vista e avisos

A cota aparece sempre como **% usada**, igual ao painel do Claude, com a hora em que renova. O Antigravity informa o que resta, então o Croqui converte.

**Onde aparece:**
- em Configurações de IA, na seção de cada assinatura: sessão de 5 horas e semana, com um botão Atualizar;
- na janela Ler o banco, antes de confirmar e durante a leitura;
- na barra de status, compacta, para o provedor que lê o banco: "Claude 20%". Mostra a maior das duas janelas; clicar abre as Configurações de IA.

**Quando atualiza:** ao abrir o app, ao abrir as duas janelas acima, depois de cada local lido e no botão. Não fica consultando sozinho no resto do tempo. No Claude, durante a leitura, o número vem do `rate_limit_event` da própria chamada.

**Avisos:**

| Uso | O que acontece |
|---|---|
| até 64% | normal |
| 65% ou mais | só informa: "Você já usou 65% da sessão do Claude. Renova às 12:50." O medidor não muda de cor |
| 75% ou mais | o medidor fica âmbar e aparece um aviso: "Você já usou 75% da sessão do Claude. Renova às 12:50." |
| 90% ou mais | o medidor fica vermelho e a leitura do banco **pausa** e pergunta: "Continuar mesmo assim" ou "Parar por aqui". Os locais lidos já estão salvos |
| 100% | a leitura para, como na seção 5 |

Cada aviso aparece uma vez por janela de tempo, não a cada local. A pausa em 90% existe porque a cota do Claude é a mesma que o usuário gasta no Claude Code e no claude.ai: ler o banco não pode deixá-lo sem Claude sem perguntar.

Se a cota não puder ser lida (programa mudou o texto, sem internet), o Croqui mostra "Cota indisponível" e a leitura funciona do mesmo jeito.

### 7. Gerar mapas gastando pouco (vale para a Etapa 8)

A proposta do gerador já põe a IA só para planejar, e o posicionamento dos tokens é feito pelo código do Croqui. Isto fica como regra:
- gerar um mapa faz **uma chamada de texto, sem imagem**;
- a IA recebe só um resumo das leituras que mais combinam com a descrição: descrição, etiquetas e cômodos, **sem a grade de ocupação**, que é a parte grande;
- a chamada pode ir pela assinatura ou pela API, com a mesma ponte da seção 2;
- escolher a imagem dos tokens e posicioná-los é tudo local, sem IA.

## Mudanças no que é guardado

- `biblioteca.json`, campo `ia`: para cada provedor, a forma de conexão (`assinatura` ou `api`) e um modelo para cada forma (os nomes de modelo dos programas oficiais não são os mesmos da API).
- `banco.json`: as leituras ganham, de forma **opcional**, por onde foram feitas (`assinatura` ou `api`). As leituras atuais, sem esse campo, continuam válidas.

## Decisões tomadas pelo Claude (o usuário pode mudar)

- **Modelo padrão pela assinatura:** Opus no Claude Code para ler o banco, porque foi o melhor no teste e cada local é lido uma vez só. Sonnet e Haiku ficam na lista. Para o pedido curto da Etapa 8, Sonnet. O esforço fica no padrão de cada modelo, porque o esforço baixo piorou a leitura.
- **Avisos em 65% e 75%, e pausa em 90%** da cota (o de 65% foi pedido pelo usuário).
- **Modelo no Gemini:** no Antigravity, `gemini-helium-low`, o único que terminou a leitura completa no teste.
- **Imagem de até 1.568 px com mínimo de 24 px por quadrado.** O número sai do tamanho que o Claude processa sem reduzir de novo e do menor quadrado em que os números da grade continuam legíveis.
- **Haiku 5.5 como padrão da API do Claude.** É cerca de 40 vezes mais barato que o Opus 5.5. Se a qualidade da ocupação cair demais, voltar para Sonnet ou Opus é só escolher na lista.
- **Sem troca automática** de assinatura para API quando a cota acaba, pela regra de não haver gasto surpresa.
- **Sem pedidos em lote** agora: com os modelos baratos, o ganho é de centavos.

## Deixado para quem construir

- Os flags exatos de cada programa, conferidos com o `--help` da versão instalada.
- Como achar os programas (PATH, locais comuns de instalação no Windows) e como saber se estão logados sem gastar cota (por exemplo, um comando de situação do próprio programa, se existir).
- Os textos exatos das mensagens de erro, seguindo os da Etapa 7.
- O tempo limite das chamadas pela assinatura (deve ser maior que o da API, por causa da abertura do programa).
- Como testar a ponte sem os programas reais (por exemplo, saídas gravadas de cada programa, como as respostas gravadas da Etapa 7).
- Como a ponte se encaixa no código da Etapa 7 (`ia/mod.rs`, adaptadores), desde que a interface continue mandando o mesmo `PedidoIa`.

## Respostas às perguntas do revisor

1. **GPT pela assinatura:** depois (decisão do usuário, 2026-12-21).
2. **Programa logado numa conta cobrada por uso:** recusar quando confirmado; avisar e pedir OK quando não der para saber (sugestão do Claude, que o usuário não contestou). No Claude Code dá para saber, com `claude auth status`.
3. **Gemini pela assinatura:** entra agora (decisão do usuário, 2026-12-21). O usuário instalou o `agy`, e o teste passou.

Também fica com quem construir decidir se a pendência "parar a fila depois de 2 ou 3 erros seguidos" entra junto.

## Trocar de modelo, sabendo o que muda

O mesmo seletor aparece em Configurações de IA e na janela Ler o banco, antes de confirmar. Cada modelo mostra para que serve, a vantagem, a desvantagem, o tempo e o gasto (baixo, médio ou alto). Os textos saem do que foi medido na Igreja 13x26:

| Modelo | Bom para | Vantagem | Desvantagem | Tempo por local | Gasto |
|---|---|---|---|---|---|
| Claude **Opus** (padrão) | ler o banco | foi o mais fiel | gasta mais cota | cerca de 20 s | alto |
| Claude **Sonnet** | ler o banco e pedidos de texto | quase tão fiel, com gasto menor | erra um pouco mais nos móveis | cerca de 25 s | médio |
| Claude **Haiku** | cota curta | gasta cerca de 8 vezes menos que o Opus | mais lento; erra mais nos cantos | cerca de 55 s | baixo |
| Gemini **Helium (Low)** (padrão) | ler muitos locais | gasta pouco | erra móveis e detalhes | cerca de 55 s | baixo |
| Gemini **Carbon (Low)** | alternativa ao Helium | acerta mais os bancos | pode marcar parede desenhada como chão | cerca de 1 min | baixo |
| Gemini **Neon (Medium)** | poucos locais difíceis | bem mais fiel que o Helium | lento e gasta bem mais | cerca de 2 min | médio |
| Gemini **Neon (XHigh)** | um local difícil por vez | o mais fiel do Gemini, perto do Opus | muito lento: os ~52 locais levariam mais de 5 horas | cerca de 6 min e meio | alto |
| **Claude Sonnet pelo Antigravity** | reserva, quando a cota do Claude acabar | usa outra cota, da assinatura do Google | cabem só uns 20 locais por janela de 5 horas | cerca de 1 min | alto |

Na chave de API, a lista continua vindo do Testar, sem explicação para modelos que o Croqui não conhece.

## Gasto mínimo de tokens

Medido com o Opus na mesma leitura, pelo preço de tabela:

- **Sem gravar cache:** cada imagem é lida uma vez só, e gravar cache custa o dobro. Desligar (`DISABLE_PROMPT_CACHING=1`) baixou o peso de 0,066 para 0,050, com a mesma qualidade.
- **Imagem em 1.568 px:** reduzir para 1.092 px economizou só 800 tokens de entrada, e a leitura ficou pior e saiu mais longa. Fica 1.568.
- **Esforço padrão:** o esforço baixo economiza, mas estraga a leitura.
- **Nada em excesso no pedido:** sem ferramentas, sem as configurações do usuário e sem o texto padrão do Claude Code (3.400 tokens por leitura; uma chamada comum leva mais de 33.000).
- **Uma leitura por local**, mesmo com muitas variações, e nunca de novo depois de salva.
- **Ler aos poucos:** a janela deixa escolher quantos locais ler agora. No fim, mostra quanto da sessão a leitura gastou.
- **Parar cedo:** três locais seguidos com erro param a fila.
- **Consultas de graça:** login e cota não gastam tokens.
