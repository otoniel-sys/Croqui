# IA pelas assinaturas e leitura mais barata — proposta

**Situação:** em revisão, escrita em 2026-12-19.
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
- Assinaturas: Claude Pro e Google AI Pro hoje; ChatGPT Plus desejado.

## O que se sabe dos programas oficiais (pesquisa de 2026-12-19)

| Assinatura | Programa | Modo automático | Imagem | Resposta em formato fixo | Situação |
|---|---|---|---|---|---|
| Claude Pro | Claude Code (`claude`) | `claude -p` | lê arquivo de imagem pela ferramenta de leitura | `--output-format json` (texto da resposta dentro) | **Confirmado** na página oficial da Anthropic: logado com o plano, `claude -p` gasta a cota da assinatura. A cobrança à parte anunciada para junho foi suspensa |
| ChatGPT Plus | Codex (`codex`) | `codex exec` | `-i arquivo` | `--output-schema arquivo.json` | Confirmado por guias de terceiros; conferir com `codex exec --help` |
| Google AI Pro | Antigravity CLI (`agy`) | `agy -p` | **não documentado** no modo automático | não documentado | O Gemini CLI deixou de atender o AI Pro em 2026-06-18; o substituto é o `agy`. Precisa de teste na máquina do usuário |

Limites:
- Claude Pro: janela de 5 horas. A Anthropic avisa que os limites pensam em uso pessoal normal; lotes grandes sem ninguém acompanhando são para a API.
- ChatGPT Plus: janela de 5 horas e limite semanal, divididos com o uso do próprio ChatGPT desde dezembro de 2026.
- Google AI Pro no `agy`: desconhecido.

## Objetivos

1. Ler o banco e gerar mapas **sem custo além das assinaturas** que o usuário já paga.
2. Quando a cota acabar, a leitura para e continua depois, sem perder nada e sem passar sozinha para algo pago.
3. Quem usar a API gasta o mínimo: os ~52 locais por cerca de US$ 0,20 ou menos.
4. Gerar um mapa (Etapa 8) faz no máximo uma chamada pequena de texto à IA.
5. Os três provedores continuam possíveis; nenhum é obrigatório.

## Fora do escopo

- Pedidos em lote da API (50% mais baratos). Com modelos baratos, a leitura do banco já custa centavos; pode voltar depois.
- Gerar imagens pelas assinaturas (Etapa 10). Fica para quando a Etapa 10 for planejada.
- Modelos locais (Ollama etc.).
- Entrar no site de chat das empresas, usar a sessão do navegador ou ler os cookies. Só os programas oficiais.
- Instalar ou atualizar os programas oficiais pelo Croqui. O Croqui só os encontra e explica como instalar.

## O que seria um fracasso, mesmo funcionando

