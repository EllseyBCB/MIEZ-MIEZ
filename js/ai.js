/* =========================================================
   ai.js  –  Entscheidungen der Computer-Kätzchen
   Schwierigkeit: easy | normal | hard
   ========================================================= */

(function (global) {
  "use strict";

  const E = global.UnoEngine;

  // Häufigste Nicht-Wild-Farbe in der Hand -> gute Wunschfarbe
  function bestColor(hand) {
    const count = { rot: 0, gelb: 0, gruen: 0, blau: 0 };
    hand.forEach(function (c) {
      if (c.color !== "wild") count[c.color]++;
    });
    let best = "rot", max = -1;
    E.COLORS.forEach(function (col) {
      if (count[col] > max) { max = count[col]; best = col; }
    });
    return best;
  }

  // Wähle eine Karte zum Ausspielen (oder null = ziehen)
  function chooseCard(state, player) {
    const top = E.topCard(state);
    const playable = player.hand.filter(function (c) {
      return E.isPlayable(c, state.currentColor, top);
    });
    if (playable.length === 0) return null;

    const diff = state.difficulty;

    if (diff === "easy") {
      // einfach eine zufällige spielbare Karte
      return playable[Math.floor(Math.random() * playable.length)];
    }

    // normal & hard: Zahlen zuerst, Wild-Karten aufheben
    const nonWild = playable.filter(function (c) { return c.color !== "wild"; });
    const wilds = playable.filter(function (c) { return c.color === "wild"; });

    function score(c) {
      if (c.kind === "number") return c.value;      // hohe Zahlen loswerden
      if (c.kind === "skip" || c.kind === "reverse") return 20;
      if (c.kind === "draw2") return 25;
      return 0;
    }

    if (nonWild.length > 0) {
      // hart: Aktionskarten gegen Gegner mit wenigen Karten bevorzugen
      const pool = nonWild.slice().sort(function (a, b) { return score(b) - score(a); });
      if (diff === "hard") {
        const nextP = state.players[E.nextIndex(state, 1)];
        if (nextP && nextP.hand.length <= 2) {
          const aggressive = pool.find(function (c) {
            return c.kind === "draw2" || c.kind === "skip" || c.kind === "reverse";
          });
          if (aggressive) return aggressive;
        }
      }
      return pool[0];
    }

    // nur Wild-Karten übrig -> +4 sparsamer einsetzen
    const w4 = wilds.find(function (c) { return c.kind === "wild4"; });
    const w = wilds.find(function (c) { return c.kind === "wild"; });
    return w || w4;
  }

  // Kompletter KI-Zug. Gibt Beschreibung der Aktion zurück.
  function takeTurn(state) {
    const player = E.currentPlayer(state);

    // "Miau" ansagen, wenn nach dem Legen genau 1 Karte übrig bliebe
    const card = chooseCard(state, player);
    if (card && player.hand.length === 2) {
      E.declareUno(state, player.id);
    }

    if (!card) {
      // ziehen und ggf. die gezogene Karte legen
      const res = E.drawForCurrent(state);
      const drawn = res.card;
      if (drawn && E.isPlayable(drawn, state.currentColor, E.topCard(state))) {
        if (player.hand.length === 2) E.declareUno(state, player.id);
        const color = drawn.color === "wild" ? bestColor(player.hand) : null;
        E.playCard(state, drawn.id, color);
        return { action: "draw-play", card: drawn };
      }
      E.passTurn(state);
      return { action: "draw-pass", card: drawn };
    }

    const color = card.color === "wild" ? bestColor(player.hand) : null;
    E.playCard(state, card.id, color);
    return { action: "play", card: card, color: color };
  }

  global.UnoAI = { takeTurn: takeTurn, bestColor: bestColor, chooseCard: chooseCard };
})(typeof window !== "undefined" ? window : this);
