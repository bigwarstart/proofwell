// Doğrulama çekirdeğinin testleri. Çalıştırma: npm test
// Gerçek ağ kullanılmaz; çevrimiçi testlerde Horizon taklit edilir. Örnek veri ornek.json'dan gelir.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const nacl = require("tweetnacl");
globalThis.nacl = nacl;
const PW = require("./core.js");
const o = require("./ornek.json");

const enc = new TextEncoder();
const HESAP = o.makbuzlar[0].icerik.hesap;
const SON = o.dosyalar.length - 1; // en son saatlik dosya (ardından gelen dosya yok)
const sha = (s) => crypto.createHash("sha256").update(s).digest();

const temel = () => [
  ...o.dosyalar.map((d) => ({ yol: d.yol, bayt: enc.encode(d.metin) })),
  ...o.makbuzlar.map((m) => ({ yol: m.yol, bayt: enc.encode(JSON.stringify(m.icerik)) })),
  { yol: "muhurlenenler.json", bayt: enc.encode(JSON.stringify(o.defter)) },
  { yol: "anahtar.json", bayt: enc.encode("GIZLI") },
];
const durumlar = (R) => Object.fromEntries(R.sonuclar.map((r) => [r.yol.split("/").pop(), r.durum]));

// Bir makbuzun zarfını BAŞKA bir anahtarla ve yeni bir parmak iziyle yeniden imzalar (saldırgan senaryosu).
function sahteMakbuz(makbuz, eskiIz, yeniIz) {
  const kp = nacl.sign.keyPair();
  const z = Buffer.from(makbuz.zarf_xdr, "base64");
  Buffer.from(kp.publicKey).copy(z, 8); // kaynak hesap
  yeniIz.copy(z, z.indexOf(eskiIz)); // memo
  const txSon = z.length - 4 - 72;
  const ag = sha("Test SDF Network ; September 2015");
  const kimlik = sha(Buffer.concat([ag, Buffer.from([0, 0, 0, 2]), z.subarray(4, txSon)]));
  Buffer.from(kp.publicKey.subarray(28)).copy(z, txSon + 4);
  Buffer.from(nacl.sign.detached(kimlik, kp.secretKey)).copy(z, txSon + 12);
  const islem_kimligi = kimlik.toString("hex");
  return { yol: `makbuzlar/${islem_kimligi}.json`, icerik: { ...makbuz, islem_kimligi, memo_hex: yeniIz.toString("hex"), zarf_xdr: z.toString("base64") } };
}
// Son dosyadaki bir değeri değiştirir ve onun için sahte makbuz üretir.
function sahteSenaryo({ defteriDeGuncelle = false } = {}) {
  const eski = o.dosyalar[SON].metin;
  const yeni = eski.replace(/"deger":[\d.]+/, '"deger":31.7');
  const eskiIz = sha(eski), yeniIz = sha(yeni);
  const gercek = o.makbuzlar.find((m) => m.icerik.memo_hex === eskiIz.toString("hex"));
  const sahte = sahteMakbuz(gercek.icerik, eskiIz, yeniIz);
  const defter = o.defter.map((e) => (defteriDeGuncelle && e.parmakIzi === eskiIz.toString("hex") ? { ...e, parmakIzi: yeniIz.toString("hex"), islemKimligi: sahte.icerik.islem_kimligi } : e));
  return [
    ...o.dosyalar.map((d, i) => ({ yol: d.yol, bayt: enc.encode(i === SON ? yeni : d.metin) })),
    ...o.makbuzlar.filter((m) => m !== gercek).map((m) => ({ yol: m.yol, bayt: enc.encode(JSON.stringify(m.icerik)) })),
    { yol: sahte.yol, bayt: enc.encode(JSON.stringify(sahte.icerik)) },
    { yol: "muhurlenenler.json", bayt: enc.encode(JSON.stringify(defter)) },
  ];
}

const testler = [];
const test = (ad, f) => testler.push([ad, f]);

test("örnek veri hesap sabitlenerek doğrulanır", async () => {
  const R = await PW.dogrula(temel(), false, { hesap: HESAP });
  assert.equal(R.hesap, HESAP);
  assert.deepEqual(R.sonuclar.map((r) => r.durum), ["dogrulandi", "dogrulandi", "dogrulandi", "dogrulandi"]);
  assert.deepEqual(R.sonuclar.map((r) => r.zincir), ["baslangic", "bagli", "bagli", "bagli"]);
  assert.deepEqual(R.bosluklar, []);
  assert.deepEqual(R.gizliler, ["anahtar.json"]);
  assert.equal(R.bozukMakbuz, 0);
  assert.equal(R.yabanciMakbuz.length, 0);
});

