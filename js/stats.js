/* stats.js — localStorage-backed progress: level, XP, WPM history,
 * per-key error counts, lifetime totals. */

const Stats = (() => {
  const KEY = "velotype.save.v1";

  const DEFAULT = {
    level: 0,            // index into LEVELS
    xp: 0,
    bestWpm: 0,
    races: 0,
    wpmHistory: [],      // last N race WPMs
    keyErrors: {},       // char -> count of mistypes
    keyAttempts: {},     // char -> count of attempts (for error rate)
    soundOn: true,
    difficulty: "normal", // "easy" | "normal" | "hard"
  };

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return { ...DEFAULT };
      return { ...DEFAULT, ...JSON.parse(raw) };
    } catch (e) {
      return { ...DEFAULT };
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function get() { return state; }

  function recordKey(ch, wasError) {
    const c = ch.toLowerCase();
    state.keyAttempts[c] = (state.keyAttempts[c] || 0) + 1;
    if (wasError) state.keyErrors[c] = (state.keyErrors[c] || 0) + 1;
  }

  /* Returns up to `n` weakest keys by error rate (min attempts to qualify). */
  function weakKeys(n = 3, minAttempts = 4) {
    const scored = [];
    for (const c in state.keyAttempts) {
      const att = state.keyAttempts[c];
      const err = state.keyErrors[c] || 0;
      if (att < minAttempts || err === 0) continue;
      if (c === " ") continue;
      scored.push({ ch: c, rate: err / att, err });
    }
    scored.sort((a, b) => b.rate - a.rate || b.err - a.err);
    return scored.slice(0, n).map(s => s.ch);
  }

  function finishRace(wpm) {
    state.races += 1;
    state.bestWpm = Math.max(state.bestWpm, wpm);
    state.wpmHistory.push(Math.round(wpm));
    if (state.wpmHistory.length > 20) state.wpmHistory.shift();
    save();
  }

  /* Grant XP and return number of levels gained (capped at last level). */
  function addXp(amount) {
    state.xp += amount;
    let gained = 0;
    while (state.xp >= xpForNext(state.level) && state.level < LEVELS.length - 1) {
      state.xp -= xpForNext(state.level);
      state.level += 1;
      gained += 1;
    }
    if (state.level >= LEVELS.length - 1) {
      // cap XP display at max level
      state.xp = Math.min(state.xp, xpForNext(state.level));
    }
    save();
    return gained;
  }

  function xpForNext(levelIdx) { return 100 + levelIdx * 60; }

  function setSound(on) { state.soundOn = on; save(); }

  function setDifficulty(d) {
    if (DIFFICULTIES[d]) { state.difficulty = d; save(); }
  }

  function reset() {
    const keepDifficulty = state.difficulty;
    state = { ...DEFAULT, keyErrors: {}, keyAttempts: {}, wpmHistory: [], difficulty: keepDifficulty };
    save();
  }

  return { get, recordKey, weakKeys, finishRace, addXp, xpForNext, setSound, setDifficulty, reset };
})();
