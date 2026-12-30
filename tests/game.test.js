"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/content.js");
const E = require("../js/engine.js");
const S = require("../js/storage.js");
const B = require("../js/board.js");

const cfg = (over = {}) => ({ players: ["Asha", "Ravi"], mode: "competitive", level: "sage", length: "short", deck: "all", ...over });
const newGame = (over, seed = 42) => E.createGame(cfg(over), C, { seed, now: 1000, id: "t1" }).state;
const correctIdx = (s) => C.CHALLENGES.find((c) => c.id === s.challenge.id).answer;
const wrongIdx = (s) => s.challenge.order.find((i) => i !== correctIdx(s));

function memoryBackend() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test("content integrity: routes reference real nodes, board is connected, cards well-formed", () => {
  const ids = new Set(C.NODES.map((n) => n.id));
  C.ROUTES.forEach(([a, b]) => { assert.ok(ids.has(a) && ids.has(b), `${a}-${b}`); });
  const adj = E.adjacency(C), seen = new Set(["plateau"]), q = ["plateau"];
  while (q.length) adj[q.shift()].forEach((n) => { if (!seen.has(n)) { seen.add(n); q.push(n); } });
  assert.equal(seen.size, C.NODES.length);
  const cids = new Set();
  C.CHALLENGES.forEach((c) => {
    assert.ok(!cids.has(c.id)); cids.add(c.id);
    assert.ok(C.CATEGORIES[c.category] && C.REGIONS[c.region]);
    assert.ok(c.answer >= 0 && c.answer < c.options.length);
    assert.ok(c.source && c.explanation);
    assert.ok(["source-named", "needs-review"].includes(c.review), "no card may claim verified");
  });
  // every deck/level combination must be playable
  for (const d of Object.keys(C.DECKS)) for (const l of Object.keys(E.LEVELS)) {
    assert.ok(E.challengePool({ config: { deck: d, level: l } }, C).length > 0, `${d}/${l}`);
  }
});

test("setup validation rejects bad configs", () => {
  assert.equal(E.createGame(cfg({ players: [] }), C).ok, false);
  assert.equal(E.createGame(cfg({ players: ["a", "b", "c", "d", "e"] }), C).ok, false);
  assert.equal(E.createGame(cfg({ players: ["Asha", "asha"] }), C).ok, false);
  assert.equal(E.createGame(cfg({ players: ["  "] }), C).ok, false);
  assert.equal(E.createGame(cfg({ mode: "battle" }), C).ok, false);
  assert.equal(E.createGame(cfg({ players: ["Solo"] }), C).ok, true);
});

test("move legality: only adjacent locations along a route", () => {
  const s = newGame();
  assert.deepEqual(E.legalMoves(s, C).sort(), ["deccan", "ganga", "gujarat", "kalinga", "thar"].sort());
  const far = E.moveTo(s, "kaveri", C);
  assert.equal(far.ok, false);
  assert.match(far.error, /No direct route/);
  assert.equal(far.state, s, "state unchanged after illegal move");
  assert.equal(E.moveTo(s, "plateau", C).ok, false, "cannot stay put");
  assert.equal(E.moveTo(s, "atlantis", C).ok, false);
  const ok = E.moveTo(s, "deccan", C);
  assert.ok(ok.ok);
  assert.equal(ok.state.players[0].pos, "deccan");
  assert.equal(ok.state.phase, "challenge");
  assert.equal(s.players[0].pos, "plateau", "input not mutated");
  assert.equal(E.moveTo(ok.state, "malabar", C).ok, false, "cannot move twice");
});

test("challenge prefers local region and respects level", () => {
  const s = E.moveTo(newGame({ level: "explorer" }), "deccan", C).state;
  const c = C.CHALLENGES.find((x) => x.id === s.challenge.id);
  assert.equal(c.difficulty, 1);
  assert.equal(c.region, "deccan");
  assert.equal(new Set(s.challenge.order).size, c.options.length);
});

