@echo off
REM Proofwell - Denetim klasorunu gunceller.
REM Yalnizca kayitlari kopyalar; anahtar.json ve termolog.json KOPYALANMAZ.
REM Kopya bozulsa ya da degistirilse bile dogrulama sayfasi bunu kirmizi gosterir.

set KAYNAK=C:\stellar\stellar-cihaz-kayit
set HEDEF=C:\Proofwell-Denetim

if not exist "%HEDEF%" mkdir "%HEDEF%"

robocopy "%KAYNAK%\olcumler"  "%HEDEF%\olcumler"  /MIR /R:2 /W:5 /NP /NFL /NDL >nul
robocopy "%KAYNAK%\makbuzlar" "%HEDEF%\makbuzlar" /MIR /R:2 /W:5 /NP /NFL /NDL >nul
if exist "%KAYNAK%\alarmlar" robocopy "%KAYNAK%\alarmlar" "%HEDEF%\alarmlar" /MIR /R:2 /W:5 /NP /NFL /NDL >nul
robocopy "%KAYNAK%" "%HEDEF%" muhurlenenler.json /R:2 /W:5 /NP /NFL /NDL >nul

echo %date% %time% guncellendi > "%HEDEF%\son-guncelleme.txt"
exit /b 0
