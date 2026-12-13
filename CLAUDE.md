# Fisch-Zahlen-Detektiv

Lernspiel für einen Erstklässler: Fische im Teich zählen und die Ziffer mit dem
Finger oder Stift schreiben. Bewertet wird nicht nur die Form, sondern auch die richtige
Schreibfolge. Zielgerät ist vor allem das iPad/iPhone (Safari), dazu Desktop-Browser.

## Leitplanken

- **Kein Build-Schritt, keine Laufzeit-Abhängigkeiten.** Reines HTML, CSS und ES-Module. GitHub
  Pages liefert den Branch `main` unverändert aus (https://trpl-dev.github.io/fisch-zahlen-detektiv/)
  – was in `main` liegt, ist live.
- **Nur relative Pfade** (`css/…`, `js/…`): Die Seite läuft unter einem Unterpfad
  (`/fisch-zahlen-detektiv/`).
- **Alles lokal im Browser.** Keine Tracker, keine externen Requests, keine Fonts/CDNs. Die
  Handschrift eines Kindes verlässt das Gerät nicht.
- **So wenig Text wie möglich.** Das Kind lernt gerade erst lesen: Symbole statt Wörter auf
  Knöpfen (mit `aria-label`), Hinweise höchstens ein kurzer Satz, keine Erklärtexte. Längere
  Texte nur im eingeklappten Elternbereich.
- **Sprache:** UI-Texte auf Deutsch, ermutigend. Code, Bezeichner und Code-Kommentare auf Englisch.
- **Kindgerecht:** Große Touch-Ziele (min. 44 px), keine
  Zeitlimits, Fehler führen zu einem Hinweis und einem neuen Versuch, nie zu Punktabzug.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Markup, Elternhinweis zur Wertung |
| `css/style.css` | Gesamtes Styling, inkl. Querformat-Layout für Handys |
| `js/recognizer.js` | Handschrifterkennung. Rein funktional, **kein DOM** – läuft auch unter Node |
| `js/fish.js` | Fischarten und ihre SVG-Zeichnung |
| `js/game.js` | Spielablauf, Punkte, Schreibfeld (Canvas + Touch/Pointer), Schreibhilfe |
| `tests/` | Unit-Tests für den Recognizer (`node:test`) |
| `ROADMAP.md` | Bekannte Schwächen und Ideen, nach Priorität |

## Befehle

```sh
npm test     # Unit-Tests (Node >= 20, keine Installation nötig)
npm start    # lokaler Server auf http://localhost:8000 (ES-Module laufen nicht über file://)
```

## So funktioniert die Erkennung

`recognize(strokes)` bekommt Striche in Pixelkoordinaten des Schreibfelds und liefert
`{kind: 'small' | 'unclear' | 'mirror' | 'digit', digit, proper, error}`.

1. Zu kurze Striche verwerfen, Zeichnung auf die Einheitsbox normalisieren (Seitenverhältnis geht
   dabei verloren, deshalb vorher die Aspect-Prüfung).
2. Formvergleich gegen jede Vorlage – normal und gespiegelt – über Punktwolken
   (unabhängig von Strichfolge und -richtung). Bestes Ergebnis über `maxShapeError` → `unclear`.
3. `proper`: Strichanzahl, Start-/Endpunkte und punktweiser Vergleich mit der Vorlage
   entscheiden, ob die gelehrte Schreibfolge eingehalten wurde.

Alle Schwellwerte stehen in `LIMITS`, die Vorlagen in `RAW_TEMPLATES` (`js/recognizer.js`).

**Eine neue Ziffer braucht:** Vorlage in `RAW_TEMPLATES`, Regel in `isProper`, Schreibhilfe in
`GUIDES` (`js/game.js`, Koordinaten im 360×280-viewBox), Eintrag in `DIGITS`, den Elterntext in
`index.html` und Tests. Jede neue Vorlage kann bestehende Ziffern verwechselbar machen – Tests
für alle Ziffern laufen lassen.

## Punkte (muss zum Elterntext in `index.html` passen)

10 = richtige Ziffer und Schreibfolge · 8 = ebenso, aber mit Schreibhilfe · 6 = richtige Form,
andere Schreibfolge · ab 2 Fehlversuchen max. 6 · ab 3 Fehlversuchen „Überspringen“ möglich.
Konstanten: `POINTS`, `CAP_AFTER_ATTEMPTS`, `SKIP_AFTER_ATTEMPTS` in `js/game.js`.

## Fallstricke

- **iOS Safari:** Touch läuft bewusst über native `touchstart/move/end` mit `passive: false` und
  `preventDefault()`, damit die Seite beim Schreiben nicht scrollt. Die Pointer-Handler sind nur
  für Maus und Stift und ignorieren `pointerType === 'touch'`. Nicht auf reine Pointer Events
  „vereinfachen“, ohne auf einem echten iPad zu testen.
- **Canvas-Größe:** Striche liegen in CSS-Pixeln vor; `resize()` skaliert sie bei Drehung mit.
  Die Schreibhilfe liegt als SVG mit `preserveAspectRatio="none"` unter dem Canvas.
- **Erkennung ändern:** erst einen Test schreiben, der das gewünschte Verhalten zeigt. Mit `todo`
  markierte Tests dokumentieren bekannte Schwächen.

## Änderungen prüfen

1. `npm test`
2. Im Browser spielen (`npm start`): eine Runde richtig, eine gespiegelt, eine mit falscher
   Schreibfolge, einmal „Überspringen“, Endbildschirm. Hoch- und Querformat am Handy (390×844).
   In Claude-Code-Cloud-Sitzungen geht das mit dem vorinstallierten Playwright; Striche lassen
   sich mit `page.mouse` aus `RAW_TEMPLATES` zeichnen.
3. Änderungen an Touch-Eingabe zusätzlich auf einem echten iOS-Gerät gegenprüfen lassen.
