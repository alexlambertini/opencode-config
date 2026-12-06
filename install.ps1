# Instalador para Windows: Node.js + opencode + configuracao + painel + atalhos na area de trabalho
# Uso (PowerShell):  irm https://raw.githubusercontent.com/alexlambertini/opencode-config/main/install.ps1 | iex
# Ou: .\install.ps1 [-NoOpencode] [-Ref main]
param([switch]$NoOpencode, [string]$Ref = "main")
$ErrorActionPreference = "Stop"
$Repo = "alexlambertini/opencode-config"

function Say($m)  { Write-Host "==> $m" -ForegroundColor Cyan }
function Warn($m) { Write-Host "!!  $m" -ForegroundColor Yellow }
function Has($c)  { return [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function RefreshPath { $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User") }

# 1) Node.js (necessario para o painel e para instalar o opencode via npm)
if (-not (Has "node")) {
  if (Has "winget") { Say "Instalando Node.js LTS (winget)..."; winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements; RefreshPath }
  else { Warn "Instale o Node.js LTS em https://nodejs.org e rode este script de novo."; exit 1 }
}
if (-not (Has "node")) { Warn "Node.js instalado, mas ainda nao esta no PATH. Feche e abra o PowerShell e rode de novo."; exit 1 }

# 2) opencode
if (-not $NoOpencode) {
  if (Has "opencode") { Say "opencode ja instalado: $(opencode --version)" }
  else { Say "Instalando opencode (npm)..."; npm install -g opencode-ai; RefreshPath }
}

# 3) origem dos arquivos: pasta local (git clone) ou download do GitHub
$Here = if ($PSScriptRoot) { $PSScriptRoot } else { $null }
if ($Here -and (Test-Path (Join-Path $Here "config\opencode.json"))) { $Root = $Here }
else {
  $Tmp = Join-Path $env:TEMP ("opencode-config-" + [guid]::NewGuid().ToString("N"))
  New-Item -ItemType Directory -Path $Tmp | Out-Null
  Say "Baixando configuracao ($Repo@$Ref)..."
  $Zip = Join-Path $Tmp "r.zip"
  Invoke-WebRequest "https://codeload.github.com/$Repo/zip/refs/heads/$Ref" -OutFile $Zip
  Expand-Archive $Zip -DestinationPath $Tmp
  $Root = (Get-ChildItem $Tmp -Directory | Select-Object -First 1).FullName
}
if (-not (Test-Path (Join-Path $Root "config\opencode.json"))) { throw "Origem invalida: $Root" }

# 4) backup + copia
$Base = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { Join-Path $env:USERPROFILE ".config" }
$Cfg = Join-Path $Base "opencode"
if ((Test-Path $Cfg) -and (Get-ChildItem $Cfg -Force | Select-Object -First 1)) {
  $Bk = "$Cfg.bak-" + (Get-Date -Format "yyyyMMdd-HHmmss")
  Say "Configuracao existente encontrada. Backup em: $Bk"
  Copy-Item $Cfg $Bk -Recurse
}
Say "Instalando em $Cfg"
New-Item -ItemType Directory -Force -Path $Cfg | Out-Null
Copy-Item (Join-Path $Root "config\*") $Cfg -Recurse -Force
if (Test-Path (Join-Path $Root "panel")) {
  New-Item -ItemType Directory -Force -Path (Join-Path $Cfg "panel\defaults") | Out-Null
  Copy-Item (Join-Path $Root "panel\*") (Join-Path $Cfg "panel") -Recurse -Force
  Copy-Item (Join-Path $Root "config\postura-critica.md") (Join-Path $Cfg "panel\defaults\postura-critica.md") -Force
}
# caminho absoluto da postura critica no opencode.json (barras normais)
$CfgFwd = $Cfg -replace "\\", "/"
$J = Join-Path $Cfg "opencode.json"
(Get-Content $J -Raw -Encoding UTF8).Replace("~/.config/opencode/", "$CfgFwd/") | Set-Content $J -Encoding UTF8

# 5) atalhos na area de trabalho
$Desk = [Environment]::GetFolderPath("Desktop")
$Sh = New-Object -ComObject WScript.Shell
$NodeExe = (Get-Command node).Source

$L1 = $Sh.CreateShortcut((Join-Path $Desk "opencode.lnk"))
$L1.TargetPath = "$env:ComSpec"
$L1.Arguments = "/k opencode"
$L1.WorkingDirectory = [Environment]::GetFolderPath("MyDocuments")
$L1.Description = "opencode (terminal)"
$L1.Save()

$L2 = $Sh.CreateShortcut((Join-Path $Desk "opencode-panel.lnk"))
$L2.TargetPath = $NodeExe
$L2.Arguments = "`"$Cfg\panel\server.js`" --open --config `"$Cfg`""
$L2.WorkingDirectory = [Environment]::GetFolderPath("MyDocuments")
$L2.Description = "Painel de configuracao do opencode (abre no navegador)"
$L2.Save()

Write-Host ""
Say "Pronto!"
Write-Host "  - Atalho 'opencode' na area de trabalho: abre o terminal do opencode"
Write-Host "  - Atalho 'opencode-panel': abre o painel em http://localhost:4000"
Write-Host "  - Dentro do projeto: cd pasta-do-projeto ; opencode ; /mem-init"
Write-Host "Manual: https://github.com/$Repo#readme"
