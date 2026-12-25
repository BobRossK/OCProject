# Nachtragsbuch

Web-App für Nachträge am Bau: erfassen, kalkulieren, Fristen im Blick behalten und als Excel oder PDF ausgeben.
Sie besteht nur aus statischen Dateien. Der Server braucht weder PHP noch Datenbank.

## Hochladen

1. `nachtrag.zip` entpacken.
2. Den Ordner `nachtrag` per FTP oder Dateimanager in das Hauptverzeichnis der Website legen, neben deren `index.html`.
3. `https://<domain>/nachtrag/` öffnen.

## Daten

Alle Eingaben liegen in der IndexedDB des Browsers, getrennt je Gerät und Browser. Es gibt keinen Abgleich zwischen Geräten.
Die App sendet nichts an den Server. Umzug und Schutz vor Verlust: Einstellungen, Sicherung herunterladen.

## Rechenweg

- Einzelkosten = Stunden × Mittellohn + Material + Gerät + Nachunternehmer
- EP = Einzelkosten × (1 + Baustellengemeinkosten + Allgemeine Geschäftskosten + Wagnis und Gewinn), auf Cent gerundet
- Ein fester EP ersetzt diese Berechnung.

Die Excel-Datei enthält denselben Rechenweg als Formeln und lässt sich nach Änderungen wieder einlesen.

## Entwicklung

`node --test nachtrag/test/rechnen.test.js`

`vendor/exceljs.min.js` ist ExcelJS 4.4.0 (MIT-Lizenz).
