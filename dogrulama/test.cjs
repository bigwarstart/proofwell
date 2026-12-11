globalThis.nacl = require("tweetnacl");
const PW = require("./core.js");
const o = require("./ornek.json");
const enc = new TextEncoder();
const temel = () => [
  ...o.dosyalar.map((d) => ({ yol: d.yol, bayt: enc.encode(d.metin) })),
  ...o.makbuzlar.map((m) => ({ yol: m.yol, bayt: enc.encode(JSON.stringify(m.icerik)) })),
  { yol: "muhurlenenler.json", bayt: enc.encode(JSON.stringify(o.defter)) },
  { yol: "anahtar.json", bayt: enc.encode("GIZLI") },
];
(async () => {
  const r1 = await PW.dogrula(temel(), false);
  console.log("normal:", r1.sonuclar.map((r) => `${r.yol} ${r.durum} ${r.zincir}`), "gizli", r1.gizliler, "bosluk", r1.bosluklar);
  // Bir değeri değiştir
  const t = temel();
  t[1].bayt = enc.encode(o.dosyalar[1].metin.replace('"deger":21', '"deger":24'));
  const r2 = await PW.dogrula(t, false);
  console.log("degistirilmis:", r2.sonuclar.map((r) => `${r.yol} ${r.durum} ${r.zincir}`));
  // Bir saati çıkar -> boşluk, zincir kopuk değil "secilmedi"
  const t3 = temel().filter((d) => !d.yol.endsWith("10.jsonl"));
  const r3 = await PW.dogrula(t3, false);
  console.log("eksik saat:", r3.bosluklar, r3.sonuclar.map((r) => `${r.yol} ${r.zincir}`));
  // Makbuz zarfı bozulmuş
  const t4 = temel();
  const m = JSON.parse(new TextDecoder().decode(t4[4].bayt));
  const z = Buffer.from(m.zarf_xdr, "base64"); z[z.length - 10] ^= 1; m.zarf_xdr = z.toString("base64");
  t4[4].bayt = enc.encode(JSON.stringify(m));
  const r4 = await PW.dogrula(t4, false);
  console.log("bozuk imza:", r4.sonuclar.map((r) => `${r.yol} ${r.durum}`), r4.bozukMakbuz);
  const zz = await PW.zarfCoz(o.makbuzlar[0].icerik.zarf_xdr);
  console.log(zz.hesap === o.makbuzlar[0].icerik.hesap, zz.islemKimligi === o.makbuzlar[0].icerik.islem_kimligi);
})();
