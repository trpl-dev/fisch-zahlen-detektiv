# 🐟 Fisch-Zahlen-Detektiv

Ein kleines Lernspiel für Erstklässler: Fische im Teich zählen und die passende Ziffer mit dem
Finger oder Stift schreiben. Das Spiel erkennt die Ziffer, bemerkt spiegelverkehrte Zahlen und
achtet auf die richtige Schreibfolge. Geübt werden die Ziffern **5** und **6**.

**Spielen:** <https://trpl-dev.github.io/fisch-zahlen-detektiv/>

- läuft komplett im Browser – ohne Installation, ohne Konto, ohne Datenübertragung
- für iPad/iPhone (Safari) und Desktop-Browser; funktioniert offline und lässt sich zum
  Home-Bildschirm hinzufügen
- fast ohne Text: Symbole, Töne, vorgelesene Hinweise, animierte Schreibhilfe
- Elternbereich mit drei Stufen (Nachspuren, Schreiben, Profi) und Fortschritt pro Ziffer
- Fischalbum mit zehn heimischen Arten als Belohnung für sauber geschriebene Zahlen

## Entwickeln

```sh
npm start          # http://localhost:8000
npm test           # Unit-Tests (keine Installation nötig)
npm install        # für Lint und Browser-Tests
npm run lint
npm run test:e2e
```

Das Spiel selbst hat keine Abhängigkeiten und keinen Build-Schritt. Direktes Öffnen der
`index.html` per Doppelklick funktioniert nicht, weil Browser ES-Module nicht über `file://` laden.

## Veröffentlichen

GitHub Pages liefert den Branch `main` direkt aus. Was dort liegt, ist live.

## Weiterentwickeln

- [`CLAUDE.md`](CLAUDE.md) – Aufbau, Regeln und Fallstricke (wird von Claude Code automatisch gelesen)
- [`ROADMAP.md`](ROADMAP.md) – offene Punkte und Ideen
