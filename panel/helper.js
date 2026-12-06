#!/usr/bin/env node
// Auxiliar para rodar NO SERVIDOR (host) quando o painel esta em Docker: atende pedidos de login MCP por arquivos em <config>/.panel-ipc/
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'); const L = require('./login');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const CFG = path.resolve(arg('config', path.join(os.homedir(), '.config', 'opencode'))); const DIR = path.join(CFG, '.panel-ipc'); fs.mkdirSync(DIR, { recursive: true });
const put = (n, o) => fs.writeFileSync(path.join(DIR, `login-${n}.state.json`), JSON.stringify({ ...o, ts: Date.now() }));
const mcpNames = () => { try { return Object.keys(JSON.parse(fs.readFileSync(path.join(CFG, 'opencode.json'), 'utf8')).mcp || {}); } catch { return []; } };
const busy = new Set();
async function handle(f) {
  const n = f.replace(/^login-|\.req\.json$/g, ''); const p = path.join(DIR, f); let req; try { req = JSON.parse(fs.readFileSync(p, 'utf8')); fs.unlinkSync(p); } catch { return; }
  if (!L.valid(n) || !mcpNames().includes(n)) return put(n, { status: 'error', message: 'servidor MCP desconhecido' });
  try { put(n, req.action === 'start' ? await L.startAndWait(n) : req.action === 'finish' ? await L.finish(n, req.url) : L.status(n)); } catch (e) { put(n, { ...L.status(n), status: 'error', message: e.message }); }
}
setInterval(() => { let fs2 = []; try { fs2 = fs.readdirSync(DIR).filter(f => /^login-.*\.req\.json$/.test(f)); } catch { } for (const f of fs2) { if (busy.has(f)) continue; busy.add(f); handle(f).finally(() => busy.delete(f)); }
  for (const n of mcpNames()) { const s = L.status(n); if (s.status !== 'none') try { put(n, s); } catch { } } }, 700);
console.log('opencode-panel helper ativo. Config:', CFG);