test("turn transitions rotate players and advance rounds", () => {
  let s = newGame();
  s = E.moveTo(s, "deccan", C).state;
  s = E.skip(s).state;
  assert.equal(E.answer(s, 0, C).ok, false, "cannot answer during reveal");
  s = E.nextTurn(s).state;
  assert.equal(s.current, 1); assert.equal(s.round, 1); assert.equal(s.turn, 2); assert.equal(s.phase, "move");
  s = E.moveTo(s, "ganga", C).state;
  s = E.nextTurn(E.skip(s).state).state;
  assert.equal(s.current, 0); assert.equal(s.round, 2);
});

test("scoring: points by difficulty, seal once per region, help costs a diya", () => {
  let s = E.moveTo(newGame(), "deccan", C).state;
  const c = C.CHALLENGES.find((x) => x.id === s.challenge.id);
  s = E.answer(s, correctIdx(s), C).state;
  assert.equal(s.players[0].points, c.difficulty);
  assert.deepEqual(s.players[0].seals, ["deccan"]);
  assert.equal(s.players[0].correct, 1);
  // player 2 wrong answer: no points
  s = E.nextTurn(s).state;
  s = E.moveTo(s, "thar", C).state;
  s = E.answer(s, wrongIdx(s), C).state;
  assert.equal(s.players[1].points, 0); assert.equal(s.players[1].attempted, 1); assert.equal(s.players[1].seals.length, 0);
  // help
  s = E.nextTurn(s).state;
  s = E.moveTo(s, "kaveri", C).state;
  const h = E.useHelp(s, C);
  assert.ok(h.ok);
  assert.equal(h.state.players[0].diyas, 1);
  assert.equal(h.state.challenge.hidden.length, 2);
  assert.ok(!h.state.challenge.hidden.includes(correctIdx(h.state)));
  assert.equal(E.useHelp(h.state, C).ok, false, "help only once per card");
  assert.equal(E.answer(h.state, h.state.challenge.hidden[0], C).ok, false, "removed option cannot be chosen");
  const before = h.state.players[0].points;
  const after = E.answer(h.state, correctIdx(h.state), C).state;
  assert.equal(after.players[0].points, before + 1, "helped answer scores 1");
});

test("competitive game ends when a player reaches the seal goal", () => {
  let s = newGame({ players: ["Solo"] });
  const path = ["deccan", "malabar", "kaveri", "kalinga", "bengal", "hills"];
  for (const to of path) {
    if (s.status === "finished") break;
    s = E.moveTo(s, to, C).state;
    s = E.answer(s, correctIdx(s), C).state;
    s = E.nextTurn(s).state;
  }
  assert.equal(s.status, "finished");
  assert.equal(s.outcome.result, "win");
  assert.ok(s.players[0].seals.length >= s.config.sealGoal);
  assert.equal(E.moveTo(s, "deccan", C).ok, false, "no moves after game over");
});

test("round limit ends the game; ranking by seals then points", () => {
  let s = newGame();
  const hop = (st) => E.legalMoves(st, C)[0];
  while (s.status !== "finished") {
    s = E.moveTo(s, hop(s), C).state;
    s = E.answer(s, s.current === 0 ? wrongIdx(s) : wrongIdx(s), C).state;
    s = E.nextTurn(s).state;
  }
  assert.equal(s.round, s.config.rounds + 1);
  assert.equal(s.outcome.result, "tie");
});

test("cooperative: shared seals, loss when rounds run out", () => {
  let s = newGame({ mode: "cooperative" });
  s = E.moveTo(s, "deccan", C).state;
  s = E.nextTurn(E.answer(s, correctIdx(s), C).state).state;
  s = E.moveTo(s, "deccan", C).state;
  s = E.answer(s, correctIdx(s), C).state;
  assert.deepEqual(s.teamSeals, ["deccan"], "same region not counted twice for the team");
  s = E.nextTurn(s).state;
  while (s.status !== "finished") {
    s = E.moveTo(s, E.legalMoves(s, C)[0], C).state;
    s = E.nextTurn(E.skip(s).state).state;
  }
  assert.equal(s.outcome.result, "team-loss");
});

