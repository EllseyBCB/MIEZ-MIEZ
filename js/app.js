/* =========================================================
   app.js  –  Verbindet Spiel-Logik mit der Oberfläche (DOM)
   Rendert Bildschirme, Karten, Gegner und steuert die Züge.
   ========================================================= */

(function () {
  "use strict";

  const E = window.UnoEngine;
  const AI = window.UnoAI;
  const Sound = window.CatSound;

  // ---- Setup-Auswahl ----
  const config = {
    opponents: 1,
    difficulty: "normal",
    playerName: "Du",
    fast: false
  };

  let state = null;      // aktueller Spielzustand
  let busy = false;      // blockiert Eingaben während KI/Animationen

  // Kätzchen-Namen für Gegner
  const CAT_NAMES = ["Minka", "Felix", "Luna", "Simba", "Mauzi", "Tiger", "Pauli", "Kessy"];
  // Symbol/Emoji je Kartenart (Platzhalter – dein Design darf das ersetzen)
  const KIND_ICON = {
    number: null,
    skip: "🚫",
    reverse: "🔄",
    draw2: "🐟×2",
    wild: "🎨",
    wild4: "🐟×4"
  };
  const COLOR_KITTEN = { rot: "🐈‍⬛", gelb: "🐱", gruen: "🐈", blau: "😺", wild: "🌈" };
  const COLOR_LABEL = { rot: "Rot", gelb: "Gelb", gruen: "Grün", blau: "Blau", wild: "Bunt" };

  // ------------------------------------------------------------------
  //  Bildschirm-Verwaltung
  // ------------------------------------------------------------------
  function showScreen(id) {
    document.querySelectorAll(".screen").forEach(function (s) {
      s.classList.toggle("is-active", s.id === id);
    });
  }

  function openOverlay(id) { document.getElementById(id).classList.add("is-open"); }
  function closeOverlays() {
    document.querySelectorAll(".overlay").forEach(function (o) { o.classList.remove("is-open"); });
  }

  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("is-visible");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("is-visible"); }, 1800);
  }

  function aiDelay() { return config.fast ? 350 : 900; }

  // ------------------------------------------------------------------
  //  Ladebildschirm
  // ------------------------------------------------------------------
  function runLoading() {
    const fill = document.getElementById("loadingBarFill");
    let p = 0;
    const iv = setInterval(function () {
      p += 8 + Math.random() * 14;
      if (p >= 100) { p = 100; clearInterval(iv); setTimeout(function () { showScreen("screen-home"); }, 300); }
      fill.style.width = p + "%";
    }, 140);
  }

  // ------------------------------------------------------------------
  //  Karten-Rendering
  // ------------------------------------------------------------------
  function cardElement(card, faceUp) {
    const el = document.createElement("div");
    el.className = "card";
    el.dataset.cardId = card.id;

    if (!faceUp) {
      el.classList.add("card--back");
      el.innerHTML = '<div class="card__paw">🐾</div>';
      return el;
    }

    el.classList.add("card--" + card.color);
    el.classList.add("card--kind-" + card.kind);

    // Katzen-Deko (Platzhalter). Dein Design kann hier ein Babykatzen-Bild einsetzen:
    // <img class="card__art" src="assets/katzen/rot.png" ...>
    const kitten = COLOR_KITTEN[card.color] || "🐱";
    let center;
    if (card.kind === "number") {
      center = '<span class="card__value">' + card.value + "</span>";
    } else {
      center = '<span class="card__symbol">' + (KIND_ICON[card.kind] || "🐱") + "</span>";
    }

    el.innerHTML =
      '<div class="card__corner card__corner--tl">' + cornerText(card) + "</div>" +
      '<div class="card__art">' + kitten + "</div>" +
      '<div class="card__center">' + center + "</div>" +
      '<div class="card__corner card__corner--br">' + cornerText(card) + "</div>";
    return el;
  }

  function cornerText(card) {
    if (card.kind === "number") return card.value;
    if (card.kind === "skip") return "🚫";
    if (card.kind === "reverse") return "🔄";
    if (card.kind === "draw2") return "+2";
    if (card.kind === "wild4") return "+4";
    return "🎨";
  }

  // ------------------------------------------------------------------
  //  Spieltisch rendern
  // ------------------------------------------------------------------
  function render() {
    if (!state) return;
    renderOpponents();
    renderCenter();
    renderHand();
    renderPlayerBar();
    updateStatus();
  }

  function renderOpponents() {
    const area = document.getElementById("opponentsArea");
    area.innerHTML = "";
    state.players.forEach(function (pl, i) {
      if (pl.isHuman) return;
      const isTurn = i === state.currentPlayerIndex && state.phase !== "gameover";
      const wrap = document.createElement("div");
      wrap.className = "opponent" + (isTurn ? " is-turn" : "");
      wrap.innerHTML =
        '<div class="opponent__avatar">' + (isTurn ? "😸" : "😽") + "</div>" +
        '<div class="opponent__name">' + escapeHtml(pl.name) + "</div>" +
        '<div class="opponent__cards"><span class="opponent__cardicon">🃏</span>' +
        '<span class="opponent__count">' + pl.hand.length + "</span></div>";
      area.appendChild(wrap);
    });
  }

  function renderCenter() {
    const discard = document.getElementById("discardPile");
    // Label bewahren
    discard.querySelectorAll(".card").forEach(function (c) { c.remove(); });
    const top = E.topCard(state);
    const topEl = cardElement(top, true);
    topEl.classList.add("card--on-table");
    discard.insertBefore(topEl, discard.firstChild);

    const ci = document.getElementById("colorIndicator");
    ci.textContent = COLOR_KITTEN[state.currentColor] || "🎨";
    ci.className = "color-indicator color-indicator--" + state.currentColor;
    ci.title = "Fellfarbe: " + (COLOR_LABEL[state.currentColor] || "?");

    const di = document.getElementById("directionIndicator");
    di.textContent = state.direction === 1 ? "🔄" : "🔃";
    di.title = state.direction === 1 ? "Im Uhrzeigersinn" : "Gegen den Uhrzeigersinn";
  }

  function renderHand() {
    const hand = document.getElementById("playerHand");
    hand.innerHTML = "";
    const human = state.players[0];
    const myTurn = state.currentPlayerIndex === 0 && state.phase === "playing" && !busy;
    const top = E.topCard(state);

    human.hand
      .slice()
      .sort(sortHand)
      .forEach(function (card) {
        const el = cardElement(card, true);
        const playable = myTurn && E.isPlayable(card, state.currentColor, top);
        el.classList.toggle("is-playable", playable);
        el.classList.toggle("is-disabled", myTurn && !playable);
        el.addEventListener("click", function () { onPlayerCardClick(card); });
        hand.appendChild(el);
      });
  }

  function sortHand(a, b) {
    const order = { rot: 0, gelb: 1, gruen: 2, blau: 3, wild: 4 };
    if (order[a.color] !== order[b.color]) return order[a.color] - order[b.color];
    const ka = a.kind === "number" ? a.value : 10 + ["skip", "reverse", "draw2", "wild", "wild4"].indexOf(a.kind);
    const kb = b.kind === "number" ? b.value : 10 + ["skip", "reverse", "draw2", "wild", "wild4"].indexOf(b.kind);
    return ka - kb;
  }

  function renderPlayerBar() {
    const human = state.players[0];
    document.getElementById("playerBarName").textContent = human.name;
    document.getElementById("playerCardCount").textContent =
      human.hand.length + (human.hand.length === 1 ? " Karte" : " Karten");

    const miau = document.getElementById("miauBtn");
    const canDeclare = state.currentPlayerIndex === 0 && human.hand.length === 2 &&
      state.phase === "playing" && !human.declaredUno && !busy;
    miau.disabled = !canDeclare;
    miau.classList.toggle("is-ready", canDeclare);
  }

  function updateStatus() {
    const el = document.getElementById("gameStatus");
    if (state.phase === "gameover") return;
    const p = E.currentPlayer(state);
    if (p.isHuman) {
      el.textContent = E.hasPlayable(state, p)
        ? "Du bist dran – leg ein Kätzchen! 🐱"
        : "Keine passende Karte – zieh eine! 🐾";
    } else {
      el.textContent = p.name + " überlegt… 😼";
    }
  }

  // ------------------------------------------------------------------
  //  Spieleraktionen
  // ------------------------------------------------------------------
  function onPlayerCardClick(card) {
    if (busy) return;
    if (state.currentPlayerIndex !== 0 || state.phase !== "playing") {
      toast("Du bist gerade nicht dran 🐾");
      return;
    }
    if (!E.isPlayable(card, state.currentColor, E.topCard(state))) {
      Sound.nope();
      toast("Diese Katze passt hier nicht 🙀");
      return;
    }

    if (card.color === "wild") {
      // Farbe wählen, dann legen
      pendingWildCard = card;
      openOverlay("colorPicker");
      return;
    }

    doHumanPlay(card, null);
  }

  let pendingWildCard = null;

  function doHumanPlay(card, color) {
    const res = E.playCard(state, card.id, color);
    if (!res.ok) { Sound.nope(); return; }
    Sound.play();
    render();
    afterPlay(res);
  }

  function afterPlay(res) {
    if (res.gameover) { endGame(); return; }
    // KI-Züge fortsetzen
    advanceLoop();
  }

  function onDrawClick() {
    if (busy) return;
    if (state.currentPlayerIndex !== 0 || state.phase !== "playing") return;
    const res = E.drawForCurrent(state);
    Sound.draw();
    const drawn = res.card;
    render();

    if (drawn && E.isPlayable(drawn, state.currentColor, E.topCard(state))) {
      // gezogene Karte darf sofort gespielt werden – kurz markieren
      toast("Passt! Klick die Karte zum Legen – oder ziehe erneut endet den Zug.");
      highlightDrawn(drawn.id);
      awaitingDrawnDecision = true;
    } else {
      toast("Nichts Passendes – nächste Katze ist dran 🐾");
      E.passTurn(state);
      render();
      advanceLoop();
    }
  }

  let awaitingDrawnDecision = false;
  function highlightDrawn(cardId) {
    const el = document.querySelector('#playerHand .card[data-card-id="' + cardId + '"]');
    if (el) el.classList.add("is-just-drawn");
  }

  function onDeclareUno() {
    if (state.currentPlayerIndex !== 0) return;
    E.declareUno(state, 0);
    Sound.miau();
    toast("Miau! 😺");
    render();
  }

  // ------------------------------------------------------------------
  //  Zug-Schleife (KI-Kätzchen)
  // ------------------------------------------------------------------
  function advanceLoop() {
    awaitingDrawnDecision = false;
    if (state.phase === "gameover") { endGame(); return; }

    const p = E.currentPlayer(state);
    if (p.isHuman) {
      busy = false;
      render();
      return;
    }

    busy = true;
    render();
    setTimeout(function () {
      const result = AI.takeTurn(state);
      // Sound je nach Aktion
      if (result.action === "draw-pass") Sound.draw();
      else Sound.play();

      // Meldung
      describeAiMove(p, result);
      render();

      if (state.phase === "gameover") { endGame(); return; }
      advanceLoop();
    }, aiDelay());
  }

  function describeAiMove(player, result) {
    const st = document.getElementById("gameStatus");
    if (result.action === "draw-pass") {
      st.textContent = player.name + " zieht eine Karte 🐾";
    } else {
      const c = result.card;
      let what = c.kind === "number" ? ("die " + c.value) : (KIND_ICON[c.kind] || "eine Karte");
      st.textContent = player.name + " legt " + what +
        (result.color ? " und wünscht " + COLOR_LABEL[result.color] : "") + " 😸";
      if (c.kind === "draw2") toast(player.name + " gibt dir +2 Leckerlis 🐟");
      if (c.kind === "wild4") toast(player.name + " gibt dir +4! 🙀");
      if (player.hand.length === 1) toast(player.name + " ruft MIAU! 😻");
    }
  }

  // ------------------------------------------------------------------
  //  Spielende
  // ------------------------------------------------------------------
  function endGame() {
    busy = true;
    const winner = state.players[state.winner];
    const human = winner && winner.isHuman;
    document.getElementById("gameOverCat").textContent = human ? "😻" : "🙀";
    document.getElementById("gameOverTitle").textContent = human
      ? "Du hast gewonnen! 🎉"
      : winner.name + " hat gewonnen!";
    document.getElementById("gameOverSub").textContent = human
      ? "Alle Kätzchen abgelegt – schnurr!"
      : "Nächstes Mal schnappst du dir den Sieg. 🐾";
    if (human) Sound.win(); else Sound.nope();
    openOverlay("gameOverOverlay");
  }

  // ------------------------------------------------------------------
  //  Spiel starten
  // ------------------------------------------------------------------
  function startGame() {
    const players = [{ name: config.playerName || "Du", isHuman: true }];
    const names = E.shuffle(CAT_NAMES.slice());
    for (let i = 0; i < config.opponents; i++) {
      players.push({ name: names[i], isHuman: false });
    }
    state = E.newGame(players, config.difficulty);
    busy = false;
    closeOverlays();
    showScreen("screen-game");
    render();

    // Falls Startkarten-Effekt einen KI-Spieler dran gebracht hat
    advanceLoop();
  }

  // ------------------------------------------------------------------
  //  Event-Verdrahtung
  // ------------------------------------------------------------------
  function bindEvents() {
    document.body.addEventListener("click", function (ev) {
      const btn = ev.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      handleAction(action, btn);
    });

    // Setup-Chips: Gegneranzahl
    document.getElementById("opponentCountRow").addEventListener("click", function (ev) {
      const chip = ev.target.closest(".chip");
      if (!chip) return;
      selectChip(this, chip);
      config.opponents = parseInt(chip.dataset.opponents, 10);
    });
    // Setup-Chips: Schwierigkeit
    document.getElementById("difficultyRow").addEventListener("click", function (ev) {
      const chip = ev.target.closest(".chip");
      if (!chip) return;
      selectChip(this, chip);
      config.difficulty = chip.dataset.difficulty;
    });

    // Farbwahl (Wild)
    document.querySelectorAll(".color-choice").forEach(function (b) {
      b.addEventListener("click", function () {
        const color = b.dataset.color;
        closeOverlays();
        if (pendingWildCard) {
          const card = pendingWildCard; pendingWildCard = null;
          doHumanPlay(card, color);
        } else if (state && state.phase === "chooseColor") {
          E.chooseColor(state, color);
          render();
          advanceLoop();
        }
      });
    });

    // Einstellungen
    document.getElementById("soundToggle").addEventListener("change", function () {
      Sound.setEnabled(this.checked);
      syncSoundBtn();
    });
    document.getElementById("fastToggle").addEventListener("change", function () {
      config.fast = this.checked;
    });
    document.getElementById("playerNameInput").addEventListener("input", function () {
      config.playerName = this.value.trim() || "Du";
    });
  }

  function selectChip(row, chip) {
    row.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("is-selected"); });
    chip.classList.add("is-selected");
  }

  function syncSoundBtn() {
    document.getElementById("soundBtn").textContent = Sound.isEnabled() ? "🔊" : "🔇";
  }

  function handleAction(action, btn) {
    switch (action) {
      case "start-vs-computer": showScreen("screen-setup"); break;
      case "back-home": closeOverlays(); showScreen("screen-home"); break;
      case "show-rules": openOverlay("rulesOverlay"); break;
      case "show-settings": openOverlay("settingsOverlay"); break;
      case "close-overlay": closeOverlays(); break;
      case "begin-game": startGame(); break;
      case "draw-card": onDrawClick(); break;
      case "declare-uno": onDeclareUno(); break;
      case "toggle-sound":
        Sound.setEnabled(!Sound.isEnabled());
        document.getElementById("soundToggle").checked = Sound.isEnabled();
        syncSoundBtn();
        break;
      case "pause": openOverlay("settingsOverlay"); break;
      case "play-again": startGame(); break;
    }
  }

  // Kleine HTML-Escape-Hilfe (Spielernamen)
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }

  // ------------------------------------------------------------------
  //  Start
  // ------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    bindEvents();
    syncSoundBtn();
    runLoading();
  });
})();
