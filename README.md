# Bharat Quest

**SIH Problem Statement 26225 — Student Innovation: toys and games based on our civilisation, history and culture.**

Bharat Quest is a **modular tabletop board game** for 1–4 players (ages 8+). Players travel a schematic, India‑inspired board along road, river and sea routes, draw challenge cards from the region they reach, and collect regional seals. The **physical kit is the core project**; this repository also contains an **offline web companion** that runs setup, cards, scoring and saved sessions, and doubles as a **no‑hardware mode** for demos.

> The board is a play diagram. Positions and routes are not geographically accurate.

## Implemented vs proposed

| Part | Status |
|---|---|
| Web companion: setup, turn engine, route checks, challenge flow, scoring, pause/resume/restart/end, local save, session history | **Implemented & unit-tested** |
| Heritage Library: search, filters, source/review metadata, facilitator flags, personal notes (stored separately) | **Implemented** |
| Maker Lab: board layout, route list, inventory, bill of materials, assembly steps, print board/card sheets, deck JSON export | **Implemented** |
| Printed tabletop kit (board, cards, tokens, pawns) | **Designed; buildable from the print sheets. Not yet play‑tested as a physical kit.** |
| ESP32 turn‑prompt module (OLED, LEDs, buttons) and `bq/1` message format | **Proposed only.** Simulated in the Maker Lab; no hardware built, no transport implemented. |
| Bluetooth / NFC / RFID / sensors | **Not implemented, not claimed.** |
| Bill of material prices | **Cost to research** — no prices are given. |

## Game rules (summary)

- **Setup:** pawns on *Central Plateau*; 2 Diya tokens per player. Choose mode, age level (Explorer 8–11 easy cards; Scholar 12–15 easy+medium; Sage 16+ all), length (Quick 5 rounds/3 seals · Standard 8/5 · Grand Tour 12/7) and theme deck.
- **Turn:** move exactly one step along a route → draw a card from that region (fallback: any card in the deck) → answer → reveal answer, explanation and source.
- **Scoring:** correct = 1/2/3 points by difficulty; first correct answer in a region gives that region's seal. Facilitator help costs 1 Diya, removes two wrong answers, and a correct answer then scores 1. A correct hard answer without help returns a Diya (max 4). The facilitator may skip a card (no score).
- **Competitive:** first to the seal goal wins immediately; otherwise after the last round most seals, then points; remaining ties are shared.
- **Cooperative:** seals go into a team pool; reach the goal before the rounds run out or the team loses.

## Physical kit

12 location tiles (8 regions), 21 route strips, 40 challenge cards (front: prompt/options; back: answer, explanation, source, review status), 32 seal tokens (8 regions × 4), 16 Diya tokens, 4 letter‑marked pawns, score sheet, facilitator rule card. Print from **Maker Lab → Print & export** on 170–250 gsm card; mount the board on greyboard or recycled carton. The board is modular: tiles can be laid out separately and new region tiles added.

### Proposed message format `bq/1` (not implemented)

```json
{"proto":"bq/1","type":"turn","round":2,"player":0,"name":"Asha","at":"Deccan","phase":"challenge","leds":[2,1],"options":4}
{"proto":"bq/1","type":"button","id":"A"}
```
`type`: `idle | turn | paused | game_over` (companion → module), `button` (module → companion). Proposed transport: USB serial 115200 baud. The app only *generates and displays* the message (`js/board.js#hardwareMessage`).

## Run

No build and no network needed.

- `npm start` (or `node scripts/serve.js 8080`) then open http://127.0.0.1:8080/ — or open `index.html` directly in a desktop browser.
- Tests (Node 18+): `npm test` (uses the built‑in `node:test` runner; no dependencies).

## Code layout

| File | Responsibility |
|---|---|
| `js/content.js` | Board nodes, routes, regions, categories, decks, challenge cards (+ source policy) |
| `js/engine.js` | Pure game rules: setup validation, legal moves, draws, answers, help/skip, turns, outcomes, summaries, state validation |
| `js/storage.js` | Namespaced localStorage (`bharatQuest.v1`), sanitising of malformed data, import/export |
| `js/board.js` | SVG board renderer (DOM APIs only) and simulated hardware message |
| `js/app.js` | Hash router and UI for the 7 sections; all user text via `textContent` |
| `tests/game.test.js` | Route legality, turns, scoring, completion, persistence, malformed data |

## Data handling

- Everything is stored locally under `bharatQuest.v1`. The old Aurelia key `orbitState` and its preset XP/streak are **never read**.
- First run shows empty progress; all totals are derived from saved session summaries. *Reset local progress* clears sessions and the active game.
- Corrupt or tampered data is discarded with a notice; if storage is unavailable the game still plays (without saving).
- No accounts, analytics, cloud services or paid APIs.

## Source policy

- All prompts are written originally for this project.
- `source-named`: a public reference (e.g. a UNESCO World Heritage List entry, the GI Registry, a state government page) is named for a reviewer to check. **This is not a verification claim.**
- `needs-review`: no reliable reference attached yet, or the claim is debated (e.g. Lothal dockyard interpretation, origins of chaturanga).
- No card is marked verified. Before classroom or competition use, a facilitator should check each card against its named source and flag corrections in the Heritage Library.
