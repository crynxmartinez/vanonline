# VanOnline print review · 17 December 2026

The local Round 2 review has SHA-256 `29346505cd7e66026832f048b1c5a61972aca1bb8aa2b23aef79ee1879a6a497`. The checkout and Downloads search found no later reviewed copy. The local check cannot detect edits that exist only in a remote spreadsheet.

The [dated inventory](dispositions.csv) lists 476 distinct print IDs and 592 current skill records. BT01/001–027 were approved. Twenty-four printed cards changed behavior. BT01/011, BT01/015 and BT01/019 retained the existing Sentinel rules. The other 449 prints remain pending, including any names also printed elsewhere.

## Reproduce

- Run `node scripts/review-audit.mjs` in the checkout with Python and openpyxl available. A different workbook path may be supplied as an argument. The check rejects a changed approval set, missing or repeated print IDs, notes, name discrepancies or changed approved bodies. Compare the new workbook hash with the one above for header, formatting or submitted-text edits.
- Review `qa-temp/nine/cards/decisions.json` locally. It retains B, F, G, H, N and S separately, the previous and reviewed skills, zones, timing, costs, targets, duration, limits, differences and relevant test files. This private output and the workbook must stay outside Git. Compare the new `dispositions.csv` with this dated snapshot.
- Run `npm test -- --exclude 'qa-temp/**' --maxWorkers=1 --testTimeout=60000 src/review.test.ts src/match.test.ts src/skill-ui.test.ts src/routes.test.ts src/sandbox.test.ts src/session.test.ts`. The fixtures cover both Stern outcomes and all six routes. The first run of the new Alfred, Overlord and recording tests failed before implementation as expected.
- For the isolated coverage run the two existing scripts were copied to `qa-temp/nine/cards`, the report paths redirected there, and the practice sample players opted into `roundTwo`. Running the copied `coverage.mjs` reported 476 data, 57 timing, 474 activation, 24 cost, 11 target, 57 resolution, 5 expiry, 2 interaction, 476 AI and 476 visual observations with no failures. The AI and visual columns are smoke checks. A card may have multiple skills, and a successful call alone does not prove the card's behavior.

## Scope and interpretation

- No conflicting print decisions surfaced. The three starters with a draw alternative keep their former Persona in Soul when drawing. Cocoa keeps the optional call only.
- Mandatory target selection follows an accepted payment. Optional payments can be declined before spending. Alfred's two routes share one per-copy limit. Stand and the additional drive modifier expire with the appropriate turn.
- Mocha counts distinct Battle Sister names across unit and Guardian circles, including itself. Her two-card look is private to the acting seat. Wiseman responds to actual inspect operations, excluding unrestricted deck searches and trigger checks.
- Earlier recordings and unversioned scenario saves keep pre-review costs and legal choices. The catalog describes the reviewed rules. Pending skills retain their prior implementations, except that approved cards can respond to existing actions by those skills.
- No new ruling was inserted for pending card designs. The smoke report leaves unexercised cells explicitly open. Manual owner review is still needed for pending prints.
