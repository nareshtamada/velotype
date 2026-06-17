/* game.js — engine: screen routing, race loop, input, ghost pacer,
 * scoring, level flow, effects. */

(() => {
  "use strict";

  // ---------- element helpers ----------
  const $ = (id) => document.getElementById(id);
  const screens = {
    menu: $("screen-menu"),
    race: $("screen-race"),
    results: $("screen-results"),
  };
  function show(name) {
    for (const k in screens) screens[k].classList.toggle("active", k === name);
  }

  // ---------- audio (WebAudio, no files) ----------
  const Sound = (() => {
    let ctx = null;
    function ensure() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); return ctx; }
    function beep(freq, dur = 0.05, type = "sine", gain = 0.05) {
      if (!Stats.get().soundOn) return;
      try {
        const c = ensure();
        const o = c.createOscillator(), g = c.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.value = gain;
        o.connect(g); g.connect(c.destination);
        const t = c.currentTime;
        o.start(t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.stop(t + dur);
      } catch (e) {}
    }
    return {
      key:   () => beep(420 + Math.random() * 40, 0.04, "square", 0.03),
      error: () => beep(140, 0.12, "sawtooth", 0.06),
      combo: (n) => beep(500 + n * 18, 0.06, "triangle", 0.05),
      finish:() => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.12, "triangle", 0.06), i * 90)); },
      levelup:() => { [523, 784, 1046, 1318].forEach((f, i) => setTimeout(() => beep(f, 0.18, "sine", 0.07), i * 110)); },
    };
  })();

  // ---------- particle FX ----------
  const FX = (() => {
    const canvas = $("fx-canvas");
    const cx = canvas.getContext("2d");
    let parts = [];
    function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
    addEventListener("resize", resize); resize();

    function burst(x, y, color, n = 14, power = 6) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = Math.random() * power + 1;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2,
          life: 1, color, size: Math.random() * 3 + 2 });
      }
    }
    function confetti(n = 120) {
      const colors = ["#4cd4ff", "#b07bff", "#4dffa6", "#ffd24c", "#ff5d73"];
      for (let i = 0; i < n; i++) {
        parts.push({ x: Math.random() * canvas.width, y: -20,
          vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3 + 2,
          life: 1.6, color: colors[(Math.random() * colors.length) | 0],
          size: Math.random() * 5 + 3, conf: true, rot: Math.random() * 6 });
      }
    }
    function tick() {
      cx.clearRect(0, 0, canvas.width, canvas.height);
      parts = parts.filter(p => p.life > 0);
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy;
        p.vy += p.conf ? 0.08 : 0.18;
        p.life -= p.conf ? 0.012 : 0.03;
        cx.globalAlpha = Math.max(0, p.life);
        cx.fillStyle = p.color;
        if (p.conf) {
          cx.save(); cx.translate(p.x, p.y); cx.rotate((p.rot += 0.1));
          cx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); cx.restore();
        } else {
          cx.beginPath(); cx.arc(p.x, p.y, p.size, 0, 7); cx.fill();
        }
      }
      cx.globalAlpha = 1;
      requestAnimationFrame(tick);
    }
    tick();
    return { burst, confetti };
  })();

  // ---------- race state ----------
  let R = null;

  function currentDiff() {
    return DIFFICULTIES[Stats.get().difficulty] || DIFFICULTIES.normal;
  }

  function newRace() {
    const s = Stats.get();
    const diff = currentDiff();
    const text = Passage.build(s.level, diff.lenMult);
    R = {
      text,
      chars: text.split(""),
      pos: 0,            // current index to type
      typed: [],         // status per index: 'correct' | 'wrong' | undefined
      everWrong: [],     // index -> was ever wrong (for accuracy)
      startTime: null,
      finished: false,
      correctCount: 0,
      keystrokes: 0,
      errors: 0,
      streak: 0,
      bestStreak: 0,
      ghostWpm: Math.max(LEVELS[s.level].target * 0.85, (s.bestWpm || 15) * 0.92) * diff.ghost,
      raf: null,
    };
    renderPassage();
    updateHud();
    placeRacers(0, 0);
    $("hud-level").textContent = s.level + 1;
    $("combo").classList.remove("show");
    setRowHint();
    show("race");
    $("passage").focus();
  }

  function setRowHint() {
    const s = Stats.get();
    if (s.level > 3) { $("row-hint").textContent = ""; return; }
    const nextCh = R.chars[R.pos];
    if (!nextCh || nextCh === " ") { $("row-hint").textContent = "↦ space"; return; }
    $("row-hint").textContent = "next key is on the " + rowForChar(nextCh);
  }

  function renderPassage() {
    const box = $("passage");
    box.innerHTML = "";
    R.chars.forEach((ch, i) => {
      const span = document.createElement("span");
      span.className = "ch";
      if (ch === " ") span.classList.add("space");
      span.textContent = ch === " " ? "·" : ch; // middot for spaces
      if (i === 0) span.classList.add("current");
      span.dataset.i = i;
      box.appendChild(span);
    });
  }

  function refreshChar(i) {
    const span = $("passage").children[i];
    if (!span) return;
    span.classList.remove("correct", "wrong", "current");
    const status = R.typed[i];
    if (status === "correct") span.classList.add("correct");
    else if (status === "wrong") span.classList.add("wrong");
    if (i === R.pos) span.classList.add("current");
  }

  // ---------- input ----------
  function onKey(e) {
    if (!R || R.finished) return;
    const key = e.key;

    if (key === "Backspace") {
      e.preventDefault();
      if (R.pos > 0) {
        R.pos--;
        R.typed[R.pos] = undefined;
        refreshChar(R.pos); refreshChar(R.pos + 1);
      }
      return;
    }
    // ignore non-character keys
    if (key.length !== 1) return;
    e.preventDefault();

    if (R.startTime === null) startTimer();

    const expected = R.chars[R.pos];
    const correct = key === expected;
    R.keystrokes++;
    Stats.recordKey(expected, !correct);

    if (correct) {
      R.typed[R.pos] = "correct";
      R.correctCount++;
      R.streak++;
      R.bestStreak = Math.max(R.bestStreak, R.streak);
      Sound.key();
      showCombo(R.streak);
      if (R.streak > 0 && R.streak % 10 === 0) {
        const rect = $("passage").getBoundingClientRect();
        FX.burst(rect.left + rect.width / 2, rect.top + 20, "#ffd24c", 16, 7);
        Sound.combo(R.streak);
      }
    } else {
      R.typed[R.pos] = "wrong";
      R.everWrong[R.pos] = true;
      R.errors++;
      R.streak = 0;
      Sound.error();
      $("combo").classList.remove("show");
    }

    const prev = R.pos;
    R.pos++;
    refreshChar(prev);
    if (R.pos < R.chars.length) refreshChar(R.pos);
    setRowHint();
    updateHud();

    if (R.pos >= R.chars.length) finishRace();
  }

  function showCombo(streak) {
    if (streak < 5) { $("combo").classList.remove("show"); return; }
    const el = $("combo");
    let label = streak + "x COMBO";
    if (streak >= 40) label = "🔥 UNSTOPPABLE " + streak + "x";
    else if (streak >= 25) label = "⚡ ON FIRE " + streak + "x";
    else if (streak >= 15) label = "✦ BLAZING " + streak + "x";
    el.textContent = label;
    el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  }

  // ---------- timing / loop ----------
  function startTimer() {
    R.startTime = performance.now();
    loop();
  }

  function elapsedMin() {
    return (performance.now() - R.startTime) / 60000;
  }

  function currentWpm() {
    if (!R.startTime) return 0;
    // Floor the elapsed time so a near-instant finish (e.g. paste) can't
    // divide by ~0 and produce an absurd WPM that breaks XP/leveling.
    const min = Math.max(elapsedMin(), 1 / 60000 * 200);
    if (min <= 0) return 0;
    const raw = Math.round((R.correctCount / 5) / min);
    return Math.max(0, Math.min(300, raw)); // cap at a humanly-possible ceiling
  }

  function accuracy() {
    if (R.keystrokes === 0) return 100;
    return Math.round((R.keystrokes - R.errors) / R.keystrokes * 100);
  }

  function loop() {
    if (!R || R.finished || R.startTime === null) return;
    updateHud();
    // racer positions
    const playerFrac = R.pos / R.chars.length;
    // ghost moves at constant ghostWpm: chars expected so far / total
    const ghostChars = R.ghostWpm * 5 * elapsedMin();
    const ghostFrac = Math.min(1, ghostChars / R.chars.length);
    placeRacers(playerFrac, ghostFrac);
    R.raf = requestAnimationFrame(loop);
  }

  function placeRacers(playerFrac, ghostFrac) {
    $("racer-you").style.left = (playerFrac * 100) + "%";
    $("racer-ghost").style.left = (ghostFrac * 100) + "%";
  }

  function updateHud() {
    $("hud-wpm").textContent = currentWpm();
    $("hud-acc").innerHTML = accuracy() + "<small>%</small>";
    $("hud-streak").textContent = R.streak;
  }

  // ---------- finish ----------
  function finishRace() {
    R.finished = true;
    if (R.raf) cancelAnimationFrame(R.raf);
    const wpm = currentWpm();
    const acc = accuracy();
    const timeSec = Math.max(0, (performance.now() - R.startTime) / 1000);

    Sound.finish();
    FX.confetti(acc >= 95 ? 160 : 70);

    // XP: based on length, wpm, accuracy — thresholds scale with difficulty.
    const diff = currentDiff();
    const clearTarget = Math.round(LEVELS[Stats.get().level].target * diff.targetMult);
    const passed = acc >= diff.accGate && wpm >= clearTarget;
    const baseXp = Math.round(R.chars.length * 0.6 + wpm * 0.5);
    const bonus = passed ? Math.round(baseXp * 0.6) : 0;
    const isPB = wpm > Stats.get().bestWpm;

    Stats.finishRace(wpm);
    const levelsGained = passed ? Stats.addXp(baseXp + bonus) : Stats.addXp(Math.round(baseXp * 0.4));

    showResults({ wpm, acc, timeSec, passed, isPB, levelsGained });
  }

  // ---------- results ----------
  function showResults({ wpm, acc, timeSec, passed, isPB, levelsGained }) {
    $("res-wpm").textContent = wpm;
    $("res-acc").textContent = acc + "%";
    $("res-streak").textContent = R.bestStreak;
    $("res-time").textContent = timeSec.toFixed(1) + "s";

    // stars: accuracy + speed vs the difficulty-adjusted target
    const diff = currentDiff();
    const target = Math.round(LEVELS[Math.max(0, Stats.get().level - levelsGained)].target * diff.targetMult);
    let stars = 1;
    if (acc >= 90) stars = 2;
    if (acc >= diff.accGate && wpm >= target) stars = 3;
    if (acc >= 98 && wpm >= target * 1.15) stars = 4;
    if (acc === 100 && wpm >= target * 1.3) stars = 5;
    $("results-stars").textContent = "★".repeat(stars) + "☆".repeat(5 - stars);

    // callout
    const liveTarget = Math.round(LEVELS[Stats.get().level].target * diff.targetMult);
    let callout = "";
    if (isPB) callout = "🏆 NEW PERSONAL BEST — " + wpm + " WPM!";
    else if (passed) callout = "✅ Level cleared — keep the streak going!";
    else if (acc < diff.accGate) callout = "🎯 Slow down for accuracy — you need " + diff.accGate + "% to clear.";
    else callout = "⚡ So close! Push your speed above " + liveTarget + " WPM.";
    $("results-callout").textContent = callout;

    // weak keys
    const weak = Stats.weakKeys(4);
    const chips = $("weak-keys");
    chips.innerHTML = "";
    if (!weak.length) {
      const el = document.createElement("div");
      el.className = "key-chip none";
      el.textContent = "No weak spots yet — nice!";
      chips.appendChild(el);
    } else {
      weak.forEach(k => {
        const el = document.createElement("div");
        el.className = "key-chip";
        el.textContent = k === " " ? "␣" : k;
        chips.appendChild(el);
      });
    }

    drawTrend();
    $("results-title").textContent = passed ? "RACE WON!" : "RACE COMPLETE";
    show("results");

    if (levelsGained > 0) setTimeout(() => showLevelUp(), 700);
  }

  function drawTrend() {
    const data = Stats.get().wpmHistory.slice(-20);
    const svg = $("trend-chart");
    svg.innerHTML = "";
    if (data.length < 2) {
      svg.innerHTML = '<text x="160" y="48" fill="#8a96bf" font-size="11" text-anchor="middle" font-family="JetBrains Mono">Run a few races to see your trend</text>';
      return;
    }
    const W = 320, H = 90, pad = 8;
    const max = Math.max(...data), min = Math.min(...data);
    const range = Math.max(1, max - min);
    const x = i => pad + (i / (data.length - 1)) * (W - pad * 2);
    const y = v => H - pad - ((v - min) / range) * (H - pad * 2);

    let d = "";
    data.forEach((v, i) => { d += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1) + " "; });

    const area = d + `L${x(data.length - 1).toFixed(1)} ${H - pad} L${x(0).toFixed(1)} ${H - pad} Z`;

    svg.innerHTML = `
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4cd4ff" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#4cd4ff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#g)"/>
      <path d="${d}" fill="none" stroke="#4cd4ff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(data.length - 1)}" cy="${y(data[data.length - 1])}" r="4" fill="#b07bff"/>
      <text x="${x(data.length - 1) - 6}" y="${y(data[data.length - 1]) - 8}" fill="#e7ecff" font-size="11" text-anchor="end" font-family="JetBrains Mono">${data[data.length - 1]}</text>
    `;
  }

  // ---------- level up ----------
  function showLevelUp() {
    const s = Stats.get();
    const lvl = LEVELS[s.level];
    $("levelup-num").textContent = s.level + 1;
    $("levelup-name").textContent = lvl.name;
    const allowed = [...Passage.allowedSet(s.level)].filter(c => c !== " ").join(" ");
    $("levelup-unlock").textContent = lvl.newKeys
      ? "New keys unlocked: " + lvl.newKeys.split("").join(" ")
      : (lvl.sentences ? "Real sentences unlocked!" : "Keep going!");
    $("levelup").classList.remove("hidden");
    Sound.levelup();
    FX.confetti(140);
  }

  // ---------- menu rendering ----------
  function renderMenu() {
    const s = Stats.get();
    const lvl = LEVELS[s.level];
    const diff = currentDiff();
    $("menu-level").textContent = s.level + 1;
    $("menu-level-name").textContent = lvl.name;
    const need = Stats.xpForNext(s.level);
    $("menu-xp-fill").style.width = Math.min(100, (s.xp / need) * 100) + "%";
    $("menu-xp-label").textContent = s.xp + " / " + need + " XP";
    const keys = [...Passage.allowedSet(s.level)].filter(c => c !== " ").sort().join(" ");
    const tgt = Math.round(lvl.target * diff.targetMult);
    $("menu-level-keys").innerHTML = "Active keys: <b>" + (keys || "home row") + "</b> · Target: <b>" + tgt + " WPM</b>";

    // difficulty picker selected state + description
    document.querySelectorAll("#difficulty .diff-btn").forEach(btn => {
      btn.classList.toggle("selected", btn.dataset.diff === s.difficulty);
    });
    $("difficulty-hint").textContent =
      "Ghost ×" + diff.ghost.toFixed(2).replace(/0$/, "") +
      " speed · need " + diff.accGate + "% accuracy & " + tgt + " WPM to clear";

    $("menu-stats").innerHTML = `
      <div><b>${s.bestWpm}</b>best WPM</div>
      <div><b>${s.races}</b>races run</div>
      <div><b>${s.level + 1}/${LEVELS.length}</b>level</div>
    `;
    $("btn-sound").textContent = s.soundOn ? "🔊 Sound: On" : "🔇 Sound: Off";
  }

  // ---------- wiring ----------
  function goMenu() { renderMenu(); show("menu"); }

  $("btn-start").addEventListener("click", newRace);
  $("btn-quit").addEventListener("click", () => { if (R && R.raf) cancelAnimationFrame(R.raf); goMenu(); });
  $("btn-next").addEventListener("click", newRace);
  $("btn-replay").addEventListener("click", () => {
    // replay same text
    const text = R.text;
    newRace();
    R.text = text; R.chars = text.split("");
    R.typed = []; R.pos = 0;
    renderPassage(); setRowHint();
  });
  $("btn-menu").addEventListener("click", goMenu);
  $("levelup-continue").addEventListener("click", () => { $("levelup").classList.add("hidden"); });

  $("difficulty").addEventListener("click", (e) => {
    const btn = e.target.closest(".diff-btn");
    if (!btn) return;
    Stats.setDifficulty(btn.dataset.diff);
    Sound.key();
    renderMenu();
  });

  $("btn-sound").addEventListener("click", () => {
    Stats.setSound(!Stats.get().soundOn);
    renderMenu();
  });
  $("btn-reset").addEventListener("click", () => {
    if (confirm("Reset all progress, levels, and stats?")) { Stats.reset(); goMenu(); }
  });

  // global key capture during race (so the user doesn't need to click into a field)
  document.addEventListener("keydown", (e) => {
    if (!screens.race.classList.contains("active")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    onKey(e);
  });

  // start
  goMenu();
})();
