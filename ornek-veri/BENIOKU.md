# Örnek veri / Sample data

**TR:** Bu klasördeki kayıtlar tamamen **sentetiktir**; gerçek bir kurumdan gelmez. Rastgele bir test hesabıyla çevrimdışı imzalanmış, ağa gönderilmemiş işlemler içerir. Doğrulama sayfasında bu klasörü seçtiğinizde dosyalar yerel makbuzlarla doğrulanır; ağda bulunamadıkları için sayfa bunu ayrıca belirtir. Yeniden üretmek için: `cd dogrulama && npm run ornek`.

**EN:** All records in this folder are **synthetic**; they do not come from any institution. They contain transactions signed offline with a random test account and never submitted. When you select this folder in the verifier, files are verified against the local receipts; the page notes that the seals are not on the network. To regenerate: `cd dogrulama && npm run ornek`.

İçerik / Contents: `olcumler/2026-12-01/09–12.jsonl` (4 sealed hours, 11:00 has 2 missing readings per sensor), `makbuzlar/`, `muhurlenenler.json`.
