# Identidade visual do Croqui

**Aprovado pelo usuário em 2026-12-24** (proposta no chat e escolha do símbolo A na aba de mockups).

## Intenção
O Croqui tinha paleta própria, mas não tinha marca: o ícone era o padrão do Tauri, e o nome aparecia só como texto. O usuário quer um programa com cara própria e de Ordem Paranormal.

## Conceito
"Croqui" é o desenho que a perícia faz do local do crime, e Ordem Paranormal é investigação. A marca junta três coisas:
- o papel quadriculado de perícia;
- o marcador de evidência amarelo;
- um sinal paranormal em vermelho.

## Abordagens consideradas
- **A. Marcador de evidência:** a plaquinha amarela da perícia, com um olho vermelho no lugar do número. **Escolhida.** É a mais legível em 16 px e usa o amarelo que já é a cor de seleção do app.
- **B. Ritual no quadriculado:** círculo de ritual sobre a grade. Em 16 px vira só uma bolinha vermelha.
- **C. "C" de fita métrica com X:** a mais limpa, mas a menos sombria.

## O que muda
- **Ícone do app** (barra de tarefas, atalho, janela, instalador): o marcador sobre um quadrado grafite com a grade bem leve. Todos os tamanhos saem de um SVG só, `src-tauri/icons/croqui.svg`, com o `tauri icon`, que já vem no projeto.
- **Símbolo dentro do app:** um componente React com SVG embutido, com as cores vindas dos tokens. As três cores novas da marca ficam no tema.
- **Barra de cima:** o símbolo ao lado do nome "Croqui".
- **Tela sem mapa aberto:**
  - a marca em destaque acima da planta;
  - a planta ganha um marcador de evidência ao lado do círculo de ritual, como se a perícia tivesse marcado o local.
- **Janelas:** ficaram como estavam. O detalhe de etiqueta de pasta foi deixado de lado na construção: com a marca na barra de cima e na tela sem mapa, um enfeite a mais em toda janela pesava.

## O que não muda
A paleta, os botões, o layout e as fontes (Segoe UI e Bahnschrift, do Windows). Nenhuma dependência nova e nenhum arquivo de fonte embutido.

## Fora do escopo
- tela de abertura animada;
- mudar os componentes;
- arte de Ordem Paranormal: nada oficial é usado, e o olho e o marcador são desenhos originais.
