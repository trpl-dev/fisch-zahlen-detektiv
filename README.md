# 🐟 Fisch-Zahlen-Detektiv

Ein kleines Lernspiel für Kinder: Fische im Teich zählen und die passende Ziffer mit dem Finger
oder Stift schreiben. Das Spiel erkennt die Ziffer, bemerkt spiegelverkehrte Zahlen und achtet
auf die richtige Schreibfolge. Aktuell werden die Ziffern **5** und **6** geübt.

- läuft komplett im Browser, ohne Installation, ohne Konto, ohne Datenübertragung
- für iPad/iPhone (Safari) und Desktop-Browser
- 10 Runden, bis zu 100 Punkte, Schreibhilfe mit Startpunkt und Pfeilen

## Lokal starten

```sh
npm start        # http://localhost:8000
npm test         # Tests der Handschrifterkennung
```

Es gibt keine Abhängigkeiten; `npm start` startet nur einen statischen Server
(`python3 -m http.server`). Direktes Öffnen der `index.html` per Doppelklick funktioniert nicht,
weil Browser ES-Module nicht über `file://` laden.

## Veröffentlichen

GitHub Pages liefert den Branch `main` direkt aus, ohne Build-Schritt:
<https://trpl-dev.github.io/fisch-zahlen-detektiv/>

## Weiterentwickeln

- [`CLAUDE.md`](CLAUDE.md) – Aufbau, Regeln und Fallstricke (wird von Claude Code automatisch gelesen)
- [`ROADMAP.md`](ROADMAP.md) – bekannte Schwächen und Ideen
