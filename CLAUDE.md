# Fisch-Zahlen-Detektiv

Lernspiel für einen Erstklässler: Fische im Teich zählen und die Ziffer mit dem Finger oder Stift
schreiben. Bewertet wird nicht nur die Form, sondern auch die richtige Schreibfolge. Zielgerät
ist vor allem das iPad/iPhone (Safari), dazu Desktop-Browser.

## Leitplanken

- **Voreingestellt sind nur 5 und 6** (`DEFAULT_DIGITS` in `js/store.js`). Eltern können im
  Elternbereich weitere Ziffern zuschalten; erprobt und mit Handschrift-Varianten abgesichert
  sind aber nur 5 und 6. Die Voreinstellung nicht ohne Auftrag ändern.
- **So wenig Text wie möglich.** Das Kind lernt gerade erst lesen: Symbole statt Wörter auf
  Knöpfen (mit `aria-label`), Hinweise höchstens ein kurzer Satz, keine Erklärtexte. Längere
  Texte nur im eingeklappten Elternbereich. Aufgabe und Hinweise teilen sich eine Zeile direkt
  über dem Schreibfeld (`#message`) – unten würde sie die Leiste des Browsers verdecken.
- **Alles Wichtige ohne Scrollen:** Teich, Hinweis, Schreibfeld und Knöpfe müssen auf ein Handy
  mit eingeblendeten Browserleisten passen (390×664, ein E2E-Test prüft das).
