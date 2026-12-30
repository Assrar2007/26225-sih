/*
 * Bharat Quest — pure game rules. No DOM, no storage.
 * Every action returns { ok, state, error } and never mutates its input.
 */
(function (root) {
  "use strict";

  const VERSION = 1;
  const LEVELS = {
    explorer: { name: "Explorer (ages 8–11)", maxDifficulty: 1 },
    scholar: { name: "Scholar (ages 12–15)", maxDifficulty: 2 },
    sage: { name: "Sage (16+)", maxDifficulty: 3 }
  };
  const LENGTHS = {
    short: { name: "Quick (~15 min)", rounds: 5, sealGoal: 3 },
    standard: { name: "Standard (~30 min)", rounds: 8, sealGoal: 5 },
    long: { name: "Grand Tour (~45 min)", rounds: 12, sealGoal: 7 }
  };
  const MODES = { competitive: "Competitive", cooperative: "Cooperative" };
  const START_NODE = "plateau";
  const START_DIYAS = 2;
  const MAX_DIYAS = 4;

  const clone = (o) => JSON.parse(JSON.stringify(o));

  // Small deterministic PRNG so games (and tests) are reproducible from a seed.
  function nextRandom(seed) {
    let t = (seed + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return { value: ((r ^ (r >>> 14)) >>> 0) / 4294967296, seed: t };
  }

  function adjacency(content) {
    const adj = {};
    content.NODES.forEach((n) => { adj[n.id] = []; });
    content.ROUTES.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
    return adj;
  }

  function validateConfig(config, content) {
    const errors = [];
    const names = Array.isArray(config.players) ? config.players.map((p) => String(p || "").trim()) : [];
    if (names.length < 1 || names.length > 4) errors.push("Choose between 1 and 4 players.");
    if (names.some((n) => !n)) errors.push("Every player needs a nickname.");
    if (names.some((n) => n.length > 20)) errors.push("Nicknames can be at most 20 characters.");
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) errors.push("Nicknames must be different.");
    if (!MODES[config.mode]) errors.push("Choose a game mode.");
    if (!LEVELS[config.level]) errors.push("Choose an age / complexity level.");
    if (!LENGTHS[config.length]) errors.push("Choose a session length.");
    if (!content.DECKS[config.deck]) errors.push("Choose a theme deck.");
    return errors;
  }

  function createGame(config, content, opts = {}) {
    const errors = validateConfig(config, content);
    if (errors.length) return { ok: false, error: errors.join(" ") };
    const now = opts.now || Date.now();
    const state = {
      version: VERSION,
      id: opts.id || "bq-" + now.toString(36),
      config: {
        mode: config.mode, level: config.level, length: config.length, deck: config.deck,
        rounds: LENGTHS[config.length].rounds, sealGoal: LENGTHS[config.length].sealGoal
      },
      players: config.players.map((name, i) => ({
        id: i, name: String(name).trim(), pos: START_NODE, points: 0, diyas: START_DIYAS,
        seals: [], visited: [START_NODE], attempted: 0, correct: 0
      })),
      teamSeals: [],
      current: 0,
      round: 1,
      turn: 1,
      phase: "move", // move -> challenge -> reveal -> (next player) move ... -> over
      status: "active", // active | paused | finished
      challenge: null,
      used: [],
      categoriesSeen: [],
      log: [],
      outcome: null,
      seed: (opts.seed != null ? opts.seed : now) >>> 0,
      startedAt: now,
      updatedAt: now
    };
    state.log.push(`Game started: ${state.players.length} player(s), ${MODES[config.mode]}.`);
    return { ok: true, state };
  }

  function fail(state, error) { return { ok: false, state, error }; }

  function guard(state, phase) {
    if (state.status === "finished") return "This game has ended.";
    if (state.status === "paused") return "The game is paused. Resume to continue.";
    if (phase && state.phase !== phase) {
      const what = { move: "move a token", challenge: "answer the challenge", reveal: "continue" };
      return `You cannot do that now — it is time to ${what[state.phase] || state.phase}.`;
    }
    return null;
  }

  function legalMoves(state, content) {
    const p = state.players[state.current];
    return adjacency(content)[p.pos] || [];
  }

  function moveTo(state, nodeId, content) {
    const g = guard(state, "move");
    if (g) return fail(state, g);
    const node = content.NODES.find((n) => n.id === nodeId);
    if (!node) return fail(state, "That location is not on the board.");
    const p = state.players[state.current];
    if (nodeId === p.pos) return fail(state, `${p.name} is already at ${node.name}. Every turn you must travel along a route.`);
    if (!legalMoves(state, content).includes(nodeId)) {
      const here = content.NODES.find((n) => n.id === p.pos);
      return fail(state, `No direct route from ${here.name} to ${node.name}. Choose a location joined by a route line.`);
    }
    const s = clone(state);
    const sp = s.players[s.current];
    sp.pos = nodeId;
    if (!sp.visited.includes(nodeId)) sp.visited.push(nodeId);
    s.log.push(`${sp.name} travelled to ${node.name}.`);
    return drawChallenge(s, content);
  }

  function challengePool(state, content) {
    const deck = content.DECKS[state.config.deck];
    const max = LEVELS[state.config.level].maxDifficulty;
    return content.CHALLENGES.filter((c) => deck.categories.includes(c.category) && c.difficulty <= max);
  }

  // Draw from the current location's region; fall back to the whole deck; recycle when exhausted.
  function drawChallenge(s, content) {
    const node = content.NODES.find((n) => n.id === s.players[s.current].pos);
    const pool = challengePool(s, content);
    if (!pool.length) return fail(s, "This deck has no challenges at the chosen level.");
    let fresh = pool.filter((c) => !s.used.includes(c.id));
    if (!fresh.length) { s.used = []; fresh = pool; }
    const local = fresh.filter((c) => c.region === node.region);
    const choices = local.length ? local : fresh;
    let r = nextRandom(s.seed); s.seed = r.seed;
    const card = choices[Math.floor(r.value * choices.length)];
    // Shuffle answer order so the correct option is not always first.
    const order = card.options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      r = nextRandom(s.seed); s.seed = r.seed;
      const j = Math.floor(r.value * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    s.used.push(card.id);
    if (!s.categoriesSeen.includes(card.category)) s.categoriesSeen.push(card.category);
    s.challenge = { id: card.id, order, hidden: [], helped: false, chosen: null, result: null, regionMatch: card.region === node.region };
    s.phase = "challenge";
    s.updatedAt = Date.now();
    return { ok: true, state: s };
  }

  function useHelp(state, content) {
    const g = guard(state, "challenge");
    if (g) return fail(state, g);
    const p = state.players[state.current];
    if (state.challenge.helped) return fail(state, "Facilitator help was already used on this card.");
    if (p.diyas < 1) return fail(state, `${p.name} has no Diya tokens left for help.`);
    const s = clone(state);
    const card = content.CHALLENGES.find((c) => c.id === s.challenge.id);
    const wrong = s.challenge.order.filter((i) => i !== card.answer);
    s.challenge.hidden = wrong.slice(0, 2);
    s.challenge.helped = true;
    s.players[s.current].diyas -= 1;
    s.log.push(`${p.name} spent a Diya for facilitator help.`);
    return { ok: true, state: s };
  }

  function scoreFor(card, helped) {
    return helped ? 1 : card.difficulty;
  }

  function answer(state, optionIndex, content) {
    const g = guard(state, "challenge");
    if (g) return fail(state, g);
    const card = content.CHALLENGES.find((c) => c.id === state.challenge.id);
    if (!card) return fail(state, "Unknown challenge card.");
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= card.options.length) return fail(state, "Choose one of the answers.");
    if (state.challenge.hidden.includes(optionIndex)) return fail(state, "That answer was removed by the facilitator.");
    const s = clone(state);
    const p = s.players[s.current];
    const node = content.NODES.find((n) => n.id === p.pos);
    const correct = optionIndex === card.answer;
    p.attempted += 1;
    s.challenge.chosen = optionIndex;
    s.challenge.result = correct ? "correct" : "wrong";
    s.challenge.gained = { points: 0, seal: null, diya: 0 };
    if (correct) {
      p.correct += 1;
      const pts = scoreFor(card, s.challenge.helped);
      p.points += pts;
      s.challenge.gained.points = pts;
      const owned = s.config.mode === "cooperative" ? s.teamSeals : p.seals;
      if (!owned.includes(node.region)) {
        owned.push(node.region);
        if (s.config.mode === "cooperative" && !p.seals.includes(node.region)) p.seals.push(node.region);
        s.challenge.gained.seal = node.region;
      }
      if (card.difficulty === 3 && !s.challenge.helped && p.diyas < MAX_DIYAS) { p.diyas += 1; s.challenge.gained.diya = 1; }
      s.log.push(`${p.name} answered correctly (+${pts})${s.challenge.gained.seal ? ", earning a " + node.short + " seal" : ""}.`);
    } else {
      s.log.push(`${p.name} answered incorrectly; no points this turn.`);
    }
    s.phase = "reveal";
    return { ok: true, state: s };
  }

  function skip(state) {
    const g = guard(state, "challenge");
    if (g) return fail(state, g);
    const s = clone(state);
    s.challenge.result = "skipped";
    s.challenge.gained = { points: 0, seal: null, diya: 0 };
    s.log.push(`${s.players[s.current].name} skipped the card (facilitator decision).`);
    s.phase = "reveal";
    return { ok: true, state: s };
  }

  function sealCount(state) {
    if (state.config.mode === "cooperative") return state.teamSeals.length;
    return Math.max(...state.players.map((p) => p.seals.length));
  }

  function checkOutcome(state) {
    const goal = state.config.sealGoal;
    if (state.config.mode === "cooperative") {
      if (state.teamSeals.length >= goal) return { result: "team-win", text: `The team collected ${goal} regional seals together!` };
      if (state.round > state.config.rounds) return { result: "team-loss", text: `Time ran out with ${state.teamSeals.length} of ${goal} seals. Try again!` };
      return null;
    }
    const sealWinner = state.players.find((p) => p.seals.length >= goal);
    if (sealWinner) return { result: "win", winners: [sealWinner.id], text: `${sealWinner.name} collected ${goal} regional seals and wins!` };
    if (state.round > state.config.rounds) {
      const ranked = rank(state.players);
      const top = ranked[0];
      const winners = ranked.filter((p) => p.seals.length === top.seals.length && p.points === top.points);
      const text = winners.length > 1 ? `Final round over — tie between ${winners.map((w) => w.name).join(" and ")}.` : `Final round over — ${top.name} wins on seals and points.`;
      return { result: winners.length > 1 ? "tie" : "win", winners: winners.map((w) => w.id), text };
    }
    return null;
  }

  function rank(players) {
    return [...players].sort((a, b) => b.seals.length - a.seals.length || b.points - a.points || a.id - b.id);
  }

  // After the reveal: pass to the next player; check goals.
  function nextTurn(state) {
    const g = guard(state, "reveal");
    if (g) return fail(state, g);
    const s = clone(state);
    s.challenge = null;
    s.current += 1;
    if (s.current >= s.players.length) { s.current = 0; s.round += 1; }
    s.turn += 1;
    s.phase = "move";
    // Seal goals are checked immediately; the round limit only after a full round.
    const outcome = checkOutcome(s);
    if (outcome) return finish(s, outcome);
    s.updatedAt = Date.now();
    return { ok: true, state: s };
  }

  function finish(s, outcome) {
    s.status = "finished";
    s.phase = "over";
    s.outcome = outcome;
    s.log.push(outcome.text);
    s.updatedAt = Date.now();
    return { ok: true, state: s };
  }

  function endEarly(state) {
    if (state.status === "finished") return fail(state, "This game has already ended.");
    const s = clone(state);
    s.challenge = null;
    return finish(s, { result: "ended", text: "The players ended the game early.", winners: [] });
  }

  function setPaused(state, paused) {
    if (state.status === "finished") return fail(state, "This game has already ended.");
    const s = clone(state);
    s.status = paused ? "paused" : "active";
    s.log.push(paused ? "Game paused." : "Game resumed.");
    return { ok: true, state: s };
  }

  function summarize(state, content) {
    const visited = new Set();
    state.players.forEach((p) => p.visited.forEach((v) => visited.add(v)));
    return {
      id: state.id,
      startedAt: state.startedAt,
      endedAt: state.updatedAt,
      status: state.status,
      mode: state.config.mode, level: state.config.level, deck: state.config.deck, length: state.config.length,
      rounds: Math.min(state.round, state.config.rounds),
      players: state.players.map((p) => ({ name: p.name, points: p.points, seals: p.seals.length, attempted: p.attempted, correct: p.correct })),
      visited: [...visited],
      attempted: state.players.reduce((a, p) => a + p.attempted, 0),
      correct: state.players.reduce((a, p) => a + p.correct, 0),
      categories: [...state.categoriesSeen],
      teamSeals: state.teamSeals.length,
      outcome: state.outcome ? { result: state.outcome.result, text: state.outcome.text } : null
    };
  }

  // Structural validation for anything loaded from storage or an import file.
  function isValidState(s, content) {
    try {
      if (!s || typeof s !== "object" || s.version !== VERSION) return false;
      if (!s.config || !MODES[s.config.mode] || !LEVELS[s.config.level] || !LENGTHS[s.config.length] || !content.DECKS[s.config.deck]) return false;
      if (!Array.isArray(s.players) || s.players.length < 1 || s.players.length > 4) return false;
      const ids = new Set(content.NODES.map((n) => n.id));
      const regions = new Set(Object.keys(content.REGIONS));
      for (const p of s.players) {
        if (typeof p.name !== "string" || !p.name || p.name.length > 20) return false;
        if (!ids.has(p.pos) || !Array.isArray(p.visited) || !p.visited.every((v) => ids.has(v))) return false;
        if (!Array.isArray(p.seals) || !p.seals.every((r) => regions.has(r))) return false;
        if (![p.points, p.diyas, p.attempted, p.correct].every((n) => Number.isInteger(n) && n >= 0)) return false;
      }
      if (!Array.isArray(s.teamSeals) || !Array.isArray(s.used) || !Array.isArray(s.log) || !Array.isArray(s.categoriesSeen)) return false;
      if (!Number.isInteger(s.current) || s.current < 0 || s.current >= s.players.length) return false;
      if (!Number.isInteger(s.round) || s.round < 1 || !Number.isInteger(s.turn)) return false;
      if (!["active", "paused", "finished"].includes(s.status)) return false;
      if (!["move", "challenge", "reveal", "over"].includes(s.phase)) return false;
      if (s.phase === "challenge" || s.phase === "reveal") {
        if (!s.challenge || !content.CHALLENGES.some((c) => c.id === s.challenge.id) || !Array.isArray(s.challenge.order)) return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  const api = {
    VERSION, LEVELS, LENGTHS, MODES, START_NODE, MAX_DIYAS,
    adjacency, validateConfig, createGame, legalMoves, moveTo, useHelp, answer, skip,
    nextTurn, endEarly, setPaused, summarize, isValidState, rank, sealCount, challengePool, scoreFor
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BQEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
