/* =========================================================
   engine.js  –  Reine UNO-Spiellogik (ohne Design/DOM)
   Katzen-UNO "Miez-Miez"
   Farben: rot, gelb, gruen, blau  (+ wild)
   Kartenarten (kind):
     number  (value 0..9)
     skip    (Katzenpause – aussetzen)
     reverse (Richtungswechsel)
     draw2   (+2 Leckerlis)
     wild    (Fellfarbe wählen)
     wild4   (+4 & Farbe wählen)
   ========================================================= */

(function (global) {
  "use strict";

  const COLORS = ["rot", "gelb", "gruen", "blau"];

  let CARD_ID = 0;
  function makeCard(color, kind, value) {
    return { id: ++CARD_ID, color: color, kind: kind, value: (value === undefined ? null : value) };
  }

  // Standard-UNO-Deck (108 Karten)
  function createDeck() {
    const deck = [];
    COLORS.forEach(function (color) {
      deck.push(makeCard(color, "number", 0));        // eine 0
      for (let v = 1; v <= 9; v++) {                  // zwei 1..9
        deck.push(makeCard(color, "number", v));
        deck.push(makeCard(color, "number", v));
      }
      ["skip", "reverse", "draw2"].forEach(function (k) {
        deck.push(makeCard(color, k));                // je zwei Aktionskarten
        deck.push(makeCard(color, k));
      });
    });
    for (let i = 0; i < 4; i++) {
      deck.push(makeCard("wild", "wild"));
      deck.push(makeCard("wild", "wild4"));
    }
    return deck;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  // Passt "card" auf die aktuelle Farbe / oberste Karte?
  function isPlayable(card, currentColor, topCard) {
    if (!card) return false;
    if (card.color === "wild") return true;               // Wild & +4 immer
    if (card.color === currentColor) return true;         // Farbe passt
    if (card.kind === "number" && topCard.kind === "number") {
      return card.value === topCard.value;                // gleiche Zahl
    }
    if (card.kind !== "number" && card.kind === topCard.kind) {
      return true;                                        // gleiches Symbol
    }
    return false;
  }

  function topCard(state) {
    return state.discardPile[state.discardPile.length - 1];
  }

  function currentPlayer(state) {
    return state.players[state.currentPlayerIndex];
  }

  // Falls der Nachziehstapel leer ist: Ablage (außer oberste) neu mischen
  function refillDrawPile(state) {
    if (state.drawPile.length > 0) return;
    const top = state.discardPile.pop();
    const rest = state.discardPile;
    state.discardPile = top ? [top] : [];
    state.drawPile = shuffle(rest);
  }

  function drawCards(state, player, n) {
    const drawn = [];
    for (let i = 0; i < n; i++) {
      refillDrawPile(state);
      if (state.drawPile.length === 0) break; // wirklich keine Karten mehr
      const c = state.drawPile.pop();
      player.hand.push(c);
      drawn.push(c);
    }
    return drawn;
  }

  function nextIndex(state, steps) {
    steps = steps || 1;
    const n = state.players.length;
    let idx = state.currentPlayerIndex;
    for (let s = 0; s < steps; s++) {
      idx = (idx + state.direction + n) % n;
    }
    return idx;
  }

  // Neues Spiel aufsetzen
  function newGame(playerConfigs, difficulty) {
    const state = {
      players: playerConfigs.map(function (p, i) {
        return { id: i, name: p.name, isHuman: !!p.isHuman, hand: [], declaredUno: false };
      }),
      drawPile: [],
      discardPile: [],
      currentColor: null,
      direction: 1,               // 1 = im Uhrzeigersinn
      currentPlayerIndex: 0,
      difficulty: difficulty || "normal",
      phase: "playing",           // playing | chooseColor | gameover
      pendingColorFor: null,      // Karte, die eine Farbwahl braucht
      winner: null,
      lastEvent: null             // für UI-Meldungen
    };

    state.drawPile = shuffle(createDeck());

    // 7 Karten pro Katze austeilen
    state.players.forEach(function (pl) {
      drawCards(state, pl, 7);
    });

    // Startkarte aufdecken (keine Wild-Karte als Start – neu ziehen)
    let start;
    do {
      refillDrawPile(state);
      start = state.drawPile.pop();
      if (start.color === "wild") {
        // Wild zurück unter den Stapel und weiter
        state.drawPile.unshift(start);
        start = null;
      }
    } while (!start);

    state.discardPile.push(start);
    state.currentColor = start.color;

    // Startkarten-Effekt anwenden (Geber "spielt" sie quasi)
    applyStartCardEffect(state, start);

    return state;
  }

  function applyStartCardEffect(state, card) {
    if (card.kind === "skip") {
      state.currentPlayerIndex = nextIndex(state, 1);
    } else if (card.kind === "reverse") {
      state.direction *= -1;
      // Bei erster Karte: Richtung dreht, Geber beginnt effektiv -> letzter Spieler
      state.currentPlayerIndex = nextIndex(state, 1);
    } else if (card.kind === "draw2") {
      const victim = currentPlayer(state);
      drawCards(state, victim, 2);
      state.currentPlayerIndex = nextIndex(state, 1);
    }
    // Startspieler bleibt sonst Index 0 (Mensch)
  }

  /* Versuch, eine Karte aus der Hand des aktuellen Spielers zu legen.
     Gibt {ok, reason} zurück. Bei Wild/-4: phase -> chooseColor.        */
  function playCard(state, cardId, chosenColor) {
    if (state.phase === "gameover") return { ok: false, reason: "gameover" };
    const player = currentPlayer(state);
    const idx = player.hand.findIndex(function (c) { return c.id === cardId; });
    if (idx === -1) return { ok: false, reason: "not-in-hand" };

    const card = player.hand[idx];
    if (!isPlayable(card, state.currentColor, topCard(state))) {
      return { ok: false, reason: "not-playable" };
    }

    // Karte ablegen
    player.hand.splice(idx, 1);
    state.discardPile.push(card);
    state.lastEvent = { type: "play", playerId: player.id, card: card };

    // Braucht Farbwahl?
    if (card.color === "wild") {
      if (!chosenColor) {
        state.phase = "chooseColor";
        state.pendingColorFor = card;
        return { ok: true, needColor: true };
      }
      state.currentColor = chosenColor;
    } else {
      state.currentColor = card.color;
    }

    return finishTurn(state, card);
  }

  // Farbe nach Wild-Karte festlegen
  function chooseColor(state, color) {
    if (state.phase !== "chooseColor") return { ok: false };
    if (COLORS.indexOf(color) === -1) return { ok: false };
    const card = state.pendingColorFor;
    state.currentColor = color;
    state.phase = "playing";
    state.pendingColorFor = null;
    return finishTurn(state, card);
  }

  // Effekte der gelegten Karte anwenden und Zug weitergeben
  function finishTurn(state, card) {
    const player = currentPlayer(state);

    // Gewonnen?
    if (player.hand.length === 0) {
      state.phase = "gameover";
      state.winner = player.id;
      state.lastEvent = { type: "win", playerId: player.id };
      return { ok: true, gameover: true };
    }

    // UNO-Strafe: genau 1 Karte, aber nicht "Miau" gesagt
    if (player.hand.length === 1 && !player.declaredUno) {
      drawCards(state, player, 2);
      state.lastEvent = { type: "uno-penalty", playerId: player.id };
    }
    if (player.hand.length !== 1) player.declaredUno = false;

    let skip = 0;
    if (card.kind === "skip") {
      skip = 1;
    } else if (card.kind === "reverse") {
      state.direction *= -1;
      if (state.players.length === 2) skip = 1; // im 2er wie Aussetzen
    } else if (card.kind === "draw2") {
      const victim = state.players[nextIndex(state, 1)];
      drawCards(state, victim, 2);
      victim.declaredUno = false;
      skip = 1;
    } else if (card.kind === "wild4") {
      const victim = state.players[nextIndex(state, 1)];
      drawCards(state, victim, 4);
      victim.declaredUno = false;
      skip = 1;
    }

    state.currentPlayerIndex = nextIndex(state, 1 + skip);
    return { ok: true, advanced: true };
  }

  // Aktueller Spieler zieht eine Karte (weil er nicht legen kann/will)
  function drawForCurrent(state) {
    if (state.phase !== "playing") return { ok: false };
    const player = currentPlayer(state);
    const drawn = drawCards(state, player, 1)[0];
    state.lastEvent = { type: "draw", playerId: player.id, card: drawn };
    return { ok: true, card: drawn };
  }

  // Zug beenden, wenn gezogene Karte nicht/ nicht gespielt wird
  function passTurn(state) {
    if (state.phase !== "playing") return { ok: false };
    const player = currentPlayer(state);
    if (player.hand.length !== 1) player.declaredUno = false;
    state.currentPlayerIndex = nextIndex(state, 1);
    return { ok: true };
  }

  function declareUno(state, playerId) {
    const p = state.players[playerId];
    if (p) p.declaredUno = true;
  }

  function hasPlayable(state, player) {
    const top = topCard(state);
    return player.hand.some(function (c) {
      return isPlayable(c, state.currentColor, top);
    });
  }

  global.UnoEngine = {
    COLORS: COLORS,
    createDeck: createDeck,
    shuffle: shuffle,
    isPlayable: isPlayable,
    topCard: topCard,
    currentPlayer: currentPlayer,
    newGame: newGame,
    playCard: playCard,
    chooseColor: chooseColor,
    drawForCurrent: drawForCurrent,
    passTurn: passTurn,
    declareUno: declareUno,
    hasPlayable: hasPlayable,
    drawCards: drawCards,
    nextIndex: nextIndex
  };
})(typeof window !== "undefined" ? window : this);
