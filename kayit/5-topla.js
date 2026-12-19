// ADIM 5: Termolog'dan ölçümleri toplar ve Stellar'a mühürler.
// Çalıştırma:  npm.cmd run topla
// Windows Görev Zamanlayıcı ile her 5 dakikada bir otomatik çalıştırılmak üzere tasarlandı.
//
// Her çalışmada:
//  1) Her cihazın son ölçümlerini okur; YENİ olanları saatlik dosyaya ekler:
//       olcumler/2026-11-29/14.jsonl   (her satır bir ölçüm)
//  2) Bir sensörün durumu değiştiyse (normal -> alarm_yuksek, alarm -> normal, veri_yok ...)
//     bunu ayrı bir olay dosyasına yazar:   alarmlar/2026-11-29T14-35-02_51234_alarm_yuksek.json
//  3) Mühürlenmemiş dosyaları Stellar'a mühürler:
//       - tüm olay dosyaları (hemen)
//       - saati geçmiş ölçüm dosyaları (saatlik)
//     Ağ hatası olursa bir sonraki çalışmada kendiliğinden tekrar dener.
//
// Mühürlenmiş bir dosyaya bir daha DOKUNULMAZ. Geç gelen ölçüm olursa ayrı bir "-gec" dosyasına yazılır.
//
// Sürüm 0.3 ile eklenenler:
//  - Hiç ölçüm gelmeyen saatler de boş kayıt olarak mühürlenir (boşluklar görünür olur).
//  - Her dosyaya mühürden önce bir kapanış satırı eklenir: rastgele tuz, saatlik
//    beklenen/gelen ölçüm sayısı ve bir önceki mühüre bağlantı (zincir).

import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { gunluk, muhurle, defterOku, goreceYol, turkiyeSaati } from "./ortak.js";
import { ayarOku, termologGetirBekleyerek, TermologHatasi } from "./termolog.js";

const DURDURMA_DOSYASI = "DURDURULDU.txt";
const DURUM_DOSYASI = "son-durum.json"; // Her sensörün en son görülen ölçüm zamanı ve durumu
const OLCUM_KLASORU = "olcumler";
const OLAY_KLASORU = "alarmlar";
const CALISMA_KIMLIGI = turkiyeSaati().replace(/[-:]/g, "").replace("T", "-"); // örn. 20261129-143500

// --- 0) Güvenlik freni: anahtar/IP hatası alındıysa elle müdahale edilene kadar çalışma ---
if (fs.existsSync(DURDURMA_DOSYASI)) {
  console.log(`Program durdurulmuş durumda. Nedeni ${DURDURMA_DOSYASI} dosyasında.`);
  console.log("Sorunu çözdükten sonra bu dosyayı silin.");
  process.exit(1);
}

const ayar = ayarOku();
const sonDurum = fs.existsSync(DURUM_DOSYASI) ? JSON.parse(fs.readFileSync(DURUM_DOSYASI, "utf8")) : {};
const muhurluler = new Set(defterOku().map((k) => k.dosya));

let yeniOlcum = 0;
let yeniOlay = 0;

