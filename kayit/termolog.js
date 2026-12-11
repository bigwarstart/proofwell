// Termolog Veri API'si ile konuşan yardımcılar.
// Doküman: Termolog > Ayarlar > Veri Paylaşımı (API) > Dökümana git
//
// Kurallar (dokümandan):
// - Anahtar "X-API-Anahtar" başlığıyla gönderilir (adres kayıtlarında görünmesin diye).
// - Her adres, IP başına 5 dakikada bir okunabilir; erken istek 429 döner.
// - 10 dakikada 10 hatalı denemede IP 15 dakika engellenir. Bu yüzden
//   anahtar/IP hatası alınca program kendini durdurur ve tekrar denemez.

import fs from "node:fs";
import path from "node:path";

export const TERMOLOG_URL = "https://app.termolog.net/api/v1";
export const TERMOLOG_AYAR = "termolog.json"; // API anahtarı ve cihaz listesi (GİZLİ)

export class TermologHatasi extends Error {
  constructor(httpDurum, kod, mesaj, bekleSaniye) {
    super(`${httpDurum} ${kod || ""} ${mesaj || ""}`.trim());
    this.httpDurum = httpDurum;
    this.kod = kod;
    this.bekleSaniye = bekleSaniye;
  }
  // Anahtar veya IP sorunu: tekrar denemek IP engeline yol açar
  get kaliciMi() {
    return this.httpDurum === 401 || this.httpDurum === 403;
  }
}

export function ayarOku() {
  if (!fs.existsSync(TERMOLOG_AYAR)) {
    console.error("Önce Termolog ayarını yapın:  npm.cmd run termolog-ayar");
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(TERMOLOG_AYAR, "utf8"));
}

// Termolog'dan bir adresi okur. Örnek: termologGetir("/cihazlar", anahtar)
export async function termologGetir(adres, anahtar) {
  if (process.env.TERMOLOG_SAHTE) {
    // YALNIZCA GELİŞTİRME TESTİ İÇİN: API yerine klasördeki örnek dosyaları okur.
    const dosya = path.join(process.env.TERMOLOG_SAHTE, adres.replace(/^\//, "").replaceAll("/", "_") + ".json");
    const icerik = JSON.parse(fs.readFileSync(dosya, "utf8"));
    if (icerik.hata) throw new TermologHatasi(icerik.http || 401, icerik.hata, icerik.mesaj, null);
    return icerik;
  }

  const cevap = await fetch(TERMOLOG_URL + adres, {
    headers: { "X-API-Anahtar": anahtar, Accept: "application/json" },
  });
  if (cevap.ok) return await cevap.json();

  let govde = {};
  try {
    govde = await cevap.json();
  } catch {
    // gövde JSON değilse boş bırak
  }
  const bekle = Number(cevap.headers.get("retry-after")) || null;
  throw new TermologHatasi(cevap.status, govde.hata, govde.mesaj, bekle);
}

// 429 (çok sık istek) gelirse, sunucunun söylediği kadar (en fazla 90 sn) bekleyip bir kez daha dener.
export async function termologGetirBekleyerek(adres, anahtar) {
  try {
    return await termologGetir(adres, anahtar);
  } catch (hata) {
    if (hata instanceof TermologHatasi && hata.httpDurum === 429 && hata.kod !== "ip_gecici_engelli"
        && hata.bekleSaniye && hata.bekleSaniye <= 90) {
      await new Promise((r) => setTimeout(r, (hata.bekleSaniye + 1) * 1000));
      return await termologGetir(adres, anahtar);
    }
    throw hata;
  }
}
