# Rapport de Visite

Web-App (PWA) zur Baustellen-Dokumentation — laeuft vollstaendig lokal und offline
auf dem iPhone, ohne Apple-Entwicklerkonto, ohne Mac.

## Funktionen

- Projekte anlegen / bearbeiten / archivieren / loeschen
- Baustellenbesuche (Datum+Uhrzeit automatisch, optionales GPS)
- Fotos per Kamera oder Mediathek, Beschreibungen, zwischen Besuchen verschieben
- Markup-Editor: Pfeil / Kreis / Linie / Text direkt auf dem Foto
  (Original bleibt unveraendert, markierte Variante wird separat gespeichert)
- Maengel mit Prioritaet / Status / Standort / Fotoverknuepfung
- Aufgaben mit Faelligkeitsdatum, projektuebergreifend
- PDF-Fotobuebicht (A4) — Sprache pro Bericht waehlbar, unabhaengig von
  der App-Sprache (Franzoesisch / Englisch / Arabisch mit RTL);
  Bericht aus nummerierten Remarques (jeweils mit eigenen Fotos +
  Beschreibungstext), anpassbarer Berichtstitel
- Projekt-Export als ZIP (manifest.json + alle Fotos)
- Sprachen: FR (Standard) / EN / AR — komplettes RTL-Layout bei Arabisch
- Spracheingabe (Diktat) an allen Beschreibungsfeldern — Erkennungssprache
  getrennt waehlbar (FR/EN/AR), Text wird an vorhandenen Text angehaengt
- Alle Daten lokal im Browser (IndexedDB), nichts verlaesst das Geraet

## Schnellstart (Heimnetz)

1. **`serve.bat` doppelklicken** (benoetigt Python — alternativ jeder
   andere statische Dateiserver, z. B. `npx serve`)
2. Das Batch-Fenster zeigt die PC-IP, z. B. `http://192.168.1.42:8000`
3. **iPhone im selben WLAN:** diese Adresse in **Safari** oeffnen
4. App testen — fertig.

## Auf dem iPhone „installieren" (optional)

Safari → **Teilen** → **Zum Home-Bildschirm** → **Hinzufuegen**.
Die App startet dann im Vollbild ohne Browser-UI vom eigenen Icon.

> Hinweis: Ueber `http://<LAN-IP>` kann iOS keinen Service Worker
> registrieren (nur HTTPS/localhost erlaubt) — die PWA funktioniert,
> solange der Server laeuft. Alle *Daten* bleiben trotzdem lokal auf dem
> iPhone (IndexedDB). Fuer echte Offline-Nutzung nach Server-Stopp
> muesste die App ueber HTTPS ausgeliefert werden (z. B. GitHub Pages,
> Cloudflare Tunnel, Caddy mit selbstsigniertem Zertifikat + Vertrauen).

## Erste Benutzung

1. **Projekt anlegen** (+ Neues Projekt)
2. **Besuch starten** — GPS wird optional abgefragt
3. **Fotos aufnehmen** — Kamera direkt oder aus der Mediathek
4. Bei Bedarf: Foto oeffnen → **Markieren** → Pfeile/Kreise/Text zeichnen
5. **Maengel** und **Aufgaben** erfassen
6. **Bericht erstellen** → Sprache waehlen → PDF wird erzeugt und
   gespeichert/geteilt (Dateien-App / Teilen-Dialog)
7. **Projekt exportieren** erzeugt ein ZIP-Backup

## Dateien

```
SiteReportWeb/        (Ordnername belassen — Anzeigename ist „Rapport de Visite")
  index.html            App-Shell
  manifest.webmanifest  PWA-Manifest
  sw.js                 Service Worker (nur unter HTTPS aktiv)
  icon-180/512.png      App-Icons
  serve.bat             Server-Startskript
  css/styles.css        Design + RTL
  js/
    app.js              Boot / Routing-Setup
    i18n.js             FR/EN/AR-Strings, RTL, Datumsformatierung
    db.js               IndexedDB-Layer
    store.js            Datenmodell + Cascade-Deletes
    image.js            Foto-Import, Thumbnails, Markup-Renderer
    views.js            Alle Bildschirme + Hash-Router
    zip.js              Minimaler ZIP-Writer (STORE)
    pdf.js              Canvas-basierter A4-PDF-Generator
  vendor/jspdf.umd.min.js
```

## Hinweise

- **Fotos importieren:** Der Kamera-Button nutzt `<input capture>`,
  oeffnet also die native iOS-Kamera — funktioniert auch ohne HTTPS.
- **PDF-Rendering:** Jede A4-Seite wird als Canvas gerendert und als
  Bild in jsPDF eingebettet — dadurch wird Arabisch vom Browser
  korrekt geformt (Shaping + RTL), ohne Font-Embedding.
- **Daten:** liegen in IndexedDB auf dem iPhone. Safari-Website-Daten
  loeschen = Daten weg. Regelmaessig ZIP-Export machen.
- **Belegter Speicher:** unter *Einstellungen* sichtbar.
- **Spracheingabe:** Der Mikro-Button an Textfeldern nutzt die Web Speech
  API und braucht zwingend **HTTPS oder localhost** — ueber
  `http://<LAN-IP>` ist er nicht verfuegbar (verstaendliche Meldung).
  Ausserdem laeuft die Erkennung auf dem iPhone ueber Apples Dienst, also
  online. **Alternative, die immer funktioniert (auch offline +
  Arabisch):** die Mikro-Taste der iOS-Tastatur — iOS diktiert on-device
  direkt in jedes Textfeld. Sprache dafuer in den iOS-Tastaturen
  hinterlegen (Einstellungen → Allgemein → Tastatur → Diktieren).
