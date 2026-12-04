# Croqui

Montador de battlemaps 2D para o **Tabletop Simulator**. Monte o mapa visto de cima, posicione tokens, NPCs e itens e leve tudo pronto para a mesa.

Feito primeiro para **Ordem Paranormal**. Outros sistemas de RPG vêm depois.

> **Em desenvolvimento.** Hoje só existe a base do programa: a janela abre com o layout do editor, mas quase todas as ferramentas ainda não funcionam.

## O que o Croqui vai fazer

- **Montar o mapa:** fundo com um battlemap pronto, cor ou textura, grade em quadrados, zoom e câmera.
- **Decorar:** objetos com transparência, como mesas, barris, sangue e círculos rituais, que podem ser movidos, girados e redimensionados, em camadas.
- **Povoar:** jogadores, NPCs, criaturas e itens como peças separadas.
- **Esconder:** áreas escurecidas com a névoa de guerra do próprio TTS.
- **Exportar:** o mapa vira uma peça única no TTS, com o tamanho certo da grade, e cada token vira um objeto móvel no quadrado certo.
- **Modo ao vivo (futuro):** editar o mapa e ver a mudança na mesa aberta do TTS na mesma hora.

Fica de fora: paredes 3D, física, colisão e iluminação dinâmica.

## Andamento

| Fase | O que é | Situação |
|---|---|---|
| 1 | Editor de mapas | Etapa 1 de 8 concluída (projeto base) |
| 2 | Exportar para o TTS | Não começou |
| 3 | Modo ao vivo | Não começou |

O detalhe de cada etapa está em [docs/plano.md](docs/plano.md).

## Como rodar

Só funciona no Windows. É preciso ter instalado:

- [Node.js](https://nodejs.org/)
- [Rust](https://rustup.rs/)
- Visual Studio Build Tools, com a parte de C++

Depois, na pasta do projeto:

```powershell
npm install
npm run tauri dev
```

Da primeira vez a compilação pode passar de 10 minutos.

Outros comandos:

| Comando | Para quê |
|---|---|
| `npm test` | Testes automáticos |
| `npm run lint` | Procura problemas no código |
| `npx tsc --noEmit` | Confere os tipos do TypeScript |
| `npm run tauri build` | Gera o instalador |

## Feito com

Tauri 2, React, TypeScript, Vite e Zustand. O editor de mapas vai usar Konva.
