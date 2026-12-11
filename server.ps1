# =========================================================
# PADEPOKAN PIKSEL - server lokal kecil (tanpa Python/Node)
# Menyajikan folder ini di http://localhost:<Port> lalu membuka Brave/Chrome/Edge.
# Kamera & WebAssembly butuh http://localhost, bukan file://.
# Hentikan dengan menutup jendela ini.
# =========================================================
param(
  [int]$Port = 8080,
  [switch]$Open,
  [switch]$Fullscreen
)

$root = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.mjs' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json'; '.wasm' = 'application/wasm'; '.task' = 'application/octet-stream'
  '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon'
}

# Port yang sedang dipakai program lain dilewati otomatis (coba sampai 10 port berikutnya)
$listener = $null
for ($p = $Port; $p -lt $Port + 10; $p++) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$p/")
  try { $l.Start(); $listener = $l; $Port = $p; break } catch { $l.Close() }
}
if (-not $listener) {
  Write-Host "Port $Port sampai $($Port + 9) sedang dipakai semua. Tutup program lain lalu coba lagi." -ForegroundColor Red
  Read-Host "Tekan Enter untuk keluar"
  exit 1
}
$url = "http://localhost:$Port/"
Write-Host "PADEPOKAN PIKSEL berjalan di $url" -ForegroundColor Yellow
Write-Host "Biarkan jendela ini terbuka selama pameran. Tutup jendela untuk berhenti."

if ($Open) {
  # Browser berbasis Chromium pertama yang ditemukan, dibuka sebagai jendela aplikasi (tanpa bilah alamat).
  # Edge selalu ada di Windows 10/11, jadi menjadi cadangan terakhir.
  $candidates = @(
    "$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe",
    "${env:ProgramFiles(x86)}\BraveSoftware\Brave-Browser\Application\brave.exe",
    "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe",
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
  )
  $browser = $candidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
  # --autoplay-policy: suara game bisa langsung berbunyi tanpa klik dulu
  $appArgs = @("--app=$url", "--autoplay-policy=no-user-gesture-required")
  if ($Fullscreen) { $appArgs += "--start-fullscreen" }
  if ($browser) { Start-Process -FilePath $browser -ArgumentList $appArgs }
  else { Start-Process $url }
}

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $rel))
    if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $res.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $res.Headers.Add('Cache-Control', 'no-cache')
      $res.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    } else {
      $res.StatusCode = 404
    }
  } catch {
    $res.StatusCode = 500
  } finally {
    $res.Close()
  }
}
