// ADIM 6: Tüm mühür defterini baştan sona denetler.
// Çalıştırma:  npm.cmd run kontrol                (yalnızca bu bilgisayardaki dosyalar)
//              npm.cmd run kontrol -- --cevrimici   (ayrıca her işlemi Stellar'dan kontrol eder
//                                                    ve eksik yerel makbuzları tamamlar)
//
// Denetlenenler:
//  1) Her mühürlü dosya hâlâ duruyor mu ve parmak izi defterdekiyle aynı mı?
//  2) Zincir sağlam mı? (Sürüm 0.3 sonrası her dosya bir önceki mühürü gösterir)
//  3) Saatlik kayıtlarda boşluk var mı, saatlerde kaç ölçüm beklendi / geldi?
//  4) (--cevrimici) Stellar'daki işlem memo'su defterle aynı mı? Yerel makbuz var mı?

import fs from "node:fs";
import path from "node:path";
import { parmakIzi, defterOku, islemiGetir, makbuzOku, makbuzKaydet, ANAHTAR_DOSYASI } from "./ortak.js";

const cevrimici = process.argv.includes("--cevrimici");
// Kurumun hesabı (yalnızca açık anahtar okunur). Mühürler bu hesaptan atılmış olmalı.
let kurumHesabi = null;
try {
  kurumHesabi = JSON.parse(fs.readFileSync(ANAHTAR_DOSYASI, "utf8")).acik || null;
} catch {
  // anahtar.json yoksa hesap karşılaştırması yapılmaz
}
const defter = defterOku();
if (!defter.length) {
  console.log("Defter boş: henüz mühür yok.");
  process.exit(0);
}

function dosyaBul(kayit) {
  if (fs.existsSync(kayit.dosya)) return kayit.dosya;
  const ornek = path.join("ornek-kayitlar", kayit.dosya); // Sürüm 0.1 kayıtları yalnızca dosya adını tutardı
  return fs.existsSync(ornek) ? ornek : null;
}

function muhurBilgisi(dosya) {
  try {
    if (dosya.endsWith(".jsonl")) {
      const satir = JSON.parse(fs.readFileSync(dosya, "utf8").trim().split("\n").at(-1) || "null");
      return satir?.kayit === "muhur_bilgisi" ? satir : null;
    }
    if (dosya.endsWith(".json")) return JSON.parse(fs.readFileSync(dosya, "utf8")).muhur_bilgisi ?? null;
  } catch {
    // okunamadı
  }
  return null;
}

const sayac = { tamam: 0, degismis: 0, kayip: 0, zincirSaglam: 0, zincirKopuk: 0, zincirOncesi: 0,
  agTamam: 0, agFarkli: 0, agYok: 0, makbuzVar: 0, makbuzEklendi: 0 };
const sorunlar = [];
let beklenen = 0, gelen = 0;

for (let i = 0; i < defter.length; i++) {
  const k = defter[i];
  const dosya = dosyaBul(k);

  // 1) Dosya ve parmak izi
  if (!dosya) {
    sayac.kayip++;
    sorunlar.push(`DOSYA YOK: ${k.dosya} (mühür: ${k.islemKimligi})`);
  } else if (parmakIzi(dosya).toString("hex") === k.parmakIzi) {
    sayac.tamam++;
  } else {
    sayac.degismis++;
    sorunlar.push(`DEĞİŞTİRİLMİŞ: ${k.dosya}`);
  }

  // 2) Zincir
  const bilgi = dosya ? muhurBilgisi(dosya) : null;
  if (!bilgi) {
    sayac.zincirOncesi++;
  } else {
    const onceki = defter[i - 1];
    const gosterilen = bilgi.onceki_muhur;
    const dogru = onceki
      ? gosterilen && gosterilen.islemKimligi === onceki.islemKimligi && gosterilen.parmakIzi === onceki.parmakIzi
      : gosterilen === null;
    if (dogru) sayac.zincirSaglam++;
    else {
      sayac.zincirKopuk++;
      sorunlar.push(`ZİNCİR KOPUK: ${k.dosya} bir önceki mühürü doğru göstermiyor`);
    }
    if (bilgi.ozet) {
      beklenen += bilgi.ozet.beklenen_toplam;
      gelen += bilgi.ozet.gelen_toplam;
    }
  }

  // 4) Ağ ve makbuz
  if (makbuzOku(k.islemKimligi)) sayac.makbuzVar++;
  if (cevrimici && !k.islemKimligi.startsWith("SAHTE-")) {
    let islem = null;
    try {
      islem = await islemiGetir(k.islemKimligi);
    } catch (hata) {
      console.error("Stellar ağına bağlanılamadı:", hata.message);
      process.exit(1);
    }
    if (!islem) {
      sayac.agYok++;
      sorunlar.push(`AĞDA YOK: ${k.islemKimligi} (testnet sıfırlanmış olabilir; yerel makbuz ${makbuzOku(k.islemKimligi) ? "var" : "YOK"})`);
    } else if (islem.successful && islem.memo_type === "hash" &&
               Buffer.from(islem.memo, "base64").toString("hex") === k.parmakIzi &&
               (!kurumHesabi || islem.source_account === kurumHesabi)) {
      sayac.agTamam++;
      if (!makbuzOku(k.islemKimligi)) {
        await makbuzKaydet(k.islemKimligi);
        if (makbuzOku(k.islemKimligi)) { sayac.makbuzEklendi++; sayac.makbuzVar++; }
      }
    } else {
      sayac.agFarkli++;
      sorunlar.push(`AĞ KAYDI FARKLI: ${k.islemKimligi} defterdeki parmak izi ya da kurumun hesabıyla eşleşmiyor`);
    }
  }
}

