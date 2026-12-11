// ADIM 1: Testnet üzerinde yeni bir hesap oluşturur ve ücretsiz test XLM'i yükler.
// Çalıştırma:  npm run hesap

import { Keypair } from "@stellar/stellar-sdk";
import fs from "node:fs";
import { ANAHTAR_DOSYASI } from "./ortak.js";

if (fs.existsSync(ANAHTAR_DOSYASI)) {
  console.log(`Zaten bir test hesabınız var (${ANAHTAR_DOSYASI}). Yeni hesap oluşturulmadı.`);
  process.exit(0);
}

// 1) Rastgele bir anahtar çifti üret
//    Açık anahtar (G...) = hesap numarası gibi, herkes görebilir
//    Gizli anahtar (S...) = şifre gibi, kimseyle paylaşılmaz
const anahtar = Keypair.random();

console.log("Yeni test hesabı oluşturuldu.");
console.log("Açık anahtar:", anahtar.publicKey());

// 2) Friendbot'tan ücretsiz test XLM'i iste (yalnızca testnet'te vardır)
console.log("Friendbot'tan test XLM'i isteniyor...");
const cevap = await fetch(`https://friendbot.stellar.org?addr=${anahtar.publicKey()}`);
if (!cevap.ok) {
  console.error("Friendbot hatası:", cevap.status, await cevap.text());
  process.exit(1);
}

// 3) Anahtarları dosyaya kaydet
fs.writeFileSync(
  ANAHTAR_DOSYASI,
  JSON.stringify({ acik: anahtar.publicKey(), gizli: anahtar.secret() }, null, 2)
);

console.log(`Hesap hazır. Anahtarlar ${ANAHTAR_DOSYASI} dosyasına kaydedildi.`);
console.log(`Hesabı görmek için: https://stellar.expert/explorer/testnet/account/${anahtar.publicKey()}`);
