# Croqui — montador de mapas para Tabletop Simulator

Programa de Windows que **gera e povoa** mapas de RPG 2D (vista de cima, estilo battlemap ilustrado) a partir de uma descrição, usando a IA do próprio usuário (Claude, Gemini ou GPT) e um banco de mapas e tokens, e os manda para o Tabletop Simulator (TTS) com tokens, NPCs e itens prontos. O editor serve para conferir e ajustar. Sistema principal: Ordem Paranormal; outros sistemas depois. Proposta do gerador: `docs/superpowers/specs/2026-12-04-gerador-de-mapas-design.md`.

**Fora do escopo:** fichas de personagem (são do mestre), paredes 3D, física, colisão, iluminação dinâmica. O máximo de "visão" é escurecer áreas (Fog of War / Hidden Zone nativos do TTS).

## Onde paramos
- Antes de qualquer tarefa, leia **"Onde paramos"** no começo de `docs/plano.md`: situação atual, próximo passo e o que falta.
- Ao terminar uma etapa ou parar o trabalho, atualize essa seção. O andamento fica só lá, para não haver duas versões.

## Stack
- Tauri 2 (app desktop Windows) + React + TypeScript (strict) + Vite
- Canvas do editor: Konva (`react-konva`) — camadas, arrastar, rotacionar, escalar, zoom
- Estado: Zustand com histórico (desfazer/refazer)
- Lado Rust (`src-tauri/`): acesso a arquivos, pasta de Saved Objects do TTS e conexão TCP com o TTS (modo ao vivo)
- IA: pela assinatura do usuário, rodando os programas oficiais (Claude Code e Antigravity) com travas, ou pela chave de API; tudo em `src-tauri/src/ia/`. Nunca trocar de conexão ou de provedor sozinho
- Upload de imagens: Supabase Storage (bucket público), porque o TTS multiplayer só carrega imagens por URL
- Testes: Vitest para a lógica pura (conversão de coordenadas, exportação, gerador)

## Comandos
- `npm run tauri dev` — rodar o app em desenvolvimento
- `npm run tauri build` — gerar instalador
- `npx tsc --noEmit`, `npm run lint`, `npm test` — rodar antes de dar tarefa como concluída
- Requisitos Windows: Rust (rustup) e Visual Studio Build Tools (C++)

## Modelo do mapa (fonte da verdade: `src/model/`)
Um mapa é um JSON com:
- `grid`: tamanho em quadrados (largura × altura) e pixels por quadrado (padrão 140)
- `background`: cor lisa, textura repetida ou imagem inteira (battlemap pronto); o gerador acrescenta dois mapas lado a lado
- `props`: objetos decorativos PNG com transparência (mesas, barris, sangue, círculo ritual) com posição, rotação, escala e camada
- `tokens`: jogadores, NPCs, criaturas e itens — viram objetos separados e móveis no TTS
- `fog`: retângulos a escurecer
Salvo como arquivo do projeto (`.mapa.json`) com caminhos relativos às imagens.

## Exportação para o TTS (`src/export/`)
- Fundo + props são **achatados** numa única imagem PNG (na resolução do grid), enviada ao Supabase → vira um tile/board no TTS com o tamanho exato do grid.
- Cada token vira um objeto `Custom_Token` (ou figura) separado, posicionado no quadrado correto, com nome (Nickname) e descrição.
- Fog vira zona de Fog of War/Hidden Zone do TTS.
- Saída: arquivo `.json` na pasta `Documents/My Games/Tabletop Simulator/Saves/Saved Objects/` + miniatura `.png`.
- **Antes de implementar o formato**: pedir ao usuário um Saved Object real exportado do TTS (tile com imagem, token, fog) e modelar a partir dele. Não inventar campos do JSON do TTS.
- Conversão de coordenadas (quadrado → posição TTS) fica em função pura com testes.

## Modo ao vivo (fase 3)
O TTS escuta editores externos em `localhost:39999` (External Editor API) e aceita executar Lua. O lado Rust conecta e envia comandos para criar/atualizar objetos na mesa aberta enquanto o usuário edita.

## Biblioteca de imagens
- Embutida: só assets com licença livre (CC0/CC-BY), com arquivo `LICENSES.md` listando origem.
- Do usuário: importar pastas locais (mapas comprados de Patreon etc. são de uso pessoal — nunca embutir no app). Pastas e favoritos ficam em `biblioteca.json` na configuração do app; o Croqui nunca altera os arquivos dessas pastas.
- Arte oficial de Ordem Paranormal também nunca vai embutida: o banco de tokens usa a pasta do usuário e o que a IA dele gerar.
- Chaves de IA só no cofre de credenciais do Windows; nunca em arquivo, log, interface ou JS. E-mail e organização da assinatura nunca são guardados nem mostrados.

## UI
- Interface em português, tema escuro (combina com terror/Ordem Paranormal), aparência de programa profissional: barra de ferramentas, painel de camadas, painel de biblioteca, propriedades do objeto selecionado.
- Atalhos: Ctrl+Z/Y, Del, R (rotacionar), espaço+arrastar (mover câmera), roda (zoom).

## Como trabalhar
- Uma funcionalidade por vez; rodar o app e testar antes de seguir.
- Lógica (modelo, exportação, gerador) separada da UI e testada.
- Não adicionar dependência sem justificar.
- Respostas e commits em português.

## Skills e plugins
- UI: usar `frontend-design` + a skill do projeto `design-system` (`.claude/skills/`) em toda tela/componente.
- Funcionalidades grandes: `/feature-dev`. Antes de fechar fase: `/review-pr`. Commits: `/commit`.