test("hesap verilmezse imzalayan hesap raporlanır, sabitlenmiş sayılmaz", async () => {
  const R = await PW.dogrula(temel(), false);
  assert.equal(R.hesap, null);
  assert.deepEqual(R.hesaplar, [HESAP]);
});

test("geçersiz hesap adresi yok sayılır", async () => {
  const R = await PW.dogrula(temel(), false, { hesap: "GABC" });
  assert.equal(R.hesap, null);
});

test("tek bir değer değişirse dosya 'degismis' olur", async () => {
  const t = temel();
  t[1].bayt = enc.encode(o.dosyalar[1].metin.replace(/"deger":[\d.]+/, '"deger":24'));
  const R = await PW.dogrula(t, false, { hesap: HESAP });
  assert.equal(durumlar(R)["10.jsonl"], "degismis");
  assert.equal(R.sonuclar.find((r) => r.yol.endsWith("11.jsonl")).zincir, "kopuk");
});

test("bir saat çıkarılırsa boşluk görünür", async () => {
  const R = await PW.dogrula(temel().filter((d) => !d.yol.endsWith("10.jsonl")), false, { hesap: HESAP });
  assert.deepEqual(R.bosluklar, ["2026-12-01 10:00"]);
  assert.equal(R.sonuclar.find((r) => r.yol.endsWith("11.jsonl")).zincir, "secilmedi");
});

test("imzası bozulmuş makbuz kabul edilmez", async () => {
  const t = temel();
  const i = t.findIndex((d) => d.yol.startsWith("makbuzlar/"));
  const m = JSON.parse(new TextDecoder().decode(t[i].bayt));
  const z = Buffer.from(m.zarf_xdr, "base64"); z[z.length - 10] ^= 1; m.zarf_xdr = z.toString("base64");
  t[i].bayt = enc.encode(JSON.stringify(m));
  const R = await PW.dogrula(t, false, { hesap: HESAP });
  assert.equal(R.bozukMakbuz, 1);
  assert.equal(R.sonuclar.filter((r) => r.durum === "makbuzsuz").length, 1);
});

test("SALDIRI: başka anahtarla imzalı sahte makbuz, hesap sabitken reddedilir", async () => {
  const R = await PW.dogrula(sahteSenaryo(), false, { hesap: HESAP });
  assert.equal(durumlar(R)["12.jsonl"], "degismis");
  assert.equal(R.yabanciMakbuz.length, 1);
});

test("SALDIRI: hesap girilmese bile defterle çelişen dosya 'degismis' olur", async () => {
  const R = await PW.dogrula(sahteSenaryo(), false);
  assert.equal(durumlar(R)["12.jsonl"], "degismis");
  assert.equal(R.hesaplar.length, 2); // iki farklı imzalayan hesap görünür
});

test("SALDIRI: defter de güncellenmişse, hesap sabitken dosya doğrulanmış sayılmaz", async () => {
  const R = await PW.dogrula(sahteSenaryo({ defteriDeGuncelle: true }), false, { hesap: HESAP });
  assert.notEqual(durumlar(R)["12.jsonl"], "dogrulandi");
  assert.equal(R.yabanciMakbuz.length, 1);
});

test("SALDIRI: defter de güncellenmiş ve hesap girilmemişse iki hesap raporlanır", async () => {
  const R = await PW.dogrula(sahteSenaryo({ defteriDeGuncelle: true }), false);
  assert.equal(R.hesap, null);
  assert.equal(R.hesaplar.length, 2);
});

test("zarf çözümü hesap ve işlem kimliğini doğru verir", async () => {
  const m = o.makbuzlar[0].icerik;
  const z = await PW.zarfCoz(m.zarf_xdr);
  assert.equal(z.hesap, m.hesap);
  assert.equal(z.islemKimligi, m.islem_kimligi);
  assert.equal(z.memo, m.memo_hex);
  assert.equal(z.imzaGecerli, true);
});

// --- Çevrimiçi kontroller (Horizon taklidi) ---
const agKaydi = (m, ek = {}) => ({ id: m.icerik.islem_kimligi, paging_token: m.icerik.islem_kimligi, successful: true, memo_type: "hash",
  memo: m.icerik.memo_base64, ledger: m.icerik.defter_no, created_at: m.icerik.kapanis_zamani, source_account: HESAP, ...ek });