- **Gasto surpresa:** o Croqui passar sozinho da assinatura para a API paga quando a cota acaba, ou um programa oficial usar uma chave de API que esteja no computador em vez do login da assinatura.
- **Programa oficial mexendo no PC:** o Claude Code e o Codex são agentes que podem rodar comandos e editar arquivos. Se o Croqui os chamar sem travas, uma imagem ou um texto pode levá-los a fazer algo no computador.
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
│ Modelo  [ Sonnet          ▾]                     │
└──────────────────────────────────────────────────┘
┌ GPT ─────────────────────────── Não encontrado ┐
│ Conectar por  (•) Assinatura (Codex)             │
│               ( ) Chave de API                   │
│ O Codex não está instalado. Como instalar: …     │
└──────────────────────────────────────────────────┘
```

- **Assinatura:** o Croqui procura o programa oficial (`claude`, `codex`, `agy`) e mostra a situação: "encontrado e logado", "encontrado, mas sem login" (com o comando para entrar) ou "não encontrado" (com o endereço de instalação). **Testar** faz uma chamada mínima de texto e confirma que responde.
- **Chave de API:** igual à Etapa 7.
- O provedor que lê o banco continua sendo um só, escolhido no rodapé. A forma de conexão vem do provedor.
- Para o Gemini, "Assinatura (Antigravity)" só aparece depois que o teste da seção 3 der certo. Até lá, o Gemini é só por chave de API (a faixa gratuita do Google AI Studio).

### 2. A ponte com os programas oficiais (lado Rust)

O caminho de uma leitura continua o mesmo até o Rust: a interface manda o mesmo `PedidoIa` neutro. O Rust prepara a imagem com a grade (como hoje), grava num arquivo temporário e, em vez do HTTP, roda o programa oficial:

- **Claude Code:** `claude -p` com o texto do pedido, as instruções, o caminho da imagem, saída JSON e o modelo escolhido. O texto da resposta sai do campo de resultado do JSON e segue para `lerRespostaLeitura`.
- **Codex:** `codex exec` com a imagem em `-i`, o esquema da resposta (`ESQUEMA_RESPOSTA_JSON`) num arquivo em `--output-schema` e a última mensagem gravada num arquivo.
- **Antigravity:** só depois do teste da seção 3.

Travas obrigatórias (contra o fracasso "programa mexendo no PC"):
- o programa roda numa **pasta temporária vazia** criada só para aquela chamada, com a imagem dentro, e apagada depois;
- **sem permissão para rodar comandos nem editar arquivos**: no Claude Code, só a ferramenta de leitura liberada; no Codex, a caixa de areia só de leitura e sem pedir aprovação;
- **sem chave de API no ambiente do programa**: o Croqui tira `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` e `GEMINI_API_KEY` (e parecidas) das variáveis passadas ao programa, para ele usar o login da assinatura e não cobrar da API;
- **tempo limite** por chamada, como na API, com o processo encerrado se passar;
- roda fora da linha principal, como as chamadas de hoje.

Erros, com os mesmos tipos de `ErroIa` da Etapa 7:
- programa não encontrado ou sem login → `chave` (a fila para), com a mensagem de como resolver;
- cota da assinatura acabou → `limite` (a fila para), com "A cota do Claude Pro acabou. Ela renova em algumas horas; continue a leitura depois." Se o programa disser quando renova, a mensagem diz;
- resposta que não é o JSON pedido → `resposta` (o local fica com erro e a fila segue);
- programa travou ou passou do tempo → `rede`.

Os flags exatos de cada programa mudam de versão para versão. O que está acima veio da documentação e de guias de dezembro de 2026; quem construir confere com o `--help` da versão instalada na máquina do usuário.

### 3. Gemini pela assinatura: teste antes

Antes de construir a ponte do Antigravity, um teste rápido na máquina do usuário responde:
1. `agy -p` aceita uma imagem do disco no modo automático (por caminho no texto, por anexo ou de outro jeito)?
2. A conta Google AI Pro tem cota para isso, e quanto?
3. Dá para pegar só o texto da resposta?

Se as três respostas forem sim, a ponte do Antigravity entra como as outras. Se não, o Gemini fica só pela chave de API gratuita, e isso é anotado como limitação.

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
- A janela de confirmação diz: "Ler 52 locais (203 imagens) pela assinatura do Claude Pro, modelo Sonnet? Usa a sua cota; ela pode acabar no meio, e você continua depois." Pela API, mantém o texto atual, que diz que gasta da conta.

### 6. Gerar mapas gastando pouco (vale para a Etapa 8)

A proposta do gerador já põe a IA só para planejar, e o posicionamento dos tokens é feito pelo código do Croqui. Isto fica como regra:
- gerar um mapa faz **uma chamada de texto, sem imagem**;
- a IA recebe só um resumo das leituras que mais combinam com a descrição: descrição, etiquetas e cômodos, **sem a grade de ocupação**, que é a parte grande;
- a chamada pode ir pela assinatura ou pela API, com a mesma ponte da seção 2;
- escolher a imagem dos tokens e posicioná-los é tudo local, sem IA.

## Mudanças no que é guardado

- `biblioteca.json`, campo `ia`: para cada provedor, a forma de conexão (`assinatura` ou `api`) e um modelo para cada forma (os nomes de modelo dos programas oficiais não são os mesmos da API).
- `banco.json`: as leituras ganham, de forma **opcional**, por onde foram feitas (`assinatura` ou `api`). As leituras atuais, sem esse campo, continuam válidas.

## Decisões tomadas pelo Claude (o usuário pode mudar)

- **Modelo padrão pela assinatura:** Sonnet no Claude Code, porque gasta menos cota que o Opus e lê imagens bem. No Codex, o modelo padrão do próprio programa.
- **Imagem de até 1.568 px com mínimo de 24 px por quadrado.** O número sai do tamanho que o Claude processa sem reduzir de novo e do menor quadrado em que os números da grade continuam legíveis.
- **Haiku 5.5 como padrão da API do Claude.** É cerca de 40 vezes mais barato que o Opus 5.5. Se a qualidade da ocupação cair demais, voltar para Sonnet ou Opus é só escolher na lista.
- **Sem troca automática** de assinatura para API quando a cota acaba, pela regra de não haver gasto surpresa.
- **Gemini pela assinatura só depois do teste.** A documentação não mostra como mandar uma imagem para o `agy` no modo automático.
- **Sem pedidos em lote** agora: com os modelos baratos, o ganho é de centavos.

## Deixado para quem construir

- Os flags exatos de cada programa, conferidos com o `--help` da versão instalada.
- Como achar os programas (PATH, locais comuns de instalação no Windows) e como saber se estão logados sem gastar cota (por exemplo, um comando de situação do próprio programa, se existir).
- Os textos exatos das mensagens de erro, seguindo os da Etapa 7.
- O tempo limite das chamadas pela assinatura (deve ser maior que o da API, por causa da abertura do programa).
- Como testar a ponte sem os programas reais (por exemplo, saídas gravadas de cada programa, como as respostas gravadas da Etapa 7).
- Como a ponte se encaixa no código da Etapa 7 (`ia/mod.rs`, adaptadores), desde que a interface continue mandando o mesmo `PedidoIa`.

## Perguntas em aberto (do revisor, esperando o usuário)

O revisor conferiu a máquina do usuário: dos programas oficiais, só o Claude Code está instalado. Codex e Antigravity não estão, e não há chave de API nas variáveis do sistema.

1. **O GPT entra pela assinatura nesta etapa?** O usuário ainda não assina o ChatGPT Plus, e o Codex não está instalado. Sem o programa, não dá para conferir os flags nem gravar saídas reais para os testes.
   *Sugestão do Claude:* nesta etapa entra só o Claude pela assinatura, com a estrutura pronta para receber o Codex; o GPT continua por chave de API. A ponte do Codex vira uma etapa pequena quando o usuário assinar e instalar.
2. **Programa logado numa conta cobrada por uso, e não no plano** (por exemplo, o Claude Code com uma conta do Console ou um `apiKeyHelper`, ou o Codex logado por chave). Isso não aparece nas variáveis de ambiente. Recusar ou avisar?
   *Sugestão do Claude:* se o Croqui confirmar que o login é por API, recusa e explica como entrar com o plano; se não conseguir saber o tipo de login, avisa uma vez e só segue com o OK do usuário.
3. **Gemini pela assinatura (Antigravity):** o teste da seção 3 precisa que o usuário instale o `agy` e entre com a conta Google AI Pro.
   *Sugestão do Claude:* fica para depois, anotado como pendência; o Gemini segue pela chave gratuita. Se o usuário instalar agora, o teste vem no começo do plano.

Também ficam com quem construir: isolar o `claude -p` das configurações globais do usuário (plugins, hooks, conectores MCP), mandar o pedido pela entrada padrão em vez da linha de comando, e decidir se a pendência "parar a fila depois de 2 ou 3 erros seguidos" entra junto.
