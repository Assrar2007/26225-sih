/*
 * Bharat Quest — local persistence. Uses its own namespaced key and never
 * reads Aurelia's old "orbitState" data. Survives unavailable or corrupt storage.
 */
(function (root) {
  "use strict";

  const KEY = "bharatQuest.v1";
  const MAX_SESSIONS = 50;

  function empty() {
    return { schema: 1, active: null, sessions: [], flags: {}, notes: {} };
  }

  function isSummary(x) {
    return x && typeof x === "object" && typeof x.id === "string" && Array.isArray(x.players) &&
      Array.isArray(x.visited) && Array.isArray(x.categories) &&
      Number.isInteger(x.attempted) && Number.isInteger(x.correct) && x.correct <= x.attempted &&
      x.players.every((p) => p && typeof p.name === "string" && Number.isInteger(p.points));
  }

  // Returns a clean store; anything malformed is dropped rather than trusted.
  function sanitize(raw, engine, content) {
    const out = empty();
    const problems = [];
    if (!raw || typeof raw !== "object" || raw.schema !== 1) {
      if (raw != null) problems.push("Saved data had an unknown format and was ignored.");
      return { store: out, problems };
    }
    if (raw.active != null) {
      if (engine.isValidState(raw.active, content)) out.active = raw.active;
      else problems.push("A saved game could not be read and was discarded.");
    }
    if (Array.isArray(raw.sessions)) {
      out.sessions = raw.sessions.filter(isSummary).slice(0, MAX_SESSIONS);
      if (out.sessions.length !== Math.min(raw.sessions.length, MAX_SESSIONS)) problems.push("Some session records were damaged and skipped.");
    }
    const ids = new Set(content.CHALLENGES.map((c) => c.id));
    if (raw.flags && typeof raw.flags === "object") {
      for (const [id, f] of Object.entries(raw.flags)) {
        if (ids.has(id) && f && typeof f.reason === "string" && typeof f.note === "string") out.flags[id] = { reason: f.reason.slice(0, 40), note: f.note.slice(0, 500), at: Number(f.at) || 0 };
      }
    }
    if (raw.notes && typeof raw.notes === "object") {
      for (const [id, n] of Object.entries(raw.notes)) if (ids.has(id) && typeof n === "string") out.notes[id] = n.slice(0, 1000);
    }
    return { store: out, problems };
  }

  function createStore(engine, content, backend) {
    let storage = backend;
    let available = true;
    if (storage === undefined) {
      try { storage = root.localStorage; storage.setItem(KEY + ".probe", "1"); storage.removeItem(KEY + ".probe"); }
      catch (e) { storage = null; }
    }
    if (!storage) available = false;

    let parsed;
    let problems = [];
    try { parsed = available ? JSON.parse(storage.getItem(KEY) || "null") : null; }
    catch (e) { parsed = undefined; problems.push("Saved data was corrupted and has been reset."); }
    const res = sanitize(parsed, engine, content);
    let data = res.store;
    problems = problems.concat(res.problems);

    function persist() {
      if (!available) return false;
      try { storage.setItem(KEY, JSON.stringify(data)); return true; }
      catch (e) { return false; }
    }

    return {
      KEY,
      get available() { return available; },
      problems,
      get data() { return data; },
      saveActive(state) { data.active = state; return persist(); },
      clearActive() { data.active = null; return persist(); },
      // Insert or replace a session summary (same game id = same record).
      recordSession(summary) {
        data.sessions = [summary].concat(data.sessions.filter((s) => s.id !== summary.id)).slice(0, MAX_SESSIONS);
        return persist();
      },
      setFlag(id, reason, note) { data.flags[id] = { reason, note, at: Date.now() }; return persist(); },
      clearFlag(id) { delete data.flags[id]; return persist(); },
      setNote(id, text) { if (text) data.notes[id] = text; else delete data.notes[id]; return persist(); },
      resetProgress() { data.sessions = []; data.active = null; return persist(); },
      exportJSON() { return JSON.stringify(data, null, 2); },
      importJSON(text) {
        let raw;
        try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: "That file is not valid JSON." }; }
        const r = sanitize(raw, engine, content);
        if (raw && raw.schema !== 1) return { ok: false, error: "That file is not a Bharat Quest save." };
        data = r.store;
        persist();
        return { ok: true, problems: r.problems };
      }
    };
  }

  const api = { KEY, createStore, sanitize };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BQStorage = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
