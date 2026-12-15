# Servidor local do App EURONAV (rascunho)
# Uso: powershell -ExecutionPolicy Bypass -File server.ps1  [-Port 8090]
param([int]$Port = 8090)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dataDir = Join-Path $root 'data'
$dbFile = Join-Path $dataDir 'db.json'
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory $dataDir | Out-Null }

# Pasta "4 -PLANO DE LAMINACAO" (irma da pasta de RDOs)
$euronav = Split-Path (Split-Path $root -Parent) -Parent
$lamDir = (Get-ChildItem -Path $euronav -Directory -Filter '4 -PLANO*' -ErrorAction SilentlyContinue | Select-Object -First 1).FullName

$mime = @{
  '.html'='text/html; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8';
  '.json'='application/json; charset=utf-8'; '.webmanifest'='application/manifest+json'; '.png'='image/png';
  '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.svg'='image/svg+xml'; '.pdf'='application/pdf';
  '.xlsx'='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; '.ico'='image/x-icon'
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://+:$Port/")
try { $listener.Start(); $lan = $true }
catch {
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://localhost:$Port/")
  $listener.Start(); $lan = $false
}

Write-Host ""
Write-Host "  App EURONAV rodando em: http://localhost:$Port/" -ForegroundColor Green
if ($lan) {
  $ips = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.*' }).IPAddress
  foreach ($ip in $ips) { Write-Host "  Na rede local (celular):  http://${ip}:$Port/" -ForegroundColor Cyan }
} else {
  Write-Host "  (Somente neste computador. Para abrir no celular, rode como Administrador.)" -ForegroundColor Yellow
}
if ($lamDir) { Write-Host "  Planos de laminacao: $lamDir" } else { Write-Host "  Pasta de planos de laminacao nao encontrada" -ForegroundColor Yellow }
Write-Host "  Feche esta janela para parar o servidor."
Write-Host ""

function Send-Bytes($ctx, [byte[]]$bytes, [string]$type, [int]$status = 200) {
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = $type
  $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $ctx.Response.OutputStream.Close()
}
function Send-Text($ctx, [string]$text, [string]$type = 'application/json; charset=utf-8', [int]$status = 200) {
  Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes($text)) $type $status
}
function Send-File($ctx, [string]$path) {
  if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { Send-Text $ctx 'Nao encontrado' 'text/plain; charset=utf-8' 404; return }
  $ext = [IO.Path]::GetExtension($path).ToLower()
  $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
  Send-Bytes $ctx ([IO.File]::ReadAllBytes($path)) $type
}
function Test-Inside([string]$base, [string]$full) {
  $b = [IO.Path]::GetFullPath($base).TrimEnd('\') + '\'
  return [IO.Path]::GetFullPath($full).StartsWith($b, [StringComparison]::OrdinalIgnoreCase)
}

while ($listener.IsListening) {
  try { $ctx = $listener.GetContext() } catch { break }
  try {
    $req = $ctx.Request
    $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
    if ($path -eq '/api/db' -and $req.HttpMethod -eq 'GET') {
      if (Test-Path $dbFile) { Send-Text $ctx ([IO.File]::ReadAllText($dbFile, [Text.Encoding]::UTF8)) } else { Send-Text $ctx '{}' }
    }
    elseif ($path -eq '/api/db' -and $req.HttpMethod -eq 'POST') {
      $reader = New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
      $body = $reader.ReadToEnd(); $reader.Close()
      if (Test-Path $dbFile) { Copy-Item $dbFile "$dbFile.bak" -Force }
      [IO.File]::WriteAllText($dbFile, $body, (New-Object Text.UTF8Encoding($false)))
      Send-Text $ctx '{"ok":true}'
    }
    elseif ($path -eq '/api/exportar' -and $req.HttpMethod -eq 'POST') {
      # guarda uma copia do PDF/XLSX gerado em data\exportados
      $nome = [IO.Path]::GetFileName($req.QueryString['nome'])
      if ($nome -notmatch '^[\w\-. ]+\.(pdf|xlsx)$') { Send-Text $ctx '{"erro":"nome"}' 'application/json' 400; continue }
      $dir = Join-Path $dataDir 'exportados'
      if (-not (Test-Path $dir)) { New-Item -ItemType Directory $dir | Out-Null }
      $ms = New-Object IO.MemoryStream; $req.InputStream.CopyTo($ms)
      [IO.File]::WriteAllBytes((Join-Path $dir $nome), $ms.ToArray())
      Send-Text $ctx '{"ok":true}'
    }
    elseif ($path -eq '/api/pdf' -and $req.HttpMethod -eq 'POST') {
      # recebe o XLSX do RDO e devolve o PDF exportado pelo proprio Excel (identico ao modelo)
      $tmpDir = Join-Path $env:TEMP 'euronav_pdf'
      if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory $tmpDir | Out-Null }
      $id = [guid]::NewGuid().ToString('N')
      $xlsx = Join-Path $tmpDir "$id.xlsx"; $pdf = Join-Path $tmpDir "$id.pdf"
      $ms = New-Object IO.MemoryStream; $req.InputStream.CopyTo($ms)
      [IO.File]::WriteAllBytes($xlsx, $ms.ToArray())
      $xl = $null; $wb = $null; $ws = $null; $antes = @(Get-Process EXCEL -ErrorAction SilentlyContinue | ForEach-Object Id)
      try {
        $xl = New-Object -ComObject Excel.Application
        $xl.DisplayAlerts = $false; $xl.Visible = $false
        $wb = $xl.Workbooks.Open($xlsx, 0, $true)
        $ws = $wb.Worksheets.Item(1)
        $ws.ExportAsFixedFormat(0, $pdf)
        $wb.Close($false)
      } finally {
        foreach ($o in @($ws, $wb)) { if ($o) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($o) } }
        if ($xl) { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl) }
        $ws = $null; $wb = $null; $xl = $null
        [GC]::Collect(); [GC]::WaitForPendingFinalizers()
        # encerra o Excel invisivel aberto para esta conversao (nao mexe em janelas do usuario)
        Get-Process EXCEL -ErrorAction SilentlyContinue | Where-Object { $antes -notcontains $_.Id -and -not $_.MainWindowTitle } | Stop-Process -Force -ErrorAction SilentlyContinue
      }
      Send-File $ctx $pdf
      Remove-Item -LiteralPath $xlsx, $pdf -Force -ErrorAction SilentlyContinue
    }
    elseif ($path -eq '/api/laminacao') {
      $items = @()
      if ($lamDir) {
        $items = Get-ChildItem -LiteralPath $lamDir -Recurse -File | Where-Object { $_.Extension -ieq '.pdf' } | ForEach-Object {
          $rel = $_.FullName.Substring($lamDir.Length).TrimStart('\') -replace '\\', '/'
          [pscustomobject]@{ pasta = $_.Directory.Name; nome = $_.Name; caminho = $rel; modificado = $_.LastWriteTime.ToString('yyyy-MM-dd') }
        }
      }
      Send-Text $ctx (ConvertTo-Json @($items) -Depth 3)
    }
    elseif ($path.StartsWith('/lam/')) {
      $rel = $path.Substring(5) -replace '/', '\'
      $full = Join-Path $lamDir $rel
      if ($lamDir -and (Test-Inside $lamDir $full)) { Send-File $ctx $full } else { Send-Text $ctx 'Proibido' 'text/plain' 403 }
    }
    else {
      if ($path -eq '/') { $path = '/index.html' }
      $full = Join-Path $root ($path.TrimStart('/') -replace '/', '\')
      if ((Test-Inside $root $full) -and -not $full.StartsWith((Join-Path $root 'data'), [StringComparison]::OrdinalIgnoreCase)) { Send-File $ctx $full }
      else { Send-Text $ctx 'Proibido' 'text/plain' 403 }
    }
    Write-Host ("{0} {1} {2}" -f (Get-Date -Format 'HH:mm:ss'), $req.HttpMethod, $path)
  } catch {
    Write-Host "Erro: $_" -ForegroundColor Red
    try { Send-Text $ctx '{"erro":true}' 'application/json' 500 } catch {}
  }
}
