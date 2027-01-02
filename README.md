# Bharat Quest

A printable board game for 1–4 players (ages 8+) about India's history and culture, with a small web app that runs the game for you.

Built for Smart India Hackathon, problem statement 26225: Student Innovation, toys and games based on our civilisation, history and culture.

**Live demo:** https://assrar2007.github.io/26225-sih/

## Why

Most heritage quizzes are lists of facts. We wanted something a family or a classroom would actually sit down and play: you move a pawn across the country, land in a region, and answer a question about its history, crafts, science or traditions. The physical kit is the main thing. The web app handles setup, cards and scoring, and also lets you play with no kit at all.

## What you can do

- **Play:** set up 1–4 players, pick competitive or cooperative mode, an age level (Explorer 8–11, Scholar 12–15, Sage 16+), a game length and a theme deck, then play turn by turn. Games save automatically and can be paused or resumed.
- **Game Board:** see the schematic board with its 12 locations and 21 road, river and sea routes.
- **Heritage Library:** search and filter all 40 challenge cards, see the source each one names and its review status, flag cards and keep private notes.
- **Maker Lab:** view the inventory, bill of materials and assembly steps, print the board and card sheets, and export the deck as JSON.
- **Progress:** see past sessions. Totals come only from games you have played.

## How the game plays

- Everyone starts on Central Plateau with 2 Diya tokens.
- On your turn, move one step along a route, draw a card from the region you reach, and answer it.
- A correct answer scores 1, 2 or 3 points by difficulty. Your first correct answer in a region earns its seal.
- Spending a Diya removes two wrong options, but the answer then scores only 1. A correct hard answer without help gives a Diya back (max 4).
- Competitive: first to the seal goal wins. Cooperative: the team shares seals and must reach the goal before the rounds run out.

Game lengths are Quick (5 rounds, 3 seals), Standard (8, 5) and Grand Tour (12, 7). The board is a play diagram, not a map, so positions and routes are not geographically accurate.

## The physical kit

12 location tiles (8 regions), 21 route strips, 40 challenge cards, 32 seal tokens, 16 Diya tokens, 4 pawns, a score sheet and a facilitator rule card. Print them from **Maker Lab → Print & export** on 170–250 gsm card and mount the board on greyboard or old carton. Tiles are separate, so new regions can be added.

## How it works

Plain HTML, CSS and JavaScript with no framework, no build step and no dependencies. `js/engine.js` holds the game rules as pure functions, `js/content.js` the board and cards, `js/board.js` the SVG board, and `js/app.js` the hash router and UI. Everything is saved in `localStorage` under `bharatQuest.v1`. Corrupt saved data is discarded with a notice, and the game still plays if storage is unavailable. No accounts, analytics or network calls.

## Run locally

```bash
npm start        # serves on http://127.0.0.1:8080/
npm test         # Node 18+, uses the built-in node:test runner
```

You can also open `index.html` directly in a desktop browser. There is nothing to install.

## About the card content

Every card was written for this project. Each one either names a public reference a reviewer can check (for example a UNESCO World Heritage entry or the GI Registry) or is marked `needs-review` when no reference is attached or the claim is debated. Naming a source is not the same as verifying it, and no card is marked verified yet. A facilitator should check the cards before classroom or competition use.

## Status and limits

- The web companion is done and unit-tested.
- The printed kit is designed and can be built from the print sheets, but has not been play-tested as a physical game.
- An ESP32 turn-prompt module (OLED, LEDs, buttons) and a `bq/1` message format are proposed only. The Maker Lab shows the messages the app would send; no hardware or serial connection exists.
- Bluetooth, NFC, RFID and sensors are not implemented.
- The bill of materials has no prices yet.

## Author

Mohammed Assrarullah ([@Assrar2007](https://github.com/Assrar2007)), B.Tech AI & Data Science, BSA Crescent Institute, Chennai.

License: not yet chosen (`UNLICENSED` in `package.json`).
