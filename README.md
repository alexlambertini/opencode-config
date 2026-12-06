# opencode-config

Configuração pronta para o [opencode](https://opencode.ai) com **memória por projeto (`memory.md`)**, agentes com papéis separados, skills, comandos prontos e foco em **gastar menos tokens**. O modelo padrão é o **`opencode/big-pickle`** (gratuito).

> Tudo em português do Brasil. Um comando instala o opencode **e** a configuração.

---

## Sumário
1. [Instalação em 1 minuto](#1-instalação-em-1-minuto)
2. [Primeiro uso, passo a passo](#2-primeiro-uso-passo-a-passo)
3. [O que vem no pacote](#3-o-que-vem-no-pacote)
4. [Memória do projeto (`memory.md`)](#4-memória-do-projeto-memorymd)
5. [Agentes](#5-agentes)
6. [Comandos](#6-comandos)
7. [Skills](#7-skills)
8. [Fluxo de trabalho recomendado](#8-fluxo-de-trabalho-recomendado)
9. [Trocar de modelo e adicionar provedores](#9-trocar-de-modelo-e-adicionar-provedores)
10. [Permissões e segurança](#10-permissões-e-segurança)
11. [Economia de tokens](#11-economia-de-tokens)
12. [Personalizar: criar agente, skill e comando](#12-personalizar-criar-agente-skill-e-comando)
13. [Atualizar, restaurar e desinstalar](#13-atualizar-restaurar-e-desinstalar)
14. [Solução de problemas](#14-solução-de-problemas)
15. [Painel local (opencode-panel)](#15-painel-local-opencode-panel)
16. [Postura crítica (discordar com evidências)](#16-postura-crítica-discordar-com-evidências)

---

## 1. Instalação em 1 minuto

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/alexlambertini/opencode-config/main/install.ps1 | iex
```
Instala o Node.js (via winget, se faltar), o opencode (via npm), a configuração e o painel, e cria na **área de trabalho** os atalhos **opencode** (terminal) e **opencode-panel** (abre o painel no navegador). Backup da config anterior em `.config\opencode.bak-*`.
> Observação: o script do Windows ainda não foi testado em uma máquina Windows. Se algo falhar, abra uma Issue com a mensagem de erro.

### Linux e macOS
Requisitos: `bash`, `curl` e `tar`.

```bash
curl -fsSL https://raw.githubusercontent.com/alexlambertini/opencode-config/main/install.sh | bash
```

O instalador:
1. instala o opencode (instalador oficial), se ainda não existir;
2. instala o painel local (precisa de Node ≥ 18) e o comando `opencode-panel`;
3. **faz backup** da sua config atual em `~/.config/opencode.bak-AAAAMMDD-HHMMSS`;
4. copia os arquivos deste pacote para `~/.config/opencode/` (não apaga nada seu);
5. lista os agentes carregados para você conferir.

Opções:

| Opção | Efeito |
|---|---|
| `--no-opencode` | só instala a configuração (opencode já instalado) |
| `--yes` / `-y` | não pergunta nada |
| `--dry-run` | mostra o que faria, sem alterar nada |
| `--ref <branch/tag>` | instala de outra versão do repositório |

Exemplo com opções: `curl -fsSL .../install.sh | bash -s -- --yes --no-opencode`

Prefere ver o script antes? `git clone https://github.com/alexlambertini/opencode-config && cd opencode-config && ./install.sh`

## 2. Primeiro uso, passo a passo

```bash
cd meu-projeto        # entre na pasta do projeto
opencode              # abre o opencode (agente padrão: build)
```

1. Digite `/mem-init`: o opencode lê README, manifestos e estrutura e cria o **`memory.md`** com os comandos reais do projeto.
2. Peça o que quiser. Sempre que você disser *"sempre…"*, *"nunca…"* ou corrigir o agente, ele grava a regra no `memory.md` e avisa: `Gravei em memory.md: …`.
3. Na próxima sessão ele já lembra: o `memory.md` entra automaticamente no contexto.

Atalhos: `Tab` alterna entre agentes primários (`build` ↔ `plan`); `/models` troca o modelo; `/compact` resume a conversa.

## 3. O que vem no pacote

```
config/
├── opencode.json          # modelo padrão, agentes, permissões, comandos, MCP
├── AGENTS.md              # instruções globais (idioma, regras, economia de tokens)
├── cli.json               # aparência do terminal
├── prompts/               # prompts dos agentes build / plan / reviewer
├── postura-critica.md     # regras para discordar com evidências (editável)
├── agents/memory.md       # subagente que mantém o memory.md
├── agents/critico.md      # subagente revisor cético, com pesquisa
├── skills/
│   ├── memory-md/         # como gravar/consolidar regras
│   └── economia-tokens/   # boas práticas para gastar menos
├── command/               # /mem  /mem-init  /mem-limpar
└── memory-template/       # modelo da pasta .opencode/memory/ (avançado)
panel/                     # painel web local (Node, sem dependências)
```

## 4. Memória do projeto (`memory.md`)

Fica na **raiz de cada projeto** e é carregado em toda sessão (via `instructions` no `opencode.json`). Cada linha é uma regra **obrigatória**.

```markdown
# Memory do projeto
> Regras obrigatorias. Atualizado: 2026-12-06
## Regras
- Usar pnpm, nunca npm (lockfile e pnpm).
- Respostas da API sempre em snake_case.
## Comandos (build / teste / rodar)
- Testes: `pnpm test`   · Rodar: `pnpm dev` (porta 3000)
## Preferencias do usuario
- Commits em portugues, no imperativo.
## Armadilhas conhecidas
- O seed apaga o banco local.
```

**Quando o agente grava sozinho:** ordem permanente (“sempre/nunca/a partir de agora”), correção sua, abordagem rejeitada, padrão definido (stack, comando, porta, caminho).
**O que ele nunca grava:** senhas/tokens, estado temporário, detalhes de uma tarefa só, o que já está no código ou no git.
**Limite:** ~150 linhas. Passou disso? `/mem-limpar`.

> Dica: versione o `memory.md` no git do projeto para o time inteiro compartilhar as regras. Se não quiser, adicione ao `.gitignore`.

**Memória avançada (opcional):** `.opencode/memory/` com `conventions.md` (carregado sempre), `architecture.md`, `known-issues.md`, `decisions/` (ADRs) e `tasks/` (tarefas longas), lidos só quando necessário. Modelo em `config/memory-template/`. O agente cria essa estrutura com `/memoria`.

## 5. Agentes

| Agente | Tipo | Para quê | Limites |
|---|---|---|---|
| `build` | primário (padrão) | implementa: lê, edita, cria arquivos, roda testes | pede confirmação em `ssh`, `scp`, `sudo`, `git push`, instalar pacotes; nega `rm -rf` |
| `plan` | primário | investiga e propõe plano; **não altera nada** | só comandos de leitura |
| `reviewer` | subagente | revisão independente da mudança | sem edição e sem Bash |
| `explore` | nativo | busca rápida no código | somente leitura |
| `orquestrador` | primário | divide tarefas grandes e **delega** a subagentes; confere os resultados | não edita nem usa Bash; só chama os subagentes da lista |
| `executor` | subagente | implementa UMA subtarefa (edita e roda testes); usado pelo orquestrador | permissões globais |
| `memory` | subagente | mantém o `memory.md` barato e rápido | sem Bash |
| `critico` | subagente | revisor cético: discorda com evidências, pesquisa, compara alternativas | sem edição e sem Bash |

Chamar um subagente: `@reviewer revise a mudança` ou `@memory consolide o memory.md`.

## 6. Comandos

| Comando | Agente | O que faz |
|---|---|---|
| `/mem <regra>` | build | grava a regra no `memory.md` (sem duplicar) |
| `/mem-init` | build | cria/completa o `memory.md` a partir do projeto real |
| `/mem-limpar` | memory | consolida: remove duplicadas e obsoletas |
| `/feature <demanda>` | plan | planeja e **para** pedindo autorização |
| `/implement` | build | executa o plano aprovado |
| `/review` | reviewer | revisa a mudança contra as regras do projeto |
| `/memoria` | build | cria a estrutura avançada `.opencode/memory/` |

## 7. Skills

Skills são instruções carregadas **só quando necessárias** (poupa tokens).

- **`memory-md`**: quando e como gravar regras, formato, consolidação.
- **`economia-tokens`**: leitura seletiva, buscas filtradas, edições mínimas, respostas curtas.

## 8. Fluxo de trabalho recomendado

```
/feature <o que quero>   →  plan investiga e propõe (nada é alterado)
        ↓ você diz "autorizo"
/implement               →  build executa só o que o plano lista
        ↓
/review                  →  reviewer confere cada regra do projeto
```

Para mudanças pequenas, vá direto no `build`.

## 9. Trocar de modelo e adicionar provedores

- Padrão: `opencode/big-pickle` (gratuito). Ver todos: `opencode models`.
- Trocar na sessão: `/models`. Trocar para sempre: edite `model` em `~/.config/opencode/opencode.json`.
- Logar em um provedor (Anthropic, OpenAI…): `opencode auth login`.
- Servidor próprio (Ollama, vLLM, LM Studio): adicione ao `opencode.json` — **nunca coloque a chave no arquivo**, use variável de ambiente:

```jsonc
"providers": {
  "meu-servidor": {
    "package": "aisdk:@ai-sdk/openai-compatible",
    "name": "Meu servidor",
    "settings": { "baseURL": "http://localhost:11434/v1" },
    "models": { "meu-modelo": { "name": "Meu modelo",
      "limit": { "context": 32768, "output": 4096 },
      "capabilities": { "tools": true } } }
  }
}
```

Depois confira com `opencode models`.

## 10. Permissões e segurança

As restrições dos agentes são **permissões reais** do opencode, não só pedidos no prompt.
- Sempre pedem confirmação: `ssh`, `scp`, `sudo`, `git push`, `pip/npm/apt install`.
- Sempre negado: `rm -rf *`.
- `plan`, `reviewer` e `explore` não editam arquivos.
- Arquivos `.env` pedem confirmação para leitura.
- Segredos: nunca no `opencode.json`/`memory.md`. O `.gitignore` deste repo bloqueia `auth.json`, `.env` e backups.

Ajuste em `permission` no `opencode.json` (`"allow"`, `"ask"` ou `"deny"`).

## 11. Economia de tokens

Já vem ativado (`AGENTS.md` + skill `economia-tokens`):
- `grep`/`glob` antes de `read`; leitura só do trecho necessário;
- saídas de comando filtradas (`head`, `tail`, `grep`);
- chamadas independentes em paralelo; `edit` mínimo em vez de reescrever arquivo;
- só roda o teste afetado; respostas curtas;
- compactação automática (`compaction.auto`);
- `memory.md` evita você repetir as mesmas instruções toda sessão.

Dicas suas: uma tarefa por sessão, `/compact` quando passar de ~60% do contexto, e use `plan` antes de mudanças grandes.

## 12. Personalizar: criar agente, skill e comando

Todos são arquivos Markdown em `~/.config/opencode/` (ou `.opencode/` dentro de um projeto, só para ele).

**Comando** (`command/deploy.md` → `/deploy`):
```markdown
---
description: Faz deploy de staging
agent: build
---
Rode os testes e depois `./deploy.sh staging`. Mostre só as últimas 20 linhas. Argumentos: $ARGUMENTS
```

**Agente** (`agents/docs.md` → `@docs`):
```markdown
---
description: Escreve documentação
mode: subagent
temperature: 0.2
permission:
  bash: deny
---
Você escreve documentação clara em português do Brasil. Só edite arquivos .md.
```

**Skill** (`skills/minha-skill/SKILL.md`):
```markdown
---
name: minha-skill
description: Quando usar esta skill (o agente decide por esta frase)
---
Instruções passo a passo…
```

## 13. Atualizar, restaurar e desinstalar

- **Atualizar:** rode o `install.sh` de novo (faz novo backup antes).
- **Voltar ao que tinha antes:** `./uninstall.sh` restaura o backup mais recente.
- Suas personalizações ficam no backup `~/.config/opencode.bak-*`.

## 14. Solução de problemas

| Sintoma | O que fazer |
|---|---|
| `opencode: comando não encontrado` | abra um novo terminal ou rode `source ~/.bashrc` |
| agente/comando não aparece | `opencode debug agents` e `opencode debug config` mostram o que foi carregado |
| `memory.md` não é lido | precisa estar na **raiz** do projeto, onde você abriu o `opencode` |
| modelo não responde | `opencode models` e `opencode auth login` |
| contexto enchendo | `/compact` ou nova sessão; veja a seção 11 |
| quero começar do zero | `./uninstall.sh` |

## 15. Painel local (opencode-panel)

Interface web para configurar tudo sem editar arquivo. Roda **só no seu computador** (`localhost`).

```bash
cd meu-projeto
opencode-panel            # abre em http://localhost:4000
# opções: --port 4001  --project /caminho/do/projeto  --config ~/.config/opencode
```

Requer Node ≥ 18. Atalhos: no Windows, o instalador cria o atalho **opencode-panel** na área de trabalho; use `opencode-panel --open` para abrir o navegador sozinho. Se o comando não for encontrado, adicione `~/.local/bin` ao PATH ou rode `node ~/.config/opencode/panel/server.js`.

| Aba | O que faz |
|---|---|
| **Modelos** | Escolha o serviço (OpenRouter, OpenAI, Groq, DeepSeek, Together, Mistral, Ollama, LM Studio ou outro), cole a **API key**, clique em *Buscar modelos*, marque os que quer e salve. Define o modelo padrão e liga **Pensa** por modelo. |
| **Agentes · Skills · Comandos** | Edita os arquivos e **cria novos** só preenchendo nome, “para que serve” e instruções. |
| **Cofre (notas)** | Estilo Obsidian: `memory.md`, `.opencode/memory/` e `notes/` com `[[links]]`, backlinks, busca e grafo. |
| **Orquestradores** | Explica o que são, quando usar, e cria novos escolhendo quais subagentes ele pode chamar. |
| **MCP** | Liga/desliga servidores, adiciona remotos (URL) ou locais (comando) e remove. Vem com **Context7** (ligado) e **Cloudflare Code Mode** (desligado, precisa de login). |
| **Dependências** | Mostra o que falta (Node, npm, Git, opencode) e instala o opencode (e o Git no Windows) com um clique. O Node precisa ser instalado antes, pois o painel roda nele. |
| **Postura crítica** | Liga/desliga e edita as regras de discordar com evidências (seção 16). |

**Sobre a API key:** fica em `~/.config/opencode/keys/<serviço>.key` (permissão 600) e o `opencode.json` só guarda a referência `{file:./keys/...}`. Nunca vai para o git (o `.gitignore` bloqueia `keys/`).

**Sobre “Pensa”:** marca que o modelo devolve raciocínio (campo `reasoningField`), para o opencode reconhecê-lo. O **nível de esforço** você troca dentro do opencode com `/thinking`. “Mostrar pensamento” só decide se o raciocínio aparece no terminal. A coluna é sugerida pelo nome do modelo (ex.: `r1`, `o3`, `reasoner`); ajuste se souber.

Segurança do painel: só aceita `localhost`, exige um token por sessão e faz backup em `.panel-backups/` antes de qualquer alteração. Depois de mudar modelos, reinicie o opencode (ou use `opencode reload`).

### Cofre de notas (a memória do projeto)
O **Cofre** é um bloco de notas em Markdown (estilo Obsidian) do projeto escolhido no topo da aba. Ele é também a **memória do agente**: ver e editar num só lugar o que o agente lembra, e escrever notas suas ligadas entre si.

| Arquivo/pasta | Quem lê | Para quê |
|---|---|---|
| `memory.md` (raiz do projeto) | o agente, **sempre**, no início da sessão | regras obrigatórias; o agente grava aqui quando você diz “sempre/nunca…” |
| `.opencode/memory/conventions.md` | o agente, sempre | convenções do projeto |
| `.opencode/memory/` (`architecture.md`, `known-issues.md`, `decisions/`, `tasks/`) | o agente, **só quando a tarefa pede** | memória avançada |
| `notes/` | **você** (o agente só lê se você pedir: “leia notes/x.md”) | notas livres criadas no painel |

Como usar: (1) a **pasta raiz** do topo é listada automaticamente — o painel mostra as subpastas que parecem projetos (têm git, package.json, docker-compose, `memory.md`…; 🧠 = já tem `memory.md`) e você clica no que quer abrir; para outra raiz, digite o caminho e clique em *Listar* (“mostrar todas as pastas” inclui as sem sinais de projeto). A raiz e o projeto escolhidos ficam lembrados (`--root` ou `PANEL_ROOT` definem a raiz inicial); (2) clique numa nota, edite e *Salvar*; (3) `[[nome-da-nota]]` liga notas, e a nota ligada mostra **Referenciada por** (backlinks); (4) a busca procura em todas as notas (Enter); (5) o **grafo** mostra cada nota como um ponto e cada link como uma linha (vermelho tracejado = a nota ainda não existe; clique num ponto para abrir). Dica: mantenha o `memory.md` com ~150 linhas e leve detalhes para notas. Com o painel em Docker, só a pasta montada em `/projects` aparece.

Cada aba do painel traz uma caixa **ℹ️** no topo explicando o que é, para que serve e como usar (dá para recolher; o painel lembra sua escolha).

### Orquestradores
Um **orquestrador** coordena em vez de executar: divide a tarefa, delega a subagentes (cada um com papel e permissões próprios), confere os retornos e entrega um resumo. Use em tarefas **grandes e com partes independentes**; em tarefas pequenas use o `build` (orquestrar gasta mais tokens, pois cada subagente tem seu próprio contexto).
Uso: `Tab` troca para o agente `orquestrador` → descreva o objetivo. Ele chama `explore` (mapear), `critico` (avaliar o plano), `executor` (implementar) e `reviewer` (revisar).
Criar um novo: aba **Orquestradores** do painel (nome, “para que serve”, subagentes permitidos, instruções) ou um arquivo `agents/nome.md` com `mode: primary` e `permission.task` listando os subagentes permitidos (`"*": deny` bloqueia o resto).

### Login de MCP pelo painel (ex.: Cloudflare)
Na aba **MCP**, o botão **Login** gera o link de autorização. Passos: (1) abra o link e autorize; (2) o navegador mostra uma página de erro em `127.0.0.1:PORTA/callback?...` — é normal, pois o retorno vai para o computador onde o opencode roda; (3) copie o endereço completo dessa página e cole no painel; (4) **Concluir login**. Se o painel estiver aberto no mesmo computador do opencode, o retorno é automático. Com o painel em Docker, é preciso o **auxiliar** no host (`docker/opencode-panel-helper.service`), que roda `opencode mcp auth` e conversa com o painel por arquivos em `<config>/.panel-ipc/`.

### Painel em Docker (rede Tailscale)
Em `docker/` há um `docker-compose.yml` pronto. Copie `docker/` para uma pasta do servidor, coloque `panel/` e `config/postura-critica.md` em `src/` (veja o `Dockerfile`), copie `.env.example` para `.env` e preencha `TAILSCALE_IP`, `PANEL_PASSWORD` (`openssl rand -base64 18`), `PANEL_ALLOWED_HOSTS` e `OPENCODE_CONFIG_DIR`; depois `docker compose up -d --build`. A porta é publicada **somente no IP do Tailscale**, com senha (HTTP Basic) e rootfs somente leitura. Variáveis do painel: `PANEL_BIND`, `PANEL_ALLOWED_HOSTS`, `PANEL_PASSWORD`, `PANEL_DOCKER=1`. Em container a aba Dependências não instala nada (instale no host).

### MCP e economia de tokens (Code Mode)
Cada ferramenta de um servidor MCP entra no contexto em **toda mensagem**. O **Code Mode** da Cloudflare expõe só `search()` e `execute()`: o modelo escreve código para chamar a API e lê só o resultado, e a API inteira cabe em cerca de 1.000 tokens ([blog da Cloudflare](https://blog.cloudflare.com/code-mode-mcp/)).
O pacote já traz o servidor `cloudflare` (`https://mcp.cloudflare.com/mcp`) **desligado**, porque exige login na sua conta Cloudflare. Para usar: ligue na aba MCP e rode `opencode mcp auth cloudflare` (se o login não abrir sozinho). Mantenha ligados só os MCPs que usa.

## 16. Postura crítica (discordar com evidências)

O arquivo `postura-critica.md` é carregado em toda sessão e instrui o agente a:
- **discordar** quando a ideia ou o plano for ruim, antes de executar;
- exigir **evidência** (código, saída de comando, documentação oficial com URL e versão) e marcar **Suposição** quando não tiver;
- **pesquisar** em fonte oficial quando não tiver certeza;
- seguir o formato *Problema → Evidência → Impacto → Alternativa* e comparar opções com trade-offs;
- **não ceder a pressão** sem argumento novo, e **não discordar por esporte**.

Para uma revisão profunda antes de uma decisão importante: `@critico revise este plano: ...` (veredito APROVAR / COM RESSALVAS / REPROVAR).

Mudar: pela aba **Postura crítica** do painel (liga/desliga, edita, restaura o padrão) ou editando `~/.config/opencode/postura-critica.md`. Para desligar sem o painel, remova a linha dele de `instructions` no `opencode.json`.
