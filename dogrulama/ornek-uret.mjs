// Sentetik örnek veri: gerçek kurum verisi DEĞİLDİR. Rastgele bir test hesabıyla
// çevrimdışı imzalanmış (ağa gönderilmemiş) işlemler üretir.
import { Keypair, Account, TransactionBuilder, Operation, Memo, Networks } from "@stellar/stellar-sdk";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const kp = Keypair.random();
const hesap = new Account(kp.publicKey(), "4120000000000");
const sensorler = [
  { cihaz: "ORNEK-CIHAZ-1", sensor_id: 1, ad: "Sistem Odası Sıcaklık", tip: "sicaklik", birim: "°C", en_kucuk: 18, en_buyuk: 27 },
  { cihaz: "ORNEK-CIHAZ-1", sensor_id: 2, ad: "Sistem Odası Nem", tip: "nem", birim: "%", en_kucuk: 30, en_buyuk: 60 },
];
const dosyalar = [], makbuzlar = [], defter = [];
let onceki = null;
const gun = "2026-12-01";
for (let saat = 9; saat <= 12; saat++) {
  const hh = String(saat).padStart(2, "0");
  const yol = `olcumler/${gun}/${hh}.jsonl`;
  let satirlar = [];
  const eksik = saat === 11 ? 2 : 0; // 11:00 saatinde 2 ölçüm eksik (örnek)
  for (let dk = 0; dk < 60 - eksik * 5; dk += 5) {
    for (const s of sensorler) {
      const deger = s.tip === "sicaklik" ? +(21.5 + Math.sin(saat + dk / 60) * 0.8).toFixed(1) : +(44 + Math.cos(saat + dk / 60) * 3).toFixed(1);
      satirlar.push(JSON.stringify({ cihaz: s.cihaz, seri_no: "ORNEK-0001", sensor_id: s.sensor_id, ad: s.ad, tip: s.tip, birim: s.birim, deger, zaman: `${gun}T${hh}:${String(dk).padStart(2, "0")}:00+03:00`, durum: "normal", en_kucuk: s.en_kucuk, en_buyuk: s.en_buyuk }));
    }
  }
  const gelen = 12 - eksik;
  const bilgi = {
    kayit: "muhur_bilgisi", surum: 3,
    saat: `${gun}T${hh}:00–${String(saat + 1).padStart(2, "0")}:00 (Türkiye saati)`,
    ozet: { beklenen_toplam: 24, gelen_toplam: gelen * 2, sensorler: sensorler.map((s) => ({ sensor: `${s.cihaz}:${s.sensor_id}`, ad: s.ad, beklenen: 12, gelen, eksik })) },
    tuz: randomBytes(32).toString("hex"),
    onceki_muhur: onceki,
    kapanis_zamani: `${gun}T${String(saat + 1).padStart(2, "0")}:00:41+03:00`,
  };
  const metin = satirlar.join("\n") + "\n" + JSON.stringify(bilgi) + "\n";
  const iz = createHash("sha256").update(metin).digest();
  const tx = new TransactionBuilder(hesap, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.bumpSequence({ bumpTo: "0" })).addMemo(Memo.hash(iz)).setTimeout(60).build();
  tx.sign(kp);
  const kimlik = Buffer.from(tx.hash()).toString("hex");
  makbuzlar.push({ yol: `makbuzlar/${kimlik}.json`, icerik: { islem_kimligi: kimlik, ag: "testnet", basarili: true, defter_no: 512300 + saat * 720, kapanis_zamani: `${gun}T${String(saat - 2).padStart(2, "0")}:00:47Z`, hesap: kp.publicKey(), memo_turu: "hash", memo_base64: iz.toString("base64"), memo_hex: iz.toString("hex"), zarf_xdr: tx.toEnvelope().toXDR("base64"), alindi: `${gun}T${String(saat - 2).padStart(2, "0")}:00:49Z` } });
  defter.push({ dosya: yol, tur: "saatlik", parmakIzi: iz.toString("hex"), islemKimligi: kimlik, tarih: `${gun}T${String(saat - 2).padStart(2, "0")}:00:47Z` });
  dosyalar.push({ yol, metin });
  onceki = { dosya: yol, parmakIzi: iz.toString("hex"), islemKimligi: kimlik };
}
fs.writeFileSync("ornek.json", JSON.stringify({ dosyalar, makbuzlar, defter }));
for (const d of dosyalar) { fs.mkdirSync(path.dirname(path.join("../ornek-veri", d.yol)), { recursive: true }); fs.writeFileSync(path.join("../ornek-veri", d.yol), d.metin); }
fs.rmSync("../ornek-veri/makbuzlar", { recursive: true, force: true });
for (const m of makbuzlar) { fs.mkdirSync(path.dirname(path.join("../ornek-veri", m.yol)), { recursive: true }); fs.writeFileSync(path.join("../ornek-veri", m.yol), JSON.stringify(m.icerik, null, 2)); }
fs.writeFileSync("../ornek-veri/muhurlenenler.json", JSON.stringify(defter, null, 2));
console.log("hesap", kp.publicKey(), "dosya", dosyalar.length);