// --- 1 ve 2) Ölçümleri topla, durum değişimlerini yakala ---
for (const cihaz of ayar.cihazlar) {
  let veri;
  try {
    veri = await termologGetirBekleyerek(`/cihazlar/${cihaz.cihaz_anahtari}`, ayar.apiAnahtari);
  } catch (hata) {
    if (hata instanceof TermologHatasi && hata.kaliciMi) {
      // Tekrar denemek IP engeline yol açar: kendimizi durduruyoruz
      fs.writeFileSync(
        DURDURMA_DOSYASI,
        `${turkiyeSaati()} Termolog erişim hatası: ${hata.message}\n` +
          "Anahtar veya izinli IP ayarını kontrol edin. Sorunu çözünce bu dosyayı silin.\n"
      );
      gunluk(`DURDURULDU: Termolog erişim hatası (${hata.message}). Ayrıntı: ${DURDURMA_DOSYASI}`);
      process.exit(1);
    }
    gunluk(`Cihaz ${cihaz.seri_no} okunamadı, sonraki çalışmada denenecek: ${hata.message}`);
    continue;
  }

  for (const s of veri.sensorler || []) {
    const anahtar = `${cihaz.cihaz_anahtari}:${s.id}`;
    const onceki = sonDurum[anahtar];

    const satir = {
      cihaz: cihaz.cihaz_anahtari,
      seri_no: veri.seri_no,
      sensor_id: s.id,
      ad: s.ad,
      tip: s.tip,
      birim: s.birim,
      deger: s.deger,
      zaman: s.zaman,
      durum: s.durum,
      en_kucuk: s.en_kucuk,
      en_buyuk: s.en_buyuk,
    };

    // Yeni bir ölçüm mü? (zaman değiştiyse yenidir)
    if (s.zaman && (!onceki || onceki.zaman !== s.zaman)) {
      const gun = s.zaman.slice(0, 10); // 2026-11-29
      const saat = s.zaman.slice(11, 13); // 14
      let hedef = path.join(OLCUM_KLASORU, gun, `${saat}.jsonl`);
      if (muhurluler.has(goreceYol(hedef))) {
        // O saatin dosyası mühürlenmiş: ona dokunmuyoruz, ayrı dosyaya yazıyoruz
        hedef = path.join(OLCUM_KLASORU, gun, `${saat}-gec-${CALISMA_KIMLIGI}.jsonl`);
      }
      fs.mkdirSync(path.dirname(hedef), { recursive: true });
      fs.appendFileSync(hedef, JSON.stringify(satir) + "\n");
      yeniOlcum++;
    }

    // Durum değişti mi? (İlk kez görülen sensör "normal" ise olay sayılmaz)
    const durumDegisti = onceki ? onceki.durum !== s.durum : s.durum !== "normal";
    if (durumDegisti) {
      const olay = {
        olay: "durum_degisti",
        onceki_durum: onceki ? onceki.durum : null,
        yeni_durum: s.durum,
        tespit_zamani: turkiyeSaati() + "+03:00",
        olcum: satir,
      };
      const zamanEtiketi = (s.zaman || turkiyeSaati()).slice(0, 19).replace(/:/g, "-");
      const olayDosyasi = path.join(OLAY_KLASORU, `${zamanEtiketi}_${s.id}_${s.durum}.json`);
      fs.mkdirSync(OLAY_KLASORU, { recursive: true });
      fs.writeFileSync(olayDosyasi, JSON.stringify(olay, null, 2));
      gunluk(`DURUM DEĞİŞTİ: ${s.ad} (${s.id}) ${olay.onceki_durum ?? "-"} -> ${s.durum}, değer: ${s.deger ?? "-"} ${s.birim || ""}`);
      yeniOlay++;
    }

    sonDurum[anahtar] = { zaman: s.zaman, durum: s.durum, ad: s.ad };
  }
}

fs.writeFileSync(DURUM_DOSYASI, JSON.stringify(sonDurum, null, 2));

// --- 3) Mühürlenmemiş dosyaları mühürle ---
function dosyalariListele(klasor, uzanti) {
  if (!fs.existsSync(klasor)) return [];
  return fs
    .readdirSync(klasor, { recursive: true })
    .map((d) => path.join(klasor, String(d)))
    .filter((d) => d.endsWith(uzanti) && fs.statSync(d).isFile())
    .sort();
}

const simdikiSaat = turkiyeSaati().slice(0, 13); // 2026-11-29T14

