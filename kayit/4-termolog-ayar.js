// ADIM 4: Termolog API anahtarını kaydeder ve firmanın cihaz listesini alır (bir kez çalıştırılır).
// Çalıştırma:  npm.cmd run termolog-ayar
//
// Anahtar ekranda görünmez ve yalnızca bu bilgisayardaki termolog.json dosyasına yazılır.
// termolog.json dosyasını kimseyle paylaşmayın, GitHub'a yüklemeyin.

import fs from "node:fs";
import readline from "node:readline";
import { TERMOLOG_AYAR, termologGetir, TermologHatasi } from "./termolog.js";

// Anahtarı ekranda göstermeden sorar
function gizliSor(soru) {
  return new Promise((coz) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let soruYazildi = false;
    rl._writeToOutput = (metin) => {
      if (!soruYazildi) {
        process.stdout.write(metin);
        soruYazildi = true;
      }
    };
    rl.question(soru, (cevap) => {
      rl.close();
      process.stdout.write("\n");
      coz(cevap.trim());
    });
  });
}

let anahtar = process.env.TERMOLOG_ANAHTAR; // isteğe bağlı: ortam değişkeniyle de verilebilir
if (!anahtar) anahtar = await gizliSor("Termolog API anahtarını yapıştırıp Enter'a basın (ekranda görünmez): ");
if (!anahtar) {
  console.error("Anahtar girilmedi.");
  process.exit(1);
}

console.log("Cihaz listesi alınıyor...");
let liste;
try {
  liste = await termologGetir("/cihazlar", anahtar);
} catch (hata) {
  if (hata instanceof TermologHatasi) {
    console.error("Termolog hatası:", hata.message);
    if (hata.kod === "anahtar_gecersiz") console.error("Anahtar yanlış olabilir ya da Veri Paylaşımı kapalı olabilir.");
    if (hata.kod === "ip_izinli_degil" || hata.kod === "ip_tanimli_degil")
      console.error("Bu bilgisayarın dış IP adresi Termolog'da izinli listesinde değil.");
    if (hata.httpDurum === 429) console.error(`Çok sık denendi. ${hata.bekleSaniye || 300} saniye sonra tekrar deneyin.`);
    console.error("UYARI: Peş peşe hatalı denemeler IP adresinizi 15 dakika engeller. Sorunu düzeltmeden tekrar denemeyin.");
  } else {
    console.error("Bağlantı hatası:", hata.message);
  }
  process.exit(1);
}

const cihazlar = (liste.cihazlar || []).map((c) => ({
  cihaz_anahtari: c.cihaz_anahtari,
  seri_no: c.seri_no,
  sensor_sayisi: c.sensor_sayisi,
}));

fs.writeFileSync(TERMOLOG_AYAR, JSON.stringify({ apiAnahtari: anahtar, firma: liste.firma, cihazlar }, null, 2));

console.log(`Bağlantı başarılı. Firma: ${liste.firma}`);
console.log(`${cihazlar.length} cihaz bulundu:`);
for (const c of cihazlar) console.log(`  - Seri no: ${c.seri_no}, sensör sayısı: ${c.sensor_sayisi}`);
console.log(`Ayarlar ${TERMOLOG_AYAR} dosyasına kaydedildi.`);
console.log("Not: Cihaz listesi adresi 5 dakika boyunca tekrar okunamaz. Ölçüm toplama ise ayrı adresleri kullanır.");
