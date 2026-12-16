# VanOnline • Nine priorities • December 17, 2026

This release extends Legacy Prem 1.5 from 05b28f0. Public play stays casual. The ranked queue, recovery-code registration, rating and server-issued rewards are test features. They require explicit isolated-server configuration. Local cosmetics and levels work offline.

## Walkthrough and evidence

Evidence paths below are relative to the VanOnline checkout. Raw screenshots, workbook data and disposable databases stay out of Git.

| # | Try it | Evidence |
| --- | --- | --- |
| 1 | Equip Kagero. Check Aleph, Dragonic Overlord and Bahr on Home. Ride, then replace an Ally and watch the outgoing copy reach Drop before the new unit lands. Guard with 10K against 18K on a 13K Persona. The gap is 5K. | `qa-temp/cinema/screens/after-block-3010ms.png` and `qa-temp/nine/after-arrivals.txt`. Both measured ride offsets were 0 px at 667, 844 and 1440. Sixth-card hold measured 1,001 ms and the flip animation was 850 ms. |
| 2 | Start a new game and inspect Alfred's two search options. Earlier recorded games use their original generation of rules. | [Review inventory](review-2026-12-17/README.md), `qa-temp/nine/cards/CARD-VERIFICATION.md`. 476 print IDs, 592 skills, 24 changed, 3 retained approvals, 449 pending. |
| 3 | Run the two-client tests, reload the defender during guard, then compare the score and clocks on both screens. | `qa-temp/nine/cinema-pvp.txt`, `server/ranked.test.ts`, `server/store.test.ts`. The check uses both seats and an in-memory PostgreSQL database. |
| 4 | Tap Inspect and a unit, hold a card, or focus a unit and press I. Read the conditions and ledger. Back or Escape returns to the board. | `qa-temp/nine/visual/667-inspect.png` and `src/inspection.test.ts`. |
| 5 | Copy a starter, edit its Ride line, tap a validation issue, compare a replacement, analyze the draft and open Practice Combo. Return, save, equip and reload. | `qa-temp/workshop-1797461857163`, `scripts/workshop-journey.cjs`. Unscripted routes measure pieces only. Incompatible lesson decks use a Grade 3 Main practice position. |
| 6 | Start Quick Match. Skip the introduction or let it run for 1.75 seconds. Review the result, open key turns, edit the deck or rematch. | `qa-temp/nine/visual/844-intro.png` and `844-result.png` in that folder. A surrender has no deciding hit. Online recap uses recent public totals only. |
| 7 | Open Player → Progress. Preview gear, choose Profile or Deck, equip a cleared item, then restore the default. | `qa-temp/nine/visual/844-collection.png` and `src/campaign.test.ts`. Local level rises every five recorded offline finishes. Previously deleted history cannot be backfilled. No competitive benefit. |
| 8 | In the private setup below open Fight → Ranked. Register distinct test profiles, queue, cancel or accept, and inspect the provisional rating after a result. | `qa-temp/nine/ranked/run.txt`, `queue-0.png`, `block-0.png` and `ladder-0.png`. |
| 9 | Select the Home progress indicator or Player → Progress. Review the server-day timer, daily counters and permanent milestones in the private test. Public display is preview only. | `qa-temp/nine/ranked/progress-0.png`, `progress-1.png` and the settlement tests. |

## Verification

On Windows, in the VanOnline root with the database URL cleared for all test processes, run

~~~powershell
$env:DATABASE_URL = ""
npm.cmd test -- --exclude 'qa-temp/**' --maxWorkers=2 --testTimeout=60000
npm.cmd run build
node scripts/review-audit.mjs
node scripts/workshop-journey.cjs
foreach ($case in 'arrivals','glass','persona','approval','modes','flows','journey') {
  node scripts/cinema-qa.cjs $case
}
node_modules/.bin/tsx.cmd scripts/cinema-pvp.ts
node_modules/.bin/tsx.cmd scripts/ranked-pvp.ts
git diff --cached --check
git -c core.whitespace=cr-at-eol diff --check
~~~

- The initial suite passed 682 cases. The final run passed 735 in 43 files. The production build includes both TypeScript checks and server bundling. Vite warned that the main chunk exceeds 500 kB. This project has no lint script. The four pre-existing CRLF files under `plans/evidence/cinematic` remain outside this commit.
- Browser scripts require Opera GX and the local Playwright runtime. Opera GX ran with disposable profiles including emulated touch at 568×320, 667×375 and 844×390, plus desktop up to 1440×810. Two independent clients used local Socket.IO and the private database. The clock timeout is simulated. No physical devices, public test matches or Android packaging were used.
- The workbook audit requires the owner's local workbook and Python with openpyxl. The existing untracked coverage scripts were copied under `qa-temp/nine/cards` for an isolated run. The sample includes 474 activations and 57 resolutions. It is not exhaustive. Review the Mocha Guardian-circle interpretation and Wiseman's definition of inspect before finalizing those rulings.
- The test-only database receives an additive schema upgrade. The rollback test keeps existing casual matches usable. On a future results rollout, provision the new tables in `server/schema.sql` before enabling `VANONLINE_RESULTS`. Never enable it on an old schema. No migration is needed for this release with that switch unset.

## Isolated interactive setup

Use two disposable browser profiles. In a fresh terminal run the following commands. Close the terminal when finished.

~~~powershell
$env:DATABASE_URL = ""
$env:VANONLINE_ISOLATED = "1"
$env:VANONLINE_PRIVATE_RANKED = "1"
npm.cmd run dev:server
~~~

In a second fresh terminal run

~~~powershell
$env:DATABASE_URL = ""
$env:VITE_PRIVATE_RANKED = "1"
npm.cmd run dev
~~~

Open http://127.0.0.1:5197 in each profile. The private backend listens on loopback port 5198. Stop both processes to discard the temporary database. Recovery codes in this test are valid only inside this disposable database.

## Decisions and rollback

Provisional settings are 1,000 Elo, ten placements, K 32 and eight-week seasons. Ratings carry forward. Search widens from ±100 by 50 every 20 seconds to ±400. The private daily preview uses UTC midnight, server-confirmed completion, 25 XP per goal and eligible online finishes from turn four or natural damage or deck exhaustion. Confirm recovery policy, season and rematch policy, eligibility, reset and rewards before public enablement. Report recovery issues through Settings.

To close a future queue, stop new offers first and allow active matches to settle with results enabled. Retain additive tables. For a code regression use the prior verified deployment or revert this release commit on main and run the suite before pushing. Never reset player storage or force-push. A pre-review client cannot interpret a new reviewed replay correctly. Retain new saves and replay files for return to this version.