// --- 3a) VERİ GELMEYEN SAATLER: Hiç ölçüm gelmeyen saat de kayıt altına alınır ---
// Toplayıcı ya da Termolog kesintiye uğradıysa o saatin dosyası hiç oluşmaz. Bunu sessizce
// geçmek yerine, o saat için boş bir dosya açıp "0 ölçüm geldi" diye mühürlüyoruz.
// Böylece denetçi, kayıtlardaki boşlukları da zincirde görür.
const SAATLIK_DOSYA = /^olcumler\/(\d{4}-\d{2}-\d{2})\/(\d{2})\.jsonl$/;
function saatEkle(anahtar, n) {
  return new Date(new Date(anahtar + ":00:00Z").getTime() + n * 3600e3).toISOString().slice(0, 13);
}
function saatDosyasi(anahtar) {
  return path.join(OLCUM_KLASORU, anahtar.slice(0, 10), `${anahtar.slice(11, 13)}.jsonl`);
}
{
  const saatAnahtari = (d) => {
    const m = d.match(SAATLIK_DOSYA);
    return m ? `${m[1]}T${m[2]}` : null;
  };
  // Başlangıç: en son mühürlenmiş saat; hiç yoksa en eski ölçüm dosyası
  const muhurluSaatler = defterOku().map((k) => saatAnahtari(k.dosya)).filter(Boolean).sort();
  const dosyaSaatleri = dosyalariListele(OLCUM_KLASORU, ".jsonl").map((d) => saatAnahtari(goreceYol(d))).filter(Boolean).sort();
  const baslangic = muhurluSaatler.at(-1) ?? dosyaSaatleri[0];
  if (baslangic) {
    let saat = saatEkle(baslangic, 1);
    for (let i = 0; saat < simdikiSaat && i < 24 * 31; i++, saat = saatEkle(saat, 1)) {
      const dosya = saatDosyasi(saat);
      if (!fs.existsSync(dosya) && !muhurluler.has(goreceYol(dosya))) {
        fs.mkdirSync(path.dirname(dosya), { recursive: true });
        fs.writeFileSync(dosya, "");
        gunluk(`VERİ GELMEYEN SAAT: ${saat}:00 için ölçüm yok; boş kayıt olarak mühürlenecek.`);
      }
    }
  }
}

// --- 3b) Kapanış bilgisi: tuz, saatlik sayım ve önceki mühüre bağlantı (zincir) ---
// Mühürden hemen önce dosyaya eklenir; parmak izi bu bilgiyi de kapsar.
//  - tuz: rastgele 32 bayt. Ölçüm değerleri tahmin edilerek parmak izi bulunamasın diye.
//  - ozet: her sensör için beklenen (5 dakikada bir = 12) ve gelen ölçüm sayısı.
//  - onceki_muhur: bir önceki mührün dosyası, parmak izi ve işlem kimliği.
//    Her mühür bir öncekine bağlandığı için araya kayıt eklenemez, aradan kayıt çıkarılamaz.
const BEKLENEN_SAATLIK = 12;

function oncekiMuhur() {
  const defter = defterOku();
  const son = defter[defter.length - 1];
  return son ? { dosya: son.dosya, parmakIzi: son.parmakIzi, islemKimligi: son.islemKimligi } : null;
}

function kapanisEkle(dosya) {
  const tuz = randomBytes(32).toString("hex");
  const kapanis = turkiyeSaati() + "+03:00";

  if (dosya.endsWith(".json")) {
    const olay = JSON.parse(fs.readFileSync(dosya, "utf8"));
    if (olay.muhur_bilgisi) return; // Daha önce eklenmiş (önceki deneme başarısız olmuş)
    olay.muhur_bilgisi = { surum: 3, tuz, onceki_muhur: oncekiMuhur(), kapanis_zamani: kapanis };
    fs.writeFileSync(dosya, JSON.stringify(olay, null, 2));
    return;
  }

  const icerik = fs.readFileSync(dosya, "utf8");
  if (icerik.includes('"kayit":"muhur_bilgisi"')) return;
  const satirlar = icerik.split("\n").filter(Boolean).map((s) => JSON.parse(s));
  const gec = path.basename(dosya).includes("-gec-");

  const bilgi = { kayit: "muhur_bilgisi", surum: 3 };
  if (!gec) {
    const gun = path.basename(path.dirname(dosya));
    const saat = `${gun}T${path.basename(dosya).slice(0, 2)}`;
    const sensorler = new Map();
    for (const anahtar of Object.keys(sonDurum)) {
      sensorler.set(anahtar, { sensor: anahtar, ad: sonDurum[anahtar].ad ?? null, zamanlar: new Set() });
    }
    for (const s of satirlar) {
      const anahtar = `${s.cihaz}:${s.sensor_id}`;
      if (!sensorler.has(anahtar)) sensorler.set(anahtar, { sensor: anahtar, ad: s.ad, zamanlar: new Set() });
      const kayit = sensorler.get(anahtar);
      kayit.ad = kayit.ad ?? s.ad;
      kayit.zamanlar.add(s.zaman);
    }
    const liste = [...sensorler.values()].map((k) => ({
      sensor: k.sensor,
      ad: k.ad,
      beklenen: BEKLENEN_SAATLIK,
      gelen: k.zamanlar.size,
      eksik: Math.max(0, BEKLENEN_SAATLIK - k.zamanlar.size),
    }));
    bilgi.saat = `${saat}:00–${saatEkle(saat, 1).slice(11, 13)}:00 (Türkiye saati)`;
    bilgi.ozet = {
      beklenen_toplam: liste.reduce((a, k) => a + k.beklenen, 0),
      gelen_toplam: liste.reduce((a, k) => a + Math.min(k.gelen, k.beklenen), 0),
      sensorler: liste,
    };
  } else {
    bilgi.gec_gelen_olcumler = satirlar.length;
  }
  bilgi.tuz = tuz;
  bilgi.onceki_muhur = oncekiMuhur();
  bilgi.kapanis_zamani = kapanis;
  fs.appendFileSync(dosya, JSON.stringify(bilgi) + "\n");
}

