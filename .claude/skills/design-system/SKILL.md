---
name: design-system
description: Use ao criar ou alterar qualquer tela, painel ou componente de UI do Croqui (app desktop Tauri + React) para manter tokens, consistência visual e estados padronizados.
---

# Design System do Croqui

Objetivo: parecer um programa profissional (estilo editores como Figma/Dungeondraft), escuro e consistente.

## O que já existe
- **Tokens:** já criados em `src/theme/tokens.css`. Complete, não recrie.
- **Componentes:** todos os da lista "Componentes base" já estão em `src/components/ui/`. `EmptyState`, `ErrorState` e `Loading` ficam em `Estados.tsx`.
- **Comandos:** `src/editor/comandos.ts` é a lista única usada por menus, barra de ferramentas e atalhos. Comando novo entra ali.

## Tokens (`src/theme/`)
- Crie antes da primeira tela: cores (fundo-app, painel, painel-elevado, borda, texto, texto-suave, primária, perigo, sucesso, seleção), espaçamentos (4, 8, 12, 16, 24, 32), raios (4, 6, 8), tipografia (12/13/14/16/20, pesos 400/500/600), sombras, z-index.
- Tema escuro por padrão; primária com tom de destaque sóbrio (ex.: vermelho-sangue ou âmbar), combinando com terror investigativo.
- **Nada de valor solto**: cor, espaçamento, fonte e raio sempre dos tokens. Faltou token → adicione ao tema.

## Layout de editor
- Estrutura fixa: barra de menu/ferramentas no topo, painel esquerdo (biblioteca), canvas no centro, painel direito (camadas + propriedades), barra de status embaixo (zoom, posição na grade).
- Painéis redimensionáveis e recolhíveis; o canvas ocupa todo o espaço restante.
- Densidade de desktop: controles compactos (altura 28–32px), mas clicáveis com folga; ícones com tooltip mostrando o atalho.

## Componentes base (`src/components/ui/`)
Button (primary/secondary/ghost/danger, tamanhos sm/md), IconButton com tooltip, Input, NumberInput, Select, Slider, Toggle, Panel, Modal, ContextMenu, Toast, EmptyState, ErrorState, Loading. Reutilize antes de criar.

## Estados obrigatórios
- **Carregando**: imagens grandes e exportação mostram progresso (barra ou %), nunca travam a UI.
- **Vazio**: biblioteca sem imagens, mapa sem objetos → EmptyState com ação ("Importar pasta").
- **Erro**: falha de upload/exportação/arquivo → mensagem humana + "Tentar de novo"; nunca engolir erro.
- **Sucesso**: Toast curto ("Mapa enviado ao TTS").

## Interação
- Todo comando tem atalho e item de menu; desfazer/refazer cobre toda ação no mapa.
- Seleção sempre visível (contorno com cor de seleção), cursor muda conforme ferramenta.
- Confirmação só para ações destrutivas sem desfazer (fechar sem salvar, excluir da biblioteca).

## Checagem
- [ ] Zero cores/espaçamentos soltos
- [ ] Usa componentes base
- [ ] Loading/vazio/erro tratados
- [ ] Atalho + tooltip nos comandos
