// ADIM 3: Bir dosyanın, mühürlendiği günden beri değişip değişmediğini kontrol eder.
// Çalıştırma:  npm.cmd run dogrula -- ornek-kayitlar/DEMO-001.txt
//              npm.cmd run dogrula -- olcumler/2026-11-29/14.jsonl
//
// İşlem kimliği verilmezse muhurlenenler.json defterinde aranır.
// İsterseniz kimliği elle de verebilirsiniz:
//   npm.cmd run dogrula -- <dosya> <işlem kimliği>
//
// Testnet sıfırlanıp işlem ağda bulunamazsa, makbuzlar/ klasöründeki yerel kopya ile karşılaştırılır.

import fs from "node:fs";
import path from "node:path";
import { parmakIzi, defterOku, goreceYol, islemiGetir, makbuzOku, ANAHTAR_DOSYASI } from "./ortak.js";

const dosya = process.argv[2];
let islemKimligi = process.argv[3];

if (!dosya) {
  console.error("Kullanım:  npm.cmd run dogrula -- <dosya> [işlem kimliği]");
  process.exit(1);
}
if (!fs.existsSync(dosya)) {
  console.error("Dosya bulunamadı:", dosya);
  process.exit(1);
}

if (!islemKimligi) {
  const defter = defterOku();
  // Önce tam yolla ara; eski kayıtlarda yalnızca dosya adı tutulduğu için sonra adla ara
  const kayit =
    defter.findLast((k) => k.dosya === goreceYol(dosya)) ||
    defter.findLast((k) => k.dosya === path.basename(dosya));
  if (!kayit) {
    console.error("Bu dosya için defterde mühür bulunamadı. İşlem kimliğini elle verin.");
    process.exit(1);
  }
  islemKimligi = kayit.islemKimligi;
}

// 1) Dosyanın BUGÜNKÜ parmak izini hesapla
const simdikiIz = parmakIzi(dosya);

// 2) Zincirdeki işlemi getir (bulunamazsa yerel makbuza bak)
let zincirdekiIz, muhurTarihi, kaynak;
let islem;
try {
  islem = await islemiGetir(islemKimligi);
} catch (hata) {
  console.error("Stellar ağına bağlanılamadı:", hata.message);
}
if (islem) {
  if (islem.memo_type !== "hash" || !islem.successful) {
    console.error("Bu işlem başarılı bir parmak izi (hash memo) içermiyor.");
    process.exit(1);
  }
  let kurumHesabi = null;
  try { kurumHesabi = JSON.parse(fs.readFileSync(ANAHTAR_DOSYASI, "utf8")).acik; } catch {}
  if (kurumHesabi && islem.source_account !== kurumHesabi) {
    console.error(`[UYARI] Bu işlem kurumun hesabından (${kurumHesabi}) değil, ${islem.source_account} hesabından atılmış.`);
    process.exit(2);
  }
  zincirdekiIz = Buffer.from(islem.memo, "base64");
  muhurTarihi = islem.created_at;
  kaynak = "Stellar testnet (canlı)";
} else {
  const makbuz = makbuzOku(islemKimligi);
  if (!makbuz) {
    console.error("İşlem ağda bulunamadı ve yerel makbuz da yok:", islemKimligi);
    process.exit(1);
  }
  zincirdekiIz = Buffer.from(makbuz.memo_hex, "hex");
  muhurTarihi = makbuz.kapanis_zamani;
  kaynak = "YEREL MAKBUZ (işlem ağda bulunamadı; testnet sıfırlanmış olabilir)";
}

// 3) Dosyadaki kapanış bilgisini oku (sürüm 0.3 ve sonrası)
let bilgi = null;
try {
  if (dosya.endsWith(".jsonl")) {
    const son = fs.readFileSync(dosya, "utf8").trim().split("\n").at(-1);
    const satir = son ? JSON.parse(son) : null;
    if (satir?.kayit === "muhur_bilgisi") bilgi = satir;
  } else if (dosya.endsWith(".json")) {
    bilgi = JSON.parse(fs.readFileSync(dosya, "utf8")).muhur_bilgisi ?? null;
  }
} catch {
  // Okunamayan dosya: sadece parmak izi karşılaştırması yapılır
}

// 4) Sonuç
console.log("Dosya:            ", dosya);
console.log("Kaynak:           ", kaynak);
console.log("Mühür tarihi:     ", muhurTarihi, "(UTC; Türkiye saati +3)");
console.log("Zincirdeki iz:    ", zincirdekiIz.toString("hex"));
console.log("Dosyanın izi:     ", simdikiIz.toString("hex"));
console.log(`İşlem:             https://stellar.expert/explorer/testnet/tx/${islemKimligi}`);
if (bilgi?.ozet) {
  console.log("Saat:             ", bilgi.saat);
  console.log("Ölçüm sayısı:     ", `${bilgi.ozet.gelen_toplam} / ${bilgi.ozet.beklenen_toplam} (gelen / beklenen)`);
  for (const s of bilgi.ozet.sensorler) {
    console.log(`   - ${s.ad ?? s.sensor}: ${s.gelen} / ${s.beklenen}${s.eksik ? `  (${s.eksik} eksik)` : ""}`);
  }
}
if (bilgi) {
  console.log("Önceki mühür:     ", bilgi.onceki_muhur ? bilgi.onceki_muhur.islemKimligi : "(zincirin ilk halkası)");
}
console.log();

if (zincirdekiIz.equals(simdikiIz)) {
  console.log("[TAMAM] KAYIT DEĞİŞMEMİŞ. Dosya, mühürlendiği andaki haliyle birebir aynı.");
  if (bilgi?.ozet && bilgi.ozet.gelen_toplam < bilgi.ozet.beklenen_toplam) {
    console.log("[BİLGİ] Bu saatte beklenenden az ölçüm gelmiş; eksik ölçümler mühür içinde kayıtlı.");
  }
  if (!islem) console.log("[UYARI] Karşılaştırma yerel makbuzla yapıldı; ağdan bağımsız doğrulama yapılamadı.");
} else {
  console.log("[UYARI] KAYIT DEĞİŞTİRİLMİŞ! Dosya, mühürlendikten sonra değiştirilmiş.");
  process.exitCode = 2;
}
