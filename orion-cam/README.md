# Orion-Cam

Gehäuse für eine ESP32-CAM (AI-Thinker) als Kamera für PrusaConnect, dauerhaft über USB-C mit 5 V versorgt.
Form: Diskus im Kardanring auf einem Sockel mit Strudel, angelehnt an Raumpatrouille Orion.

![Vorschau](vorschau.png)

## Druckteile

| Datei | Teil | Lage auf dem Druckbett |
|---|---|---|
| `orion_rear.stl` | Rückschale mit Platinenhalter | Rückseite unten |
| `orion_front.stl` | Frontschale mit Linsenöffnung | Sichtseite unten |
| `orion_yoke.stl` | Kardanring | flach liegend |
| `orion_base.stl` | Sockel | Unterseite unten |

Alle Teile drucken ohne Stützen. Empfohlen: PETG oder ASA (im Druckschrank wird es warm), 0,2 mm Schichthöhe, 3 Wände.
Gesamtmaß zusammengebaut: etwa 108 mm breit, 100 mm tief, 120 mm hoch.

## Zukaufteile

- 4 Schrauben M3 × 20 (Zylinderkopf) für die beiden Schalen
- 2 Schrauben M3 × 12 für die Drehpunkte am Ring
- 1 USB-C-Breakout nur für Strom, mit 5,1-kΩ-Widerständen an CC1 und CC2 (sonst liefern USB-C-Netzteile keinen Strom)
- 2 Litzen, etwa 6 cm
- optional 2 Holzschrauben 4 mm zum Festschrauben des Sockels

## Annahmen, die du vor dem Druck prüfen solltest

Die Werte stehen oben in `orion_cam.scad` und lassen sich dort ändern.

- **USB-C-Breakout:** angenommen 13 × 10 × 1,6 mm, Buchse ragt 1 mm über die Kante. Diese Platinen gibt es in vielen Größen. Miss deine nach und trage `usb_w`, `usb_l` und `usb_overhang` ein.
- **Linsenposition:** Linsenmitte 9,5 mm von der Kante am SD-Karten-Ende (`lens_edge`), mittig in der Breite.
- **Platine:** 40,1 × 27,2 × 18,7 mm nach deiner Messung. Die Höhe muss von den Stiftspitzen bis zur Linsenoberkante gelten.

## Zusammenbau

1. Firmware aufspielen, bevor die Platine eingebaut wird (siehe unten).
2. Litzen am Breakout an VBUS und GND anlöten, andere Enden an die Stifte `5V` und `GND` der ESP32-CAM.
3. Breakout hochkant in den Schlitz der Rückschale stecken, Buchse zeigt durch die Rückwand nach außen.
4. ESP32-CAM mit den Stiften nach unten auf die beiden Schienen setzen, SD-Karten-Ende zeigt zum USB-Halter. Die Linse sitzt dann genau in der Mitte.
5. Frontschale aufsetzen und von hinten mit 4 × M3 × 20 verschrauben. Die Schrauben schneiden sich ihr Gewinde selbst.
6. Zapfen des Rings in den Sockel stecken, bei Bedarf mit einem Tropfen Kleber sichern.
7. Diskus mit 2 × M3 × 12 in den Ring hängen, Neigung einstellen, Schrauben anziehen.

Der Diskus lässt sich auch um 180 Grad gedreht einhängen. Steht das Bild auf dem Kopf, lässt es sich in der Firmware drehen.

## Firmware

Prusa stellt eine eigene Firmware für die ESP32-CAM bereit: Repository `prusa3d/Prusa-Firmware-ESP32-Cam` auf GitHub, Variante „AI Thinker ESP32-CAM“.
In PrusaConnect unter „Kamera“ eine neue Kamera anlegen und den Token in der Weboberfläche der ESP32-CAM eintragen.
