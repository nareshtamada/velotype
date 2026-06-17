/* passage.js — builds an adaptive passage for the current level.
 * - Filters the word pool to the level's allowed character set.
 * - Weights selection toward words containing the player's weakest keys.
 * - Mixes in real sentences at higher levels. */

const Passage = (() => {

  /* Cumulative allowed lowercase letters for a level index. */
  function allowedSet(levelIdx) {
    const set = new Set(" "); // space always allowed
    for (let i = 0; i <= levelIdx; i++) {
      for (const ch of LEVELS[i].newKeys.toLowerCase()) set.add(ch);
    }
    return set;
  }

  function wordFits(word, allowed) {
    for (const ch of word.toLowerCase()) {
      if (!allowed.has(ch)) return false;
    }
    return true;
  }

  function sentenceFits(sentence, allowed) {
    for (const ch of sentence.toLowerCase()) {
      if (ch === " " || ch === "'" || ch === '"' || ch === "," || ch === "." ||
          ch === "!" || ch === "?" || ch === "-" || ch === ":" || ch === ";" ||
          ch === "(" || ch === ")" || ch === "$" || ch === "%" || ch === "+") {
        continue; // punctuation handled by level flag, checked separately
      }
      if (!allowed.has(ch)) return false;
    }
    return true;
  }

  /* Pick a word, biasing toward those containing any weak key. */
  function weightedWord(pool, weak) {
    if (!weak.length) return pool[(Math.random() * pool.length) | 0];
    // 60% of the time, try to pull a word that contains a weak key
    if (Math.random() < 0.6) {
      const matches = pool.filter(w => weak.some(k => w.toLowerCase().includes(k)));
      if (matches.length) return matches[(Math.random() * matches.length) | 0];
    }
    return pool[(Math.random() * pool.length) | 0];
  }

  function capitalize(w) { return w.charAt(0).toUpperCase() + w.slice(1); }

  /* Build a passage string for a level.
   * lenMult scales the word count (difficulty modifier). */
  function build(levelIdx, lenMult = 1) {
    const level = LEVELS[levelIdx];
    const allowed = allowedSet(levelIdx);
    const weak = Stats.weakKeys(3);

    // Higher levels: sometimes use a real sentence for realism.
    if (level.sentences && Math.random() < 0.45) {
      const hard = levelIdx >= 6;
      const pool = hard ? SENTENCES_HARD.concat(SENTENCES) : SENTENCES;
      const usable = pool.filter(s => sentenceFits(s, allowed));
      if (usable.length) {
        return usable[(Math.random() * usable.length) | 0];
      }
    }

    // Word-based passage.
    const pool = WORD_POOL.filter(w => wordFits(w, allowed));
    const fallback = pool.length ? pool : ["asdf", "jkl", "fad", "lad"];
    const count = Math.max(4, Math.round((9 + Math.min(levelIdx, 6)) * lenMult)); // ~7..20 words
    const words = [];
    for (let i = 0; i < count; i++) {
      let w = weightedWord(fallback, weak);
      if (level.allowCaps && Math.random() < 0.18) w = capitalize(w);
      words.push(w);
    }
    // First word capitalized, end with period at sentence-capable levels.
    if (level.allowCaps) {
      words[0] = capitalize(words[0]);
      if (level.sentences && levelIdx >= 6) words[words.length - 1] += ".";
    }
    return words.join(" ");
  }

  return { build, allowedSet };
})();
