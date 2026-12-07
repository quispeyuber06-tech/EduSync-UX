# EduSync - servidor local + base de datos (solo escucha en tu propio equipo: localhost)
#  - Sirve la app (permite notificaciones del navegador, modo sin conexion e instalacion).
#  - Guarda TODAS las cuentas y datos en  datos\edusync-db.json  (la base de datos).
param([switch]$NoBrowser, [int]$Port = 0)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataDir = Join-Path $root 'datos'
$dbFile = Join-Path $dataDir 'edusync-db.json'
if (-not (Test-Path $dataDir)) { New-Item -ItemType Directory -Path $dataDir | Out-Null }
Add-Type -AssemblyName System.Web.Extensions
$json = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$json.MaxJsonLength = [int]::MaxValue
$utf8 = New-Object System.Text.UTF8Encoding($false)

$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'application/javascript; charset=utf-8'
  '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'; '.svg' = 'image/svg+xml'
  '.png' = 'image/png'; '.ico' = 'image/x-icon'
}
# Solo se sirven los archivos de la app (nunca la carpeta datos ni los scripts)
$public = @('index.html', 'movil.html', 'styles.css', 'app.js', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'EduSync.html', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png')

$listener = $null; $chosen = 0
$ports = if ($Port -gt 0) { @($Port) } else { 5199..5215 }
foreach ($p in $ports) {
  try { $l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$p/"); $l.Start(); $listener = $l; $chosen = $p; break } catch { }
}
if (-not $listener) { Write-Host 'No se pudo iniciar el servidor (puertos 5199-5215 ocupados).' -ForegroundColor Red; if (-not $NoBrowser) { Read-Host 'Presiona Enter para salir' }; exit 1 }

# "rev" cambia cada vez que se guarda: asi cada ventana sabe si hay datos nuevos.
$script:rev = 1
if (Test-Path $dbFile) { $script:rev = [int64](Get-Item $dbFile).LastWriteTimeUtc.Ticks % 2000000000 }

function Send-Json($ctx, [int]$code, [string]$text) {
  $b = $utf8.GetBytes($text)
  $ctx.Response.StatusCode = $code
  $ctx.Response.ContentType = 'application/json; charset=utf-8'
  $ctx.Response.Headers.Add('Cache-Control', 'no-store')
  $ctx.Response.ContentLength64 = $b.Length
  $ctx.Response.OutputStream.Write($b, 0, $b.Length)
}

$url = "http://localhost:$chosen/"
Write-Host ''
Write-Host '  EduSync esta funcionando' -ForegroundColor Green
Write-Host "  Direccion:      $url"
Write-Host "  Base de datos:  $dbFile"
Write-Host '  Deja esta ventana abierta mientras uses la app. Cierrala para detener el servidor.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $path = [Uri]::UnescapeDataString($ctx.Request.Url.LocalPath)
    if ($path -eq '/api/db') {
      # La cabecera X-EduSync impide que otras paginas web lean o escriban tu base de datos.
      if (-not $ctx.Request.Headers['X-EduSync']) { Send-Json $ctx 403 '{"error":"forbidden"}'; continue }
      if ($ctx.Request.HttpMethod -eq 'GET') {
        $since = $ctx.Request.QueryString['since']
        if ($since -and $since -eq [string]$script:rev) { Send-Json $ctx 200 ('{"edusync":true,"same":true,"rev":' + $script:rev + '}') }
        else {
          $raw = 'null'
          if (Test-Path $dbFile) { $t = [IO.File]::ReadAllText($dbFile, $utf8); if ($t.Trim().Length -gt 1) { $raw = $t } }
          Send-Json $ctx 200 ('{"edusync":true,"rev":' + $script:rev + ',"db":' + $raw + '}')
        }
      }
      elseif ($ctx.Request.HttpMethod -eq 'PUT') {
        if ($ctx.Request.ContentLength64 -gt 8MB) { Send-Json $ctx 413 '{"error":"too_large"}'; continue }
        $sr = New-Object IO.StreamReader($ctx.Request.InputStream, $utf8)
        $body = $sr.ReadToEnd(); $sr.Close()
        $obj = $null
        try { $obj = $json.DeserializeObject($body) } catch { }
        if ($null -eq $obj -or -not $obj.ContainsKey('users') -or -not $obj.ContainsKey('data')) { Send-Json $ctx 400 '{"error":"invalid"}'; continue }
        # Escritura segura: primero un archivo temporal, luego se reemplaza (y queda copia .bak)
        $tmp = $dbFile + '.tmp'
        [IO.File]::WriteAllText($tmp, $body, $utf8)
        if (Test-Path $dbFile) { [IO.File]::Replace($tmp, $dbFile, ($dbFile + '.bak')) } else { [IO.File]::Move($tmp, $dbFile) }
        $script:rev = [int64](Get-Item $dbFile).LastWriteTimeUtc.Ticks % 2000000000
        Send-Json $ctx 200 ('{"ok":true,"rev":' + $script:rev + '}')
      }
      else { Send-Json $ctx 405 '{"error":"method"}' }
      continue
    }
    if ($path -eq '/') { $path = '/index.html' }
    $name = $path.TrimStart('/')
    $file = Join-Path $root $name
    if (($public -contains $name) -and (Test-Path $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $ctx.Response.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
      $ctx.Response.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -ne 'HEAD') { $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else { $ctx.Response.StatusCode = 404 }
  } catch { try { $ctx.Response.StatusCode = 500 } catch { } }
  finally { try { $ctx.Response.Close() } catch { } }
}
