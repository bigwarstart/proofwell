# Proofwell

**Değiştirilemeyen ortam kayıtları, Stellar üzerinde mühürlü.**
Proofwell, sıcaklık ve nem kayıtlarının sonradan değiştirilmediğini ve hiçbir saatin eksik olmadığını herkesin bağımsız olarak doğrulayabilmesini sağlar.

[English → README.md](README.md) · [Doğrulama sayfası](https://bigwarstart.github.io/proofwell/) · Lisans: MIT

---

## Sorun

Hastaneler, eczaneler, laboratuvarlar, soğuk zincir depoları ve veri merkezleri ortam kayıtlarının gerçek olduğunu kanıtlamak zorundadır. Bu kayıtlar çoğu zaman işletmenin kendisinin değiştirebildiği bir tabloda ya da üretici bulutunda durur. Denetçi *"Bu ölçümlerin sonradan düzeltilmediğini nereden bileyim?"* diye sorduğunda doğrulanabilir bir cevap yoktur.

## Nasıl çalışır?

1. **Toplama:** Kayıt programı 5 dakikada bir sensörleri üreticinin resmi API'si üzerinden okur ve her ölçümü saatlik dosyaya ekler (`olcumler/2026-12-01/14.jsonl`).
2. **Saati kapatma:** Saat bitince dosyaya bir kapanış satırı eklenir. Bu satırda her sensör için beklenen ve gelen ölçüm sayısı, rastgele 32 baytlık tuz ve bir önceki mührün parmak izi yer alır. Hiç veri gelmeyen saatler de kapatılıp mühürlenir; böylece boşluklar görünür kalır.
3. **Mühürleme:** Dosyanın SHA-256 parmak izi, değersiz bir Stellar işleminin memo alanına yazılır. **Kurumdan yalnızca parmak izi çıkar; ölçümlerin kendisi hiçbir yere gönderilmez.**
4. **Makbuz:** İmzalı işlem `makbuzlar/` klasörüne kaydedilir. Test ağı sıfırlansa bile kanıt kaybolmaz.
5. **Doğrulama:** Kayıtların bir kopyasına sahip olan herkes doğrulama sayfasını açar, klasörü seçer ve her saatin mührüyle hâlâ aynı olup olmadığını dosya dosya görür.

Her mühür bir öncekine bağlıdır. Değiştirilen, araya eklenen ya da çıkarılan bir dosya zinciri koparır. Kayıtları tutan kişi bile geçmişi yeniden yazamaz, çünkü Stellar'daki bir mühür sonradan değiştirilemez.

## Doğrulama sayfası neyi kontrol eder?

[`docs/index.html`](docs/index.html) tarayıcıda çalışan tek bir HTML dosyasıdır. Dosyalar hiçbir yere yüklenmez.

| Kontrol | Nasıl |
|---|---|
| Parmak izi | Her dosyanın SHA-256 özeti yerelde hesaplanır |
| Mühür | Makbuzdaki imzalı işlem açılır; işlem kimliği yeniden hesaplanır, Ed25519 imzası doğrulanır, imzalayanın kurumun hesabı olduğu kontrol edilir, memo ile dosyanın parmak izi karşılaştırılır |
| Defter | `muhurlenenler.json` bir dosya yolu için farklı bir parmak izi gösteriyorsa, makbuz eşleşse bile dosya değiştirilmiş sayılır |
| Zincir | Her kapanış satırı bir önceki mührün parmak izini göstermelidir |
| Boşluk | İlk ve son saat arasındaki her saatin mühürlü dosyası olmalıdır |
| Ağ | Stellar ağına (Horizon) ulaşabiliyorsa her mührü (memo ve imzalayan hesap) canlı kayıtla karşılaştırır, saati kapandıktan 2 saatten uzun süre sonra mühürlenen dosyaları ve seçilen kayıtlardan daha yeni mühürleri bildirir; ulaşamıyorsa stellar.expert bağlantısı verir |

Gizli dosyalar (`anahtar.json`, `termolog.json`) seçilse bile okunmaz.

**Kurumun hesabını girin.** Herkes kendi anahtarıyla geçerli görünen bir makbuz imzalayabilir. Bu yüzden sayfa yalnızca kurumun Stellar hesabının (`G…`) imzaladığı makbuzlara tam güvenir. Adresi doğrulanan kayıtlardan değil, kurumun onay yazısından alın ve sayfadaki alana girin (ya da sayfayı `index.html#hesap=G…` olarak açın). Adres girilmezse sayfa makbuzları hangi hesapların imzaladığını gösterir ve tam "doğrulandı" sonucu vermez. Kayıt sunucusunda `npm run kontrol` bu adresi yazdırır.

**Sınır:** Çevrimdışıyken sayfa *en son* saatlerin silinip silinmediğini anlayamaz, çünkü her mühür yalnızca bir öncekini gösterir. Çevrimiçi kontrol, hesabın Stellar'daki en yeni mühürleriyle karşılaştırarak bu açığı kapatır.

**Hemen deneyin:** [Canlı doğrulama sayfasını](https://bigwarstart.github.io/proofwell/) (ya da çevrimdışı `docs/index.html` dosyasını) açın, **Örnek veriyle dene**'ye, ardından **Değiştirilmiş hali göster**'e basın. Tek bir ölçümün değiştirilmesinin nasıl yakalandığını görürsünüz. [`ornek-veri`](ornek-veri) klasörünü (sentetik veri) de seçebilirsiniz.

## Pilot durumu

**29 Kasım 2026'dan** beri İzmir'de özel bir hastanenin sistem odasında çalışıyor (kurum adı anlaşma gereği paylaşılmıyor):

- Her saat bir mühürlü dosya, **boşluk yok**, her mühür Stellar test ağında doğrulandı
- Kalite birimi, kayıt sunucusuna erişmeden kendi bilgisayarından salt okunur paylaşım üzerinden doğrulama yapıyor
- Bu depoda yalnızca sentetik örnek veri var; kurum verisi yayımlanmaz

## Depo yapısı

| Klasör | İçerik |
|---|---|
| [`kayit/`](kayit) | Kayıt programı (Node.js): ölçümleri toplar, saatleri kapatır, Stellar'a mühürler, zinciri denetler |
| [`dogrulama/`](dogrulama) | Doğrulama sayfasının kaynağı, derleme betiği, testler ve örnek veri üreticisi |
| [`docs/`](docs) | Derlenmiş doğrulama sayfası (`index.html`); GitHub Pages ya da çevrimdışı kullanım için hazır |
| [`ornek-veri/`](ornek-veri) | Doğrulamayı denemek için sentetik kayıtlar ve makbuzlar |
| [`araclar/windows/`](araclar/windows) | Windows yardımcıları: saatlik salt okunur denetim kopyası, denetçi bilgisayarı için tek tık kurulum, sunucu güncelleme aracı |
| [`prd/`](prd) | Ürün gereksinimleri belgesi v2.1, İngilizce ([PDF](prd/PRD-v2.1-EN.pdf)) |

## Kayıt programını çalıştırma

Gerekenler: Windows ya da Linux, Node.js 20+, API erişimi olan bir Termolog hesabı. Ayrıntılı kılavuz: [`kayit/BENIOKU.md`](kayit/BENIOKU.md).

```bash
cd kayit
npm install
npm run hesap           # Stellar test hesabı açar (bir kez)
npm run termolog-ayar   # Termolog API anahtarını kaydeder, cihazları bulur (bir kez)
npm run topla           # toplar ve mühürler; 5 dakikada bir zamanlanmalı
npm run kontrol         # tüm defteri denetler: değişen/kayıp dosya, zincir, boşluk
```

Windows'ta PowerShell betik izni yoksa `npm` yerine `npm.cmd` yazın.

İlk desteklenen veri kaynağı Termolog'dur. Kayıt programı, başka sensör üreticilerinin ayrı modüller olarak eklenebileceği şekilde tasarlanmıştır.

## Doğrulama sayfasını derleme

```bash
cd dogrulama
npm install
npm test        # doğrulama mantığı testleri (değişiklik, boşluk, bozuk makbuz)
npm run derle   # ../docs/index.html dosyasını yazar
```

## Güvenlik ve gizlilik

- Blokzincire yalnızca SHA-256 parmak izleri yazılır. Tuz sayesinde ölçümler parmak izinden tahmin edilemez.
- Hasta ya da kişisel veri işlenmez.
- `anahtar.json` (Stellar gizli anahtarı) ve `termolog.json` (API anahtarı) `.gitignore` ile dışarıda tutulur; asla paylaşılmamalıdır.
- Bu aşamada yalnızca test ağı kullanılır: gerçek para yok, ödeme yok.

## Yol haritası

| Aşama | Kapsam |
|---|---|
| Şimdi (v0.3) | Saatlik mühür, zincir, boşluk tespiti, yerel makbuz, tarayıcıda doğrulama, salt okunur denetim paylaşımı |
| Sıradaki | İkinci pilot kurum, dış kalite denetçisi testi, Türkçe/İngilizce kılavuzlar |
| Build | Windows kurulum paketi ve hizmeti, grafikli canlı panel, eşik ve "veri gelmiyor" uyarıları (e-posta/Telegram), her uyarının mühürlü müdahale kaydı, denetim paketi çıktısı, başka sensör üreticileri, ana ağ (mainnet) |

## Lisans

MIT © 2026 Fatih Koçan
