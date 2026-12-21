# Stickdatei-Generator

Macht aus einem Bild oder einem getippten Text automatisch eine Stickdatei (PES mit Farben + DST) für Brother-Stickmaschinen (getestet für die PR1055X, 10 Nadeln). Läuft komplett im Browser, auch am iPhone. Bilder verlassen das Gerät nicht.

**App:** https://rime2604.github.io/stick-generator/ (in Safari „Teilen“ → „Zum Home-Bildschirm“)

## Was es kann
- Bild oder Text (11 Schriften) als Quelle
- Hintergrund automatisch entfernen, Farben auf Brother-Garne (PEC-Palette) reduzieren
- Flächen: Unterlage + Reihenfüllung (Satin-Optik bis 7 mm, darüber Tatami 3 mm)
- Dünne Linien und Schrift: Satin entlang der Mittellinie
- Satin-Rand und Patch-Fläche, Drehen, Spiegeln, Größe nach Breite oder Höhe
- Garne pro Farbe tauschen, Farben weglassen oder zusammenlegen
- Stichvorschau mit Abspielfunktion, Stichzahl, Schnitte, Stickzeit, Rahmenprüfung

## Aufbau
- `engine.js`: Bildanalyse, Stich-Erzeugung, PES-/DST-/ZIP-Writer (läuft auch in Node)
- `index.html`: Oberfläche
- `sw.js`, `manifest.json`: Offline-App
- `tests/`: `prep.py` (Bild → Rohdaten), `run.js` (Engine in Node), `check.py` (Dateien mit pyembroidery zurücklesen + Vorschau), `ui2.py` (Oberfläche mit Playwright)
