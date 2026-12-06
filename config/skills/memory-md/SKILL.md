---
name: memory-md
description: Criar, ler, atualizar e consolidar o memory.md (regras permanentes) na raiz do projeto. Use quando o usuario der ordem permanente, corrigir o agente, definir padrao/comando, ou pedir para lembrar/esquecer algo.
---
# memory.md — regras do projeto

Arquivo: `./memory.md` (raiz). Ja e injetado no contexto; NAO releia com `read` a menos que va editar.

## Quando gravar (na hora, antes de continuar)
- "sempre/nunca/a partir de agora/lembre que/nao faca mais"
- Correcao do usuario ou abordagem rejeitada
- Padrao definido: stack, gerenciador de pacotes, comando de build/teste/run, porta, caminho, estilo
Avise em 1 linha: `Gravei em memory.md: <regra>`.

## Como gravar (barato)
1. Se o conteudo ja esta no contexto, NAO leia de novo. Use `edit` (acrescenta/ajusta so a linha), nunca `write` do arquivo inteiro.
2. Uma regra por linha, imperativa, <= 140 caracteres, motivo entre parenteses: `- Usar pnpm, nunca npm (lockfile e pnpm).`
3. Sem duplicar: regra nova que contradiz a antiga SUBSTITUI a antiga.
4. Nunca gravar: segredos/tokens, estado temporario, detalhes de uma tarefa, o que ja esta no codigo/git.

## Criar (se nao existir) — modelo
```
# Memory do projeto
> Regras obrigatorias. Atualizado: AAAA-MM-DD
## Regras
## Comandos (build / teste / rodar)
## Preferencias do usuario
## Armadilhas conhecidas
```
Preencha "Comandos" so com o que verificou (manifesto, README, Makefile). O que nao verificou: nao escreva.

## Consolidar (quando > 150 linhas ou a pedido)
Junte duplicadas, remova obsoletas/falsas, agrupe por secao, mantenha todas as regras ainda validas. Mostre um resumo do que removeu.
