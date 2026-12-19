# Proofwell – Kayıt Programı (sürüm 0.3)

Termolog sıcaklık/nem ölçümlerini saatlik dosyalara yazar ve her saati Stellar **testnet**'e mühürler; bir kaydın sonradan değiştirilip değiştirilmediğini saniyeler içinde doğrular.

> Yalnızca testnet: Gerçek para yok. Zincire **yalnızca parmak izi** (SHA-256) yazılır; ölçümlerin kendisi hiçbir yere gönderilmez.

## Gizli dosyalar (kimseyle paylaşmayın, GitHub'a yüklemeyin)

| Dosya | İçinde ne var |
| --- | --- |
| `anahtar.json` | Stellar test hesabının gizli anahtarı |
| `termolog.json` | Termolog API anahtarı ve cihaz listesi |

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm.cmd run hesap` | Stellar test hesabı açar (bir kez) |
| `npm.cmd run muhurle -- <dosya>` | Bir dosyayı elle mühürler |
| `npm.cmd run dogrula -- <dosya>` | Dosyanın değişip değişmediğini kontrol eder |
| `npm.cmd run termolog-ayar` | Termolog API anahtarını kaydeder, cihazları bulur (bir kez) |
| `npm.cmd run topla` | Ölçümleri toplar ve mühürler (her 5 dakikada bir otomatik çalışmalı) |
| `npm.cmd run kontrol` | Tüm mühür defterini denetler: değişen/kayıp dosya, kopuk zincir, boş saat |
| `npm.cmd run kontrol -- --cevrimici` | Ayrıca her mührü Stellar'dan kontrol eder, eksik yerel makbuzları tamamlar |

## Termolog kurulumu

1. Termolog > Ayarlar > Veri Paylaşımı (API): bu bilgisayarın dış IP adresini izinli listeye ekleyin, Veri Paylaşımı'nı açın, API anahtarını alın.
2. `npm.cmd run termolog-ayar` çalıştırın, anahtarı yapıştırın (ekranda görünmez).
3. `npm.cmd run topla` ile elle bir kez deneyin.
4. Sorunsuzsa Görev Zamanlayıcı ile her 5 dakikada bir çalıştırın (aşağıda).

## "topla" ne yapar?

- **Ölçümler:** Her sensörün yeni ölçümü saatlik dosyaya eklenir: `olcumler/2026-11-29/14.jsonl`. Saat dolunca o dosya mühürlenir.
- **Durum değişimleri:** Bir sensör alarma girdiğinde, alarmdan çıktığında ya da veri gelmediğinde `alarmlar/` klasörüne bir olay dosyası yazılır ve **hemen** mühürlenir.
- **Mühürlenmiş dosyaya dokunulmaz.** Geç gelen bir ölçüm olursa ayrı bir `-gec-` dosyasına yazılır.
- **Ağ hatası:** Mühürlenemeyen dosyalar bir sonraki çalışmada kendiliğinden tekrar denenir.
- **Güvenlik freni:** Termolog anahtar/IP hatası verirse program `DURDURULDU.txt` dosyası oluşturup kendini durdurur (peş peşe hatalı istekler IP'yi 15 dakika engeller). Sorunu çözünce bu dosyayı silin.
- Yapılan her şey `gunluk.log` dosyasına yazılır.

## Sürüm 0.3 ile gelenler

- **Saatlik sayım:** Her saatin dosyası mühürlenmeden önce sonuna bir kapanış satırı eklenir: her sensör için beklenen (12) ve gelen ölçüm sayısı.
- **Veri gelmeyen saat:** Hiç ölçüm gelmeyen saat için boş bir dosya açılır ve "0 ölçüm" olarak mühürlenir. Boşluklar gizlenmez.
- **Zincir:** Her kapanış satırı bir önceki mührün parmak izini ve işlem kimliğini içerir. Araya kayıt eklenemez, aradan kayıt çıkarılamaz.
- **Tuz:** Kapanış satırında rastgele 32 bayt bulunur; ölçümler tahmin edilerek parmak izi bulunamaz.
- **Güvenli tekrar deneme:** Gönderim zaman aşımına uğrarsa önce işlemin ağa ulaşıp ulaşmadığı kontrol edilir; aynı dosya iki kez mühürlenmez.
- **Yerel makbuz:** Her mührün Stellar kaydı `makbuzlar/` klasörüne kopyalanır. Testnet yılda 2–4 kez sıfırlanır; makbuzlar kanıtın kaybolmasını önler.

## Doğrulama örnekleri

```
npm.cmd run dogrula -- olcumler/2026-11-29/14.jsonl
npm.cmd run dogrula -- alarmlar/2026-11-29T14-35-02_51234_alarm_yuksek.json
```

## Otomatik çalıştırma (Görev Zamanlayıcı)

Yönetici PowerShell'de, kayıt klasörünüz `C:\stellar\stellar-cihaz-kayit` ise (kendi klasörünüze göre değiştirin):

```
$eylem = New-ScheduledTaskAction -Execute "C:\Program Files\nodejs\node.exe" -Argument "5-topla.js" -WorkingDirectory "C:\stellar\stellar-cihaz-kayit"
$tetik = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$ayar  = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 4)
Register-ScheduledTask -TaskName "Stellar Termolog Mühür" -Action $eylem -Trigger $tetik -Settings $ayar -User "SYSTEM" -RunLevel Highest
```

Durdurmak için: `Unregister-ScheduledTask -TaskName "Stellar Termolog Mühür"`

## Çalışan bir kurulumu güncelleme (Windows)

1. GitHub'dan ZIP'i indirin (**Code → Download ZIP**) ve sunucuda boş bir klasöre çıkarın. Mevcut kayıt klasörünün üstüne çıkarmayın.
2. `araclar\windows\sunucu-guncelleme\GUNCELLE.bat` dosyasına sağ tıklayıp **Yönetici olarak çalıştır** deyin.
3. Sonunda `[TAMAM] Guncelleme bitti, denetim temiz.` yazmalı.

Betik program dosyalarını yedekler, zamanlanmış görevi durdurup yeniden başlatır, doğrulama sayfasını yeniler ve tüm mühürleri denetler. Hata olursa eski sürümü geri yükler. Kayıtlara, makbuzlara ve anahtarlara dokunmaz.

## Kalite birimi / denetçi erişimi (Windows)

Kayıt sunucusuna dokunmadan doğrulama yapılabilmesi için `araclar/windows/` klasöründeki iki yardımcı kullanılır:

1. **`paylasim-guncelle.bat`** (sunucuda): Kayıtların bir kopyasını `C:\Proofwell-Denetim` klasörüne alır. Gizli dosyalar kopyalanmaz. Saatte bir çalıştırın:
   ```
   schtasks /Create /TN "Proofwell Denetim Kopyasi" /TR "C:\stellar\stellar-cihaz-kayit\paylasim-guncelle.bat" /SC HOURLY /MO 1 /ST 00:10 /RU SYSTEM /F
   ```
2. **Salt okunur paylaşım** (sunucuda, yönetici PowerShell):
   ```
   $sifre = Read-Host "Sifre" -AsSecureString
   New-LocalUser -Name "proofwell-okur" -Password $sifre -FullName "Proofwell Denetim Okuyucu" -PasswordNeverExpires
   icacls "C:\Proofwell-Denetim" /grant "proofwell-okur:(OI)(CI)RX"
   New-SmbShare -Name "ProofwellDenetim" -Path "C:\Proofwell-Denetim" -ReadAccess "proofwell-okur"
   ```
   `docs/index.html` dosyasını `proofwell-dogrula.html` adıyla `C:\Proofwell-Denetim` içine kopyalayın.
   `npm.cmd run kontrol` çıktısındaki **Kurum hesabı** adresini (G…) onay yazısına ekleyin ve kalite birimine ayrıca (e-posta ya da kâğıt) iletin. Denetçi bu adresi doğrulama sayfasındaki alana bir kez girer; sayfa onu hatırlar. Adresi paylaşılan klasörden almak yeterli değildir, çünkü klasörü hazırlayan kişi adresi de değiştirebilir.
3. **`proofwell-denetim-kurulum.bat`** (denetçinin bilgisayarında): Başındaki `SUNUCU` ve `SUNUCU_IP` satırlarını düzenleyin ve çalıştırın. Paylaşımı P: olarak bağlar, masaüstüne doğrulama kısayolu koyar. Şifre dosyada tutulmaz.

Paylaşılan kopya değiştirilse bile doğrulama sayfası bunu yakalar; paylaşımın kendisine güvenmek gerekmez.
