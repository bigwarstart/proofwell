// Ortak ayarlar ve yardımcı fonksiyonlar.
// Bu proje YALNIZCA Stellar TESTNET üzerinde çalışır. Gerçek para yoktur.

import { Horizon, Networks, Keypair, TransactionBuilder, Operation, Memo, BASE_FEE } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const AG = Networks.TESTNET; // Test ağının kimliği
export const sunucu = new Horizon.Server(HORIZON_URL);

export const ANAHTAR_DOSYASI = "anahtar.json"; // Test hesabının anahtarları
export const KAYIT_DEFTERI = "muhurlenenler.json"; // Mühürlenen kayıtların listesi
export const GUNLUK_DOSYASI = "gunluk.log"; // Programın yaptıklarının kaydı

// Bir dosyanın SHA-256 parmak izini (32 bayt) hesaplar.
// Dosyada tek bir harf bile değişse sonuç tamamen farklı çıkar.
export function parmakIzi(dosyaYolu) {
  const icerik = fs.readFileSync(dosyaYolu);
  return createHash("sha256").update(icerik).digest();
}

// Dosya yolunu, proje klasörüne göre ve her işletim sisteminde aynı yazılacak şekilde verir.
// Örnek: "olcumler/2026-11-29/14.jsonl"
export function goreceYol(dosyaYolu) {
  return path.relative(process.cwd(), path.resolve(dosyaYolu)).split(path.sep).join("/");
}

// Türkiye saatini "2026-11-29T14:05:00" biçiminde verir (Türkiye her zaman UTC+3).
export function turkiyeSaati() {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 19);
}

// Hem ekrana yazar hem de gunluk.log dosyasına ekler.
export function gunluk(mesaj) {
  const satir = `[${turkiyeSaati().replace("T", " ")}] ${mesaj}`;
  console.log(satir);
  fs.appendFileSync(GUNLUK_DOSYASI, satir + "\n");
}

// Test hesabının anahtarlarını dosyadan okur.
export function anahtarOku() {
  if (!fs.existsSync(ANAHTAR_DOSYASI)) {
    console.error("Önce test hesabı oluşturun:  npm.cmd run hesap");
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(ANAHTAR_DOSYASI, "utf8"));
}

// Mühürlenen kayıtların listesini okur (yoksa boş liste).
export function defterOku() {
  if (!fs.existsSync(KAYIT_DEFTERI)) return [];
  return JSON.parse(fs.readFileSync(KAYIT_DEFTERI, "utf8"));
}

export function defterYaz(liste) {
  fs.writeFileSync(KAYIT_DEFTERI, JSON.stringify(liste, null, 2));
}

export const MAKBUZ_KLASORU = "makbuzlar"; // Stellar işlem kayıtlarının yerel kopyaları

// Bir işlemi Horizon'dan getirir; bulunamazsa null döner.
export async function islemiGetir(kimlik) {
  try {
    return await sunucu.transactions().transaction(kimlik).call();
  } catch (hata) {
    if (hata?.response?.status === 404) return null;
    throw hata;
  }
}

// Bir işlemin ağdaki kaydını makbuzlar/<kimlik>.json olarak saklar. Hata olursa mühürü bozmaz.
export async function makbuzKaydet(kimlik) {
  try {
    const k = await islemiGetir(kimlik);
    if (!k) return;
    fs.mkdirSync(MAKBUZ_KLASORU, { recursive: true });
    const makbuz = {
      islem_kimligi: k.id,
      ag: "testnet",
      basarili: k.successful,
      defter_no: k.ledger,
      kapanis_zamani: k.created_at,
      hesap: k.source_account,
      memo_turu: k.memo_type,
      memo_base64: k.memo,
      memo_hex: k.memo ? Buffer.from(k.memo, "base64").toString("hex") : null,
      zarf_xdr: k.envelope_xdr,
      alindi: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(MAKBUZ_KLASORU, `${kimlik}.json`), JSON.stringify(makbuz, null, 2));
  } catch {
    // Makbuz alınamazsa sorun değil; 6-zincir-kontrol.js ile sonradan tamamlanabilir.
  }
}

