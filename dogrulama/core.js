// Proofwell doğrulama çekirdeği: tarayıcıda ve Node'da aynı çalışır.
// Gerekenler: globalThis.crypto.subtle (SHA-256) ve globalThis.nacl (tweetnacl, imza kontrolü).
const PW = (() => {
  const TESTNET = "Test SDF Network ; September 2015";
  const enc = new TextEncoder();
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const unhex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const sha = async (u8) => new Uint8Array(await crypto.subtle.digest("SHA-256", u8));

  // Stellar G... adresi (StrKey): sürüm baytı + anahtar + CRC16-XModem, base32.
  function crc16(b) {
    let c = 0;
    for (const x of b) {
      c ^= x << 8;
      for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
    }
    return c;
  }
  function gAdres(pub) {
    const v = new Uint8Array(35);
    v[0] = 6 << 3;
    v.set(pub, 1);
    const c = crc16(v.subarray(0, 33));
    v[33] = c & 0xff;
    v[34] = c >> 8;
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let bits = 0, val = 0, out = "";
    for (const x of v) {
      val = (val << 8) | x;
      bits += 8;
      while (bits >= 5) { out += A[(val >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits) out += A[(val << (5 - bits)) & 31];
    return out;
  }

  // İşlem zarfını (TransactionEnvelope XDR) çözer: kaynak hesap, memo, imzalar ve
  // ağ kimliğiyle hesaplanan işlem kimliği. Yalnızca bu projenin ürettiği zarf tipi (v1) desteklenir.
  async function zarfCoz(zarfB64, ag = TESTNET) {
    const z = b64(zarfB64);
    const dv = new DataView(z.buffer, z.byteOffset, z.byteLength);
    if (dv.getInt32(0) !== 2) throw new Error("zarf-tipi");
    // İmzalar zarfın sonundadır: sayı (4) + her biri ipucu (4) + uzunluk (4) + 64 bayt
    let n = 0, txSon = 0;
    for (let k = 1; k <= 20; k++) {
      const p = z.length - 4 - 72 * k;
      if (p < 8) break;
      if (dv.getUint32(p) === k) { n = k; txSon = p; break; }
    }
    if (!n) throw new Error("imza-yok");
    const tx = z.subarray(4, txSon);
    const imzalar = [];
    for (let i = 0; i < n; i++) {
      const p = txSon + 4 + 72 * i;
      if (dv.getUint32(p + 4) !== 64) throw new Error("imza-boyu");
      imzalar.push({ ipucu: z.subarray(p, p + 4), imza: z.subarray(p + 8, p + 72) });
    }
    // İşlemin başı: kaynak hesap, ücret, sıra no, ön koşullar, memo
    let o = 4;
    const tur = dv.getInt32(o); o += 4;
    if (tur === 0x100) o += 8; else if (tur !== 0) throw new Error("hesap-tipi");
    const pub = z.slice(o, o + 32); o += 32;
    o += 4 + 8; // ücret, sıra numarası
    const on = dv.getInt32(o); o += 4;
    if (on === 1) o += 16;
    else if (on === 2) {
      if (dv.getInt32(o)) o += 16; o += 4;
      if (dv.getInt32(o)) o += 8; o += 4;
      if (dv.getInt32(o)) o += 8; o += 4;
      o += 8 + 4;
      if (dv.getUint32(o)) throw new Error("on-kosul"); o += 4;
    } else if (on !== 0) throw new Error("on-kosul");
    const memoTur = dv.getInt32(o); o += 4;
    const memo = memoTur === 3 ? hex(z.subarray(o, o + 32)) : null;

    const agKimligi = await sha(enc.encode(ag));
    const govde = new Uint8Array(32 + 4 + tx.length);
    govde.set(agKimligi, 0);
    govde.set([0, 0, 0, 2], 32);
    govde.set(tx, 36);
    const kimlik = await sha(govde);
    const imzaGecerli = imzalar.some(
      (s) => hex(s.ipucu) === hex(pub.subarray(28)) && globalThis.nacl.sign.detached.verify(kimlik, s.imza, pub)
    );
    return { hesap: gAdres(pub), memo, islemKimligi: hex(kimlik), imzaGecerli };
  }

  // Dosyanın son satırındaki mühür bilgisi (ölçüm dosyası) ya da muhur_bilgisi alanı (olay dosyası)
  function muhurBilgisi(metin, yol) {
    try {
      if (yol.endsWith(".json")) return JSON.parse(metin).muhur_bilgisi || null;
      const satirlar = metin.split("\n").filter(Boolean);
      const son = JSON.parse(satirlar[satirlar.length - 1]);
      return son.kayit === "muhur_bilgisi" ? son : null;
    } catch { return null; }
  }

  // Gizli dosyalar hiç okunmaz.
  const GIZLI = /(^|\/)(anahtar\.json|termolog\.json|\.env)$/i;
  const ATLA = /(^|\/)(node_modules|\.git)\/|(^|\/)(package(-lock)?\.json|son-durum\.json|gunluk\.log|DURDURULDU\.txt)$|\.(js|md|zip)$/i;
  function sinif(yol) {
    if (GIZLI.test(yol)) return "gizli";
    if (/(^|\/)muhurlenenler\.json$/.test(yol)) return "defter";
    if (/(^|\/)makbuzlar\/[^/]+\.json$/.test(yol)) return "makbuz";
    if (ATLA.test(yol)) return "atla";
    return "veri";
  }

  // Ana doğrulama. dosyalar: [{ yol, bayt: Uint8Array }]
  async function dogrula(dosyalar, cevrimici) {
    const defter = [], makbuzlar = [], veriler = [], gizliler = [];
    for (const d of dosyalar) {
      const s = sinif(d.yol);
      if (s === "gizli") gizliler.push(d.yol);
      else if (s === "defter") { try { defter.push(...JSON.parse(new TextDecoder().decode(d.bayt))); } catch {} }
      else if (s === "makbuz") { try { makbuzlar.push(JSON.parse(new TextDecoder().decode(d.bayt))); } catch {} }
      else if (s === "veri") veriler.push(d);
    }
    const makbuzIz = new Map(), zarfHata = new Map();
    for (const m of makbuzlar) {
      try {
        const z = await zarfCoz(m.zarf_xdr);
        const tamam = z.islemKimligi === m.islem_kimligi && z.imzaGecerli && z.memo;
        if (tamam) makbuzIz.set(z.memo, { ...m, ...z });
        else zarfHata.set(m.islem_kimligi, z);
      } catch { zarfHata.set(m.islem_kimligi, null); }
    }
    const defterIz = new Map(defter.map((e) => [e.parmakIzi, e]));
    const defterYol = new Map(defter.map((e) => [e.dosya, e]));

    const sonuclar = [];
    for (const d of veriler) {
      const iz = hex(await sha(d.bayt));
      const metin = new TextDecoder().decode(d.bayt);
      const mb = muhurBilgisi(metin, d.yol);
      const mk = makbuzIz.get(iz);
      const de = defterIz.get(iz);
      const r = { yol: d.yol, iz, mb, makbuz: mk || null, defter: de || null, ag: null };
      const eslesen = [...defterYol.entries()].find(([y]) => d.yol === y || d.yol.endsWith("/" + y));
      if (mk) r.durum = "dogrulandi";
      else if (eslesen && eslesen[1].parmakIzi !== iz) { r.durum = "degismis"; r.beklenen = eslesen[1]; }
      else if (de) r.durum = "makbuzsuz";
      else if (mb) r.durum = "bulunamadi";
      else if (/(^|\/)(olcumler|alarmlar)\//.test(d.yol)) r.durum = "muhursuz";
      else continue; // ilgisiz dosya
      sonuclar.push(r);
    }

    // Ağ kontrolü (izin verilen yerlerde): işlem gerçekten ağda mı, memo aynı mı?
    let agErisimi = null;
    if (cevrimici) {
      for (const r of sonuclar) {
        const kimlik = r.makbuz?.islem_kimligi || r.defter?.islemKimligi;
        if (!kimlik || agErisimi === false) continue;
        try {
          const c = await fetch(`https://horizon-testnet.stellar.org/transactions/${kimlik}`, { signal: AbortSignal.timeout(7000) });
          agErisimi = true;
          if (c.status === 404) { r.ag = { durum: "yok" }; continue; }
          const j = await c.json();
          const memo = j.memo_type === "hash" ? hex(b64(j.memo)) : null;
          r.ag = { durum: memo === r.iz && j.successful ? "eslesti" : "farkli", defter_no: j.ledger, zaman: j.created_at, hesap: j.source_account };
          if (r.ag.durum === "eslesti" && r.durum === "makbuzsuz") r.durum = "dogrulandi";
          if (r.ag.durum === "farkli") r.durum = "degismis";
        } catch { agErisimi = false; }
      }
    }

    // Zincir: her dosya bir öncekinin parmak izini taşır.
    const izdenDosya = new Map(sonuclar.map((r) => [r.iz, r]));
    for (const r of sonuclar) {
      const o = r.mb?.onceki_muhur;
      if (!o) { r.zincir = r.mb ? "baslangic" : null; continue; }
      if (izdenDosya.has(o.parmakIzi)) r.zincir = "bagli";
      else if (sonuclar.some((x) => x.yol === o.dosya || x.yol.endsWith("/" + o.dosya))) r.zincir = "kopuk";
      else r.zincir = "secilmedi";
    }

    // Saat boşlukları (yalnızca saatlik ölçüm dosyaları)
    const saatler = sonuclar
      .map((r) => r.yol.match(/(\d{4}-\d{2}-\d{2})\/(\d{2})\.jsonl$/))
      .filter(Boolean)
      .map((m) => Date.parse(`${m[1]}T${m[2]}:00:00Z`))
      .sort((a, b) => a - b);
    const tekil = [...new Set(saatler)];
    const bosluklar = [];
    for (let i = 1; i < tekil.length; i++) {
      for (let t = tekil[i - 1] + 3600e3; t < tekil[i]; t += 3600e3) bosluklar.push(new Date(t).toISOString().slice(0, 13).replace("T", " ") + ":00");
    }
    sonuclar.sort((a, b) => a.yol.localeCompare(b.yol));
    return { sonuclar, gizliler, bosluklar, saatSayisi: tekil.length, ilk: tekil[0], son: tekil[tekil.length - 1], agErisimi, makbuzSayisi: makbuzlar.length, bozukMakbuz: zarfHata.size };
  }

  return { dogrula, zarfCoz, muhurBilgisi, sinif, gAdres, hex };
})();
if (typeof module !== "undefined") module.exports = PW;
