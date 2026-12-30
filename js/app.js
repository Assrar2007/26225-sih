/* Bharat Quest — UI controller. All user text is inserted with textContent. */
(function () {
  "use strict";
  const C = window.BQContent, E = window.BQEngine, S = window.BQStorage, B = window.BQBoard;
  const store = S.createStore(E, C);
  const $ = (id) => document.getElementById(id);

  // ---------- tiny safe DOM helper ----------
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c instanceof Node ? c : String(c)); });
    return e;
  }
  const clear = (e) => { e.textContent = ""; return e; };
  const put = (e, ...kids) => e.append(...kids.filter((k) => k != null && k !== false));
  const card = (id) => C.CHALLENGES.find((c) => c.id === id);
  const nodeOf = (id) => C.NODES.find((n) => n.id === id);
  const DIFF = { 1: "Easy", 2: "Medium", 3: "Hard" };
  const REVIEW = { "source-named": "Source named · verification pending", "needs-review": "Needs review" };
  const fmtDate = (t) => new Date(t).toLocaleString();

  function notify(msg, kind) {
    const n = $("notice");
    n.textContent = msg; n.className = "notice" + (kind ? " notice-" + kind : ""); n.hidden = false;
    clearTimeout(notify.t); notify.t = setTimeout(() => { n.hidden = true; }, 6000);
  }
  function confirmBox(title, text, okLabel) {
    const d = $("confirmDialog");
    $("confirmTitle").textContent = title; $("confirmText").textContent = text; $("confirmOk").textContent = okLabel || "Confirm";
    return new Promise((res) => {
      if (typeof d.showModal !== "function") { res(window.confirm(title + "\n\n" + text)); return; }
      d.returnValue = "cancel";
      d.addEventListener("close", () => res(d.returnValue === "ok"), { once: true });
      d.showModal();
    });
  }

  // ---------- game state ----------
  let game = store.data.active;
  function commit(res, quiet) {
    if (!res.ok) { notify(res.error, "error"); return false; }
    game = res.state;
    const saved = store.saveActive(game);
    store.recordSession(E.summarize(game, C));
    $("saveState").textContent = saved ? "Saved in this browser · " + new Date().toLocaleTimeString() : "Storage unavailable — this game will not be saved.";
    if (!quiet) renderBoard();
    return true;
  }

  // ---------- routing ----------
  const TITLES = { home: "Home", play: "Play", board: "Game Board", library: "Heritage Library", maker: "Maker Lab", progress: "Progress", rules: "Rules & About" };
  function route() {
    const name = (location.hash.match(/^#\/(\w+)/) || [])[1];
    const view = TITLES[name] ? name : "home";
    document.querySelectorAll(".view").forEach((v) => { v.hidden = v.dataset.view !== view; });
    document.querySelectorAll(".site-nav a").forEach((a) => {
      if (a.dataset.route === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = TITLES[view] + " · Bharat Quest";
    closeNav();
    RENDER[view]();
    if (route.started) $("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
    route.started = true;
  }
  function closeNav() { $("siteNav").classList.remove("open"); $("navToggle").setAttribute("aria-expanded", "false"); }
  $("navToggle").addEventListener("click", () => {
    const open = $("siteNav").classList.toggle("open");
    $("navToggle").setAttribute("aria-expanded", String(open));
  });

  // ---------- HOME ----------
  function renderHome() {
    B.render($("homeBoard"), C, { title: "Board preview" });
    const r = $("homeResume");
    r.hidden = !(game && game.status !== "finished");
    if (!r.hidden) r.textContent = `Resume saved game (round ${Math.min(game.round, game.config.rounds)}, ${game.players.map((p) => p.name).join(", ")})`;
  }
  $("homeResume").addEventListener("click", resumeGame);
  function resumeGame() {
    if (game && game.status === "paused") commit(E.setPaused(game, false), true);
    location.hash = "#/board";
  }

  // ---------- PLAY / SETUP ----------
  let playerNames = ["", ""];
  function fillSelect(sel, entries, value) {
    clear(sel);
    entries.forEach(([v, label]) => sel.append(h("option", { value: v, selected: v === value }, label)));
  }
  function renderPlay() {
    const box = $("resumeBox");
    clear(box);
    box.hidden = !(game && game.status !== "finished");
    if (!box.hidden) {
      box.append(h("h2", null, "Saved game found"),
        h("p", null, `${game.players.map((p) => p.name).join(", ")} · ${E.MODES[game.config.mode]} · round ${Math.min(game.round, game.config.rounds)} of ${game.config.rounds} · ${game.status === "paused" ? "paused" : "in progress"}`),
        h("button", { class: "btn btn-primary", type: "button", onclick: resumeGame }, "Resume this game"),
        h("p", { class: "hint" }, "Starting a new game below will replace it (its summary stays in Progress)."));
    }
    renderPlayerFields();
    if (!$("levelSelect").options.length) {
      fillSelect($("levelSelect"), Object.entries(E.LEVELS).map(([k, v]) => [k, v.name]), "scholar");
      fillSelect($("lengthSelect"), Object.entries(E.LENGTHS).map(([k, v]) => [k, `${v.name} · ${v.rounds} rounds · ${v.sealGoal} seals`]), "short");
      fillSelect($("deckSelect"), Object.entries(C.DECKS).map(([k, v]) => [k, v.name]), "all");
    }
    updateSetupSummary();
  }
  function renderPlayerFields() {
    const wrap = clear($("playerFields"));
    playerNames.forEach((name, i) => {
      const input = h("input", { type: "text", maxlength: "20", value: name, autocomplete: "off", required: true, placeholder: `Nickname for player ${B.PLAYER_LETTERS[i]}` });
      input.addEventListener("input", () => { playerNames[i] = input.value; });
      wrap.append(h("label", { class: "player-field" },
        h("span", { class: "pawn-chip", style: `background:${B.PLAYER_COLORS[i]}`, "aria-hidden": "true" }, B.PLAYER_LETTERS[i]),
        h("span", { class: "visually-hidden" }, `Player ${B.PLAYER_LETTERS[i]} nickname`), input));
    });
    $("addPlayer").disabled = playerNames.length >= 4;
    $("removePlayer").disabled = playerNames.length <= 1;
  }
  function readConfig() {
    const f = $("setupForm");
    return { players: playerNames.slice(), mode: f.mode.value, level: f.level.value, length: f.length.value, deck: f.deck.value };
  }
  function updateSetupSummary() {
    const cfg = readConfig();
    const deck = C.DECKS[cfg.deck], lvl = E.LEVELS[cfg.level], len = E.LENGTHS[cfg.length];
    if (!deck || !lvl || !len) return;
    const n = C.CHALLENGES.filter((c) => deck.categories.includes(c.category) && c.difficulty <= lvl.maxDifficulty).length;
    $("setupSummary").textContent = `${deck.name}: ${n} cards at this level · categories: ${deck.categories.map((c) => C.CATEGORIES[c]).join(", ")}. Goal: ${len.sealGoal} regional seals within ${len.rounds} rounds.`;
  }
  $("setupForm").addEventListener("change", updateSetupSummary);
  $("addPlayer").addEventListener("click", () => { if (playerNames.length < 4) { playerNames.push(""); renderPlayerFields(); } });
  $("removePlayer").addEventListener("click", () => { if (playerNames.length > 1) { playerNames.pop(); renderPlayerFields(); } });
  async function startGame(cfg) {
    const errors = E.validateConfig(cfg, C);
    $("setupErrors").textContent = errors.join(" ");
    if (errors.length) return;
    if (game && game.status !== "finished") {
      const ok = await confirmBox("Replace saved game?", "A game is already in progress. Its summary stays in Progress, but it can no longer be resumed.", "Start new game");
      if (!ok) return;
    }
    if (commit(E.createGame(cfg, C), true)) { notify("Quest started — " + game.players[0].name + " moves first."); location.hash = "#/board"; }
  }
  $("setupForm").addEventListener("submit", (e) => { e.preventDefault(); startGame(readConfig()); });
  $("quickStart").addEventListener("click", () => {
    playerNames = playerNames.map((n, i) => n.trim() || ["Asha", "Ravi", "Meera", "Kabir"][i]).slice(0, Math.max(2, playerNames.length));
    if (playerNames.length < 2) playerNames.push("Ravi");
    renderPlayerFields();
    startGame({ players: playerNames.slice(0, 2), mode: "competitive", level: "scholar", length: "short", deck: "all" });
  });

  // ---------- BOARD ----------
  function renderBoard() {
    const has = !!game;
    $("boardEmpty").hidden = has; $("boardGame").hidden = !has;
    if (!has) return;
    const p = game.players[game.current];
    const legal = game.status === "active" && game.phase === "move" ? E.legalMoves(game, C) : [];
    B.render($("gameBoard"), C, { state: game, legal, interactive: game.status === "active", onSelect: tryMove, title: "Game board: select a highlighted location to travel" });
    // turn bar
    const tb = clear($("turnbar"));
    const goal = game.config.sealGoal;
    const objective = game.config.mode === "cooperative" ? `Team seals ${game.teamSeals.length}/${goal}` : `First to ${goal} seals`;
    tb.append(
      h("div", { class: "tb-player" }, h("span", { class: "pawn-chip", style: `background:${B.PLAYER_COLORS[p.id]}`, "aria-hidden": "true" }, B.PLAYER_LETTERS[p.id]),
        h("span", null, h("small", null, game.status === "finished" ? "Game over" : "Current player"), h("strong", null, game.status === "finished" ? "Final results" : p.name))),
      h("div", null, h("small", null, "Round"), h("strong", null, `${Math.min(game.round, game.config.rounds)} / ${game.config.rounds}`)),
      h("div", null, h("small", null, "Turn"), h("strong", null, String(game.turn))),
      h("div", null, h("small", null, "Objective"), h("strong", null, objective)),
      h("div", null, h("small", null, "Status"), h("strong", { class: "status-" + game.status }, { active: "In play", paused: "Paused", finished: "Finished" }[game.status])));
    renderAction(p, legal);
    renderScores();
    $("pauseBtn").textContent = game.status === "paused" ? "Resume" : "Pause";
    $("pauseBtn").disabled = game.status === "finished";
    $("endBtn").disabled = game.status === "finished";
    const log = clear($("logList"));
    game.log.slice(-30).reverse().forEach((l) => log.append(h("li", null, l)));
  }

  function renderAction(p, legal) {
    const ap = clear($("actionPanel"));
    const here = nodeOf(p.pos);
    if (game.status === "finished") {
      const s = E.summarize(game, C);
      put(ap, h("h2", null, "Quest complete"), h("p", { class: "outcome" }, game.outcome.text), summaryBlock(s),
        h("div", { class: "row wrap" },
          h("a", { class: "btn btn-primary", href: "#/play" }, "New game"),
          h("button", { class: "btn", type: "button", onclick: restartGame }, "Play again with same setup"),
          h("a", { class: "btn btn-ghost", href: "#/progress" }, "All sessions")));
      return;
    }
    if (game.status === "paused") {
      put(ap, h("h2", null, "Game paused"), h("p", null, "Your game is saved in this browser. Resume when everyone is ready."),
        h("button", { class: "btn btn-primary", type: "button", onclick: () => commit(E.setPaused(game, false)) }, "Resume game"));
      return;
    }
    if (game.phase === "move") {
      put(ap, h("h2", null, `${p.name}: choose a route`),
        h("p", null, `You are at ${here.name}. Travel one step to a highlighted location.`),
        h("div", { class: "move-list", role: "group", "aria-label": "Reachable locations" },
          legal.map((id) => h("button", { class: "btn btn-small", type: "button", onclick: () => tryMove(id) }, `Travel to ${nodeOf(id).name}`))),
        h("p", { class: "hint" }, `Diyas: ${p.diyas} · Seals: ${p.seals.length}`));
      return;
    }
    const ch = game.challenge, c = card(ch.id);
    const head = h("div", { class: "card-head" },
      h("span", { class: "tag" }, C.CATEGORIES[c.category]), h("span", { class: "tag" }, DIFF[c.difficulty]),
      h("span", { class: "tag" }, `At ${here.name}`),
      h("span", { class: "tag " + (c.review === "needs-review" ? "tag-warn" : "tag-src") }, REVIEW[c.review]));
    if (game.phase === "challenge") {
      put(ap, h("h2", null, `${p.name} draws a ${C.REGIONS[c.region]} card`), head,
        ch.regionMatch ? null : h("p", { class: "hint" }, "No unused card for this region in your deck — drawn from the wider deck."),
        h("p", { class: "prompt" }, c.prompt),
        h("div", { class: "options", role: "group", "aria-label": "Answer options" },
          ch.order.map((oi, k) => h("button", { class: "btn option", type: "button", disabled: ch.hidden.includes(oi),
            "aria-label": `Option ${"ABCD"[k]}: ${c.options[oi]}${ch.hidden.includes(oi) ? " (removed by help)" : ""}`,
            onclick: () => commit(E.answer(game, oi, C)) }, h("b", null, "ABCD"[k]), " ", c.options[oi]))),
        h("div", { class: "row wrap" },
          h("button", { class: "btn btn-small", type: "button", disabled: ch.helped || p.diyas < 1, onclick: () => commit(E.useHelp(game, C)) }, `Facilitator help (spend 1 of ${p.diyas} Diyas)`),
          h("button", { class: "btn btn-small btn-ghost", type: "button", onclick: () => commit(E.skip(game)) }, "Skip card (facilitator)")));
      return;
    }
    // reveal
    const g = ch.gained || { points: 0 };
    const verdict = ch.result === "correct" ? "Correct!" : ch.result === "skipped" ? "Card skipped" : "Not this time";
    const changes = [];
    if (g.points) changes.push(`+${g.points} point${g.points > 1 ? "s" : ""}`);
    if (g.seal) changes.push(`${C.REGIONS[g.seal]} seal earned`);
    if (g.diya) changes.push("+1 Diya");
    put(ap, h("h2", { class: "verdict verdict-" + ch.result }, verdict), head,
      h("p", { class: "prompt" }, c.prompt),
      h("p", null, h("strong", null, "Answer: "), c.options[c.answer]),
      h("p", null, c.explanation),
      h("p", { class: "source" }, h("strong", null, "Source to check: "), c.source),
      h("p", { class: "change" }, changes.length ? changes.join(" · ") : "No score change."),
      h("button", { class: "btn btn-primary", type: "button", onclick: () => { commit(E.nextTurn(game)); $("actionPanel").focus(); } },
        game.players.length > 1 ? `Pass to ${game.players[(game.current + 1) % game.players.length].name}` : "Next turn"));
  }

  function tryMove(id) {
    if (!game || game.status !== "active") return;
    if (commit(E.moveTo(game, id, C))) $("actionPanel").focus();
  }

  function renderScores() {
    const sp = clear($("scorePanel"));
    put(sp, h("h2", null, game.config.mode === "cooperative" ? "Team & players" : "Standings"));
    if (game.config.mode === "cooperative") {
      put(sp, h("p", null, h("strong", null, "Team seals: "), game.teamSeals.map((r) => C.REGIONS[r]).join(", ") || "none yet"),
        h("div", { class: "meter", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(game.config.sealGoal), "aria-valuenow": String(game.teamSeals.length), "aria-label": "Team seal progress" },
          h("span", { style: `width:${Math.min(100, game.teamSeals.length / game.config.sealGoal * 100)}%` })));
    }
    const list = h("ul", { class: "scores" });
    E.rank(game.players).forEach((p) => list.append(h("li", { class: p.id === game.current && game.status !== "finished" ? "is-current" : "" },
      h("span", { class: "pawn-chip", style: `background:${B.PLAYER_COLORS[p.id]}`, "aria-hidden": "true" }, B.PLAYER_LETTERS[p.id]),
      h("span", { class: "sc-name" }, p.name),
      h("span", null, `${p.seals.length} seals`), h("span", null, `${p.points} pts`), h("span", null, `${p.diyas} diya`))));
    put(sp, list);
  }

  $("pauseBtn").addEventListener("click", () => game && commit(E.setPaused(game, game.status !== "paused")));
  async function restartGame() {
    if (!game) return;
    if (game.status !== "finished" && !(await confirmBox("Restart?", "Start over with the same players and settings. The current game's summary stays in Progress.", "Restart"))) return;
    const cfg = { players: game.players.map((p) => p.name), mode: game.config.mode, level: game.config.level, length: game.config.length, deck: game.config.deck };
    commit(E.createGame(cfg, C));
    notify("New game started with the same setup.");
  }
  $("restartBtn").addEventListener("click", restartGame);
  $("endBtn").addEventListener("click", async () => {
    if (!game) return;
    if (await confirmBox("End this game now?", "The game will be finished and its summary saved to Progress.", "End game")) commit(E.endEarly(game));
  });

  function summaryBlock(s) {
    return h("dl", { class: "summary" },
      h("dt", null, "Players"), h("dd", null, s.players.map((p) => `${p.name}: ${p.points} pts, ${p.seals} seals, ${p.correct}/${p.attempted} correct`).join(" · ")),
      h("dt", null, "Locations visited"), h("dd", null, `${s.visited.length}: ${s.visited.map((v) => nodeOf(v).short).join(", ")}`),
      h("dt", null, "Challenges"), h("dd", null, `${s.correct} correct of ${s.attempted} attempted`),
      h("dt", null, "Categories encountered"), h("dd", null, s.categories.map((c) => C.CATEGORIES[c]).join(", ") || "none"),
      h("dt", null, "Outcome"), h("dd", null, s.outcome ? s.outcome.text : s.status === "paused" ? "Paused — can be resumed" : "In progress"));
  }

  // ---------- LIBRARY ----------
  function initLibrary() {
    fillSelect($("libCategory"), [["", "Any"]].concat(Object.entries(C.CATEGORIES)), "");
    fillSelect($("libRegion"), [["", "Any"]].concat(Object.entries(C.REGIONS)), "");
    ["libSearch", "libCategory", "libRegion", "libDifficulty", "libReview"].forEach((id) => $(id).addEventListener("input", renderLibrary));
    $("libCount").textContent = C.CHALLENGES.length;
  }
  function renderLibrary() {
    const q = $("libSearch").value.trim().toLowerCase();
    const cat = $("libCategory").value, reg = $("libRegion").value, dif = $("libDifficulty").value, rv = $("libReview").value;
    const flags = store.data.flags;
    const list = C.CHALLENGES.filter((c) => {
      if (cat && c.category !== cat) return false;
      if (reg && c.region !== reg) return false;
      if (dif && String(c.difficulty) !== dif) return false;
      if (rv === "flagged" && !flags[c.id]) return false;
      if (rv === "queue" && !(flags[c.id] || c.review === "needs-review")) return false;
      if ((rv === "source-named" || rv === "needs-review") && c.review !== rv) return false;
      if (q && ![c.prompt, c.explanation, c.source, ...c.options, C.CATEGORIES[c.category], C.REGIONS[c.region]].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    $("libResultCount").textContent = `${list.length} card${list.length === 1 ? "" : "s"} shown`;
    const wrap = clear($("libList"));
    if (!list.length) wrap.append(h("p", { class: "empty" }, "No cards match these filters."));
    list.forEach((c) => wrap.append(libraryCard(c)));
  }
  function libraryCard(c) {
    const flag = store.data.flags[c.id];
    const note = store.data.notes[c.id] || "";
    const art = h("article", { class: "lib-card" + (flag ? " is-flagged" : "") },
      h("div", { class: "card-head" }, h("span", { class: "tag" }, C.CATEGORIES[c.category]), h("span", { class: "tag" }, DIFF[c.difficulty]), h("span", { class: "tag" }, C.REGIONS[c.region]),
        h("span", { class: "tag " + (c.review === "needs-review" ? "tag-warn" : "tag-src") }, REVIEW[c.review]), flag ? h("span", { class: "tag tag-flag" }, "Flagged: " + flag.reason) : null),
      h("h3", null, c.prompt),
      h("p", null, h("strong", null, "Answer: "), c.options[c.answer]),
      h("p", null, c.explanation),
      h("p", { class: "source" }, h("strong", null, "Source to check: "), c.source, h("span", { class: "card-id" }, ` · card ${c.id} · prototype content`)));
    const details = h("details", { class: "review-box" }, h("summary", null, flag ? "Review flag & notes" : "Flag for review / add note"));
    const reason = h("select", null, ["Source verification needed", "Factual correction", "Sensitive or one-sided framing", "Too hard / too easy"].map((r) => h("option", { selected: flag && flag.reason === r }, r)));
    const flagNote = h("textarea", { rows: "2", maxlength: "500" }); flagNote.value = flag ? flag.note : "";
    const myNote = h("textarea", { rows: "2", maxlength: "1000" }); myNote.value = note;
    details.append(
      h("fieldset", null, h("legend", null, "Facilitator review flag"),
        h("label", null, "Reason", reason), h("label", null, "What should be checked?", flagNote),
        h("div", { class: "row wrap" },
          h("button", { class: "btn btn-small", type: "button", onclick: () => { store.setFlag(c.id, reason.value, flagNote.value.trim()); notify(`Card ${c.id} flagged for review.`); renderLibrary(); } }, flag ? "Update flag" : "Flag card"),
          flag ? h("button", { class: "btn btn-small btn-ghost", type: "button", onclick: () => { store.clearFlag(c.id); notify(`Flag removed from card ${c.id}.`); renderLibrary(); } }, "Clear flag") : null)),
      h("fieldset", null, h("legend", null, "My notes (personal — not part of the sourced card)"),
        h("label", null, "Note", myNote),
        h("button", { class: "btn btn-small", type: "button", onclick: () => { store.setNote(c.id, myNote.value.trim()); notify("Note saved."); renderLibrary(); } }, "Save note")));
    put(art, note ? h("p", { class: "user-note" }, h("strong", null, "My note: "), note) : null, details);
    return art;
  }

  // ---------- MAKER LAB ----------
  function renderMaker() {
    B.render($("makerBoard"), C, { title: "Printable board layout" });
    const rt = clear($("routeTable").tBodies[0]);
    C.ROUTES.forEach(([a, b, k]) => rt.append(h("tr", null, h("td", null, nodeOf(a).name), h("td", null, nodeOf(b).name), h("td", null, k))));
    const regionCount = Object.keys(C.REGIONS).length;
    const inv = [
      ["Board sheet or location tiles", `1 board / ${C.NODES.length} tiles`, "Locations grouped into " + regionCount + " regions"],
      ["Route strips (road / river / sea)", String(C.ROUTES.length), "Only travel along these"],
      ["Challenge cards", String(C.CHALLENGES.length), "Front: prompt + options · Back: answer, explanation, source, review status"],
      ["Regional seal tokens", `${regionCount} × 4 = ${regionCount * 4}`, "One region per token, labelled"],
      ["Diya tokens", "16", "Spend for facilitator help"],
      ["Player pawns (A–D)", "4", "Letter-marked, not colour-only"],
      ["Score / round tracker sheet", "1", "Pencil tally of points and rounds"],
      ["Facilitator rule card", "1", "Rules summary and skip policy"]
    ];
    const it = clear($("inventoryTable").tBodies[0]);
    inv.forEach((r) => it.append(h("tr", null, r.map((x) => h("td", null, x)))));
    const bom = [
      ["Card stock 170–250 gsm, A4", "≈ 8 sheets", "Board (tiled) + cards + tokens", "Cost to research"],
      ["Greyboard / recycled carton", "1 A3 piece", "Board backing", "Cost to research"],
      ["Glue stick / PVA", "1", "Mounting", "Cost to research"],
      ["Pawns: bottle caps, clay or wooden pegs", "4", "Reuse materials where possible", "Cost to research"],
      ["Zip bag or cloth pouch", "2", "Token and card storage", "Cost to research"],
      ["Printing (colour or B/W)", "≈ 8 pages", "B/W works: tiles are labelled with text", "Cost to research"],
      ["Optional: ESP32 dev board", "1", "Proposed add-on only", "Cost to research"],
      ["Optional: 0.96″ I²C OLED, 4 LEDs + resistors, 3 push buttons, breadboard, USB cable", "1 set", "Proposed add-on only", "Cost to research"]
    ];
    const bt = clear($("bomTable").tBodies[0]);
    bom.forEach((r) => bt.append(h("tr", null, r.map((x) => h("td", null, x)))));
    $("protocolSpec").textContent = [
      "// companion -> module (proposed, bq/1)",
      '{"proto":"bq/1","type":"turn","round":2,"player":0,"name":"Asha","at":"Deccan","phase":"challenge","leds":[2,1],"options":4}',
      "// type: idle | turn | paused | game_over",
      "// leds: one entry per player, 0 off, 1 dim, 2 bright (current player)",
      "// module -> companion (proposed): {\"proto\":\"bq/1\",\"type\":\"button\",\"id\":\"A\"|\"B\"|\"C\"|\"NEXT\"}",
      "// Transport (USB serial at 115200 baud) is a proposal; not implemented."
    ].join("\n");
    const msg = B.hardwareMessage(game, C);
    $("simMessage").textContent = JSON.stringify(msg);
    const leds = clear($("simLeds"));
    (msg.leds || [0, 0, 0, 0]).forEach((v, i) => leds.append(h("span", { class: "led led-" + v, style: v ? `background:${B.PLAYER_COLORS[i]}` : "", title: `Player ${B.PLAYER_LETTERS[i]} LED ${["off", "dim", "bright"][v]}` })));
    const scr = clear($("simScreen"));
    if (msg.type === "idle") scr.append(h("div", null, "BHARAT QUEST"), h("div", null, "No game loaded"));
    else scr.append(h("div", null, `R${msg.round} ${msg.name}`), h("div", null, `@ ${msg.at}`), h("div", null, msg.type === "turn" ? msg.phase.toUpperCase() : msg.type.toUpperCase()));
  }
  function printWith(build) {
    const area = clear($("printArea"));
    build(area);
    document.body.classList.add("printing");
    const done = () => { document.body.classList.remove("printing"); clear(area); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(() => { if (!window.matchMedia("print").matches) done(); }, 1000);
  }
  $("printBoard").addEventListener("click", () => printWith((area) => {
    area.append(h("h1", null, "Bharat Quest — board sheet (schematic, not a map)"));
    const d = h("div"); area.append(d); B.render(d, C, { title: "Board" });
  }));
  $("printCards").addEventListener("click", () => printWith((area) => {
    area.append(h("h1", null, "Bharat Quest — challenge cards (prototype, under review)"));
    const grid = h("div", { class: "print-cards" });
    C.CHALLENGES.forEach((c) => {
      grid.append(h("div", { class: "pc" }, h("small", null, `${c.id} · ${C.REGIONS[c.region]} · ${C.CATEGORIES[c.category]} · ${DIFF[c.difficulty]}`), h("p", null, c.prompt), h("ol", { type: "A" }, c.options.map((o) => h("li", null, o)))));
      grid.append(h("div", { class: "pc pc-back" }, h("small", null, `${c.id} · answer`), h("p", null, h("strong", null, c.options[c.answer])), h("p", null, c.explanation), h("small", null, `Source: ${c.source} · ${REVIEW[c.review]}`)));
    });
    area.append(grid);
  }));
  $("downloadDeck").addEventListener("click", () => download("bharat-quest-deck.json", JSON.stringify({ note: "Prototype content requiring review", nodes: C.NODES, routes: C.ROUTES, challenges: C.CHALLENGES }, null, 2)));
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = h("a", { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- PROGRESS ----------
  function renderProgress() {
    const sessions = store.data.sessions;
    const stats = clear($("progressStats"));
    if (!sessions.length) {
      stats.append(h("div", { class: "panel empty" }, h("h2", null, "No sessions yet"), h("p", null, "Play a game and your sessions, scores and visited locations will appear here."), h("a", { class: "btn btn-primary", href: "#/play" }, "Start your first quest")));
    } else {
      const attempted = sessions.reduce((a, s) => a + s.attempted, 0);
      const correct = sessions.reduce((a, s) => a + s.correct, 0);
      const places = new Set(sessions.flatMap((s) => s.visited));
      const cats = new Set(sessions.flatMap((s) => s.categories));
      const finished = sessions.filter((s) => s.status === "finished").length;
      [["Sessions saved", sessions.length], ["Finished", finished], ["Challenges attempted", attempted], ["Correct answers", correct + (attempted ? ` (${Math.round(correct / attempted * 100)}%)` : "")],
        ["Locations visited", `${places.size} / ${C.NODES.length}`], ["Categories met", `${cats.size} / ${Object.keys(C.CATEGORIES).length}`]]
        .forEach(([k, v]) => stats.append(h("div", { class: "stat" }, h("span", null, k), h("strong", null, String(v)))));
    }
    const list = clear($("sessionList"));
    if (!sessions.length) list.append(h("p", { class: "hint" }, "Nothing saved in this browser."));
    sessions.forEach((s) => {
      const resumable = game && game.id === s.id && game.status !== "finished";
      list.append(h("details", { class: "session" },
        h("summary", null, h("strong", null, s.players.map((p) => p.name).join(", ")), ` · ${E.MODES[s.mode] || s.mode} · ${C.DECKS[s.deck] ? C.DECKS[s.deck].name : s.deck} · ${fmtDate(s.endedAt)} · `,
          h("span", { class: "tag" }, s.status === "finished" ? "Finished" : s.status === "paused" ? "Paused" : resumable ? "In progress" : "Unfinished")),
        summaryBlock(s),
        resumable ? h("button", { class: "btn btn-small btn-primary", type: "button", onclick: resumeGame }, "Resume this game") : null));
    });
    $("storageStatus").textContent = store.available ? `Stored locally under “${S.KEY}”.` : "Browser storage is unavailable: progress will not be kept after closing this page.";
  }
  $("exportData").addEventListener("click", () => download("bharat-quest-save.json", store.exportJSON()));
  $("importData").addEventListener("change", (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => {
      const r = store.importJSON(t);
      if (!r.ok) notify(r.error, "error");
      else { game = store.data.active; notify("Save file imported." + (r.problems.length ? " " + r.problems.join(" ") : "")); renderProgress(); }
      e.target.value = "";
    });
  });
  $("resetProgress").addEventListener("click", async () => {
    if (await confirmBox("Reset local progress?", "This deletes all saved sessions and the current game from this browser. Library flags and notes are kept. This cannot be undone.", "Delete progress")) {
      store.resetProgress(); game = null; notify("Local progress cleared."); renderProgress();
    }
  });

  // ---------- RULES ----------
  function renderRules() {
    const tb = clear($("lengthRows"));
    Object.values(E.LENGTHS).forEach((l) => tb.append(h("tr", null, h("td", null, l.name), h("td", null, String(l.rounds)), h("td", null, String(l.sealGoal)))));
  }

  const RENDER = { home: renderHome, play: renderPlay, board: renderBoard, library: renderLibrary, maker: renderMaker, progress: renderProgress, rules: renderRules };
  initLibrary();
  window.addEventListener("hashchange", route);
  if (store.problems.length) notify(store.problems.join(" "), "error");
  else if (!store.available) notify("Browser storage is unavailable — games will not be saved.", "error");
  route();
})();
