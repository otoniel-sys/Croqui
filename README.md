# Croqui

Gerador e montador de battlemaps 2D para o **Tabletop Simulator**. Descreva a cena, e o Croqui monta o mapa visto de cima com tokens, NPCs e itens nos lugares certos, pronto para a mesa.

Feito primeiro para **Ordem Paranormal**. Outros sistemas de RPG vêm depois.

> **Em desenvolvimento.** Já funcionam: criar um mapa (cor, textura ou battlemap pronto) com grade, zoom e câmera; a biblioteca de mapas, tokens e props; e arrastar tokens e props para o mapa e editá-los, com camadas e desfazer. Ainda não dá para salvar o mapa.

## O que o Croqui vai fazer

- **Gerar a partir de uma descrição:** usando a IA do próprio usuário (Claude, Gemini ou GPT), escolhe um mapa do banco, ou dois lado a lado, ou gera um novo, e já povoa com os tokens.
- **Banco de mapas e tokens:** pastas do seu PC com miniaturas, busca e favoritos. O que a IA gerar fica salvo para usar de novo.
- **Ajustar no editor:** mover, girar e redimensionar tokens e objetos, em camadas, com desfazer.
- **Esconder:** áreas escurecidas com a névoa de guerra do próprio TTS.
- **Exportar:** o mapa vira uma peça única no TTS, com ou sem a grade desenhada, e cada token vira um objeto móvel no quadrado certo.
- **Modo ao vivo (futuro):** editar o mapa e ver a mudança na mesa aberta do TTS na mesma hora.

Fica de fora: fichas de personagem (são do mestre), paredes 3D, física, colisão e iluminação dinâmica.

## Roteiro

| | Etapa | Situação |
|---|---|---|
| 1–3 | Projeto base, modelo do mapa, novo mapa com grade e câmera | Prontas |
| 4 | Biblioteca de mapas, tokens e props | Pronta |
| 5 | Objetos no mapa: arrastar, mover, girar, camadas e propriedades | Pronta |
| 6 | Salvar e abrir | Próxima |
| 7–8 | Conectar a IA, ler o banco, gerar e povoar o mapa | A fazer |
| 9 | Exportar para o TTS | A fazer |
| 10–12 | Gerar mapas e tokens com IA, névoa, instalador | A fazer |
| Fase 3 | Modo ao vivo | Depois de tudo |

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

Tauri 2 (Rust), React, TypeScript, Vite, Zustand e Konva.
