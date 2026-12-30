/*
 * Bharat Quest — schematic board renderer (SVG, built with DOM APIs; no innerHTML)
 * plus the proposed hardware message builder (pure function, simulated only).
 */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const PLAYER_COLORS = ["#a8431f", "#2c4a7a", "#3f6b2f", "#7a3b78"];
  const PLAYER_LETTERS = ["A", "B", "C", "D"];
  const REGION_FILL = {
    himalaya: "#e6ecef", ganga: "#f3e3b8", northeast: "#d9ead0", west: "#f2d3b3",
    central: "#e9dcc5", east: "#d7e3ef", deccan: "#ead2c7", south: "#d6e8dc"
  };

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  const sx = (x) => 30 + x * 6.4;
  const sy = (y) => 30 + y * 5.6;

  /**
   * opts: { state, legal: [ids], onSelect(id), interactive, title }
   */
  function render(container, content, opts = {}) {
    container.textContent = "";
    const svg = el("svg", { viewBox: "0 0 700 730", class: "board-svg", role: "group", "aria-label": opts.title || "Schematic Bharat Quest board" });
    el("rect", { x: 6, y: 6, width: 688, height: 718, rx: 18, class: "board-bg" }, svg);
    // decorative compass rose (original, simple)
    const rose = el("g", { class: "rose", transform: "translate(620,640)", "aria-hidden": "true" }, svg);
    el("circle", { r: 28, fill: "none" }, rose);
    el("path", { d: "M0 -34 L6 0 L0 34 L-6 0 Z" }, rose);
    const n = el("text", { y: -40, "text-anchor": "middle" }, rose); n.textContent = "N";

    const byId = {};
    content.NODES.forEach((nd) => { byId[nd.id] = nd; });
    const legal = new Set(opts.legal || []);
    const current = opts.state ? opts.state.players[opts.state.current] : null;

    const routes = el("g", { class: "routes", "aria-hidden": "true" }, svg);
    content.ROUTES.forEach(([a, b, kind]) => {
      const A = byId[a], B = byId[b];
      const isLegal = current && ((a === current.pos && legal.has(b)) || (b === current.pos && legal.has(a)));
      el("line", { x1: sx(A.x), y1: sy(A.y), x2: sx(B.x), y2: sy(B.y), class: `route route-${kind}${isLegal ? " route-legal" : ""}` }, routes);
    });

    const nodes = el("g", { class: "nodes" }, svg);
    content.NODES.forEach((nd) => {
      const isLegal = legal.has(nd.id);
      const isHere = current && current.pos === nd.id;
      const g = el("g", { class: `node${isLegal ? " node-legal" : ""}${isHere ? " node-here" : ""}`, transform: `translate(${sx(nd.x)},${sy(nd.y)})`, "data-node": nd.id }, nodes);
      const label = `${nd.name}, ${content.REGIONS[nd.region]} region${isHere ? ", current player is here" : ""}${isLegal ? ", reachable — select to travel" : ""}`;
      if (opts.interactive) {
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-label", label);
        const go = () => opts.onSelect && opts.onSelect(nd.id);
        g.addEventListener("click", go);
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
      } else {
        g.setAttribute("aria-label", label);
        g.setAttribute("role", "img");
      }
      const title = el("title", {}, g); title.textContent = label;
      el("rect", { x: -48, y: -26, width: 96, height: 52, rx: 10, fill: REGION_FILL[nd.region], class: "tile" }, g);
      const t1 = el("text", { y: -4, "text-anchor": "middle", class: "tile-name" }, g); t1.textContent = nd.short;
      const t2 = el("text", { y: 13, "text-anchor": "middle", class: "tile-region" }, g); t2.textContent = content.REGIONS[nd.region];
    });

    if (opts.state) {
      const pawns = el("g", { class: "pawns", "aria-hidden": "true" }, svg);
      const at = {};
      opts.state.players.forEach((p) => { (at[p.pos] = at[p.pos] || []).push(p); });
      Object.keys(at).forEach((pos) => {
        const nd = byId[pos];
        at[pos].forEach((p, i) => {
          const cx = sx(nd.x) - 33 + i * 22, cy = sy(nd.y) + 36;
          const g = el("g", { class: `pawn${p.id === opts.state.current ? " pawn-current" : ""}`, transform: `translate(${cx},${cy})` }, pawns);
          el("circle", { r: 10, fill: PLAYER_COLORS[p.id] }, g);
          const t = el("text", { y: 4, "text-anchor": "middle" }, g); t.textContent = PLAYER_LETTERS[p.id];
        });
      });
    }
    container.appendChild(svg);
    return svg;
  }

  /* Proposed hardware message, protocol "bq/1". Simulated only — nothing is sent. */
  function hardwareMessage(state, content) {
    if (!state) return { proto: "bq/1", type: "idle" };
    const p = state.players[state.current];
    const node = content.NODES.find((n) => n.id === p.pos);
    const msg = {
      proto: "bq/1",
      type: state.status === "finished" ? "game_over" : state.status === "paused" ? "paused" : "turn",
      round: Math.min(state.round, state.config.rounds),
      player: p.id,
      name: p.name.slice(0, 12),
      at: node.short,
      phase: state.phase,
      leds: state.players.map((pl) => (pl.id === state.current ? 2 : 1))
    };
    if (state.phase === "challenge" && state.challenge) msg.options = state.challenge.order.length - state.challenge.hidden.length;
    return msg;
  }

  const api = { render, hardwareMessage, PLAYER_COLORS, PLAYER_LETTERS, REGION_FILL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BQBoard = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
