@echo off
title Proofwell - Denetim Erisimi Kurulumu
REM ================================================================
REM  Proofwell denetim klasorunu bu bilgisayara P: surucusu olarak
REM  baglar ve masaustune "Proofwell Kayit Dogrulama" kisayolu koyar.
REM  Sifre bu dosyada YOKTUR; calisirken sorulur.
REM  Yonetici olarak calistirmaya gerek yoktur.
REM  KULLANMADAN ONCE: SUNUCU ve SUNUCU_IP satirlarini kendi sunucunuza gore duzenleyin.
REM ================================================================

set SUNUCU=SUNUCU-ADI
set SUNUCU_IP=192.168.1.10
set PAYLASIM=ProofwellDenetim
set KULLANICI=%SUNUCU%\proofwell-okur
set SURUCU=P:

echo.
echo  PROOFWELL - DENETIM ERISIMI KURULUMU
echo  ------------------------------------
echo.

REM --- P: zaten bagli mi? ---
if exist %SURUCU%\proofwell-dogrula.html (
    echo  [TAMAM] %SURUCU% surucusu zaten bagli. Baglanti adimi atlaniyor.
    goto KISAYOL
)
if exist %SURUCU%\ (
    echo  [HATA] %SURUCU% surucusu bu bilgisayarda baska bir sey icin kullaniliyor.
    echo         Bilgi islem ile iletisime gecin.
    goto SON
)

echo  Sunucuya baglaniliyor: \\%SUNUCU%\%PAYLASIM%
echo  Asagida proofwell-okur hesabinin sifresi sorulacak.
echo  (Sifre yazarken ekranda bir sey gorunmez, bu normaldir.)
echo.
net use %SURUCU% \\%SUNUCU%\%PAYLASIM% /user:%KULLANICI% * /persistent:yes
if %errorlevel%==0 goto BAGLANDI

echo.
echo  Sunucu adiyla baglanilamadi, IP adresiyle deneniyor: \\%SUNUCU_IP%\%PAYLASIM%
echo.
net use %SURUCU% \\%SUNUCU_IP%\%PAYLASIM% /user:%KULLANICI% * /persistent:yes
if %errorlevel%==0 goto BAGLANDI

echo.
echo  [HATA] Baglanti kurulamadi. Sifreyi kontrol edip dosyayi tekrar calistirin.
echo         Sorun devam ederse bilgi isleme yukaridaki hata numarasini iletin.
goto SON

:BAGLANDI
echo.
echo  [TAMAM] Denetim klasoru %SURUCU% olarak baglandi (salt okunur).

:KISAYOL
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$m=[Environment]::GetFolderPath('Desktop');" ^
  "$s=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $m 'Proofwell Kayit Dogrulama.lnk'));" ^
  "$s.TargetPath='%SURUCU%\proofwell-dogrula.html';" ^
  "$s.Description='Sistem odasi kayitlarinin degistirilmedigini dogrular';" ^
  "$s.Save()"
if %errorlevel%==0 (
    echo  [TAMAM] Masaustune "Proofwell Kayit Dogrulama" kisayolu eklendi.
) else (
    echo  [UYARI] Kisayol olusturulamadi. Sayfayi %SURUCU%\proofwell-dogrula.html adresinden acabilirsiniz.
)

echo.
echo  NASIL KULLANILIR
echo  1. Masaustundeki "Proofwell Kayit Dogrulama" kisayoluna cift tiklayin.
echo  2. Acilan sayfada "Klasor sec" dugmesine basin.
echo  3. Soldaki listeden %SURUCU% surucusunu secin ve "Yukle" deyin.
echo  4. Yesil "Tum kayitlar dogrulandi" yazisini gorun.
echo.
echo  Dogrulama sayfasi simdi aciliyor...
start "" "%SURUCU%\proofwell-dogrula.html"

:SON
echo.
pause
