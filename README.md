# Primzahlen-Tool

Kleine Web-App rund um Primzahlen – reines HTML/CSS/JS-Frontend mit einem
PHP-Backend, ohne Datenbank und ohne Abhängigkeiten.

## Funktionen

- **Primzahlen im Bereich** – alle Primzahlen zwischen zwei Zahlen anzeigen
  (ohne Begrenzung) und als Textdatei herunterladen
  (`prime_<von>-<bis>.txt`, eine Zahl pro Zeile)
- **Primzahl-Check** – prüfen, ob eine Zahl prim ist
- **Nachbarn** – nächste und vorherige Primzahl zu einer beliebigen Zahl
  (egal ob diese selbst prim ist)
- **Sprachumschaltung** – Deutsch/Englisch, Umschalter oben rechts; die Wahl
  wird im Browser gespeichert, Standard ist Englisch. Weitere
  Sprachen lassen sich in `app.js` (Objekt `I18N`) ergänzen – einfach einen
  Sprachblock kopieren und übersetzen.

## Datenbasis austauschen

Alle Antworten basieren ausschließlich auf `primes.txt`:

- eine Primzahl pro Zeile
- aufsteigend sortiert
- keine Leerzeilen oder sonstiger Text

Zum Austauschen einfach die Datei durch eine größere Liste im selben Format
ersetzen – kein Neustart, kein Rebuild nötig. Der Dateiname lässt sich oben in
`api.php` (`PRIMES_FILE`) anpassen.

## Performance

Das Backend lädt die Liste **nie komplett** in den Speicher. Jede Anfrage
läuft als Binärsuche direkt auf der Datei (`fseek`), also mit
O(log n) Dateizugriffen. Damit bleiben die Antwortzeiten auch bei Listen mit
hunderten Millionen Einträgen im Millisekundenbereich.

Range-Abfragen und Downloads ermitteln per Binärsuche nur Start- und
End-Offset des Bereichs und reichen den Dateiausschnitt am Stück durch –
selbst die komplette Liste ist so in Sekundenbruchteilen geladen. Sehr große
Ergebnismengen rendert das Frontend als Textblöcke, die der Browser erst beim
Scrollen layoutet.

## Hosting

Auf einen beliebigen Webserver mit PHP (≥ 7.4) legen – z. B. Apache oder
nginx + PHP-FPM. Es reicht, die Dateien in ein Verzeichnis zu kopieren:

```
index.html   – Oberfläche
style.css    – Design
app.js       – Frontend-Logik
api.php      – API (JSON)
primes.txt   – Primzahlen-Liste (austauschbar)
.htaccess    – verhindert veraltete Caches (Apache, optional)
```

Nach einem Update der Dateien in `index.html` die Versionsnummer hinter
`style.css?v=…` und `app.js?v=…` erhöhen – so holen Browser die neuen
Dateien statt der gecachten. Wirkt eine Änderung nicht, einmal mit
Strg+F5 (hart) neu laden.

Lokal testen:

```
php -S localhost:8000
```

## API

| Aufruf                              | Ergebnis                                  |
| ----------------------------------- | ----------------------------------------- |
| `api.php?action=info`               | Abdeckung der Liste (min/max)             |
| `api.php?action=range&from=A&to=B`  | Primzahlen in `[A, B]`                    |
| `api.php?action=download&from=A&to=B` | wie `range`, aber als .txt-Download     |
| `api.php?action=check&n=N`          | Ist `N` prim?                             |
| `api.php?action=neighbors&n=N`      | Vorherige/nächste Primzahl zu `N`         |

Alle Antworten sind JSON mit `ok: true/false`.
