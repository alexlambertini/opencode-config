---
name: economia-tokens
description: Boas praticas para gastar menos tokens e ser mais produtivo (leitura seletiva, buscas filtradas, edicoes minimas, respostas curtas). Use em tarefas longas, projetos grandes ou quando o contexto estiver enchendo.
---
# Economia de tokens

**Ler**
- `grep`/`glob` antes de `read`. Leia so o trecho (offset/limit) quando souber a linha; arquivo inteiro so para editar arquivo pequeno.
- Nao releia arquivo que ja esta no contexto nem o que acabou de editar.
- Saida de comando: filtre (`| head -50`, `| tail`, `grep`, `--quiet`, `-q`, `wc -l`). Nunca despeje logs/lockfiles/`node_modules`/`dist`.
- Varredura ampla: delegue ao `explore` e traga so a conclusao.

**Agir**
- Chamadas independentes em paralelo (varios `read`/`grep` na mesma rodada).
- `edit` com trecho minimo e unico; nao reescreva arquivo com `write`.
- Rode so o teste/lint afetado, nao a suite inteira, ate o final.
- Maximo 2 tentativas iguais; depois diagnostique a causa em vez de repetir.

**Responder**
- Sem preambulo, sem repetir o pedido, sem reexplicar o diff. Entregue: o que mudou, onde, como foi verificado.
- Nao cole codigo que ja esta no arquivo; cite `arquivo:linha`.
- Pergunte 1 vez, so se for bloqueante.

**Contexto**
- Tarefa longa: mantenha o estado em `.opencode/memory/tasks/<nome>.md` para sobreviver a compactacao.
- Sessao pesada (> ~60% do contexto): grave pendencias e sugira `/compact` ou nova sessao.
