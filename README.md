# Proofwell

**Tamper-evident environmental records, sealed on Stellar.**
Proofwell lets anyone check, independently, that temperature and humidity records were not altered after the fact and that no hours are missing.

[Türkçe → BENIOKU.md](BENIOKU.md) · [Try the verifier](https://bigwarstart.github.io/proofwell/) · License: MIT

---

## The problem

Hospitals, pharmacies, labs, cold-chain warehouses and data centers must prove that their environmental logs are genuine. In practice those logs live in a spreadsheet or a vendor cloud that the operator can edit. An auditor who asks *"How do I know these readings were not corrected later?"* gets no verifiable answer.

## How Proofwell works

1. **Collect.** Every 5 minutes the recorder reads the sensors through the vendor's official API and appends each reading to an hourly file (`olcumler/2026-12-01/14.jsonl`).
2. **Close the hour.** When the hour ends, a closing line is added: expected vs. received readings per sensor, a random 32-byte salt, and the fingerprint of the previous seal. Hours with no data are still closed and sealed, so gaps stay visible.
3. **Seal.** The SHA-256 fingerprint of the file is written to Stellar as the hash memo of a zero-value transaction. **Only the fingerprint leaves the building; the readings themselves are not sent anywhere.**
4. **Keep a receipt.** The signed transaction is stored locally in `makbuzlar/`, so the evidence survives even a testnet reset.
5. **Verify.** Anyone with a copy of the records opens the verifier page, selects the folder and sees, file by file, whether each hour still matches its seal.

Each seal points to the one before it, so a file that is changed, inserted or removed breaks the chain. The operator who keeps the records cannot rewrite history either: a seal on Stellar cannot be changed after the fact.

## What the verifier checks

The verifier ([`docs/index.html`](docs/index.html)) is a single HTML file that runs entirely in the browser. Files are never uploaded.

| Check | How |
|---|---|
| Fingerprint | SHA-256 of each file, computed locally |
| Seal | Decodes the signed transaction in the receipt, recomputes its ID with the network passphrase, verifies the Ed25519 signature, checks that the signer is the institution's account and compares the memo with the file's fingerprint |
| Ledger | A file whose path is listed in `muhurlenenler.json` with a different fingerprint is reported as altered, even if a receipt matches |
| Chain | Each closing line must reference the fingerprint of the previous seal |
| Gaps | Every hour between the first and the last must have a sealed file |
| Network | When it can reach Horizon, compares each seal (memo and signing account) with the live Stellar record, flags hourly files sealed more than 2 hours late, and reports seals by the institution's account that are newer than the selected records; otherwise links to each seal on stellar.expert |

Secret files (`anahtar.json`, `termolog.json`) are never read, even if selected.

**Enter the institution's account.** Anyone can sign a valid-looking receipt with their own key, so the verifier only fully trusts receipts signed by the institution's Stellar account (`G…`). Take the address from the institution's approval letter, not from the records being checked, and enter it on the page (or open the page as `index.html#hesap=G…`). Without it the page reports which accounts signed the receipts and does not show a full "verified" verdict. `npm run kontrol` prints the address on the recording server.

**Limitation:** offline, the verifier cannot tell whether the *latest* hours were deleted, because each seal only points backwards. The online check closes this gap by comparing with the account's newest seals on Stellar.

**Try it now:** open [the live verifier](https://bigwarstart.github.io/proofwell/) (or `docs/index.html` offline), click **Örnek veriyle dene / Try with sample data**, then **Show altered version** to see a single changed reading caught. You can also select the [`ornek-veri`](ornek-veri) folder (synthetic data).

## Pilot status

Running since **29 November 2026** in the server room of a private hospital in İzmir, Türkiye (institution name withheld by agreement):

- One sealed file per hour, **no gaps**, every seal verified against Stellar testnet
- The quality unit verifies the records from its own computer over a read-only share, without access to the recording server
- Synthetic sample data only in this repository; no institutional data is published

## Repository layout

| Folder | Contents |
|---|---|
| [`kayit/`](kayit) | Recorder (Node.js): collects readings, closes hours, seals on Stellar, checks the chain |
| [`dogrulama/`](dogrulama) | Source of the verifier page, its build script, tests and the sample-data generator |
| [`docs/`](docs) | Built verifier page (`index.html`), ready for GitHub Pages or offline use |
| [`ornek-veri/`](ornek-veri) | Synthetic records and receipts for trying the verifier |
| [`araclar/windows/`](araclar/windows) | Windows helpers: hourly read-only audit copy, one-click setup for an auditor's PC, safe in-place server update |
| [`prd/`](prd) | Product requirements document v2.1 ([PDF](prd/PRD-v2.1-EN.pdf)) |

## Running the recorder

Requirements: Windows or Linux, Node.js 20+, a Termolog account with API access. Full Turkish guide: [`kayit/BENIOKU.md`](kayit/BENIOKU.md).

```bash
cd kayit
npm install
npm run hesap           # create and fund a Stellar testnet account (once)
npm run termolog-ayar   # store the Termolog API key, discover devices (once)
npm run topla           # collect and seal; schedule every 5 minutes
npm run kontrol         # audit the whole ledger: changed/missing files, chain, gaps
```

Termolog is the first supported data source. The recorder is designed so that other sensor vendors can be added as separate modules.

## Building the verifier

```bash
cd dogrulama
npm install
npm test        # verification logic tests (tamper, gap, broken receipt)
npm run derle   # writes ../docs/index.html
```

## File formats

**Reading** (one JSON object per line in `olcumler/YYYY-MM-DD/HH.jsonl`): device, sensor id and name, type, unit, value, timestamp, status, alarm limits.

**Closing line** (last line of each hourly file):

```json
{"kayit":"muhur_bilgisi","surum":3,"saat":"2026-12-01T14:00–15:00 (Türkiye saati)",
 "ozet":{"beklenen_toplam":24,"gelen_toplam":24,"sensorler":[…]},
 "tuz":"<32 random bytes, hex>",
 "onceki_muhur":{"dosya":"olcumler/2026-12-01/13.jsonl","parmakIzi":"<sha256>","islemKimligi":"<tx id>"},
 "kapanis_zamani":"2026-12-01T15:00:41+03:00"}
```

**Ledger** (`muhurlenenler.json`): one entry per sealed file with path, fingerprint, transaction ID and date.
**Receipt** (`makbuzlar/<tx id>.json`): transaction ID, ledger, close time, account, memo and the signed envelope (`zarf_xdr`).

Anyone can re-implement the check: `sha256(file) == memo` of transaction `islem_kimligi`, signed by the recorder's account.

## Security and privacy

- Only SHA-256 fingerprints are written to the blockchain. With the salt, readings cannot be guessed from a fingerprint.
- No patient or personal data is processed.
- `anahtar.json` (Stellar secret key) and `termolog.json` (API key) are excluded by `.gitignore` and must never be shared.
- Testnet only at this stage: no real funds, no payments.

## Roadmap

| Stage | Scope |
|---|---|
| Now (v0.3) | Hourly sealing, chain, gap detection, local receipts, browser verifier, read-only audit share |
| Next | Second pilot institution, external quality-auditor test, English/Turkish guides |
| Build | Windows installer and service, live dashboard with charts, threshold and "no data" alerts (e-mail/Telegram), sealed acknowledgement of each alert, audit-package export, more sensor vendors, mainnet |

## License

MIT © 2026 Fatih Koçan
