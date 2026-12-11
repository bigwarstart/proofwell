// ADIM 2: Bir dosyanın parmak izini Stellar testnet'e elle yazar ("mühürler").
// Çalıştırma:  npm.cmd run muhurle -- ornek-kayitlar/DEMO-001.txt
//
// Dosyanın kendisi hiçbir yere gönderilmez. Zincire yalnızca 32 baytlık parmak izi yazılır.

import { muhurle } from "./ortak.js";

const dosya = process.argv[2];
if (!dosya) {
  console.error("Kullanım:  npm.cmd run muhurle -- <dosya>");
  process.exit(1);
}

console.log("Dosya:", dosya);
console.log("İşlem gönderiliyor...");
const { iz, islemKimligi } = await muhurle(dosya, "elle");

console.log("Parmak izi (SHA-256):", iz.toString("hex"));
console.log("Mühürlendi!");
console.log("İşlem kimliği:", islemKimligi);
console.log(`Zincirde görmek için: https://stellar.expert/explorer/testnet/tx/${islemKimligi}`);
