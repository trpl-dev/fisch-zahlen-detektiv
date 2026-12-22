# Roadmap

Offene Punkte, grob nach Nutzen sortiert. Jeder Punkt lässt sich als einzelne Aufgabe an Claude
Code geben („Setze Punkt 2 der Roadmap um“).

## Offen

1. **Echte Schriftproben einpflegen.** Das Spiel sammelt sie inzwischen selbst (Elternbereich →
   Schriftproben). Sobald Dateien vorliegen: nach `tests/fixtures/` legen und die Erkennung
   daran abstimmen. Bisher sind alle Varianten und Fixtures von Hand nachgebaut.
2. **Weitere Ziffern absichern.** 0–4 und 7–9 lassen sich zuschalten, sind aber nur mit
   künstlich verformten Vorlagen geprüft und haben keine Handschrift-Varianten wie 5 und 6.
   Die schmale 1 wird am ehesten nicht erkannt. Braucht echte Proben (Punkt 1).
3. **Auf echtem iPad/iPhone gegenprüfen.** Töne, Vorlesen bei Stummschalter, Teilen der
   Schriftproben, „Zum Home-Bildschirm“ und Offline-Start sind nur in Chromium getestet.
4. **Seltene Fische.** Das Album füllt sich mit je einem Fisch pro Stern. Denkbar: Arten, die es
   nur bei drei Sternen gibt, oder ein zweites Album.
5. **Elternbereich schützen.** Ein Kind kann ihn aufklappen und Einstellungen ändern. Die Partie
   läuft dann weiter, und Löschen verlangt eine Rechenaufgabe.
6. **Handballen am echten iPad prüfen.** Wer zuerst wirklich zieht, schreibt; ein ruhender
   Handballen stört nicht mehr. Getestet ist das nur mit nachgestellten Berührungen, nicht mit
   echter Hand und Apple Pencil.

## Erledigt

- Erkennung: runde 3, offene 0/8/9, 1 mit Fuß und Buchstaben sind keine 5, offene 8 keine 6;
  5 mit abgesetztem Dach oder kurzem Bauch gilt; Absetzen und Nachbessern kosten keine Punkte
- Eine unterbrochene Partie geht nach dem Neuladen weiter; andere Stufe oder Ziffern lassen
  Runden und Punkte stehen
- Hinweise ohne Lesen: gespiegelte Ziffer klappt um, zu kleine wächst, der Stift liegt über der
  alten Tinte und zeigt es dreimal
- Nie viermal dieselbe Ziffer oder zweimal dieselbe Anordnung hintereinander
- Elternbereich: „zuletzt x von y richtig“, die letzten acht Versuche einzeln beanstanden
- Version neben „Für Eltern“, „Neue Version“, vollständige Updates, Start bei schlechtem Netz
- Doppeltipp überspringt nichts mehr, → bewertet einen fertigen zweiten Versuch, kleine Tinte
  wird ersetzt; nach falschem Zählen zeigen sich die Fische nacheinander
- Erkennung: offene 4 ist keine 5 (Foto), Wischer, offene 6, 3 mit geradem Dach, „65“, 2 statt „gespiegelte 5“
- Album in Safari, Prüfung mit WebKit in der CI
- Größeres Schreibfeld auf Tablets, Schreibhilfe ohne Verzerrung, kräftigere Hilfslinien
- Minifizierte Einzeldatei in lesbare Module aufgeteilt, Unit-Tests, CI
- Texte auf ein Minimum reduziert, Knöpfe als Symbole; Hinweis direkt über dem Schreibfeld,
  alles passt ohne Scrollen auf ein Handy
- Erkennung: Vorlagen und Handschrift-Varianten, Strukturprüfung über Schlaufen, Regeln für die
  Schreibfolge; Fixtures für eine fälschlich abgelehnte 5 und fälschlich akzeptierte 4 und „B“
- Schriftproben: die letzten 50 Versuche bleiben auf dem Gerät, „falsch bewertet“ markieren,
  als Test-Datei speichern oder teilen
- Falsche Schreibfolge: Stift zeigt es, zweiter Versuch für die restlichen Punkte
- Ziffern, die schwerfallen, kommen häufiger; Ziffernauswahl 0–9 im Elternbereich
- Helles und dunkles Farbschema; Tinte passt sich dem Schreibfeld an
- Teich: wechselnde Anordnungen, sanfte Bewegung, Pflanzen und Blasen
- Zehn neu gezeichnete Fischarten; Album mit einem Fisch je Stern und Zähler
- Stufen Nachspuren / Schreiben / Profi
- Töne, vorgelesene Hinweise, „Ton testen“, Erfolgs- und Fehleranimation
- Animierte Schreibhilfe, erzeugt aus den Vorlagen der Erkennung
- Fehlversuch wird blass und vom nächsten Strich ersetzt
- Offline-fähig und installierbar (Manifest, Icons, Service Worker)
- Fortschritt pro Ziffer und Einstellungen in `localStorage`, Übersicht im Elternbereich
- Playwright-Tests für ganze Partien (Desktop und Handy), ESLint, beides in CI
- Kontraste geprüft, sichtbarer Fokus, `prefers-reduced-motion`
