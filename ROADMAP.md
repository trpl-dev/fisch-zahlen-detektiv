# Roadmap

Ideen und bekannte Schwächen, grob nach Nutzen sortiert. Jeder Punkt ist so geschnitten, dass er
sich als einzelne Aufgabe an Claude Code geben lässt („Setze Punkt 2 der Roadmap um“).

## 1. Erkennung robuster machen

1. **Fremde Formen werden als 5 akzeptiert.** Eine 0, 3, 9 oder ein S gilt als „5 mit anderer
   Schreibfolge“ und bringt 6 Punkte. Ursache: Es gibt nur Vorlagen für 5 und 6, und der
   Formvergleich ist tolerant. Ansätze: Vorlagen für alle Ziffern als „Gegenbeispiele“
   aufnehmen, Merkmale wie geschlossene Schleifen prüfen, Schwellwert `maxShapeError` pro Ziffer.
   Ein `todo`-Test in `tests/recognizer.test.js` wartet darauf.
2. **Echte Kinderschriften als Testdaten.** Die Tests nutzen bisher nur verformte Vorlagen. Ein
   versteckter Aufnahmemodus (z. B. `?record`) könnte Striche als JSON exportieren; daraus
   entsteht ein Satz von Fixtures, gegen den Schwellwerte abgestimmt werden.
3. **Varianten der Schreibweise.** Mehrere Vorlagen pro Ziffer zulassen (z. B. 5 mit eckigem
   oder rundem Bauch), ohne die Schreibfolge-Regel aufzuweichen.

## 2. Mehr Inhalt

4. **Weitere Ziffern (0–9), stufenweise.** Das Spiel kennt nur 5 und 6. Vorgehen je Ziffer siehe
   `CLAUDE.md`. Dazu eine Auswahl, welche Ziffern geübt werden (Elternbereich).
5. **Teich für andere Mengen.** Das Raster ist auf 5–6 Fische ausgelegt. Für 0–9 braucht es eine
   Anordnung, die auch 1 oder 9 Fische gut zeigt – und Abwechslung (verstreut, Würfelbild,
   Zehnerfeld), damit Kinder Mengen nicht nur am Muster erkennen.
6. **Schwierigkeitsstufen.** Z. B. „nachspuren“ (Schreibhilfe immer sichtbar), „schreiben“
   (wie heute), „Profi“ (ohne Hilfslinien).

## 3. Spielgefühl für Kinder

7. **Rückmeldung ohne Lesen.** Knöpfe sind schon Symbole, Hinweise sind noch kurze Sätze. Ton (Web Audio, ohne Dateien),
   kleine Animation bei Erfolg (Fische schwimmen davon/freuen sich), Vorlesen der Hinweise per
   `speechSynthesis`, Ton abschaltbar.
8. **Animierte Schreibhilfe.** Ein Punkt fährt die Ziffer in der richtigen Reihenfolge ab,
   statt nur Pfeile zu zeigen.
9. **Nach Fehlversuch automatisch leeren** oder die alte Tinte ausgrauen – bisher muss das Kind
   selbst „Löschen“ tippen, sonst wird der nächste Versuch über den alten geschrieben.
10. **Belohnung am Ende.** Gesammelte Fischarten als Album.
11. **Lebendiger Teich.** Leichte Schwimmbewegung, Blasen, Wasserpflanzen; mit
    `prefers-reduced-motion` abschaltbar.

## 4. Technik

12. **Offline und „Zum Home-Bildschirm“.** Web-App-Manifest, Icons, Service Worker. Auf dem
    iPad wird das Spiel so zur Vollbild-App ohne Adressleiste.
13. **Fortschritt speichern.** Bestwert und Verlauf pro Ziffer in `localStorage`; eine kleine
    Elternübersicht („5 klappt sicher, 6 oft gespiegelt“).
14. **End-to-End-Test.** Ein Playwright-Test, der eine ganze Partie spielt (richtig, gespiegelt,
    überspringen) und in CI läuft. Das ist die erste Dev-Abhängigkeit – bewusst entscheiden.
15. **Barrierefreiheit.** Kontraste prüfen, Schreibhilfe und Hinweise nicht nur über Farbe,
    sichtbarer Fokus überall, Dark Mode ist optional.
16. **Linting/Formatierung.** Erst sinnvoll, wenn der Code wächst; bis dahin genügt `npm test`.

## Erledigt

- Minifizierte Einzeldatei in lesbare Module aufgeteilt (`css/`, `js/`), verhaltensgleich
- Unit-Tests für die Erkennung, CI über GitHub Actions
