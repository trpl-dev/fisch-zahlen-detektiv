Schriftproben für `tests/recognizer.test.js`.

Das Spiel merkt sich die letzten 50 Versuche. Im Elternbereich unter „Schriftproben“ lässt sich
einer der letzten acht Versuche als falsch bewertet markieren und alles als Datei speichern oder teilen. Die
Datei hier ablegen.

Jede Probe muss als ihre `expected`-Ziffer durchgehen – außer sie trägt ein `"label"`:
`"rejected"` (darf nicht als die erwartete Ziffer durchgehen), `"mirror"`, `"unclear"` oder die
tatsächlich geschriebene Ziffer. Beim Speichern setzt das Spiel die Labels selbst: Unmarkierte
Proben halten das damalige Urteil fest, markierte verlangen das Gegenteil.

`"proper": true` verlangt zusätzlich die richtige Schreibfolge. Aufgenommen ist bisher nichts:
`andere-formen.json` und `kinder-varianten.json` sind erzeugt (Fälle, an denen frühere Versionen
scheiterten), die übrigen aus Screenshots nachgestellt.
