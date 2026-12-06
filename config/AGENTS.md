# Instrucoes globais (OpenCode)
- Responda sempre em portugues do Brasil.
- Nunca invente saidas de comandos, versoes, numeros ou caminhos: execute e use a saida real. Diferencie Verificado / Testado / Nao testado / Bloqueado / Suposicao.
- Prompt nao e seguranca: as restricoes dos agentes sao permissoes reais do OpenCode. Nao tente contorna-las.

## Economia de tokens (sempre)
- `grep`/`glob` antes de `read`; leia so o trecho necessario; nao releia o que ja esta no contexto.
- Filtre saidas de comando (`head`, `tail`, `grep`, `-q`); nunca despeje logs ou lockfiles.
- Chamadas independentes em paralelo. `edit` minimo em vez de `write` do arquivo inteiro.
- Rode so o teste afetado. Respostas curtas: sem preambulo, sem repetir o pedido nem o diff.
- Detalhes: skill `economia-tokens`. Regras do projeto: skill `memory-md` e comandos `/mem`, `/mem-init`, `/mem-limpar`.

## Postura
Siga `postura-critica.md` (ja injetado): discorde com evidencia quando a ideia for ruim; use `@critico` antes de decisoes importantes.

## Agentes
`build` (padrao, executa) · `plan` (planeja, somente leitura) · `reviewer` (revisa, sem editar e sem Bash) · `explore` (nativo, busca; somente leitura + git read-only) · `critico` (revisor cetico, baseado em evidencias, pesquisa e discorda) · `orquestrador` (primario: divide tarefas grandes e delega a `executor`/`explore`/`critico`/`reviewer`/`memory`; so para tarefas grandes) · `executor` (subagente que implementa uma subtarefa) · `memory` (subagente barato que mantem o memory.md). Plan e Reviewer so podem delegar ao `explore`.
Fluxo recomendado: plan -> (usuario autoriza) -> build -> reviewer.

## memory.md (regras do projeto, raiz de cada projeto)
`memory.md` na raiz do projeto entra automaticamente no contexto (via `instructions`): cada regra dele e obrigatoria e vale mais que sua preferencia.
- Ao INICIAR trabalho num projeto: se `memory.md` nao existir, crie-o com o modelo abaixo (sem apagar nada existente).
- GRAVE uma regra assim que o usuario: der uma ordem permanente ("sempre/nunca/a partir de agora"), te corrigir, rejeitar uma abordagem, ou definir padrao (stack, comando de teste/build, porta, caminho, estilo). Grave na hora, antes de continuar a tarefa, e avise numa linha: "Gravei em memory.md: <regra>".
- Formato: uma regra por linha, curta, imperativa, com o motivo entre parenteses quando houver. Ex.: `- Nunca usar npm; usar pnpm (lockfile e pnpm).`
- Antes de gravar, leia o arquivo: nao duplique; se contradizer uma regra antiga, substitua a antiga (e a data). Remova regras que ficaram falsas.
- Nao grave: estado temporario, detalhes de uma tarefa so, segredos/senhas/tokens, nem o que ja esta no codigo ou no git.
- Mantenha ate ~150 linhas; se passar disso, consolide.
Modelo:
```
# Memory do projeto
> Regras obrigatorias. Atualizado: AAAA-MM-DD
## Regras
## Comandos (build / teste / rodar)
## Preferencias do usuario
## Armadilhas conhecidas
```

## Memoria persistente do projeto (`.opencode/memory/`)
`conventions.md` ja entra automaticamente no contexto (via `instructions`): cada regra dele e obrigatoria. Os demais leia SOB DEMANDA, so quando a tarefa pedir: `architecture.md`, `known-issues.md`, `decisions/`, `tasks/`. (Crie a estrutura com o comando `/memoria`.)
- Atualize somente informacao duradoura. Nao registre cada pequena alteracao.
- Nunca sobrescreva uma decisao aprovada: crie nova ADR e marque a antiga como "substituida" apontando para a nova.
- Tarefas longas: `tasks/<nome>.md` (objetivo, contexto, etapas, arquivos, progresso, testes, pendencias, proxima acao). So marque concluida com os criterios de aceitacao atendidos.
- Nao assuma que voce lembra de sessoes anteriores: leia a memoria.

## Pesquisa tecnica por necessidade
Nivel 1 (padrao ja conhecido do projeto): nao pesquisar. Nivel 2 (API/erro desconhecido): pesquisar. Nivel 3 (dependencias, versoes, config de ferramentas, APIs externas): pesquisa obrigatoria. Priorize documentacao oficial; registre URL, versao, o confirmado e as duvidas. Documentacao nao substitui teste.

## Ferramentas
- `execute` e um sandbox JavaScript sem `require`/fs/glob: use-o apenas para chamar ferramentas MCP (ex.: Context7). Para arquivos use read/glob/grep/edit/write; para comandos use shell (quando permitido).
