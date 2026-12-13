# Roadmap

Offene Punkte, grob nach Nutzen sortiert. Jeder Punkt lässt sich als einzelne Aufgabe an Claude
Code geben („Setze Punkt 2 der Roadmap um“).

## Offen

1. **Echte Schriftproben sammeln.** Die Erkennung kennt für 5 und 6 viele Schreibweisen, sie
   sind aber von Hand nachgebaut. Mit `?record` ein paar Partien aufnehmen und die JSON-Datei
   nach `tests/fixtures/` legen; was dann durchfällt, zeigt, welche Varianten noch fehlen.
2. **Auf echtem iPad gegenprüfen.** Schreiben mit Finger und Stift, Töne, Vorlesen, „Zum
   Home-Bildschirm“ und Offline-Start sind nur in Chromium getestet.
3. **Weitere Ziffern abfragen.** Vorlagen und Schreibhilfe für 0–9 sind vorhanden, der Teich kann
   0–9 Fische anordnen. Es fehlt: Auswahl der Ziffern im Elternbereich, `DIGITS` in `js/game.js`
   daraus speisen, Fortschrittstabelle erweitern, Erkennung der neuen Ziffern mit echten Proben
   prüfen (1 und 7 sind sich ähnlich). Bewusst zurückgestellt.
4. **Album spannender machen.** Zehn Arten sind nach zwei, drei guten Partien komplett. Ideen:
   seltene Arten nur bei drei Sternen, Zähler pro Art, mehr Arten.
5. **Schwache Ziffer häufiger üben.** Die Reihenfolge ist gleichverteilt; der Fortschritt pro
   Ziffer könnte sie gewichten (z. B. mehr 6, wenn die 6 oft gespiegelt wird).
6. **Dark Mode.** Bisher nur das helle Farbschema.

## Erledigt

- Minifizierte Einzeldatei in lesbare Module aufgeteilt, Unit-Tests, CI
- Texte auf ein Minimum reduziert, Knöpfe als Symbole
- Erkennung kennt alle Ziffern als Gegenbeispiele: 0, 3, 8, 9 gehen nicht mehr als 5 oder 6
  durch; mehrere Schreibvarianten pro Ziffer; Aufnahmemodus `?record` für Schriftproben
- Teich: wechselnde Anordnungen (Reihen, Würfelbild, Fünferreihe, verstreut), sanfte Bewegung,
  Pflanzen und Blasen; zehn Fischarten
- Stufen Nachspuren / Schreiben / Profi
- Töne, vorgelesene Hinweise, Erfolgs- und Fehleranimation; abschaltbar
- Animierte Schreibhilfe, erzeugt aus den Vorlagen der Erkennung
- Fehlversuch wird blass und vom nächsten Strich ersetzt
- Sterne und Fischalbum am Ende, Bestwert
- Offline-fähig und installierbar (Manifest, Icons, Service Worker)
- Fortschritt pro Ziffer und Einstellungen in `localStorage`, Übersicht im Elternbereich
- Playwright-Tests für ganze Partien (Desktop und Handy), ESLint, beides in CI
- Kontraste geprüft und nachgebessert, sichtbarer Fokus, `prefers-reduced-motion`