const muhurlenecekler = [
  // Olay dosyaları: hemen
  ...dosyalariListele(OLAY_KLASORU, ".json").map((d) => ({ dosya: d, tur: "durum-degisimi" })),
  // Ölçüm dosyaları: saati geçmiş olanlar
  ...dosyalariListele(OLCUM_KLASORU, ".jsonl")
    .filter((d) => {
      const gun = path.basename(path.dirname(d)); // 2026-11-29
      const saat = path.basename(d).slice(0, 2); // 14
      return `${gun}T${saat}` < simdikiSaat || path.basename(d).includes("-gec-");
    })
    .map((d) => ({ dosya: d, tur: "saatlik" })),
].filter((m) => !muhurluler.has(goreceYol(m.dosya)));

// Önceki çalışmada kapanış satırı eklenmiş ama mühürlenememiş dosya varsa önce o mühürlenir.
// Kapanış satırı o anki son mührü gösterir; araya başka bir mühür girerse zincir kopuk görünür.
function kapanisVar(dosya) {
  try {
    const icerik = fs.readFileSync(dosya, "utf8");
    return dosya.endsWith(".json") ? !!JSON.parse(icerik).muhur_bilgisi : icerik.includes('"kayit":"muhur_bilgisi"');
  } catch {
    return false;
  }
}
const bekleyenler = muhurlenecekler.filter((m) => kapanisVar(m.dosya));
const yeniler = muhurlenecekler.filter((m) => !kapanisVar(m.dosya));
const sira = [...bekleyenler, ...yeniler];
if (bekleyenler.length > 1) {
  // break nedeniyle normalde en fazla bir tane olur. Birden fazlaysa hangisinin önce
  // gelmesi gerektiği bilinemez; zincir denetimi bunu gösterecektir.
  gunluk(`UYARI: Kapanışı eklenmiş ama mühürlenmemiş ${bekleyenler.length} dosya var.`);
}

let muhurSayisi = 0;
for (const m of sira) {
  try {
    kapanisEkle(m.dosya);
    const { islemKimligi } = await muhurle(m.dosya, m.tur);
    gunluk(`MÜHÜRLENDİ (${m.tur}): ${goreceYol(m.dosya)} -> ${islemKimligi}`);
    muhurSayisi++;
  } catch (hata) {
    gunluk(`Mühürlenemedi, sonraki çalışmada denenecek: ${goreceYol(m.dosya)} (${hata.message})`);
    break; // Ağ sorunu varsa diğerlerini de zorlamayalım
  }
}

gunluk(`Çalışma bitti: ${yeniOlcum} yeni ölçüm, ${yeniOlay} durum değişimi, ${muhurSayisi} mühür.`);
