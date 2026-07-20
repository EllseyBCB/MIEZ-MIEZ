/* =========================================================
   sound.js  –  Kleine, lizenzfreie Katzen-Klänge im Browser
   (per WebAudio erzeugt, keine Dateien nötig)
   ========================================================= */

(function (global) {
  "use strict";

  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  // Ton-Rampe (kleines "Miau"-artiges Gleiten)
  function tone(freqStart, freqEnd, dur, type, vol) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  const Sound = {
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    // "Miau" beim Kartenlegen
    play: function () { tone(700, 480, 0.18, "sine", 0.18); },
    // sanftes Ziehen
    draw: function () { tone(320, 380, 0.12, "triangle", 0.14); },
    // fröhliches Miau (UNO)
    miau: function () { tone(520, 880, 0.16, "sine", 0.22); setTimeout(function () { tone(880, 620, 0.18, "sine", 0.2); }, 120); },
    // Fehler / geht nicht
    nope: function () { tone(200, 140, 0.16, "sawtooth", 0.15); },
    // Sieg-Schnurren
    win: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        setTimeout(function () { tone(f, f, 0.16, "sine", 0.2); }, i * 130);
      });
    }
  };

  global.CatSound = Sound;
})(typeof window !== "undefined" ? window : this);