test("pause blocks actions; end early finishes", () => {
  let s = E.setPaused(newGame(), true).state;
  assert.equal(E.moveTo(s, "deccan", C).ok, false);
  s = E.setPaused(s, false).state;
  assert.ok(E.moveTo(s, "deccan", C).ok);
  const ended = E.endEarly(s).state;
  assert.equal(ended.status, "finished"); assert.equal(ended.outcome.result, "ended");
  assert.equal(E.endEarly(ended).ok, false);
});

test("summary is derived from game state", () => {
  let s = E.moveTo(newGame(), "deccan", C).state;
  s = E.answer(s, correctIdx(s), C).state;
  const sum = E.summarize(s, C);
  assert.equal(sum.attempted, 1); assert.equal(sum.correct, 1);
  assert.deepEqual(sum.visited.sort(), ["deccan", "plateau"]);
  assert.equal(sum.categories.length, 1);
});

test("persistence round-trip with namespaced key", () => {
  const be = memoryBackend();
  const st = S.createStore(E, C, be);
  assert.equal(st.data.sessions.length, 0, "first run starts empty — no invented history");
  const g = E.moveTo(newGame(), "deccan", C).state;
  st.saveActive(g); st.recordSession(E.summarize(g, C)); st.recordSession(E.summarize(g, C));
  st.setFlag("c01", "Factual correction", "check date"); st.setNote("c02", "my note");
  assert.ok(be.m.has("bharatQuest.v1"));
  const st2 = S.createStore(E, C, be);
  assert.deepEqual(st2.data.active, g);
  assert.equal(st2.data.sessions.length, 1, "same game id replaces its summary");
  assert.equal(st2.data.flags.c01.reason, "Factual correction");
  assert.equal(st2.data.notes.c02, "my note");
  st2.resetProgress();
  assert.equal(S.createStore(E, C, be).data.sessions.length, 0);
});

test("malformed saved data is discarded safely", () => {
  const cases = [
    "{not json",
    JSON.stringify({ xp: 1840, streak: 7 }),
    JSON.stringify({ schema: 1, active: { version: 1, players: "x" }, sessions: [{ id: 3 }, null] }),
    JSON.stringify({ schema: 1, active: { ...newGame(), current: 9 } }),
    JSON.stringify({ schema: 1, active: { ...newGame(), players: [{ ...newGame().players[0], pos: "mars" }] } }),
    JSON.stringify({ schema: 1, flags: { zzz: { reason: "x", note: "y" } }, notes: { c01: 5 } })
  ];
  for (const raw of cases) {
    const be = memoryBackend(); be.setItem("bharatQuest.v1", raw);
    const st = S.createStore(E, C, be);
    assert.equal(st.data.active, null);
    assert.equal(st.data.sessions.length, 0);
    assert.deepEqual(st.data.flags, {}); assert.deepEqual(st.data.notes, {});
  }
  // old Aurelia key is never read
  const be = memoryBackend(); be.setItem("orbitState", '{"xp":1840,"streak":7}');
  assert.equal(S.createStore(E, C, be).data.sessions.length, 0);
});

test("storage unavailable or throwing does not crash", () => {
  const st = S.createStore(E, C, null);
  assert.equal(st.available, false);
  assert.equal(st.saveActive(newGame()), false);
  const throwing = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("quota"); }, removeItem() {} };
  const st2 = S.createStore(E, C, throwing);
  assert.equal(st2.saveActive(newGame()), false);
});

test("import rejects non-Bharat-Quest files", () => {
  const st = S.createStore(E, C, memoryBackend());
  assert.equal(st.importJSON("nope").ok, false);
  assert.equal(st.importJSON('{"xp":5}').ok, false);
  assert.equal(st.importJSON(JSON.stringify({ schema: 1, sessions: [] })).ok, true);
});

test("hardware message (simulated) follows bq/1", () => {
  assert.deepEqual(B.hardwareMessage(null, C), { proto: "bq/1", type: "idle" });
  const s = E.moveTo(newGame(), "deccan", C).state;
  const m = B.hardwareMessage(s, C);
  assert.equal(m.proto, "bq/1"); assert.equal(m.type, "turn"); assert.equal(m.phase, "challenge");
  assert.deepEqual(m.leds, [2, 1]); assert.equal(m.options, 4);
});
