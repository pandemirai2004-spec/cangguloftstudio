# =====================================================================
# Canggu Loft Studio - setup koneksi Beds24 (jalankan SEKALI di Windows)
#
#   cd C:\Users\bamao\cangguloftstudio
#   powershell -ExecutionPolicy Bypass -File tools\beds24-setup.ps1
#
# Yang dilakukan:
#  1. Menukar INVITE CODE Beds24 menjadi REFRESH TOKEN
#  2. Menyimpan refresh token ke api\config.php (file ini TIDAK ikut ke Git)
#  3. Mengambil daftar properti dan kamar  -> tools\beds24-properties.json
#  4. Mengambil contoh harga (offers)    -> tools\beds24-offers-sample.json
# Kedua file .json tidak berisi token/rahasia.
# =====================================================================

$ErrorActionPreference = 'Stop'
$Root    = Split-Path -Parent $PSScriptRoot
$Config  = Join-Path $Root 'api\config.php'
$Api     = 'https://beds24.com/api/v2'
$Utf8    = New-Object System.Text.UTF8Encoding $false   # tanpa BOM (penting untuk PHP)

function Save-Json($obj, $path) {
  [System.IO.File]::WriteAllText($path, ($obj | ConvertTo-Json -Depth 20), $Utf8)
}

Write-Host ''
Write-Host '=== Setup Beds24 untuk cangguloftstudio.com ===' -ForegroundColor Yellow

if (-not (Test-Path $Config)) {
  Copy-Item (Join-Path $Root 'api\config.example.php') $Config
  Write-Host 'api\config.php belum ada, dibuat dari config.example.php'
}
$cfgText = [System.IO.File]::ReadAllText($Config)

# --- 1. Refresh token ------------------------------------------------
$refresh = $null
if ($cfgText -match "'refresh_token'\s*=>\s*'([^']+)'") {
  $ans = Read-Host 'Refresh token sudah ada di config.php. Pakai yang ada? (Y/n)'
  if ($ans -ne 'n') { $refresh = $Matches[1] }
}

if (-not $refresh) {
  Write-Host ''
  Write-Host 'Buat invite code di Beds24: Settings > Marketplace > API > Generate invite code'
  Write-Host 'Centang scope: read:properties, read:inventory, read:bookings, write:bookings'
  $code = Read-Host 'Tempel INVITE CODE di sini'
  if (-not $code) { throw 'Invite code kosong.' }

  try {
    $setup = Invoke-RestMethod -Uri "$Api/authentication/setup" -Headers @{ code = $code.Trim() } -Method Get
  } catch {
    throw "Gagal menukar invite code. Invite code hanya bisa dipakai sekali dan cepat kedaluwarsa - buat yang baru lalu coba lagi. Detail: $($_.Exception.Message)"
  }
  $refresh = $setup.refreshToken
  if (-not $refresh) { throw "Beds24 tidak mengembalikan refreshToken: $($setup | ConvertTo-Json -Compress)" }

  # simpan ke config.php + aktifkan Beds24
  $cfgText = $cfgText -replace "'refresh_token'\s*=>\s*'[^']*'", "'refresh_token' => '$($refresh.Replace('$','$$'))'"
  $cfgText = $cfgText -replace "'enabled'\s*=>\s*false", "'enabled'       => true"
  [System.IO.File]::WriteAllText($Config, $cfgText, $Utf8)
  Write-Host 'OK  Refresh token disimpan ke api\config.php dan Beds24 diaktifkan.' -ForegroundColor Green
}

# --- 2. Token akses ---------------------------------------------------
$tok = (Invoke-RestMethod -Uri "$Api/authentication/token" -Headers @{ refreshToken = $refresh }).token
if (-not $tok) { throw 'Gagal mengambil token akses dari Beds24.' }
$H = @{ token = $tok }
Write-Host 'OK  Terhubung ke Beds24.' -ForegroundColor Green

# --- 3. Properti dan kamar ---------------------------------------------
$props = Invoke-RestMethod -Uri "$Api/properties?includeAllRooms=true" -Headers $H
$list = @($props.data)
$slim = foreach ($p in $list) {
  [pscustomobject]@{
    id        = $p.id
    name      = $p.name
    city      = $p.city
    roomTypes = @(foreach ($r in @($p.roomTypes)) {
      [pscustomobject]@{ id = $r.id; name = $r.name; qty = $r.qty; maxPeople = $r.maxPeople; maxAdult = $r.maxAdult; minPrice = $r.minPrice; roomType = $r.roomType }
    })
  }
}
Save-Json $slim (Join-Path $PSScriptRoot 'beds24-properties.json')
Write-Host ''
Write-Host "Properti di Beds24: $($list.Count)" -ForegroundColor Yellow
foreach ($p in $slim) {
  Write-Host ("  [{0}] {1}" -f $p.id, $p.name)
  foreach ($r in $p.roomTypes) { Write-Host ("        kamar [{0}] {1}  (unit: {2}, maks tamu: {3})" -f $r.id, $r.name, $r.qty, $r.maxPeople) }
}

# --- 4. Contoh harga (30 hari lagi, 2 malam, 2 dewasa) ---------------
if ($list.Count -gt 0) {
  $arr = (Get-Date).AddDays(30).ToString('yyyy-MM-dd')
  $dep = (Get-Date).AddDays(32).ToString('yyyy-MM-dd')
  $pid0 = $list[0].id
  try {
    $off = Invoke-RestMethod -Uri "$Api/inventory/rooms/offers?propertyId=$($pid0)&arrival=$($arr)&departure=$($dep)&numAdults=2" -Headers $H
    Save-Json $off (Join-Path $PSScriptRoot 'beds24-offers-sample.json')
    Write-Host "OK  Contoh harga $($list[0].name) ($arr s/d $dep) disimpan." -ForegroundColor Green
  } catch {
    Write-Host "!!  Gagal ambil contoh harga: $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host ''
Write-Host 'Selesai. Beritahu Claude bahwa script sudah dijalankan.' -ForegroundColor Yellow
