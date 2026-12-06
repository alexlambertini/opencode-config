'use strict';
// Login OAuth de servidores MCP via `opencode mcp auth <nome>` (precisa rodar na maquina onde o opencode esta instalado).
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const IS_WIN = process.platform === 'win32', IS_MAC = process.platform === 'darwin';
const sessions = new Map(); // nome -> { proc, url, port, status, out }
const strip = s => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\r/g, '');
const valid = n => /^[a-z0-9._-]{1,64}$/.test(n);

function shimDir() { // "xdg-open" falso: o opencode nao tem navegador no servidor; o link e aberto por voce
  const d = path.join(os.tmpdir(), 'opencode-panel-shim'); fs.mkdirSync(d, { recursive: true });
  for (const n of ['xdg-open', 'open', 'wslview', 'sensible-browser']) { const f = path.join(d, n); if (!fs.existsSync(f)) fs.writeFileSync(f, '#!/bin/sh\nexit 0\n', { mode: 0o755 }); }
  return d;
}
function start(name) {
  if (!valid(name)) throw new Error('nome invalido');
  const old = sessions.get(name); if (old && old.proc) try { old.proc.kill(); } catch { }
  const s = { status: 'starting', out: '', url: null, port: null, proc: null }; sessions.set(name, s);
  const env = { ...process.env, PATH: (IS_WIN ? '' : shimDir() + path.delimiter) + (process.env.PATH || '') };
  s.proc = IS_WIN ? spawn('opencode', ['mcp', 'auth', name], { env, shell: true })
    : IS_MAC ? spawn('script', ['-q', '/dev/null', 'opencode', 'mcp', 'auth', name], { env })
    : spawn('script', ['-qefc', `opencode mcp auth ${name}`, '/dev/null'], { env }); // script cria o TTY que o comando exige
  const on = d => { s.out = (s.out + strip(String(d))).slice(-6000); const m = /(https?:\/\/[^\s]+)/.exec(s.out.slice(s.out.indexOf('Authorize') >= 0 ? s.out.indexOf('Authorize') : 0)); if (m && !s.url) { s.url = m[1]; try { const r = new URL(new URL(s.url).searchParams.get('redirect_uri')); s.port = +r.port; } catch { } s.status = 'waiting'; } };
  s.proc.stdout.on('data', on); s.proc.stderr.on('data', on);
  s.proc.on('error', e => { s.status = 'error'; s.out += '\n' + e.message; });
  s.proc.on('exit', code => { if (s.status !== 'done') s.status = code === 0 ? 'done' : 'error'; });
  setTimeout(() => { if (s.status === 'waiting' || s.status === 'starting') { try { s.proc.kill(); } catch { } s.status = 'expired'; } }, 10 * 60 * 1000).unref();
  return s;
}
const view = s => s ? { status: s.status, url: s.url, port: s.port, message: s.status === 'error' ? s.out.trim().split('\n').slice(-4).join('\n') : '' } : { status: 'none' };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function startAndWait(name) { const s = start(name); for (let i = 0; i < 100 && !s.url && s.status === 'starting'; i++) await wait(250); return view(s); }
function status(name) { return view(sessions.get(name)); }
async function finish(name, pasted) { // o navegador remoto falhou ao abrir 127.0.0.1:PORT/callback: o usuario cola o endereco, e a gente entrega ao callback local
  const s = sessions.get(name); if (!s || !s.port) throw new Error('nenhum login em andamento: gere o link de novo');
  let u; try { u = new URL(String(pasted).trim()); } catch { throw new Error('endereco invalido'); }
  if (!['127.0.0.1', 'localhost'].includes(u.hostname) || +u.port !== s.port || u.pathname !== '/callback') throw new Error('cole o endereco completo da pagina de erro (comeca com http://127.0.0.1:' + s.port + '/callback?...)');
  await new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: s.port, path: u.pathname + u.search, timeout: 15000 }, r => { r.resume(); r.on('end', res); }).on('error', rej); });
  for (let i = 0; i < 60 && s.status === 'waiting'; i++) await wait(250);
  return view(s);
}
module.exports = { startAndWait, status, finish, valid };
