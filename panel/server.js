#!/usr/bin/env node
// opencode-panel: painel local para configurar o opencode. Sem dependencias (Node >= 18).
// Uso: node panel/server.js [--port 4000] [--config ~/.config/opencode] [--project .]
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = +arg('port', process.env.PANEL_PORT || 4000);
const CFG = path.resolve((arg('config', process.env.OPENCODE_CONFIG_DIR || path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'opencode'))).replace(/^~/, os.homedir()));
const SETTINGS_FILE = path.join(CFG, 'panel-settings.json'); // pasta raiz e projeto escolhidos (lembrados entre sessoes)
const loadSettings = () => { try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); } catch { return {}; } };
const saveSettings = o => { fs.mkdirSync(CFG, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ ...loadSettings(), ...o }, null, 2)); };
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const pick = (...c) => c.find(x => x && isDir(path.resolve(String(x).replace(/^~/, os.homedir()))));
let ROOT = path.resolve(String(pick(arg('root', null), process.env.PANEL_ROOT, loadSettings().root, process.env.PANEL_DOCKER === '1' ? '/projects' : os.homedir())).replace(/^~/, os.homedir()));
let PROJECT = path.resolve(String(pick(arg('project', null), loadSettings().project, ROOT, process.cwd())).replace(/^~/, os.homedir()));
const TOKEN = crypto.randomBytes(16).toString('hex'); // protege contra paginas de terceiros chamando a API local
const PUB = path.join(__dirname, 'public');
const { spawn, spawnSync } = require('child_process');
const IS_WIN = process.platform === 'win32';
// Modo rede (Docker/Tailscale): PANEL_BIND, PANEL_ALLOWED_HOSTS (lista separada por virgula), PANEL_PASSWORD, PANEL_DOCKER=1
const BIND = process.env.PANEL_BIND || '127.0.0.1';
const ALLOWED = ['localhost', '127.0.0.1', '[::1]', ...String(process.env.PANEL_ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean)];
const PASSWORD = process.env.PANEL_PASSWORD || '';
const IN_DOCKER = process.env.PANEL_DOCKER === '1';
const hostOnly = h => { h = String(h || '').toLowerCase(); return h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0]; };
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const CFG_FILE = path.join(CFG, 'opencode.json');
const KEYS = path.join(CFG, 'keys');
const CLI_FILE = path.join(CFG, 'cli.json');
const AUTH_FILE = path.join(CFG, 'panel-auth.json'); // senha trocada pelo painel (hash scrypt); tem prioridade sobre PANEL_PASSWORD
const loadAuth = () => { try { return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8')); } catch { return null; } };
const authRequired = () => !!(loadAuth() || PASSWORD);
const checkPw = given => { const a = loadAuth(); if (a) { const h = crypto.scryptSync(String(given), Buffer.from(a.salt, 'hex'), 32).toString('hex'); return safeEq(h, a.hash); } if (PASSWORD) return safeEq(String(given), PASSWORD); return true; };

const PRESETS = {
  openrouter: { name: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1' },
  openai: { name: 'OpenAI', baseURL: 'https://api.openai.com/v1' },
  groq: { name: 'Groq', baseURL: 'https://api.groq.com/openai/v1' },
  deepseek: { name: 'DeepSeek', baseURL: 'https://api.deepseek.com/v1' },
  together: { name: 'Together AI', baseURL: 'https://api.together.xyz/v1' },
  mistral: { name: 'Mistral', baseURL: 'https://api.mistral.ai/v1' },
  ollama: { name: 'Ollama (local)', baseURL: 'http://localhost:11434/v1', noKey: true },
  lmstudio: { name: 'LM Studio (local)', baseURL: 'http://localhost:1234/v1', noKey: true },
  custom: { name: 'Outro (compativel com OpenAI)', baseURL: '' },
};

const IPC_DIR = path.join(CFG, '.panel-ipc');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function loginCall(action, id, extra) { // local: chama direto; em Docker: pede ao auxiliar (helper.js) que roda no servidor, por arquivos
  if (!IN_DOCKER) { const L = require('./login'); return action === 'start' ? L.startAndWait(id) : action === 'finish' ? L.finish(id, extra.url).catch(e => ({ ...L.status(id), status: 'error', message: e.message })) : L.status(id); }
  fs.mkdirSync(IPC_DIR, { recursive: true }); const st = path.join(IPC_DIR, `login-${id}.state.json`), rq = path.join(IPC_DIR, `login-${id}.req.json`);
  if (action === 'status') return readJSON(st, { status: 'none' });
  const t0 = Date.now(); try { fs.unlinkSync(st); } catch { } fs.writeFileSync(rq, JSON.stringify({ action, ...extra }));
  for (let i = 0; i < 120; i++) { await sleep(300); const s = readJSON(st, null); if (s && s.ts >= t0 && !fs.existsSync(rq) && (action === 'start' ? (s.url || s.status === 'error') : s.status !== 'waiting')) return s; }
  try { fs.unlinkSync(rq); } catch { } return { status: 'error', message: 'O auxiliar do servidor nao respondeu. Ele precisa estar rodando no host (servico opencode-panel-helper).' };
}
const ok = (res, data, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
const fail = (res, code, msg) => ok(res, { error: msg }, code);
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const body = req => new Promise((r, j) => { let b = ''; req.on('data', c => { b += c; if (b.length > 5e6) req.destroy(); }); req.on('end', () => { try { r(b ? JSON.parse(b) : {}); } catch (e) { j(e); } }); });
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');

function backup(f) { if (fs.existsSync(f)) { const d = path.join(CFG, '.panel-backups'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(f, path.join(d, path.basename(f) + '.' + new Date().toISOString().replace(/[:.]/g, '-'))); } }
function writeSafe(f, data, mode) { fs.mkdirSync(path.dirname(f), { recursive: true }); backup(f); fs.writeFileSync(f, data, mode ? { mode } : undefined); }
const saveCfg = c => writeSafe(CFG_FILE, JSON.stringify(c, null, 2) + '\n', 0o600);
const loadCfg = () => readJSON(CFG_FILE, { $schema: 'https://opencode.ai/config.json' });

// ---- arquivos editaveis (restritos a pastas conhecidas) ----
const KINDS = { agents: 'agents', skills: 'skills', command: 'command', prompts: 'prompts' };
function within(base, p) { const r = path.resolve(base, p); if (r !== base && !r.startsWith(base + path.sep)) throw new Error('caminho fora da pasta permitida'); return r; }
function listFiles(dir, ext = ['.md']) { const out = []; (function w(d) { let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; const p = path.join(d, e.name); e.isDirectory() ? w(p) : ext.includes(path.extname(e.name)) && out.push(path.relative(dir, p)); } })(dir); return out.sort(); }
function resolveFile(scope, rel) {
  const base = scope === 'project' ? PROJECT : scope === 'global' ? CFG : null; if (!base) throw new Error('escopo invalido');
  const p = within(base, rel); if (path.extname(p) !== '.md' && path.basename(p) !== 'opencode.json') throw new Error('so .md'); return p;
}

// ---- cofre (vault) ----
function vaultFiles() {
  const files = [];
  if (fs.existsSync(path.join(PROJECT, 'memory.md'))) files.push('memory.md');
  for (const f of listFiles(path.join(PROJECT, '.opencode', 'memory'))) files.push('.opencode/memory/' + f);
  for (const f of listFiles(path.join(PROJECT, 'notes'))) files.push('notes/' + f);
  return files;
}
function vaultGraph() {
  const files = vaultFiles(), names = new Map(files.map(f => [path.basename(f, '.md').toLowerCase(), f]));
  const nodes = files.map(f => ({ id: f, label: path.basename(f, '.md') })), edges = [];
  for (const f of files) {
    const t = fs.readFileSync(path.join(PROJECT, f), 'utf8');
    for (const m of t.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) { const to = names.get(m[1].trim().toLowerCase()); edges.push({ from: f, to: to || null, missing: to ? undefined : m[1].trim() }); }
  }
  return { nodes, edges };
}

// ---- providers ----
function providerView(cfg) {
  const out = [], P = { ...(cfg.provider || {}), ...(cfg.providers || {}) };
  for (const [id, p] of Object.entries(P)) {
    const o = p.settings || p.options || {}, key = o.apiKey || '';
    out.push({ id, name: p.name || id, baseURL: o.baseURL, hasKey: !!key && (key.startsWith('{') ? fs.existsSync(path.join(KEYS, id + '.key')) : true),
      models: Object.entries(p.models || {}).map(([mid, m]) => ({ id: mid, name: m.name || mid, reasoning: !!(m.compatibility && m.compatibility.reasoningField), context: m.limit && m.limit.context, output: m.limit && m.limit.output })) });
  }
  return out;
}
const getProv = (cfg, id) => (cfg.providers && cfg.providers[id]) || null;
function setReasoning(m, v, baseURL) { m.compatibility = m.compatibility || {}; if (v) m.compatibility.reasoningField = /openrouter/i.test(baseURL || '') ? 'reasoning' : 'reasoning_content'; else delete m.compatibility.reasoningField; if (!Object.keys(m.compatibility).length) delete m.compatibility; }
async function fetchModels(baseURL, key) {
  const r = await fetch(baseURL.replace(/\/+$/, '') + '/models', { headers: key ? { authorization: 'Bearer ' + key } : {}, signal: AbortSignal.timeout(15000) });
  if (r.status === 401 || r.status === 403) throw new Error('Chave recusada (HTTP ' + r.status + ')');
  if (!r.ok) throw new Error('Servidor respondeu HTTP ' + r.status);
  const j = await r.json(); const list = Array.isArray(j) ? j : j.data || j.models || [];
  return list.map(m => ({ id: m.id || m.name, name: m.name || m.id, context: m.context_length || m.context_window })).filter(m => m.id).slice(0, 500);
}
const guessReasoning = id => /(^|[\/\-_:])(o1|o3|o4|r1|reason|thinking|qwq|gpt-5|deepseek-reasoner|magistral)/i.test(id);

async function api(req, res, url) {
  const m = req.method, p = url.pathname, q = url.searchParams;
  if (p === '/api/state') return ok(res, { config: CFG, project: PROJECT, root: ROOT, configFile: CFG_FILE, exists: fs.existsSync(CFG_FILE), presets: PRESETS,
    model: loadCfg().model || null, providers: providerView(loadCfg()), thinkingDisplay: (readJSON(CLI_FILE, {}).session || {}).thinking || 'hide', permission: loadCfg().permission || {} });
  if (p === '/api/project' && m === 'POST') { const b = await body(req); const d = path.resolve(String(b.path || '').replace(/^~/, os.homedir())); if (!isDir(d)) return fail(res, 400, 'pasta nao existe'); PROJECT = d; saveSettings({ project: d }); return ok(res, { project: PROJECT }); }
  if (p === '/api/root' && m === 'POST') { const b = await body(req); const d = path.resolve(String(b.path || '').replace(/^~/, os.homedir())); if (!isDir(d)) return fail(res, 400, 'pasta nao existe'); ROOT = d; saveSettings({ root: d }); return ok(res, { root: ROOT }); }
  if (p === '/api/projects' && m === 'GET') { // lista as subpastas da raiz; por padrao so as que parecem projetos
    const all = q.get('all') === '1'; const MK = [['.git', 'git'], ['package.json', 'node'], ['pyproject.toml', 'python'], ['requirements.txt', 'python'], ['go.mod', 'go'], ['Cargo.toml', 'rust'], ['composer.json', 'php'], ['docker-compose.yml', 'docker'], ['docker-compose.yaml', 'docker'], ['compose.yml', 'docker'], ['Makefile', 'make'], ['.opencode', 'opencode']];
    let es = []; try { es = fs.readdirSync(ROOT, { withFileTypes: true }); } catch (e) { return fail(res, 400, 'nao consegui ler ' + ROOT + ': ' + e.message); }
    const list = []; for (const e of es) { if (!e.isDirectory() && !(e.isSymbolicLink() && isDir(path.join(ROOT, e.name)))) continue; if (e.name.startsWith('.') || e.name === 'node_modules') continue; const dir = path.join(ROOT, e.name); const tags = [...new Set(MK.filter(([f]) => fs.existsSync(path.join(dir, f))).map(([, t]) => t))]; const hasMemory = fs.existsSync(path.join(dir, 'memory.md')); if (!all && !tags.length && !hasMemory) continue; list.push({ name: e.name, path: dir, tags, hasMemory }); if (list.length >= 400) break; }
    list.sort((a, b) => (b.hasMemory - a.hasMemory) || a.name.localeCompare(b.name)); return ok(res, { root: ROOT, current: PROJECT, projects: list, hidden: all ? 0 : es.filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules').length - list.length });
  }

  // modelos / provedores
  if (p === '/api/provider/discover' && m === 'POST') {
    const b = await body(req); const preset = PRESETS[b.preset] || {}; const baseURL = b.baseURL || preset.baseURL; if (!baseURL) return fail(res, 400, 'informe a URL base');
    try { const models = (await fetchModels(baseURL, b.apiKey)).map(x => ({ ...x, reasoning: guessReasoning(x.id) })); return ok(res, { baseURL, models }); } catch (e) { return fail(res, 502, 'Nao consegui conectar: ' + e.message); }
  }
  if (p === '/api/provider/save' && m === 'POST') {
    const b = await body(req); const id = slug(b.id || b.preset || b.name); if (!id) return fail(res, 400, 'id invalido');
    const baseURL = b.baseURL || (PRESETS[b.preset] || {}).baseURL; if (!baseURL) return fail(res, 400, 'URL base obrigatoria');
    const cfg = loadCfg(); cfg.providers = cfg.providers || {}; const old = cfg.providers[id] || (cfg.provider && cfg.provider[id] && {}) || {};
    const prov = { package: 'aisdk:@ai-sdk/openai-compatible', name: b.name || (PRESETS[b.preset] || {}).name || id, settings: { baseURL }, models: old.models || {} };
    if (b.apiKey) { fs.mkdirSync(KEYS, { recursive: true, mode: 0o700 }); backup(path.join(KEYS, id + '.key')); fs.writeFileSync(path.join(KEYS, id + '.key'), b.apiKey.trim(), { mode: 0o600 }); prov.settings.apiKey = '{file:./keys/' + id + '.key}'; }
    else if (old.settings && old.settings.apiKey) prov.settings.apiKey = old.settings.apiKey;
    for (const mo of b.models || []) { const cur = prov.models[mo.id] || {}; const nm = { ...cur, name: mo.name || mo.id, capabilities: cur.capabilities || { tools: true, input: ['text'], output: ['text'] }, limit: cur.limit || { context: +mo.context || 128000, output: +mo.output || 8192 } }; setReasoning(nm, !!mo.reasoning, baseURL); prov.models[mo.id] = nm; }
    cfg.providers[id] = prov; if (cfg.provider) delete cfg.provider[id]; saveCfg(cfg); return ok(res, { ok: true, id });
  }
  if (p === '/api/provider/delete' && m === 'POST') { const b = await body(req); const cfg = loadCfg(); if (cfg.provider) delete cfg.provider[b.id]; if (cfg.providers) delete cfg.providers[b.id]; saveCfg(cfg); try { fs.unlinkSync(path.join(KEYS, slug(b.id) + '.key')); } catch { } return ok(res, { ok: true }); }
  if (p === '/api/model/reasoning' && m === 'POST') { const b = await body(req); const cfg = loadCfg(); const pv = getProv(cfg, b.provider), mo = pv && pv.models && pv.models[b.model]; if (!mo) return fail(res, 404, 'modelo nao encontrado (conexoes antigas: salve de novo pelo painel)'); setReasoning(mo, !!b.value, (pv.settings || {}).baseURL); saveCfg(cfg); return ok(res, { ok: true }); }
  if (p === '/api/model/default' && m === 'POST') { const b = await body(req); const cfg = loadCfg(); cfg.model = b.value; if (b.small) cfg.small_model = b.value; saveCfg(cfg); return ok(res, { ok: true }); }
  if (p === '/api/thinking-display' && m === 'POST') { const b = await body(req); const c = readJSON(CLI_FILE, { $schema: 'https://opencode.ai/v2/cli.json' }); c.session = { ...(c.session || {}), thinking: b.value === 'show' ? 'show' : 'hide' }; writeSafe(CLI_FILE, JSON.stringify(c, null, 2) + '\n'); return ok(res, { ok: true }); }
  if (p === '/api/permission' && m === 'POST') { const b = await body(req); const cfg = loadCfg(); cfg.permission = b.permission || {}; saveCfg(cfg); return ok(res, { ok: true }); }

  // MCP
  if (p === '/api/mcp' && m === 'GET') { const M = loadCfg().mcp || {}; return ok(res, Object.entries(M).map(([id, v]) => ({ id, type: v.type || (v.command ? 'local' : 'remote'), url: v.url, command: v.command, enabled: v.enabled !== false, oauth: (v.type || (v.command ? 'local' : 'remote')) === 'remote' && v.oauth !== false, codemode: /mcp\.cloudflare\.com/.test(v.url || '') }))); }
  if (p === '/api/mcp/save' && m === 'POST') {
    const b = await body(req); const id = slug(b.id); if (!id) return fail(res, 400, 'nome invalido'); const cfg = loadCfg(); cfg.mcp = cfg.mcp || {}; const cur = cfg.mcp[id] || {};
    if (b.type === 'remote') { if (!/^https?:\/\//.test(b.url || '')) return fail(res, 400, 'URL invalida'); cfg.mcp[id] = { ...cur, type: 'remote', url: b.url, enabled: b.enabled !== false }; }
    else if (b.type === 'local') { const cmd = String(b.command || '').trim().split(/\s+/).filter(Boolean); if (!cmd.length) return fail(res, 400, 'comando vazio'); cfg.mcp[id] = { ...cur, type: 'local', command: cmd, enabled: b.enabled !== false }; }
    else if (typeof b.enabled === 'boolean' && cur.type) cfg.mcp[id] = { ...cur, enabled: b.enabled };
    else return fail(res, 400, 'tipo invalido');
    saveCfg(cfg); return ok(res, { ok: true });
  }
  if (p === '/api/mcp/delete' && m === 'POST') { const b = await body(req); const cfg = loadCfg(); if (cfg.mcp) delete cfg.mcp[b.id]; saveCfg(cfg); return ok(res, { ok: true }); }

  // senha do painel
  if (p === '/api/password' && m === 'GET') return ok(res, { protected: authRequired(), source: loadAuth() ? 'painel' : PASSWORD ? 'variavel de ambiente' : 'nenhuma' });
  if (p === '/api/password' && m === 'POST') {
    const b = await body(req); if (authRequired() && !checkPw(b.current || '')) return fail(res, 403, 'senha atual incorreta');
    const n = String(b.next || ''); if (n.length < 8) return fail(res, 400, 'a nova senha precisa ter ao menos 8 caracteres');
    const salt = crypto.randomBytes(16); writeSafe(AUTH_FILE, JSON.stringify({ salt: salt.toString('hex'), hash: crypto.scryptSync(n, salt, 32).toString('hex') }), 0o600);
    return ok(res, { ok: true });
  }

  // login OAuth de MCP (link + colar endereco de retorno)
  if (p === '/api/mcp/login' && (m === 'GET' || m === 'POST')) {
    const b = m === 'POST' ? await body(req) : { id: q.get('id') }; const id = slug(b.id); const M = loadCfg().mcp || {};
    if (!id || !M[id] || M[id].type === 'local' || M[id].oauth === false) return fail(res, 400, 'este servidor nao usa login OAuth');
    return ok(res, await loginCall(m === 'GET' ? 'status' : b.action === 'finish' ? 'finish' : 'start', id, { url: b.url }));
  }

  // dependencias
  if (p === '/api/deps' && m === 'GET' && IN_DOCKER) { // em container o opencode roda no host: mostra a integracao pela config montada
    const ok1 = fs.existsSync(CFG_FILE); let agents = 0, skills = 0; try { agents = listFiles(path.join(CFG, 'agents')).length; skills = fs.readdirSync(path.join(CFG, 'skills')).length; } catch { }
    return ok(res, { platform: 'docker', note: 'O painel roda em container. O opencode fica instalado no servidor (host); instale ou atualize por la. Aqui voce ve a integracao pela configuracao compartilhada.',
      items: [{ id: 'node', label: 'Node.js (painel, no container)', found: true, version: process.version },
        { id: 'config', label: 'opencode integrado (config do servidor montada)', found: ok1, path: CFG_FILE, version: ok1 ? agents + ' agentes, ' + skills + ' skills' : null }] });
  }
  if (p === '/api/deps' && m === 'GET') {
    const has = c => { const r = spawnSync(IS_WIN ? 'where' : 'which', [c], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : null; };
    const ver = (c, a = ['--version']) => { const r = spawnSync(c, a, { encoding: 'utf8', shell: IS_WIN }); return r.status === 0 ? (r.stdout || '').trim().split('\n')[0] : null; };
    const items = [['node', 'Node.js (executa o painel)'], ['npm', 'npm'], ['git', 'Git'], ['opencode', 'opencode']].map(([id, label]) => { const p0 = has(id); return { id, label, found: !!p0, path: p0, version: p0 ? ver(id) : null }; });
    return ok(res, { platform: process.platform, items });
  }
  if (p === '/api/deps/install' && m === 'POST') { // comandos fixos (nada vindo do navegador e executado)
    if (IN_DOCKER) return fail(res, 400, 'Rodando em container: instale as dependencias no host, nao aqui.'); const b = await body(req); const win = IS_WIN;
    const CMDS = { opencode: win ? ['npm', ['install', '-g', 'opencode-ai']] : ['bash', ['-c', 'curl -fsSL https://opencode.ai/install | bash']],
      git: win ? ['winget', ['install', '--id', 'Git.Git', '-e', '--accept-package-agreements', '--accept-source-agreements']] : null };
    const c = CMDS[b.id]; if (!c) return fail(res, 400, b.id === 'node' ? 'Instale o Node.js manualmente (nodejs.org): o painel precisa dele para rodar.' : 'instalacao automatica indisponivel para ' + b.id + ' neste sistema');
    const r = spawnSync(c[0], c[1], { encoding: 'utf8', shell: win, timeout: 300000 });
    return ok(res, { ok: r.status === 0, output: ((r.stdout || '') + (r.stderr || '')).slice(-3000) });
  }

  if (p === '/api/agents' && m === 'GET') { const out = []; for (const f of listFiles(path.join(CFG, 'agents'))) { const t = fs.readFileSync(path.join(CFG, 'agents', f), 'utf8'); const fm = (/^---\n([\s\S]*?)\n---/.exec(t) || [])[1] || ''; out.push({ id: f.replace(/\.md$/, ''), description: ((/^description:\s*(.*)$/m.exec(fm)) || [])[1] || '', mode: ((/^mode:\s*(\w+)/m.exec(fm)) || [])[1] || 'all', orchestrator: /^\s+task:/m.test(fm), delegates: [...fm.matchAll(/^\s{4}(\w[\w-]*):\s*allow/gm)].map(x => x[1]) }); } for (const k of ['explore', 'general']) if (!out.some(a => a.id === k)) out.push({ id: k, description: '(nativo)', mode: 'subagent', orchestrator: false, delegates: [] }); return ok(res, out); }

  // postura critica
  if (p === '/api/posture' && m === 'GET') { const f = path.join(CFG, 'postura-critica.md'); const ins = loadCfg().instructions || []; return ok(res, { enabled: ins.some(x => /postura-critica\.md$/.test(x)), content: fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '' }); }
  if (p === '/api/posture' && m === 'POST') {
    const b = await body(req); const f = path.join(CFG, 'postura-critica.md');
    if (b.restore) { const d = [path.join(__dirname, 'defaults', 'postura-critica.md'), path.join(__dirname, '..', 'config', 'postura-critica.md')].find(x => fs.existsSync(x)); if (!d) return fail(res, 404, 'padrao nao encontrado (rode o painel a partir do repositorio clonado)'); writeSafe(f, fs.readFileSync(d, 'utf8')); }
    else if (typeof b.content === 'string') writeSafe(f, b.content);
    if (typeof b.enabled === 'boolean') { const cfg = loadCfg(); let ins = (cfg.instructions || []).filter(x => !/postura-critica\.md$/.test(x)); if (b.enabled) ins.push(f); cfg.instructions = ins; saveCfg(cfg); }
    return ok(res, { ok: true });
  }

  // arquivos de config
  if (p === '/api/files' && m === 'GET') { const o = {}; for (const k of Object.keys(KINDS)) o[k] = listFiles(path.join(CFG, KINDS[k])); o.root = ['AGENTS.md', 'postura-critica.md'].filter(f => fs.existsSync(path.join(CFG, f))); return ok(res, o); }
  if (p === '/api/file' && m === 'GET') { try { const f = resolveFile(q.get('scope'), q.get('path')); return ok(res, { content: fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '' }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/file' && m === 'PUT') { try { const b = await body(req); const f = resolveFile(b.scope, b.path); writeSafe(f, String(b.content ?? '')); return ok(res, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/file' && m === 'DELETE') { try { const f = resolveFile(q.get('scope'), q.get('path')); backup(f); fs.unlinkSync(f); return ok(res, { ok: true }); } catch (e) { return fail(res, 400, e.message); } }
  if (p === '/api/new' && m === 'POST') { // cria agente/skill/comando a partir de um modelo
    const b = await body(req); const n = slug(b.name); if (!n) return fail(res, 400, 'nome invalido'); const d = String(b.description || '').replace(/\n/g, ' ');
    let rel, txt;
    if (b.kind === 'agents') { rel = `agents/${n}.md`; txt = `---\ndescription: ${d}\nmode: subagent\ntemperature: ${b.temperature ?? 0.2}\npermission:\n  bash: ${b.bash || 'deny'}\n---\n${b.instructions || 'Responda em portugues do Brasil, de forma direta.'}\n`; }
    else if (b.kind === 'command') { rel = `command/${n}.md`; txt = `---\ndescription: ${d}\nagent: ${b.agent || 'build'}\n---\n${b.instructions || 'Descreva aqui o que o comando faz. Argumentos: $ARGUMENTS'}\n`; }
    else if (b.kind === 'skills') { rel = `skills/${n}/SKILL.md`; txt = `---\nname: ${n}\ndescription: ${d}\n---\n${b.instructions || 'Instrucoes passo a passo.'}\n`; }
    else if (b.kind === 'orchestrator') {
      const known = new Set([...listFiles(path.join(CFG, 'agents')).map(f => f.replace(/\.md$/, '')), 'explore', 'general']);
      const dl = (b.delegates || []).map(slug).filter(x => known.has(x) && x !== n); if (!dl.length) return fail(res, 400, 'escolha ao menos um subagente');
      rel = `agents/${n}.md`; txt = `---\ndescription: ${d}\nmode: primary\ntemperature: 0.1\npermission:\n  edit: deny\n  bash: deny\n  task:\n    "*": deny\n${dl.map(x => `    ${x}: allow`).join('\n')}\n---\n${b.instructions || 'Responda em portugues do Brasil. Voce coordena, nao implementa: divida a tarefa, delegue com instrucoes completas, confira cada retorno com evidencia e entregue um resumo curto.'}\n`;
    }
    else return fail(res, 400, 'tipo invalido');
    const f = within(CFG, rel); if (fs.existsSync(f)) return fail(res, 409, 'ja existe: ' + rel); writeSafe(f, txt); return ok(res, { ok: true, path: rel });
  }

  // cofre
  if (p === '/api/vault' && m === 'GET') return ok(res, { files: vaultFiles(), project: PROJECT });
  if (p === '/api/vault/graph') return ok(res, vaultGraph());
  if (p === '/api/vault/search') { const t = (q.get('q') || '').toLowerCase(); if (!t) return ok(res, []); const hits = []; for (const f of vaultFiles()) { const lines = fs.readFileSync(path.join(PROJECT, f), 'utf8').split('\n'); lines.forEach((l, i) => l.toLowerCase().includes(t) && hits.length < 100 && hits.push({ file: f, line: i + 1, text: l.trim().slice(0, 200) })); } return ok(res, hits); }
  if (p === '/api/vault/backlinks') { const name = path.basename(q.get('path') || '', '.md').toLowerCase(); return ok(res, vaultGraph().edges.filter(e => e.to && path.basename(e.to, '.md').toLowerCase() === name).map(e => e.from)); }
  return fail(res, 404, 'rota desconhecida');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); const host = hostOnly(req.headers.host);
    if (!ALLOWED.includes(host)) return fail(res, 403, 'host invalido'); // anti DNS-rebinding
    if (authRequired()) { // senha (HTTP Basic) obrigatoria quando configurada
      const m = /^Basic (.+)$/.exec(req.headers.authorization || ''); const given = m ? Buffer.from(m[1], 'base64').toString().split(':').slice(1).join(':') : '';
      if (!checkPw(given)) { res.writeHead(401, { 'www-authenticate': 'Basic realm="opencode-panel"' }); return res.end('Senha necessaria'); }
    }
    if (url.pathname.startsWith('/api/')) {
      if (req.headers['x-panel-token'] !== TOKEN) return fail(res, 401, 'token invalido: abra o link impresso no terminal');
      const origin = req.headers.origin; if (origin) { let oh = ''; try { oh = hostOnly(new URL(origin).host); } catch { } if (!ALLOWED.includes(oh)) return fail(res, 403, 'origem invalida'); }
      return await api(req, res, url);
    }
    let f = url.pathname === '/' ? 'index.html' : url.pathname.slice(1); const full = within(PUB, f);
    if (!fs.existsSync(full)) return fail(res, 404, 'nao encontrado');
    let data = fs.readFileSync(full); if (f === 'index.html') data = Buffer.from(data.toString().replace('__TOKEN__', TOKEN));
    res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain', 'cache-control': 'no-store' }); res.end(data);
  } catch (e) { fail(res, 500, e.message); }
});
server.listen(PORT, BIND, () => { console.log(`\nopencode-panel rodando.\n  Config : ${CFG}\n  Raiz   : ${ROOT}\n  Projeto: ${PROJECT}\n  Abra   : http://localhost:${PORT}/\n(Ctrl+C para sair)\n`);
  if (process.argv.includes('--open')) { const u = `http://localhost:${PORT}/`; try { IS_WIN ? spawn('cmd', ['/c', 'start', '', u], { detached: true, stdio: 'ignore' }).unref() : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [u], { detached: true, stdio: 'ignore' }).on('error', () => { }).unref(); } catch { } }
});
