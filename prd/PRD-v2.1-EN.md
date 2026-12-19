# Proofwell: Product Requirements Document

**Tamper-evident environmental records, sealed on Stellar**

| | |
|---|---|
| Product | Proofwell: tamper-evident environmental records on Stellar |
| Document | Product Requirements Document (PRD), version 2.1 |
| Supersedes | PRD v2.0 (12 December 2026); Thesis Full PRD v1 / Rev2 |
| Owner | Fatih Koçan, IT Manager and Quality Auditor, Stellar İzmir Ambassador |
| Contact | [github.com/bigwarstart/proofwell](https://github.com/bigwarstart/proofwell) · X: @bigwarstart |
| Status | Working prototype (v0.3.3), in live pilot since 29 November 2026 |
| Live verifier | [bigwarstart.github.io/proofwell](https://bigwarstart.github.io/proofwell/) |
| Network | Stellar testnet (mainnet planned after further institutional approval) |
| License | MIT (open source) |
| Date | 19 December 2026 |

**What changed since v2.0.** The verifier now accepts only seals signed by the institution's own Stellar account. Version 2.0 described this check, but the software did not yet enforce it. The threat model states more precisely what is detected offline and what needs the network. Pilot figures share one cut-off time, and the repository and the verifier page are public.

## Contents

1. Executive summary
2. Problem and context
3. Goals, non-goals and success metrics
4. Users and personas
5. Current state and pilot evidence
6. Solution overview and architecture
7. Functional requirements
8. Non-functional requirements
9. Data formats and verification protocol
10. Threat model and limitations
11. Why Stellar, compliance and legal
12. Roadmap, milestones and budget
13. Risks, open questions and appendix

## 1. Executive summary

Proofwell makes changes to environmental sensor records detectable. Every hour, the readings of a temperature and humidity sensor are closed into a file, the file's SHA-256 fingerprint is sealed on Stellar, and each seal is chained to the previous one. Anyone holding a copy of the records can then verify, in a browser and without trusting the operator, that no sealed reading was changed and no hour is missing.

The first deployment runs in the server room of a private hospital in İzmir, Türkiye, using the sensor vendor's official API. Between 29 November 2026, 01:00 and 19 December 2026, 19:00 it sealed 498 of 498 hours, each within 15 minutes of the hour closing. The hospital's quality unit runs its checks from its own computer through a read-only share.

The problem is not specific to hospitals. Pharmacies, laboratories, cold-chain warehouses, food producers and data centers all keep environmental logs that auditors must take on trust today. Proofwell turns "trust our spreadsheet" into "check it yourself": only a fingerprint leaves the building, no patient or personal data is involved, and a seal costs a fraction of a cent.

This PRD defines the product, its users and its requirements. It also sets out the path from the current prototype to an installable product that any institution can deploy: first through an SCF Instaward, then through the SCF Build Award.

## 2. Problem and context

Environmental records are only as trustworthy as the person who can edit them. Today, institutions prove temperature and humidity compliance with logs that the institution itself controls.

### 2.1 How records are kept today

- **Paper or spreadsheet logs:** filled in by staff, easy to correct after the fact, and gaps are easily papered over.
- **Vendor cloud dashboards:** better, but the data sits in a third-party system. The customer cannot show an auditor that an export was not edited, and the history depends on the vendor's account and retention.
- **Local monitoring software:** data sits in a database that administrators can modify.

In all three cases, an auditor who asks "How do I know these readings were not changed later, and that no hours were deleted?" receives an assurance, not evidence.

### 2.2 Why it matters

- **Healthcare accreditation:** In Türkiye, hospital quality standards (SKS) and accreditation (TÜSKA) require monitoring and recording of environmental conditions for areas such as server rooms, pharmacies, medicine and vaccine storage, and laboratories. Records are reviewed during audits.
- **Data integrity expectations:** Regulated sectors increasingly expect records to be attributable, original and complete (often summarised as ALCOA+). Completeness, meaning that missing data is visible rather than hidden, is as important as accuracy.
- **Real consequences:** A server room that overheats can take hospital systems offline. A vaccine fridge outside its range can spoil stock worth thousands. When something goes wrong, the record is the evidence.

### 2.3 Why now

- Sensor vendors now offer APIs, so readings can be collected automatically without touching the device.
- Public blockchains can timestamp a fingerprint permanently for a fraction of a cent, with finality in seconds.
- A working prototype exists and is producing real evidence in a hospital today.

## 3. Goals, non-goals and success metrics

### 3.1 Goals

1. **Prove integrity:** Any change to a sealed record is detected by anyone holding a copy, without trusting the operator.
2. **Prove completeness:** Missing hours and missing readings are visible, never silently absent.
3. **Independent verification:** An auditor can verify in a browser, offline if needed, with no account, installation or blockchain knowledge.
4. **Zero disruption:** No change to existing devices, networks or clinical systems; data is read through the vendor's official API.
5. **Privacy by design:** Only fingerprints leave the institution; no patient or personal data is processed.
6. **Easy to adopt:** A non-developer IT team can install and run Proofwell (Build Award target).

### 3.2 Non-goals

- Proofwell does not replace the sensor vendor's own monitoring or alarms. It is an additional evidence layer.
- It does not prove that a sensor is accurate or correctly placed. Calibration remains the institution's responsibility.
- It does not store readings on-chain or in any Proofwell cloud.
- It does not handle payments, tokens or crypto assets for institutions.
- It is not a medical device and does not process patient data.

### 3.3 Success metrics

Pilot figures are as of **19 December 2026, 19:00** (Türkiye time) unless another date is given.

| Metric | Target | Current (pilot) |
|---|---|---|
| Seal coverage: hours sealed / hours elapsed | 100% | 100% (498 of 498 hours) |
| Hours without a seal on Stellar | 0 | 0 |
| Hours sealed within 15 minutes of closing | 99% | 100% (498 of 498) |
| Reading completeness, visible and reported | ≥ 97% | 97.3% (3,364 of 3,456; measured 7 December, since v0.3) |
| Time for an auditor to verify all records | < 1 minute | Under 1 minute for 259 files (9 December). Since v0.3.3, reading 500 seals from the network takes about 4 seconds |
| Institutions running Proofwell | 2 by Instaward completion, 5 by Build Award completion | 1 |
| Independent written evaluations (quality unit, external auditor) | 2 | 0 completed; form ready |
| Running cost per sensor per year | < $1 | ≈ 0.09 XLM in network fees per device-year |

The first three rows can be checked by anyone from the public transaction history of the recorder account (section 5.1).

## 4. Users and personas

| Persona | Role | Needs | What Proofwell gives them |
|---|---|---|---|
| IT operator | Installs and runs the recorder on a server | Low maintenance, clear errors, no risk to other systems | Scheduled recorder, self-stopping on API errors, chain audit command, read-only audit share, update tool with rollback |
| Quality director / quality unit | Owns compliance; checks records daily or weekly | One-click check without IT help; evidence for audits | Desktop shortcut to a verifier that checks all records in under a minute, from their own PC |
| External auditor (SKS, TÜSKA, ISO, customer audit) | Assesses whether records can be trusted | Independent proof, no need to trust the institution | Single HTML verifier that runs offline or from a public URL; links to the public Stellar record |
| Institution management | Approves use; accountable for compliance | Low risk, low cost, no patient data, clear exit | Written pilot approval, testnet only, no payments, can stop at any time |
| Responder on duty (Build Award) | Reacts to temperature problems | Early warning, record of the response | Threshold and "no data" alerts, sealed acknowledgement of each alert |

### 4.1 Key user journeys

**J1. Daily check by the quality unit (live today).** The quality director double-clicks the Proofwell shortcut, selects the P: drive and sees "All records verified", the number of hours and any gaps. From v0.3.2 the institution's account address is entered once and remembered. Elapsed time: under a minute.

**J2. Audit day (ready).** The auditor receives a USB stick with the records and the verifier page, and the institution's account address on the approval letter. On their own laptop they verify everything, open any hour on the Stellar explorer, and then change a single reading in a copy to watch the verifier flag it in red.

**J3. Incident review (capability built; no alarm has occurred in the pilot yet).** After a cooling failure, management asks what happened. The alarm event was sealed within minutes of the status change, so the timeline cannot be rewritten afterwards.

**J4. New institution onboarding (Build Award).** An IT person runs the installer, enters the vendor API key, and the setup wizard creates the Stellar account. Sealing starts within the hour, and the quality unit receives its shortcut.

**J5. Alert and response (Build Award).** The server room passes 25 °C. The on-duty person gets a Telegram message, fixes the cooling and records "cooling unit reset" in the dashboard. That acknowledgement is sealed and becomes corrective-action evidence.

## 5. Current state and pilot evidence

Proofwell is not a concept. It is running code with 20 days of continuous evidence.

### 5.1 Pilot facts

| Item | Value |
|---|---|
| Site | Server room of a private hospital in İzmir (name withheld by agreement) |
| Data source | Termolog temperature/humidity device, official vendor API (read-only, 5-minute polling) |
| Runs on | Windows Server virtual machine in the hospital, Task Scheduler as SYSTEM |
| Installed version | v0.3.1; the update to v0.3.3 is ready to install |
| Live since | 29 November 2026, 01:00 (Türkiye time) |
| Hourly seals (19 December, 19:00) | 498 of 498 hours, none missing, all within 15 minutes of the hour closing |
| Last full file check reported | 9 December, 21:00: 259 files, all verified, chain intact |
| Chain coverage | Files sealed before v0.3 (1 December) predate the chain. Every file since then carries a closing line, a salt and a link to the previous seal |
| Readings received / expected (7 December) | 3,364 / 3,456 (97.3%); the shortfall comes from the v0.3 upgrade pause and brief connection drops, all recorded |
| Alarm events | None so far, so event sealing has not yet been exercised by a real alarm |
| Recorder account | `GDOLKR7CTBFY5K4Z5BXPLW3RXITWW4M2LXD5SXXE2XLWTETY5ROZGKVG` (Stellar testnet) |
| Independent check | Quality unit verifies from its own PC through a read-only network share |
| Institutional approval | Written pilot approval drafted; signature and stamp in progress |

### 5.2 Delivered components

| Component | Status | Notes |
|---|---|---|
| Recorder (Node.js) | Live | Collect, hourly close, seal, alarm events, empty-hour sealing, chain, safe retry, receipts |
| Chain audit (`npm run kontrol`) | Live | Changed or missing files, broken links, gaps, reading counts; optional online check including the signing account |
| Browser verifier (single HTML) | Live | Offline cryptographic checks, account pinning, live Horizon comparison when reachable, TR/EN, copyable report |
| Public verifier page | Live | GitHub Pages; files are processed in the browser and never uploaded |
| Read-only audit share | Live | Hourly copy without secrets; dedicated read-only Windows account |
| Auditor PC setup script | Live | Maps the share and creates a desktop shortcut; no stored password |
| Server update tool | Ready | Backs up, updates, audits every seal and rolls back if the new version does not start |
| Open-source repository | Live | Public on GitHub, MIT licence, synthetic sample data, 19 automated verifier tests including forged-receipt attacks |
| Pilot approval letter and user evaluation form | Ready | Templates reusable for new institutions |

### 5.3 Version history

| Version | Date | Change |
|---|---|---|
| v0.1 | 28 Nov 2026 | Manual sealing and verification of a single file on testnet |
| v0.2 | 29 Nov 2026 | Termolog integration, hourly files, alarm events, scheduled operation |
| v0.3 | 1 Dec 2026 | Closing line with counts and salt, chain, empty-hour sealing, safe retry, local receipts, ledger audit |
| v0.3.1 | 7 Dec 2026 | Fix: transaction ID computed correctly before submission; browser verifier; audit share |
| v0.3.2 | 19 Dec 2026 | Verifier pins the institution's account and rejects receipts signed by any other key; the ledger overrides a matching receipt; late seals and deleted latest hours are reported online. Recorder waits for the full validity window before resubmitting and keeps the chain order after a failed seal. Automated tests |
| v0.3.3 | 19 Dec 2026 | Temporary Horizon errors no longer show intact files as altered; network check about 20 times faster; public verifier page; server update tool |

## 6. Solution overview and architecture

Proofwell has three parts: a recorder inside the institution, the Stellar network as a public timestamp, and a verifier that anyone can run. No Proofwell server sits in between.

```mermaid
flowchart LR
  subgraph I[Inside the institution]
    S[Sensor<br/>vendor API] -->|every 5 min| R[Recorder<br/>collect, close, seal]
    R --> F[Records<br/>hourly files, receipts]
    F --> A[Audit share<br/>read-only copy]
  end
  R -->|SHA-256 only, hourly| N[Stellar network<br/>fingerprint in memo]
  A -->|copy| V[Verifier<br/>auditor's browser]
  N -->|online check| V
```

*Figure 1. Architecture and data flow. Proofwell sends only fingerprints to Stellar; anyone can verify a copy of the records.*

### 6.1 Data flow

1. **Read.** Every 5 minutes the recorder calls the vendor API (Termolog today) and receives the latest readings per sensor.
2. **Record.** New readings are appended to the current hour's file, `olcumler/YYYY-MM-DD/HH.jsonl`, one JSON line per reading. A status change (normal → alarm, alarm → normal, no data) is written as a separate event file in `alarmlar/`.
3. **Close.** After the hour ends, a closing line is appended: expected and received readings per sensor, a 32-byte random salt, and a link to the previous seal. An hour with no readings still gets a file with "0 received".
4. **Seal.** SHA-256 of the closed file is placed in the hash memo of a zero-value Stellar transaction (a no-op `bumpSequence`), signed with the institution's key and submitted. Event files are sealed immediately.
5. **Receipt.** The confirmed transaction (ID, ledger, time, signed envelope) is saved to `makbuzlar/` and the ledger `muhurlenenler.json` is updated.
6. **Share.** Hourly, records and receipts (never keys) are copied to a read-only audit share.
7. **Verify.** The auditor's browser recomputes each fingerprint, checks it against the receipt signed by the institution's account and against the chain, and, when online, against the live Stellar record.

Once sealed, a file is never modified. Readings that arrive late are written to a separate `-gec` (late) file, which is sealed in turn.

### 6.2 Components

| Component | Technology | Responsibility |
|---|---|---|
| Vendor adapter (`termolog.js`) | Node.js, HTTPS | API calls, rate-limit handling, stops itself on authentication errors to avoid IP blocking |
| Collector (`5-topla.js`) | Node.js | Hourly files, event files, closing lines, empty hours, chain |
| Sealer (`ortak.js`) | Node.js, @stellar/stellar-sdk | Build, sign, submit; safe retry using the precomputed transaction ID; receipts |
| Ledger audit (`6-zincir-kontrol.js`) | Node.js | Full integrity, chain and gap report; optional online check and receipt backfill |
| Browser verifier (`docs/index.html`) | Vanilla JS, WebCrypto, tweetnacl | Independent verification, offline-capable, no installation |
| Windows helpers | Batch, PowerShell | Scheduled audit copy, auditor PC setup, server update with rollback |
| Stellar network | Horizon API | Public, timestamped record of every fingerprint |

### 6.3 Target architecture (Build Award)

- **Proofwell Service:** a Windows service (Linux daemon later) that replaces scheduled scripts, with a guided installer.
- **Local dashboard:** a web panel on the institution's network with live values, charts, alerts, chain status and audit-package export. The verifier is built in.
- **Alert engine:** custom thresholds, "no data" detection, notifications by e-mail and Telegram, and sealed acknowledgements.
- **Adapter interface:** a plug-in interface so other sensor vendors can be added without touching the core.
- **Batching (optional):** a Merkle root per hour across many sensors or sites, keeping one transaction per hour as deployments grow.

## 7. Functional requirements

Priority: P0 = required for the product to be credible, P1 = required for multi-institution use, P2 = valuable later. Status reflects v0.3.3.

### 7.1 Recording and sealing

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR01 | Read sensor readings from the vendor's official API, respecting its rate limits | P0 | Done |
| FR02 | Write each new reading once to an hourly file; never modify a sealed file | P0 | Done |
| FR03 | Record status changes (alarm high/low, back to normal, no data) as separate event files and seal them immediately | P0 | Done |
| FR04 | Close each hour with expected and received counts per sensor | P0 | Done |
| FR05 | Create and seal a file for hours with no data | P0 | Done |
| FR06 | Add a random 32-byte salt to every closing line | P0 | Done |
| FR07 | Link each closing line to the previous seal (fingerprint and transaction ID) | P0 | Done |
| FR08 | Seal SHA-256 of each file in a Stellar transaction memo | P0 | Done |
| FR09 | On timeout, check whether the transaction landed before resubmitting | P0 | Done (full validity window since v0.3.2) |
| FR10 | Store a local receipt with the signed envelope for every seal | P0 | Done |
| FR11 | Stop automatically on API authentication errors and wait for an operator | P0 | Done |
| FR12 | Write late readings to a separate late file instead of altering sealed files | P1 | Done |
| FR13 | Support more than one device and more than one vendor through adapters | P1 | Partly: several devices supported in code; second vendor planned |
| FR14 | Optionally aggregate many files into one Merkle root per hour | P2 | Planned |

### 7.2 Verification and audit

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR20 | Audit the whole ledger from the command line: changed, missing, chain, gaps, counts | P0 | Done |
| FR21 | Verify records in a browser with no installation and no upload of files | P0 | Done |
| FR22 | Verify the receipt cryptographically offline: transaction ID, signature by the institution's account, memo | P0 | Done (account check since v0.3.2) |
| FR23 | Compare seals with the live Stellar record when the network is reachable: memo, success and signing account | P0 | Done (account check since v0.3.2) |
| FR24 | Show gaps, broken chain links and reading counts per hour | P0 | Done |
| FR24a | Pin the institution's account; without it, show which accounts signed the receipts and never show a full "verified" verdict | P0 | Done (v0.3.2) |
| FR24b | When online, report seals by the institution's account that are newer than the selected records | P0 | Done (v0.3.2) |
| FR24c | When online, flag hourly files sealed more than 2 hours after their hour closed | P1 | Done (v0.3.2) |
| FR25 | Never read secret files, even if the user selects them | P0 | Done |
| FR26 | Provide a copyable text report and Turkish and English interfaces | P1 | Done |
| FR27 | Provide a read-only audit copy and a one-click auditor setup | P1 | Done (Windows) |
| FR28 | Export a signed audit package (records, receipts, PDF summary) for a date range | P1 | Planned |
| FR29 | Host a public verifier page (GitHub Pages) | P1 | Done |

### 7.3 Monitoring and alerts (Build Award)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR30 | Dashboard with current values, colour-coded status and last seal | P1 | Planned |
| FR31 | Charts for 24 hours, 7 days and 30 days with limit lines | P1 | Planned |
| FR32 | User-defined warning thresholds below the device's own alarm limits | P1 | Planned |
| FR33 | "No data" alert after a configurable silence (default 15 minutes) | P1 | Planned |
| FR34 | Notifications by e-mail and Telegram; sound and on-screen alert while the panel is open | P1 | Planned |
| FR35 | Acknowledge an alert with name, time and action taken; seal the acknowledgement | P1 | Planned |
| FR36 | Weekly summary e-mail to the quality unit (seals, gaps, alerts) | P2 | Planned |
| FR37 | Configurable local retention period for readings | P2 | Planned |

### 7.4 Installation and operations (Build Award)

| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR40 | Windows installer that bundles the runtime | P1 | Planned |
| FR41 | Setup wizard: vendor API key, device discovery, Stellar account creation and funding | P1 | Planned |
| FR42 | Run as a Windows service with automatic restart | P1 | Planned |
| FR43 | Encrypted storage of keys (Windows DPAPI) | P1 | Planned |
| FR44 | Health page: last reading, last seal, network status, disk space | P1 | Planned |
| FR45 | Mainnet switch with an explicit institutional approval step | P2 | Planned |

Basic versions of FR28, FR36, FR43 and FR44 are brought forward to the Instaward (WP4).

## 8. Non-functional requirements

### 8.1 Security

- **NFR-S1:** The Stellar secret key and vendor API key are stored only on the recording server and are excluded from version control. They are never shown in logs or screenshots. Target: encrypted with Windows DPAPI.
- **NFR-S2:** The audit share is read-only, uses a dedicated local account with no other rights, and contains no secrets.
- **NFR-S3:** The verifier performs all computation in the browser, uploads no files, and never reads files named as secrets. When online it asks Horizon for the institution's public transactions and loads its fonts from Google Fonts.
- **NFR-S4:** The recorder only reads from the vendor API; it never writes to devices or changes their settings.
- **NFR-S5:** Dependencies are minimal: the Stellar SDK for the recorder and tweetnacl for the verifier, inlined so it works offline. Exact versions are recorded in committed lockfiles.

### 8.2 Privacy and data protection

- **NFR-P1:** No personal data and no patient data are processed. Only environmental readings, device codes and timestamps are handled.
- **NFR-P2:** Only SHA-256 fingerprints are written to the blockchain. The salt prevents guessing readings from a fingerprint.
- **NFR-P3:** Readings stay on institution systems; Proofwell sends them nowhere. The vendor's own cloud service is part of the existing setup and outside Proofwell's scope.
- **NFR-P4:** Public material identifies pilot institutions by code (for example "Pilot Institution 1") unless they consent in writing to be named.

### 8.3 Reliability

- **NFR-R1:** A Stellar network outage never loses collected readings: unsealed files are retried automatically on the next run. Readings missed during a vendor API outage are recorded as gaps, not hidden.
- **NFR-R2:** A file is not sealed twice. If a submission times out, the recorder keeps looking for the precomputed transaction ID until the 60-second validity window has passed, and only then treats it as not submitted. A closed file whose seal failed is sealed before any newer file, so the chain order matches the ledger.
- **NFR-R3:** Evidence survives testnet resets through local receipts that contain the full signed transaction.
- **NFR-R4:** Target: 99% of hours sealed within 15 minutes of the hour closing.

### 8.4 Performance and scale

- **NFR-PF1:** The verifier checks 250+ files in under a minute on an ordinary office PC.
- **NFR-PF2:** One device produces 24 hourly seals per day plus event seals. Many devices or sites can be batched into one Merkle root per hour (FR14).

### 8.5 Cost

| Item | Calculation | Result |
|---|---|---|
| Hourly seals per device-year | 24 × 365 | 8,760 transactions |
| Network fee per transaction (base fee) | 100 stroops | 0.00001 XLM |
| Fees per device-year | 8,760 × 0.00001 XLM | ≈ 0.09 XLM |
| Account minimum balance (mainnet) | Two base reserves | ≈ 1 XLM, one-time, held not spent |

Fees can rise briefly during network congestion, but even a tenfold increase keeps the annual fee per device below 1 XLM. The institution never needs to buy or hold crypto assets during the pilot, because testnet uses free test funds.

### 8.6 Usability

- **NFR-U1:** The verifier is understandable to non-technical quality staff: a single verdict, colour-coded hours and plain-language explanations.
- **NFR-U2:** The verifier is available in Turkish and English. Recorder messages and the installation guide are currently in Turkish; an English guide is part of WP1.
- **NFR-U3:** Operators get clear messages and a single command (`kontrol`) that tells them whether everything is in order.

## 9. Data formats and verification protocol

The formats are open and simple, so anyone can build an independent verifier.

### 9.1 Files

| File | Location | Content |
|---|---|---|
| Hourly readings | `olcumler/YYYY-MM-DD/HH.jsonl` | One JSON object per reading: device, serial, sensor ID and name, type, unit, value, timestamp, status, alarm limits; closing line at the end |
| Event | `alarmlar/<time>_<sensor>_<status>.json` | One status change: previous and new status, sensor, value; salt and chain link are added before sealing |
| Late readings | `olcumler/YYYY-MM-DD/HH-gec-<run ID>.jsonl` | Readings that arrived after their hour was sealed |
| Ledger | `muhurlenenler.json` | Per sealed file: path, type, fingerprint, transaction ID, date |
| Receipt | `makbuzlar/<transaction ID>.json` | Transaction ID, success, ledger, close time, account, memo (base64 and hex), signed envelope (`zarf_xdr`) |

### 9.2 Closing line (format version 3)

```json
{"kayit":"muhur_bilgisi","surum":3,
 "saat":"2026-12-01T14:00–15:00 (Türkiye saati)",
 "ozet":{"beklenen_toplam":24,"gelen_toplam":24,
         "sensorler":[{"sensor":"<device>:<id>","ad":"<name>","beklenen":12,"gelen":12,"eksik":0}]},
 "tuz":"<64 hex characters>",
 "onceki_muhur":{"dosya":"olcumler/2026-12-01/13.jsonl",
                 "parmakIzi":"<sha256 hex>","islemKimligi":"<tx id>"},
 "kapanis_zamani":"2026-12-01T15:00:41+03:00"}
```

### 9.3 Stellar transaction

- Operation: `bumpSequence` to 0 (a no-op that moves no funds)
- Memo: type `hash`, 32 bytes = SHA-256 of the complete file bytes
- Fee: base fee (100 stroops); time bound: 60 seconds
- Source and signer: the institution's Proofwell account

### 9.4 Verification algorithm

For each file F:

1. Compute `h = SHA-256(bytes of F)`.
2. Find the receipt whose memo equals `h`. Decode its signed envelope and recompute the transaction ID as `SHA-256(SHA-256(network passphrase) ‖ ENVELOPE_TYPE_TX ‖ transaction)`. It must equal the receipt's transaction ID.
3. Verify the Ed25519 signature against the source account's public key. The source account must be the institution's account, taken from the institution's approval letter and not from the records being checked. The memo in the envelope must equal `h`.
4. If online, fetch the transaction from Horizon. It should exist, be successful, carry memo `h` and come from the institution's account. Its ledger close time is the proof of when F existed. An hourly file sealed more than 2 hours after its hour closed is flagged for review.
5. Read the closing line of F. Its `onceki_muhur.parmakIzi` must equal the fingerprint of the previous sealed file.
6. Across all hourly files, every hour between the first and the last must be present. If online, seals by the institution's account that are newer than the newest selected file are reported.

| Verdict | Meaning |
|---|---|
| Verified | Steps 1–3 pass and the ledger holds no other fingerprint for this path |
| Altered | The ledger or Stellar holds a different fingerprint for this path, or the Stellar record is from another account |
| No receipt | Listed in the ledger, but no accepted receipt; only the online check can confirm |
| Seal not found | The file looks sealed but has no matching receipt or ledger entry |
| Not sealed yet | The hour has not closed |

A chain link is *Broken* if the previous file is present but its fingerprint differs. The page shows the overall result "All records verified" only when the institution's account is entered, every file is verified and no check raised a warning about a file. A seal that is missing from the network (for example after a testnet reset) and a late seal are such warnings. If Horizon cannot be reached or returns an error, the page says so and relies on the offline checks.

## 10. Threat model and limitations

Proofwell proves that records have not changed since they were sealed. The table states what it protects against and what it does not.

| Threat | Mitigation | Residual risk |
|---|---|---|
| Staff edit a reading after the fact | File fingerprint no longer matches its seal; the verifier flags *Altered* | None after sealing, with the account pinned |
| An hour of inconvenient data is deleted | Chain link and gap check reveal a missing hour between sealed hours. Online, newer seals on the institution's account reveal deletion of the latest hours | Offline, deletion of the **latest** hours is not detected, because each seal only points backwards |
| Someone edits a file and updates the local ledger | A receipt for the new fingerprint would have to be signed by the institution's account | Requires the account to be pinned |
| Someone fabricates a receipt | Only receipts signed by the pinned institution account, over the recomputed transaction ID, are accepted. Covered by automated tests | The auditor must take the address from a trusted source, not from the shared records |
| Records are "re-sealed" later with corrected data | Online, each seal's ledger close time is compared with its hour; seals more than 2 hours late are flagged | A key holder can re-seal; detectable online, not preventable. The close time stored in a receipt is not signed and is not proof |
| Data manipulated before sealing (within the open hour) | Readings come directly from the vendor API; hours close automatically; alarm events are sealed within minutes | A window of up to about one hour; can be narrowed with more frequent sealing |
| The vendor or sensor reports wrong values | Out of scope: Proofwell attests to what was received, not to physical truth | Calibration and vendor controls remain necessary |
| Secret key stolen | Key stays on the server, excluded from shares and the repository; DPAPI encryption planned (FR43) | A thief can sign new seals, including offline receipts for altered past files. The online check exposes these; the offline check does not. The account must then be replaced and the new address announced |
| Testnet reset erases history | Local receipts contain the full signed transaction and remain verifiable offline | Public lookup and proof of time are lost for testnet seals; mainnet resolves this |
| Vendor API outage | Retries, "no data" events, empty hours sealed as "0 received" | The gap is recorded, not filled |
| Audit share tampered with | Altered files and forged receipts are detected, so the share itself need not be trusted | Deleting the latest files is detected only online |

**Key limitation, stated plainly:** Proofwell cannot prove a reading was true. It proves that a sealed record has not changed since its seal, and it makes missing records visible. That is precisely the question auditors cannot answer today. For the strongest result, auditors should verify online with the institution's account entered.

## 11. Why Stellar, compliance and legal

### 11.1 Why Stellar

- **Fit for the job:** A native 32-byte hash memo carries exactly one SHA-256 fingerprint. No smart contract is needed, so there is less to audit and less that can fail.
- **Fast finality:** Ledgers close in about five seconds, and a seal is final once included; there are no reorganisations to wait out.
- **Predictable, tiny fees:** At the base fee, a device's full year of hourly seals costs about 0.09 XLM.
- **Mature tooling:** Official SDKs, the public Horizon API and independent explorers (for example stellar.expert) let any auditor look up a seal without our help.
- **Room to grow:** Today the institution's account is taken from its approval letter. Soroban smart contracts can later host a public registry of institution accounts, so verifiers can look up which account belongs to which site. Merkle batching can serve multi-site deployments.
- **Ecosystem:** The Stellar Community Fund and the Türkiye community offer a path from pilot to product, and the project contributes a real-world, non-financial use case to the network.

### 11.2 Compliance and legal position (Türkiye)

| Topic | Position |
|---|---|
| Personal data (KVKK) | No personal or patient data is processed or transferred; only environmental readings and fingerprints |
| Crypto-asset payment restrictions | Proofwell makes no payments and the institution holds no crypto assets during the pilot; testnet funds have no monetary value |
| Institutional approval | Written pilot approval by management, covering scope, data, testnet-only use, coding of the institution's name and the right to stop at any time (signature in progress). The recorder account address is to be stated in the letter |
| Mainnet use | Only after a separate written approval from the institution |
| Vendor terms | Data is read through the vendor's official API within its published rate limits |
| Medical device regulation | Not applicable: Proofwell does not diagnose, treat or monitor patients |
| Accreditation (SKS, TÜSKA) | Proofwell supports, and does not replace, the institution's official quality records |

The owner is not a lawyer. Institutions adopting Proofwell outside the pilot should confirm their position with their own legal and data-protection advisors.

## 12. Roadmap, milestones and budget

### 12.1 Phases

| Phase | Timing | Outcome |
|---|---|---|
| 0. Prototype and pilot | Nov–Dec 2026 (done) | Live in one hospital; public repository and verifier; audit share; approval and evaluation templates |
| 1. SCF Instaward | About 8 weeks after award | Full open-source release with guides, second institution, external auditor evidence, hardening, community |
| 2. SCF Build Award | About 6 months after Phase 1 | Installable product with dashboard, alerts and multi-vendor support; 5 institutions; mainnet option |
| 3. Growth | After Build Award | More sectors (pharmacy, lab, cold chain, data center), partners and integrators |

### 12.2 Instaward work packages

| WP | Deliverable | Acceptance evidence | Hours | Progress (19 Dec 2026) |
|---|---|---|---|---|
| WP1 | Open-source release: GitHub repository, public verifier on GitHub Pages, Turkish and English install and audit guides | Public repo and live verifier URL | 20 | Repository and verifier live; English guides remain |
| WP2 | Second pilot institution: approval letter, installation, 2+ weeks of continuous sealing | Signed approval (name coded); ledger audit with 0 gaps | 25 | Institution to be selected |
| WP3 | Independent evaluation: written feedback from the quality unit and an external quality auditor, including a tamper test (changing a reading, deleting an hour, adding a receipt signed by a different key) | Two signed evaluation forms; summary report | 15 | Form ready |
| WP4 | Hardening: encrypted key storage, health check, weekly summary e-mail, basic audit-package export | Release v0.4 with changelog and tests | 40 | Verifier tests in place |
| WP5 | Community and reporting: İzmir presentation or meetup, progress posts, final report | Event record, posts, final report | 20 | Planned |
| **Total** | | | **120** | |

| Budget item | Amount (USD) |
|---|---|
| Development and deployment: 120 hours × $40 | 4,800 |
| Infrastructure: domain, backup storage, test equipment | 200 |
| **Total requested** | **5,000** |

No funds are used to buy crypto assets or to pay institutions. Pilot institutions bear no cost.

### 12.3 Build Award scope (indicative)

- Windows installer, service and setup wizard (FR40 to FR44)
- Dashboard with live values, charts and chain status (FR30, FR31)
- Alert engine with thresholds, "no data" alerts, e-mail and Telegram, and sealed acknowledgements (FR32 to FR35)
- Vendor adapter interface with at least one additional vendor (FR13)
- Merkle batching for multi-site deployments (FR14)
- Soroban-based registry of institution accounts (exploratory)
- Mainnet operation with institutional approval (FR45)
- Five institutions in at least two sectors

Budget and milestones for the Build Award will be detailed in that application, based on the Instaward results.

## 13. Risks, open questions and appendix

### 13.1 Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Second institution is slow to approve | Medium | High | Reusable approval letter; start with institutions already served by the owner's consulting work; offer a 30-day trial |
| Dependence on a single sensor vendor | Medium | Medium | Adapter interface (FR13); add a second vendor in the Build phase |
| Vendor API changes or limits | Low | Medium | Isolated adapter; automatic stop on errors; gaps recorded |
| Testnet reset during pilot | High (2–4 per year) | Low | Local receipts; mainnet after approval |
| Secret key exposure | Low | Medium | Server-only storage, read-only share, DPAPI encryption planned; the online check exposes back-dated seals |
| Single developer | Medium | Medium | Open source, documented formats, tests; community contributors |
| Misunderstanding the claim ("proves temperature was correct") | Medium | Medium | Clear wording in the verifier, documents and training: Proofwell proves records are unaltered and makes gaps visible |

### 13.2 Open questions

- Which institution will be the second pilot, and in which sector (hospital, pharmacy, laboratory)?
- Which external quality auditor will run the independent test?
- Should sealing happen more often than hourly for sensitive areas such as vaccine storage?
- Which second sensor vendor offers a suitable API?
- When will mainnet operation be approved, and who funds the minimum account balance?

### 13.3 Glossary

| Term | Meaning |
|---|---|
| Fingerprint (SHA-256) | A 64-character code computed from a file; any change to the file changes it completely |
| Seal | A Stellar transaction whose memo holds a file's fingerprint |
| Institution account | The Stellar account (`G…`) that signs every seal for one institution. Once it is entered, the verifier accepts only seals from this account |
| Receipt (makbuz) | Local copy of a seal, including the signed transaction |
| Chain | Each hour's closing line references the previous seal |
| Gap | An hour with no sealed file |
| Salt (tuz) | Random bytes that stop anyone guessing readings from a fingerprint |
| Testnet / mainnet | Stellar's test network (free, may reset) and production network |

### 13.4 Reference transactions (Stellar testnet)

| Seal | Transaction ID |
|---|---|
| First chained seal (v0.3) | `943536b4aa8e6bcb012ba5b4a255818fe3037305bdd58f35ec4818cf790970c2` |
| Hourly file 18:00–19:00, 29 Nov | `3415b96f67bc515deb58f4e24c5ce449266983a6a9f4f52da04c161fae640752` |
| Hourly file 19:00–20:00, 29 Nov | `72e6ceda9cef6955a707aa7a86986f5464e204bbc2204e67513c3f73505b209f` |
| First demo seal (v0.1) | `d2f129bc425ffe81d58848d6afb8abaefeee65e3cc3005389d6b22f9285906a8` |

Each can be viewed at `https://stellar.expert/explorer/testnet/tx/<transaction ID>` while the current testnet persists.

### 13.5 Repository

| Folder | Contents |
|---|---|
| `kayit/` | Recorder (Node.js) |
| `dogrulama/` | Verifier source, build script, tests, sample-data generator |
| `docs/` | Built verifier page (GitHub Pages) |
| `ornek-veri/` | Synthetic sample records and receipts |
| `araclar/windows/` | Audit-share, auditor-setup and server-update scripts |
| `prd/` | This document |
