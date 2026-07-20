# 🐱 Miez-Miez UNO

Ein komplettes, spielbares **UNO** – nur mit Babykatzen! Gegen 1–3 Computer-Kätzchen.
Alles Anklickbare hat Katzenbezug. Läuft als reine statische Seite (perfekt für GitHub Pages).

## Spielen

Einfach `index.html` im Browser öffnen – fertig. Kein Server, kein Build nötig.

Auf GitHub Pages veröffentlichen: In den Repo-Einstellungen unter **Pages** den Branch
auswählen → die Seite läuft dann unter `https://<user>.github.io/MIEZ-MIEZ/`.

## Aufbau (orientiert an der Vorlage)

Wie bei der Vorlage gibt es mehrere Bildschirme:

1. **Ladebildschirm** – die Kätzchen werden geweckt
2. **Hauptmenü** – Gegen die Katzenbande / Spielregeln / Katzenkorb (Einstellungen)
3. **Setup** – Anzahl Computer-Kätzchen, Schwierigkeit, dein Name
4. **Spieltisch** – das eigentliche UNO

## Projektstruktur

```
index.html          Alle Bildschirme (Struktur / Gerüst)
css/styles.css      BASIS-Design  ← HIER gestaltest DU alles um
js/engine.js        Reine UNO-Regeln (Deck, Karten, Züge)
js/ai.js            KI der Computer-Kätzchen (easy/normal/hard)
js/sound.js         Katzen-Klänge (im Browser erzeugt, keine Dateien)
js/app.js           Verbindet Logik + Oberfläche
assets/katzen/      HIER kommen deine Babykatzen-Bilder rein
```

## 🎨 Dein Design – so gestaltest du um

Das aktuelle Aussehen ist nur ein funktionierendes Grundgerüst. Zum Umgestalten:

- **Farben**: ganz oben in `css/styles.css` bei `:root` (Variablen `--cat-rot` usw.).
- **Babykatzen auf den Karten**: In `css/styles.css` gibt es `.card__art`. Aktuell steht
  dort ein Emoji-Kätzchen. Lege deine Bilder in `assets/katzen/` und ersetze in
  `js/app.js` (Funktion `cardElement`) das Emoji durch ein `<img>`, z.B.:
  ```js
  '<img class="card__art" src="assets/katzen/' + card.color + '.png" alt="">'
  ```
- **Buttons/Texte**: alle katzig benannt in `index.html` – frei änderbar.

## Regeln (kurz)

- Lege alle deine Karten ab, um zu gewinnen.
- Eine Karte passt, wenn sie **gleiche Fellfarbe** oder **gleiches Symbol/Zahl** hat.
- 🚫 Katzenpause (aussetzen) · 🔄 Richtungswechsel · 🐟×2 (+2) · 🎨 Farbe · 🐟×4 (+4)
- Bei nur noch **einer** Karte den **MIAU!**-Knopf drücken – sonst 2 Strafkarten. 😾
