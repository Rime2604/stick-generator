# Stick-Studio

Macht aus Bildern, Fotos und getipptem Text Stickdateien (PES mit Farben + DST) für Brother-Stickmaschinen (Zielmaschine: PR1055X, 10 Nadeln). Läuft komplett im Browser, auch am iPhone. Bilder verlassen das Gerät nicht.

**App:** https://rime2604.github.io/stick-generator/ (in Safari „Teilen“ → „Zum Home-Bildschirm“)

## Was es kann
- Zerlegt jedes Bild in einzelne Formen, die man antippen, verschieben, drehen, skalieren und löschen kann
- Stickreihenfolge: in der Liste ziehen (Form oder ganze Farbe), im Bild der Reihe nach antippen oder automatisch sortieren
- Pro Form: Garn, Stichart (Auto, Satin, Füllung, Konturfüllung, Kreuzstich, Laufstich, Dreifachstich, Satin-Umriss), Winkel, Fadenabstand, Unterlage, Muster, Zugausgleich, Startpunkt, Stopp
- Werkzeuge: Messer, Verbinden, Linie/Fläche zeichnen, Grundformen, Rand, Patch, Applikation
- Text mit einem Objekt je Buchstabe, eigene Schriftdateien, Bogen; Foto als Zickzackreihen
- PES/DST öffnen und umsortieren; Rückgängig/Wiederholen; Projekte im Browser oder als Datei

## Aufbau
- `engine.js`: Garnpalette, Bildhelfer, PES-/DST-/ZIP-Schreiber
- `core.js`: Bild → Vektorformen, Sticherzeugung je Form, Zusammensetzen, PES/DST lesen (läuft auch in Node)
- `index.html` + `app.js`: Oberfläche
- `sw.js`, `manifest.json`: Offline-App
- `tests/`: `raw.py` + `core.js` + `view.py` (Kern in Node, Rücklesen mit pyembroidery, Vergleichsbild), `app.py` + `app2.py` (Oberfläche mit Playwright, Server auf Port 8123)
