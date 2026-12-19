# Proofwell sunucu guncellemesi. GUNCELLE.bat uzerinden, yonetici olarak calistirin.
# Dokunulmayanlar: anahtar.json, termolog.json, olcumler, alarmlar, makbuzlar, muhurlenenler.json, node_modules
param(
  [string]$Kayit   = 'C:\stellar\stellar-cihaz-kayit',
  [string]$Denetim = 'C:\Proofwell-Denetim',
  [switch]$YoneticiKontroluYok
)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$paket = Split-Path -Parent $MyInvocation.MyCommand.Path
# Yeni dosyalar ya bu betigin yaninda (ayri paket) ya da deponun kendisindedir (GitHub ZIP'i).
$kaynakKayit = Join-Path $paket 'kayit'
$kaynakSayfa = Join-Path $paket 'proofwell-dogrula.html'
if (-not (Test-Path $kaynakKayit)) {
  $depo = Join-Path $paket '..\..\..'
  $kaynakKayit = Join-Path $depo 'kayit'
  $kaynakSayfa = Join-Path $depo 'docs\index.html'
}
function Write-Adim($m) { Write-Host ''; Write-Host "== $m" -ForegroundColor Cyan }
function Stop-Guncelleme($m) { Write-Host "[HATA] $m" -ForegroundColor Red; exit 1 }

Write-Adim 'On kontroller'
$ben = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $YoneticiKontroluYok -and -not $ben.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Stop-Guncelleme 'GUNCELLE.bat dosyasina sag tiklayip "Yonetici olarak calistir" secin.'
}
if (-not (Test-Path (Join-Path $kaynakKayit '5-topla.js')) -or -not (Test-Path $kaynakSayfa)) { Stop-Guncelleme 'Yeni surum dosyalari bulunamadi. ZIP dosyasinin tamamini cikarin.' }
foreach ($d in '5-topla.js', 'ortak.js', 'anahtar.json', 'muhurlenenler.json', 'node_modules') {
  if (-not (Test-Path (Join-Path $Kayit $d))) { Stop-Guncelleme "$Kayit icinde $d yok. Klasor dogru mu? Farkliysa: GUNCELLE.bat -Kayit `"D:\klasor`"" }
}
$node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = Join-Path $env:ProgramFiles 'nodejs\node.exe' }
if (-not (Test-Path $node)) { Stop-Guncelleme 'Node.js bulunamadi.' }
if ((Resolve-Path $kaynakKayit).Path.TrimEnd('\') -eq (Resolve-Path $Kayit).Path.TrimEnd('\')) { Stop-Guncelleme 'Kaynak ve hedef ayni klasor. Yeni surumu baska bir klasore cikarin.' }
Write-Host "Kayit klasoru: $Kayit"

$yedek = Join-Path (Split-Path -Parent $Kayit) ('proofwell-yedek-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
$yeniler = @(Get-ChildItem $kaynakKayit -File | Where-Object { $_.Extension -eq '.js' -or $_.Name -eq 'package.json' })
$gorevler = @(Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { $_.TaskName -like 'Stellar Termolog*' -and $_.State -ne 'Disabled' })
$basarili = $false
try {
  Write-Adim 'Zamanlanmis gorev durduruluyor'
  if (-not $gorevler.Count) { Write-Host '[UYARI] Etkin "Stellar Termolog" gorevi bulunamadi; devam ediliyor.' -ForegroundColor Yellow }
  foreach ($g in $gorevler) { $null = Disable-ScheduledTask -TaskName $g.TaskName -TaskPath $g.TaskPath; Write-Host "Durduruldu: $($g.TaskName)" }
  # Calisan bir tur varsa bitmesi beklenir; yarida kesilmez.
  foreach ($g in $gorevler) {
    $son = (Get-Date).AddMinutes(5)
    while (@(Get-ScheduledTaskInfo -TaskName $g.TaskName -TaskPath $g.TaskPath).LastTaskResult -contains 267009) {
      if ((Get-Date) -gt $son) { throw 'Calisan tur 5 dakikada bitmedi. Biraz sonra yeniden deneyin.' }
      Start-Sleep -Seconds 3
    }
  }

  Write-Adim "Yedek aliniyor: $yedek"
  $null = New-Item -ItemType Directory -Path $yedek
  Get-ChildItem $Kayit -File | Where-Object { $_.Extension -eq '.js' -or $_.Name -in 'package.json', 'package-lock.json', 'muhurlenenler.json' } | Copy-Item -Destination $yedek

  Write-Adim 'Kayit programi guncelleniyor'
  $kopyalandi = $true
  $yeniler | Copy-Item -Destination $Kayit -Force
  Push-Location $Kayit
  try {
    foreach ($y in $yeniler | Where-Object { $_.Extension -eq '.js' }) { & $node --check $y.Name; if ($LASTEXITCODE) { throw "$($y.Name) calismiyor." } }
    & $node --input-type=module -e "await import('./ortak.js')"
    if ($LASTEXITCODE) { throw 'Stellar kutuphanesi yeni surumle acilamadi.' }
  } finally { Pop-Location }
  $basarili = $true
  Write-Host "[TAMAM] $($yeniler.Count) dosya guncellendi." -ForegroundColor Green
} catch {
  Write-Host "[HATA] $($_.Exception.Message)" -ForegroundColor Red
  if ($kopyalandi) {
    foreach ($y in $yeniler) { $e = Join-Path $yedek $y.Name; if (Test-Path $e) { Copy-Item $e $Kayit -Force } }
    Write-Host 'Eski surum geri yuklendi.' -ForegroundColor Yellow
  }
} finally {
  foreach ($g in $gorevler) { $null = Enable-ScheduledTask -TaskName $g.TaskName -TaskPath $g.TaskPath; Write-Host "Yeniden baslatildi: $($g.TaskName)" }
}
if (-not $basarili) { exit 1 }

Write-Adim 'Dogrulama sayfasi guncelleniyor'
if (Test-Path $Denetim) {
  $hedef = Join-Path $Denetim 'proofwell-dogrula.html'
  if (Test-Path $hedef) { Copy-Item $hedef $yedek }
  Copy-Item $kaynakSayfa $hedef -Force
  Write-Host "[TAMAM] $hedef" -ForegroundColor Green
} else { Write-Host "[UYARI] $Denetim yok; proofwell-dogrula.html dosyasini paylasima elle kopyalayin." -ForegroundColor Yellow }

Write-Adim 'Tum muhurler Stellar ile karsilastiriliyor (1-3 dakika surebilir)'
Push-Location $Kayit
try { & $node 6-zincir-kontrol.js --cevrimici; $kontrol = $LASTEXITCODE } finally { Pop-Location }
Write-Host ''
if ($kontrol) { Write-Host "[UYARI] Guncelleme yapildi ama denetim sorun bildirdi (kod $kontrol). Yukaridaki ciktiyi saklayin." -ForegroundColor Yellow }
else { Write-Host '[TAMAM] Guncelleme bitti, denetim temiz.' -ForegroundColor Green }
Write-Host "Yedek: $yedek"
exit $kontrol
