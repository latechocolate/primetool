# Primzahlen-Tool

Kleine Web-App rund um Primzahlen – reines HTML/CSS/JS-Frontend mit einem
PHP-Backend, ohne Datenbank und ohne Abhängigkeiten.

## Funktionen

- **Primzahlen im Bereich** – alle Primzahlen zwischen zwei Zahlen anzeigen
- **Primzahl-Check** – prüfen, ob eine Zahl prim ist
- **Nachbarn** – nächste und vorherige Primzahl zu einer beliebigen Zahl
  (egal ob diese selbst prim ist)
- **Sprachumschaltung** – Deutsch/Englisch, Umschalter oben rechts; die Wahl
  wird im Browser gespeichert, Standard ist die Browsersprache. Weitere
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

Range-Abfragen liefern maximal 10 000 Primzahlen pro Antwort
(`MAX_RANGE_RESULTS` in `api.php`), damit Antworten klein und schnell bleiben.

## Hosting

Auf einen beliebigen Webserver mit PHP (≥ 8.0) legen – z. B. Apache oder
nginx + PHP-FPM. Es reicht, die fünf Dateien in ein Verzeichnis zu kopieren:

```
index.html   – Oberfläche
style.css    – Design
app.js       – Frontend-Logik
api.php      – API (JSON)
primes.txt   – Primzahlen-Liste (austauschbar)
```

Lokal testen:

```
php -S localhost:8000
```

## API

| Aufruf                              | Ergebnis                                  |
| ----------------------------------- | ----------------------------------------- |
| `api.php?action=info`               | Abdeckung der Liste (min/max)             |
| `api.php?action=range&from=A&to=B`  | Primzahlen in `[A, B]`                    |
| `api.php?action=check&n=N`          | Ist `N` prim?                             |
| `api.php?action=neighbors&n=N`      | Vorherige/nächste Primzahl zu `N`         |

Alle Antworten sind JSON mit `ok: true/false`.