// 3) Saatlik boşluklar (mühürlü ilk ve son saat arasında defterde olmayan saatler)
const SAATLIK = /^olcumler\/(\d{4}-\d{2}-\d{2})\/(\d{2})\.jsonl$/;
const saatler = defter.map((k) => k.dosya.match(SAATLIK)).filter(Boolean).map((m) => `${m[1]}T${m[2]}`).sort();
const bosluklar = [];
if (saatler.length) {
  const kume = new Set(saatler);
  const ekle = (s) => new Date(new Date(s + ":00:00Z").getTime() + 3600e3).toISOString().slice(0, 13);
  for (let s = saatler[0]; s <= saatler.at(-1); s = ekle(s)) if (!kume.has(s)) bosluklar.push(s);
}

// Rapor
console.log("MÜHÜR DEFTERİ DENETİMİ");
console.log("======================");
if (kurumHesabi) console.log(`Kurum hesabı:                ${kurumHesabi}  (denetçi doğrulama sayfasına bunu girer)`);
console.log(`Toplam mühür:                ${defter.length}`);
console.log(`Dosya sağlam:                ${sayac.tamam}`);
console.log(`Dosya değiştirilmiş:         ${sayac.degismis}`);
console.log(`Dosya kayıp:                 ${sayac.kayip}`);
console.log(`Zincir bağlantısı sağlam:    ${sayac.zincirSaglam}`);
console.log(`Zincir kopuk:                ${sayac.zincirKopuk}`);
console.log(`Zincir öncesi (eski sürüm):  ${sayac.zincirOncesi}`);
if (saatler.length) {
  console.log(`Saatlik kayıt aralığı:       ${saatler[0]}:00 → ${saatler.at(-1)}:59 (Türkiye saati)`);
  console.log(`Mühürsüz saat (boşluk):      ${bosluklar.length}${bosluklar.length ? "  → " + bosluklar.slice(0, 5).join(", ") + (bosluklar.length > 5 ? " ..." : "") : ""}`);
}
if (beklenen) console.log(`Ölçüm sayısı (sürüm 0.3+):   ${gelen} / ${beklenen} (gelen / beklenen, %${((gelen / beklenen) * 100).toFixed(1)})`);
console.log(`Yerel makbuz:                ${sayac.makbuzVar} / ${defter.length}${sayac.makbuzEklendi ? `  (${sayac.makbuzEklendi} yeni eklendi)` : ""}`);
if (cevrimici) console.log(`Stellar'da doğrulanan:       ${sayac.agTamam} / ${defter.length}  (ağda yok: ${sayac.agYok}, farklı: ${sayac.agFarkli})`);
else console.log("Stellar kontrolü için:       npm.cmd run kontrol -- --cevrimici");
console.log();

if (sorunlar.length) {
  console.log("SORUNLAR:");
  for (const s of sorunlar.slice(0, 50)) console.log("  - " + s);
  if (sorunlar.length > 50) console.log(`  ... ve ${sorunlar.length - 50} sorun daha`);
}
const ciddi = sayac.degismis + sayac.kayip + sayac.zincirKopuk + sayac.agFarkli;
console.log(ciddi ? "[UYARI] Ciddi sorun bulundu, yukarıdaki listeye bakın." : "[TAMAM] Defterde değiştirilmiş, kayıp ya da kopuk kayıt yok.");
process.exitCode = ciddi ? 2 : 0;