export function makbuzOku(kimlik) {
  const yol = path.join(MAKBUZ_KLASORU, `${kimlik}.json`);
  return fs.existsSync(yol) ? JSON.parse(fs.readFileSync(yol, "utf8")) : null;
}

// Hesap bilgisi bir kez yüklenir, sonraki mühürlerde sıra numarası kendiliğinden artar.
let _anahtar = null;
let _hesap = null;

// Bir dosyanın parmak izini Stellar testnet'e yazar ve deftere kaydeder.
// tur: "elle", "saatlik" veya "durum-degisimi"
export async function muhurle(dosyaYolu, tur = "elle") {
  const iz = parmakIzi(dosyaYolu);
  let islemKimligi;

  if (process.env.STELLAR_SAHTE) {
    // YALNIZCA GELİŞTİRME TESTİ İÇİN: zincire gitmeden sahte bir kimlik üretir.
    islemKimligi = "SAHTE-" + iz.toString("hex").slice(0, 16);
  } else {
    if (!_anahtar) _anahtar = Keypair.fromSecret(anahtarOku().gizli);
    if (!_hesap) _hesap = await sunucu.loadAccount(_anahtar.publicKey());

    // bumpSequence(0): hiçbir şeyi değiştirmeyen bir adım; işlem geçerli olsun diye var
    // Memo.hash: parmak izini işlemin not alanına yazar (tam 32 bayt)
    const GECERLILIK_SN = 60; // İşlem bu süreden sonra ağa giremez
    const islem = new TransactionBuilder(_hesap, { fee: BASE_FEE, networkPassphrase: AG })
      .addOperation(Operation.bumpSequence({ bumpTo: "0" }))
      .addMemo(Memo.hash(iz))
      .setTimeout(GECERLILIK_SN)
      .build();
    const sonGecerlilik = Number(islem.timeBounds.maxTime) * 1000;
    islem.sign(_anahtar);
    const beklenenKimlik = Buffer.from(islem.hash()).toString("hex"); // Gönderimden ÖNCE bilinir

    try {
      const sonuc = await sunucu.submitTransaction(islem);
      islemKimligi = sonuc.hash;
    } catch (hata) {
      // GÜVENLİ TEKRAR DENEME: Zaman aşımında işlem aslında ağa ulaşmış olabilir.
      // Yeni bir işlem göndermeden önce, bu işlemin kayıtlara girip girmediğine bakıyoruz.
      // Böylece aynı dosya iki kez mühürlenmez. İşlem geçerlilik süresi dolana kadar ağa girebileceği
      // için, o süre (+ bir defter kapanışı) geçene kadar aralıklarla bakıyoruz; ancak ondan sonra
      // "ağa girmedi" diyebiliriz.
      let kayit = null;
      do {
        await new Promise((r) => setTimeout(r, 5000));
        kayit = await islemiGetir(beklenenKimlik).catch(() => null);
      } while (!kayit && Date.now() < sonGecerlilik + 10000);
      if (kayit && kayit.successful) {
        islemKimligi = beklenenKimlik;
      } else {
        _hesap = null; // Sıra numarası bozulmuş olabilir; bir sonraki denemede hesabı yeniden yükle
        throw hata;
      }
    }

    // YEREL MAKBUZ: Testnet yılda birkaç kez sıfırlanır ve geçmiş silinir.
    // Ağın verdiği işlem kaydını yerelde saklıyoruz ki kanıt kaybolmasın.
    await makbuzKaydet(islemKimligi);
  }

  const defter = defterOku();
  defter.push({
    dosya: goreceYol(dosyaYolu),
    tur,
    parmakIzi: iz.toString("hex"),
    islemKimligi,
    tarih: new Date().toISOString(),
  });
  defterYaz(defter);

  return { iz, islemKimligi };
}