const saatinMakbuzu = (hh) => o.makbuzlar.find((m) => m.icerik.islem_kimligi === o.defter.find((e) => e.dosya.endsWith(`${hh}.jsonl`)).islemKimligi);
async function agla(kayitlar, f, hataKodu) {
  const asil = globalThis.fetch; let istek = 0;
  const sirali = [...kayitlar].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const cevap = (v, status = 200) => new Response(JSON.stringify(v), { status });
  globalThis.fetch = async (adres) => {
    istek++;
    if (hataKodu) return cevap({ status: hataKodu }, hataKodu);
    const u = new URL(adres);
    if (u.pathname.startsWith("/accounts/")) {
      const c = u.searchParams.get("cursor"), bas = c ? sirali.findIndex((x) => x.paging_token === c) + 1 : 0;
      return cevap({ _embedded: { records: sirali.slice(bas, bas + 200) } });
    }
    const k = sirali.find((x) => x.id === u.pathname.split("/").pop());
    return k ? cevap(k) : cevap({ status: 404 }, 404);
  };
  try { return { R: await f(), istek }; } finally { globalThis.fetch = asil; }
}
const cevrimici = (g = temel()) => () => PW.dogrula(g, true, { hesap: HESAP });
const tumAg = () => o.makbuzlar.map((m) => agKaydi(m));

test("çevrimiçi: tüm mühürler tek istekle ağ kaydıyla eşleşir", async () => {
  const { R, istek } = await agla(tumAg(), cevrimici());
  assert.ok(R.sonuclar.every((r) => r.durum === "dogrulandi" && r.ag.durum === "eslesti" && !r.gecMuhur));
  assert.equal(R.agdaYeni.sayi, 0);
  assert.equal(istek, 1);
});

for (const kod of [429, 503]) test(`çevrimiçi: Horizon ${kod} verirse dosyalar 'degismis' görünmez`, async () => {
  const { R } = await agla([], cevrimici(), kod);
  assert.equal(R.agErisimi, false);
  assert.ok(R.sonuclar.every((r) => r.durum === "dogrulandi"));
});

test("çevrimiçi: 200'den fazla yeni mühür varken eski kayıtlar sayfalanarak bulunur", async () => {
  const yeni = Array.from({ length: 250 }, (_, i) => agKaydi(o.makbuzlar[0], { id: "y" + i, paging_token: "y" + i, memo: sha("y" + i).toString("base64"), created_at: new Date(Date.parse("2026-12-02T00:00:00Z") + i * 3600e3).toISOString() }));
  const { R, istek } = await agla([...tumAg(), ...yeni], cevrimici());
  assert.ok(R.sonuclar.every((r) => r.ag.durum === "eslesti"));
  assert.equal(R.agdaYeni.sayi, 250);
  assert.equal(istek, 2);
});

test("çevrimiçi: son saat silinirse ağdaki daha yeni mühür bildirilir", async () => {
  const { R } = await agla(tumAg(), cevrimici(temel().filter((d) => !d.yol.endsWith("12.jsonl"))));
  assert.equal(R.agdaYeni.sayi, 1);
});

test("çevrimiçi: başka hesabın gönderdiği işlem 'daha yeni mühür' sayılmaz", async () => {
  const yabanci = agKaydi(o.makbuzlar[0], { id: "x", paging_token: "x", memo: sha("x").toString("base64"), created_at: "2026-12-05T00:00:00Z", source_account: "GBASKA" });
  const { R } = await agla([...tumAg(), yabanci], cevrimici());
  assert.equal(R.agdaYeni.sayi, 0);
});

test("çevrimiçi: geç atılan mühür işaretlenir, ağda olmayan mühür 'yok' olur", async () => {
  const gec = saatinMakbuzu("09"), yok = saatinMakbuzu("10");
  const ag = o.makbuzlar.filter((m) => m !== yok).map((m) => agKaydi(m, m === gec ? { created_at: "2026-12-01T12:00:00Z" } : {}));
  const { R } = await agla(ag, cevrimici());
  const bul = (hh) => R.sonuclar.find((r) => r.yol.endsWith(`${hh}.jsonl`));
  assert.equal(bul("09").gecMuhur, 5);
  assert.equal(bul("10").ag.durum, "yok");
});

test("çevrimiçi: ağdaki parmak izi farklıysa dosya 'degismis' olur", async () => {
  const m = saatinMakbuzu("12");
  const { R } = await agla(o.makbuzlar.map((x) => agKaydi(x, x === m ? { memo: sha("baska").toString("base64") } : {})), cevrimici());
  assert.equal(durumlar(R)["12.jsonl"], "degismis");
});

(async () => {
  let hata = 0;
  for (const [ad, f] of testler) {
    try { await f(); console.log("  ok   " + ad); }
    catch (e) { hata++; console.log("  HATA " + ad + "\n       " + e.message.split("\n")[0]); }
  }
  console.log(`\n${testler.length - hata}/${testler.length} test geçti`);
  process.exitCode = hata ? 1 : 0;
})();
