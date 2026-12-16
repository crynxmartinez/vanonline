# Cinematic battle review

Run `npm.cmd run dev` from the VanOnline checkout. Open Settings → Gameplay → Presentation. Use 1× for this review. Existing device and OS reduced-motion preferences take priority. Sound, shake and playback speed are independent.

- **Cinematic** is the default. Follow the skill source, payment and recipients, or watch the shield form and count up before impact.
- **Standard** keeps the original six-beat, 1.85-second ordinary block.
- **Quick** compresses playback and keeps at least 350 ms for an automatic verdict.
- **Reduced Motion** uses stable changes and the final comparison.
- **Learning** adds explanations. Turn on **Step through effects** for offline scenes. Tap Next to advance. In automatic offline playback or replay, tap Skip or hold it to accelerate.

Try editing a guard, then confirm it. Tap a skill banner to inspect its card. Tap the small Σ beside a modified unit for the Power breakdown. Live decisions can interrupt a scene. Match state and clocks advance independently of visual playback.

## Six comparisons

The left images were captured before implementation. The right images use the same fixtures after implementation. Timestamps are controlled offsets in milliseconds from the fixture transition. Browser compositing proceeds separately. For the sixth check, the real-time capture below is the best view of the label.

| Scene | Before | Cinematic |
| --- | --- | --- |
| 18,000 vs 23,000 | ![Original block](before-block-1050ms.png) | ![Shield holds](after-block-3010ms.png) |
| Trigger turns a block into a tie | ![Original tie](before-tie-1070ms.png) | ![Tie hits](after-tie-3200ms.png) |
| Paid ACT | ![Original skill](before-paid-660ms.png) | ![Source](after-paid-980ms.png) |
| Three recipients | ![Original multi-target](before-buff-690ms.png) | ![Visible recipients](after-buff-2300ms.png) |
| Grade 3 from hand | ![Original ride](before-ride-370ms.png) | ![Full-art ride](after-ride-1560ms.png) |
| Possible sixth damage | ![Original check](before-finish-540ms.png) | ![Slow check](after-finish-1720ms.png) |

[Guard formation](after-block-750ms.png) · [Impact](after-block-2250ms.png) · [Trigger Power](after-tie-450ms.png) · [Payment](after-paid-1480ms.png) · [Resulting Power](after-paid-2730ms.png) · [Real-time sixth reveal](actual-sixth-1723ms.png)

[667×375](learning-667.png) · [844×390](learning-844.png) · [1366×768](learning-1366.png) · [OS reduced motion](os-reduced.png)

## Measurements and reproduction

[Real-time browser traces](timings.txt) record DOM beat changes using performance.now and MutationObserver. The interval is the first committed beat through the first return to idle. Capturing screenshots on the same machine can delay painting. These timings are independent of the controlled screenshots above.

| Sequence | 844×390 at 1× | 667×375 at 2× |
| --- | ---: | ---: |
| Block | 4,044 ms | 2,020 ms |
| Verdict before cleanup | 1,206 ms | 525 ms |
| Flip 3 | 3,043 ms | 1,519 ms |
| Grade 3 | 2,663 ms | 1,310 ms |

Desktop reduced motion held the verdict for 463 ms and completed the block in 659 ms. The scheduled full-speed block totals 3,980 ms. The timing test asserts all nine programmed durations separately.

[Two-seat trace](pvp.txt) · [Offline and replay checks](flows.txt) · [Controls and motion preferences](modes.txt)

Both clients observed all nine beats. The 1× seat displayed the verdict for 1,015 ms and the 2× seat for 501 ms. One revision was committed and the guardian reached Drop once. The full suite passed 658 tests across 37 files. Production compilation passed with the existing Vite chunk-size warning. There is no project lint script.

Run the commands below from the project root, one browser harness at a time. The browser scripts use temporary Opera GX browser contexts and the local Playwright installation. Set PLAYWRIGHT_PATH to a Playwright module if needed. Screenshots are written to qa-temp/cinema/screens. The static baseline images were captured from the earlier checkout. The harness on this checkout captures the new version.

```powershell
npm.cmd test -- --exclude 'qa-temp/**' --maxWorkers=2 --testTimeout=60000
npm.cmd run build
node scripts/cinema-qa.cjs approval
node scripts/cinema-qa.cjs modes
node scripts/cinema-qa.cjs flows
node scripts/cinema-qa.cjs
node --import tsx scripts/cinema-pvp.ts
git diff --check
git diff --cached --check
```

The browser harness injects test-only hooks through a loopback Vite server. The tie fixture combines legal Power and Critical assignments into one transition. The three-recipient fixture applies three public grants together to exercise grouped playback. The paid ACT uses the actual practice engine. The PvP harness matches two isolated profiles locally, installs a known guard position in disposable PGlite, reloads the defender, submits the guard through the UI and checks both perspectives and the saved revision. This checks a real client/server exchange from a seeded position. Physical phones, listening tests and public internet latency remain outside this evidence.
