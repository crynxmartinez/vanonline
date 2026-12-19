# VanOnline · Legacy Prem offline game

**[Play locally](http://127.0.0.1:4197/)** while the preview server is running. The game is a standalone landscape web app. VS AI is available offline on localhost. Rank and VS Friend remain locked.

**[Legacy Prem v1.5](docs/RULES.md) is the only format.** Original, G, V and D describe when cards were released. All eligible cards follow the same rules in matches, practice and lessons. Open **Fight → Rules** for the summary. The catalog contains 476 numbered base prints across BT01, [BT02](docs/art-studies/bt02-full-art/README.md) and [BT03 through BT05 plus EB01 and EB02](docs/EXPANSIONS.md). Parallel prints are excluded. EB02 adds enough cards to build a Lyrical Monasterio deck.

[Browse the 476 card illustrations and mobile previews](docs/art-studies/print-redesign-v2/Gallery.md)

## Start

With Node 22.12+ and npm, run these commands in this folder. Install dependencies once.

```powershell
npm ci
npm test
npm run build
npm run preview
```

For development use `npm run dev` and [port 5197](http://127.0.0.1:5197/). No online service or login is needed. Open the landscape preview, tap **Start**, then choose **Fight → VS AI**. The development and preview ports have separate browser saves.

[Earlier 28-screen gallery](docs/screenshots/index.html) · [Earlier implementation report](docs/IMPLEMENTATION-STATUS.md)

[Offline upgrade guide, screenshots and test limits](docs/IMPROVEMENTS-STATUS.md)

## Around the game

- **Home** lets you edit the local name and emblem, mute audio or resume a match. **Settings** adjusts sound effects, motion, speed, explanations, confirmation and shake. Music and voice are unavailable.
- **Decks** supports all six nations. Mix clans within a nation and keep exact named requirements. Duplicate a starter or create a list. Use Analysis, Test Hand, deck notes, folders, favorites, compare, revisions and list codes. Save unfinished drafts separately. Save & equip requires a legal list.
- **Cards** searches the 476 base prints by title, name or ID. Use the nation, clan and set filters or narrow results by stats, timing, effect and favorites. Clearing filters inside the editor keeps its nation restrictions.
- **Fight → VS AI** lets you choose an opponent, one of 12 strategies or a saved legal deck, and difficulty. The original opponent presets remain available. **Fight → Challenges** has five fixed puzzles. **Campaign** awards cosmetics for clearing ten stages.
- **Learn to play** guides opening hands, riding and calling, boosting and guarding. Skip returns to the list. Resume an incomplete lesson or repeat one. **Fight → Practice** runs separate drills. Minimize the guidance with the minus button to see the full damage column.
- **Log → Match options** pauses an offline match. Open Settings, resume, surrender with confirmation or save and exit. Escape backs out of the current selection or opens options on a clear board. Tab moves focus and Enter or Space activates focused buttons.
- **History** includes VS AI statistics, local replay import and export, bookmarks and jumps to key decisions. Play from here starts a separate practice branch. Removing a result also removes its replay.

## Local data

There is one unfinished match per browser profile and origin. Saves use the versioned localStorage key `vanonline.local.1`. The game records both players’ decisions, the seed, deck snapshots and pending selections. Reload and choose **Home → Resume**. A new fight asks before replacing a saved game. Practice and lessons do not write match history. Use **Save draft** for unfinished editor work before closing the browser.

Keep one writing tab open. A stale tab, incompatible record or full storage produces a warning. Refreshing without a successful save may lose unsaved work. Clearing site data removes local progress. There is no cloud backup or network service. The local records contain both players’ private cards.

**Removed cards.** Lists containing retired Local IDs 101–110 become editable drafts without those cards. Matches using them cannot resume or replay. The app keeps the previous local save at `vanonline.local.1.before-retirement` when saving these changes. Other matches remain available.

[See playtest results, controls and open rulings](docs/MECHANICS-RESULTS.md) · [Review all local cards](docs/COVERAGE.md)

## First match

1. Choose **VS AI** and select your deck and opponent. Open **Decks** and tap its cover to review the list first. The two decks use 30 different cards. **Card practice** lets you try any of the 476 base entries in a scripted match. See the [featured practice scenarios](docs/EXPANSIONS.md) for specific combinations. During Main, use **Drop skills** for eligible rides or calls from Drop.
2. The toss winner chooses who goes first. Select any unwanted cards to replace once. Pick **Ride Deck** in the action bar, tap a card in your hand to discard and choose **Confirm**. Tap another card to change your pick or **Cancel** to back out. Lien, Gojo and Sentinel costs use the same hand picker. You can also ride directly from hand or skip. If a starter ability appears, tap an Ally circle to call it or choose **Keep in Soul**. The right-side drawer is an inspector.
3. Select a hand card and a highlighted circle to call it. Replacing a unit sends it to Drop. Select a field unit to use a skill or swap a side column. Tap twice to inspect all its skills. **P** is the Persona and **A** marks an Ally. Tap **Skill** for a legal activation, then choose highlighted circles and any damage cost before confirming.
4. After the opening turn, attack from a standing front unit. Tap a target and choose a solo or supported attack. On defense, tap a shield in hand or a highlighted Ally to intercept. Use **Guard** for the full hand list and Sentinel discards. **Edit** or the center totals let you remove individual guards or clear them all until **Confirm guard**. **No guard** passes without defending. Ties hit.
5. Drive and damage checks flip automatically beside the checking player’s deck. Your hand stays visible. Choose which trigger effect to resolve first with the buttons on the lower right. Tap highlighted units on the field. Tap the damage card itself to heal. All grade 3 units start at 11K. Triggers add 5K. Six damage or an empty deck ends the game. Use **Log** for help, history or leaving a match. Rematch starts fresh.

## Inspecting the board

Tap a **Drop**, **Deck** or **Damage** pile to inspect just that player’s zone. Drop shows the newest card first. Deck shows only the remaining count.

Use **Mine** or the **opponent’s name** inside G Zone, Order, Bind, Ride Deck and Soul. Each tab has its own count. Switching drawers keeps the same player selected until you close the drawer. Tap either Persona’s Soul badge to go straight to that player. Tap a card for its full details and use **Back** to return to the same place.

## Card movement

After you confirm a play, watch the card travel from its source to its destination. Cards move into the center for a ride, the previous Persona slides into Soul, and a qualifying Persona Ride shows its bonus draw. Attackers and boosters turn sideways. Standing rotates them upright. Spending or restoring damage flips the affected cards in place.

The game waits for movement to finish before taking the next input. Your system’s reduced-motion setting replaces movement with a short fade. The animation layer follows the rules engine, so a card can only move from Drop to the field when an effect permits that move.

## Practice

- **Cards → select a card → Try in hand** opens a practice position. See the [verification matrix](docs/CARD-VERIFICATION.md) for the exercised moves and coverage gaps.

## Development and verification

Use `npm run coverage:cards` and `npm run simulate` alongside the tests and build above. The simulator plays 100 starter games and 528 roster games. For Windows browser regression, run the production preview, then `node scripts/improvement-check.cjs 844 full`. Repeat with 915, 1280 and 1920 without the full option for shorter checks. The script needs Opera GX and Playwright. Set `PLAYWRIGHT_PATH` to a local Playwright package directory if needed and `APP_URL` to override the preview URL. Screenshots go under `qa-temp/review`.

[Hub](src/hub.ts) manages navigation, [workshop](src/workshop.ts) manages lists and catalog filters, [records](src/records.ts) manages local data and playback, and [lessons](src/lessons.ts) builds teaching positions. All use the [battlefield controller](src/main.ts) and the same rules engine.

Keep the full WebP in `src/art` and the matching 188px-wide preview under `src/thumbs` using the same stable card filename. Rebuild after replacing both. Card labels and statistics stay in the interface layer.

## Reference

- [Current coverage and limitations](docs/STARTERS.md)
- [Rules](docs/RULES.md) and [supplied rulebook](docs/reference/Legacy_Prem_Rulebook_v1.5.pdf)
- [Roadmap](docs/PLAN.md) and [mechanics implementation prompt](docs/MECHANICS-PROMPT.md)
- [Card index](src/index-set.ts), [decks and effects](src/cards.ts), [engine](src/game.ts), [AI](src/ai.ts) and [tests](src/game.test.ts)
- [Barlow Condensed](public/Barlow-LICENSE.txt) and [Lucide](public/Lucide-license.txt) licenses