- **Kein Build-Schritt, keine Laufzeit-Abhängigkeiten.** Reines HTML, CSS und ES-Module. GitHub
  Pages liefert den Branch `main` unverändert aus (https://trpl-dev.github.io/fisch-zahlen-detektiv/)
  – was in `main` liegt, ist live. `node_modules` gibt es nur für Lint und E2E-Tests.
- **Nur relative Pfade** (`css/…`, `js/…`): Die Seite läuft unter einem Unterpfad.
- **Alles lokal im Browser.** Keine Tracker, keine externen Requests, keine Fonts/CDNs. Die
  Handschrift eines Kindes verlässt das Gerät nicht; Fortschritt liegt nur in `localStorage`.
- **Sprache:** UI-Texte auf Deutsch, ermutigend. Code, Bezeichner und Kommentare auf Englisch.
- **Kindgerecht:** große Touch-Ziele (min. 44 px), keine Zeitlimits, Fehler führen zu einem
  Hinweis und einem neuen Versuch, nie zu Punktabzug. Animationen respektieren
  `prefers-reduced-motion`.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Markup, Elternbereich (Stufe, Ton, Fortschritt, Wertung) |
| `css/style.css` | Gesamtes Styling und alle Animationen |
| `js/templates.js` | Wie jede Ziffer geschrieben wird (Striche, Varianten). Reine Daten |
| `js/recognizer.js` | Handschrifterkennung. Rein funktional, **kein DOM** |
| `js/pond.js` | Anordnung der Fische (Reihen, Würfelbild, Fünferreihe, verstreut). Kein DOM |
| `js/practice.js` | Welche Ziffern in einer Partie drankommen (schwache häufiger). Kein DOM |
| `js/store.js` | Einstellungen, Fortschritt, Fischalbum, Schriftproben (`localStorage` wird hereingereicht) |
| `js/fish.js` | Zehn Fischarten, gezeichnet aus Merkmalen (Körperprofil, Flossen, Farben, Muster) |
| `js/guide.js` | Schreibhilfe: gepunktete Ziffer, Pfeile, animierter Stift – erzeugt aus `templates.js` |
| `js/audio.js` | Töne (Web Audio, ohne Dateien) und Vorlesen (`speechSynthesis`) |
| `js/version.js` | Versionsnummer und Datum, angezeigt neben „Für Eltern“ |
| `js/game.js` | Spielablauf, Punkte, Schreibfeld (Canvas + Touch/Pointer), Elternbereich |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline-Betrieb und „Zum Home-Bildschirm“ |
| `tests/` | Unit-Tests (`node:test`), `tests/fixtures/` für aufgenommene Schriftproben |
| `e2e/` | Playwright-Tests: ganze Partien (`game.spec.js`), Updates und schlechtes Netz (`update.spec.js`) |

## Befehle

```sh
npm test           # Unit-Tests, ohne Installation (Node >= 20.11)
npm start          # http://localhost:8000 (ES-Module laufen nicht über file://)
npm install        # nur für die beiden folgenden nötig
npm run lint       # ESLint
npm run test:e2e   # Playwright; in Cloud-Sitzungen `-- --trace off` anhängen
```

In Claude-Code-Cloud-Sitzungen ist Chromium vorinstalliert und passt zur gepinnten Version von
`@playwright/test` – dort **nicht** `playwright install` ausführen und die Version nicht anheben.

## So funktioniert die Erkennung

`recognize(strokes, expected)` bekommt Striche in Pixelkoordinaten des Schreibfelds und liefert
`{kind: 'small' | 'unclear' | 'mirror' | 'digit', digit, proper, error}`.

1. Zu kurze Striche und Wischer (`minStrokeShare`) verwerfen; zwei hohe Teile nebeneinander
   („65“) sind unklar. Zeichnung normalisieren: Tintenschwerpunkt in die Mitte, Streuung
   pro Achse angleichen. Bewusst **nicht** über die Bounding-Box – ein etwas längerer Balken der
   5 verschob sonst die ganze Ziffer und machte sie unkenntlich.
2. Formvergleich über Punktwolken (unabhängig von Strichfolge und -richtung) gegen alle Vorlagen.
   Die abgefragte Ziffer (`expected`) gewinnt, solange keine andere Ziffer klar besser passt
   (`expectedMargin`). „Gespiegelt“ gibt es nur für die abgefragte Ziffer und nur, wenn ihr
   Spiegelbild klar besser passt als das Original (`minMirrorMargin`).
3. Strukturprüfung (`STRUCTURE`, über `loops()`): Eine 6 hat genau eine geschlossene Schlaufe
   unten und keine oben, eine 5 hat keine und
   den Abstrich links (sonst ist es eine 3 mit geradem Dach), eine 8 zwei usw. Eine offene 4 hat
   keine Schlaufe; sie fällt durch, weil sie oben offen ist wie ein Becher (`isCup`, bei der 5
   ohne das Dach geprüft: Es darf neben dem Abstrich hängen). Dazu der Blick von der Seite
   (`sideView`, `opensLikeFive`): Eine 5 ist wie ein S unten links und oben rechts offen, eine 3
   oben links, eine 0 oder 8 nirgends. Das trennt 5 und 6 voneinander und
   von 4, 8, 9, 0 – die Formähnlichkeit allein ließ eine 4 und ein „B“ als 6 durch.
   „Andere Ziffer“ wird nur gemeldet, wenn sie besser passt als die gefragte. Eine offene 6 ist
   unklar – „Zähle noch einmal!“ wäre dort der falsche Hinweis.
4. `proper` über Regeln je Ziffer (`WRITING_RULES`): wo der Strich beginnt, welcher zuerst
   kommt, in welche Richtung er läuft – nicht über den Vergleich mit einer exakten Form.
   Kurzes Absetzen und Nachbessern zählen nicht als eigene Striche (`meantStrokes`).

**Beide Richtungen zählen.** Eine richtig geschriebene Ziffer abzulehnen oder „spiegelverkehrt“
zu nennen frustriert das Kind; eine andere Ziffer (etwa eine 4 statt der 6) durchzuwinken macht
das Üben wertlos. Beides ist schon passiert und liegt als Test in `tests/fixtures/`
(`eckige-5.json`, `kinder-varianten.json`: müssen durchgehen, `keine-5.json`, `keine-6.json`,
`andere-formen.json`: dürfen nicht). Nachsicht gehört in die
Formähnlichkeit (`expectedMargin`), Strenge in die Struktur (`STRUCTURE`) – nicht umgekehrt.

Vorlagen stehen in `DIGIT_VARIANTS` (`js/templates.js`). Für 5 und 6 gibt es zusätzlich viele
Handschrift-Varianten (`HANDWRITTEN`: eckig, schräg, kleiner Bauch, gerader Abstrich …); die
anderen Ziffern dienen nur als Gegenbeispiele. Die erste Variante einer Ziffer ist die, die die
Schreibhilfe zeigt. Schwellwerte stehen in `LIMITS` (`js/recognizer.js`).

**Wenn etwas falsch bewertet wird:** Das Spiel merkt sich die letzten 50 Versuche auf dem Gerät.
Im Elternbereich lässt sich einer der letzten acht Versuche als „falsch bewertet“ markieren und alles als
Datei speichern oder teilen (`toFixtures` in `js/store.js`). Die Datei nach `tests/fixtures/`
legen: Unmarkierte Proben sichern das heutige Urteil ab, markierte verlangen das Gegenteil –
der Test schlägt dann fehl, bis die Erkennung angepasst ist (meist durch eine weitere Variante
in `HANDWRITTEN` oder eine Regel in `STRUCTURE`). Die bisherigen Fixtures und Varianten sind
aus Screenshots nachgestellt, nicht aufgenommen; jede echte Probe ist wertvoll.

## Veröffentlichen

1. Bei jeder Veröffentlichung die Version anheben: `js/version.js` (Nummer und Datum),
   `package.json` und `package-lock.json`; ein Test vergleicht sie. Offene Seiten vergleichen
   ihre Nummer mit der auf dem Server und bieten dann „Neue Version“ an.
2. **Keinen Export entfernen oder umbenennen, den ein anderes Modul noch nutzt**, und keine `id`
   aus `index.html`: GitHub liefert Dateien bis zu zehn Minuten aus dem Zwischenspeicher, kurz
   nach einem Update können alte und neue Dateien zusammentreffen. Alte Namen eine Version lang
   behalten.

## Punkte (muss zum Elterntext in `index.html` passen)

10 = richtige Ziffer und Schreibfolge · 8 = ebenso, aber mit Schreibhilfe · 6 = richtige Form,
andere Schreibfolge · ab 2 Fehlversuchen max. 6 · ab 3 Fehlversuchen „Überspringen“ möglich.
Bei richtiger Form mit anderer Schreibfolge gibt es sofort 6 Punkte, der Stift zeigt die
Schreibfolge, und ein zweiter Versuch bringt den Rest bis 8 – oder das Kind geht mit → weiter.
Stufe „Nachspuren“ zeigt die Hilfe immer und zieht dafür nichts ab. Am Ende kommt je Stern
ein Fisch ins Album, fehlende Arten zuerst.
Konstanten: `POINTS`, `CAP_AFTER_ATTEMPTS`, `SKIP_AFTER_ATTEMPTS` in `js/game.js`.

## Fallstricke

- **iOS Safari:** Touch läuft bewusst über native `touchstart/move/end` mit `passive: false` und
  `preventDefault()`, damit die Seite beim Schreiben nicht scrollt. Die Pointer-Handler sind nur
  für Maus und Stift und ignorieren `pointerType === 'touch'`. Nicht auf reine Pointer Events
  „vereinfachen“, ohne auf einem echten iPad zu testen.
- **Handballen:** Von mehreren Berührungen schreibt die, die sich zuerst wirklich bewegt
  (`WRITING_FROM`, `takeOver()`); ein Stift gewinnt immer. Striche aus Pointer-Events bleiben außen vor.
- **Laufende Partie:** `state.game` merkt sich den Stand, weil iOS Seiten im Hintergrund verwirft.
  Einstellungen ändern nur die restlichen Runden (`applySettings()`), nie Punkte.
- **Bewegte Tinte:** `moveInk()` verschiebt den Canvas per `transform`. Vor jedem Ausmessen des
  Canvas muss `inkMove.cancel()` laufen, sonst stimmen Größe und Koordinaten nicht.
- **Töne und Sprache** brauchen auf iOS eine Berührung als Auslöser; deshalb gibt es sie nur als
  Reaktion auf Knöpfe. Der Stummschalter des Geräts lässt sich nicht abfragen; dafür gibt es
  „Ton testen“ im Elternbereich.
- **Neue Datei unter `js/`:** auch in `FILES` in `sw.js` eintragen (ein Test prüft das), sonst
  fehlt sie offline. Der Service Worker holt bei jedem Start alle Dateien neu und übernimmt sie
  nur vollständig und nur beim Start; dauert das länger als 3 s, startet das Spiel mit dem alten
  Stand und der Download läuft für den nächsten Start weiter. Ein Wechsel des Cache-Namens ist nur nötig, wenn Dateien entfallen.
- **Teich:** `.pond` ist fest doppelt so breit wie hoch; `js/pond.js` rechnet damit.
- **Farben:** stehen als CSS-Variablen in `:root`, mit dunklem Satz für
  `prefers-color-scheme: dark`. Der Canvas folgt CSS nicht: `refreshInk()` wählt die Tinte nach
  der tatsächlich berechneten Hintergrundfarbe des Schreibfelds – das greift auch, wenn ein
  Browser die Seite von sich aus abdunkelt (so war die Schrift einmal fast unsichtbar).
- **Safari rechnet anders:** Prozent-Höhen in Rasterzellen mit `aspect-ratio` ließen das Album aus
  dem Bild laufen, in Chromium war nichts zu sehen. Die CI prüft deshalb zusätzlich mit WebKit;
  in Cloud-Sitzungen geht das nur mit `apt-get install webkit2gtk-driver xvfb`.
- **Canvas-Größe:** Striche liegen in CSS-Pixeln vor; `resize()` skaliert sie bei Drehung mit.
  Die Schreibhilfe liegt als SVG mit `preserveAspectRatio="none"` unter dem Canvas (für die
  Linien); `resize()` gleicht die Verzerrung für die Ziffer wieder aus.
- **→ erscheint dort, wo eben ✓ war:** immer über `offerNext()` zeigen, das den Knopf kurz sperrt.
  Sonst überspringt ein Doppeltipp das Lob.
- **Erkennung ändern:** erst einen Test schreiben, der das gewünschte Verhalten zeigt.

## Änderungen prüfen

1. `npm test`, `npm run lint`, `npm run test:e2e`
2. Sichtbares zusätzlich im Browser ansehen (`npm start`), am Handy in Hoch- und Querformat
   (390×844). Striche lassen sich mit `page.mouse` aus den Vorlagen zeichnen, siehe
   `e2e/game.spec.js`.
3. Änderungen an Touch-Eingabe, Ton oder Installation zusätzlich auf einem echten iOS-Gerät
   gegenprüfen lassen – das kann keine automatische Prüfung hier ersetzen.
