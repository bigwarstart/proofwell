// Doğrulama sayfasını tek dosya halinde derler: ../docs/index.html
// Kullanım: npm install && npm run derle
import fs from "node:fs";
const sablon = fs.readFileSync("sablon.html", "utf8");
const nacl = fs.readFileSync("node_modules/tweetnacl/nacl.min.js", "utf8").replaceAll("</script", "<\\/script");
const cekirdek = fs.readFileSync("core.js", "utf8").replace('if (typeof module !== "undefined") module.exports = PW;', "");
const ornek = fs.readFileSync("ornek.json", "utf8").replaceAll("</", "<\\/");
const cikti = sablon.replace("/*NACL*/", () => nacl).replace("/*CORE*/", () => cekirdek).replace("/*ORNEK*/", () => ornek);
fs.mkdirSync("../docs", { recursive: true });
fs.writeFileSync("../docs/index.html", cikti);
console.log(`docs/index.html yazıldı (${(cikti.length / 1024).toFixed(0)} KB)`);
