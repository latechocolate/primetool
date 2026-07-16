<?php
declare(strict_types=1);

/**
 * Primzahl-API
 *
 * Alle Antworten basieren auf der Textdatei PRIMES_FILE:
 * eine Primzahl pro Zeile, aufsteigend sortiert.
 * Die Datei kann jederzeit gegen eine größere Liste ausgetauscht werden.
 *
 * Es wird nie die komplette Datei eingelesen: alle Suchen laufen als
 * Binärsuche direkt auf der Datei (fseek), d.h. O(log n) Dateizugriffe
 * pro Anfrage – auch bei Listen mit hunderten Millionen Einträgen.
 */

const PRIMES_FILE = __DIR__ . '/primes.txt';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function respond(array $data): never
{
    echo json_encode(['ok' => true] + $data);
    exit;
}

/**
 * Fehler werden als Sprach-Code (z. B. "invalid_int") plus Parameter
 * gemeldet; die Übersetzung übernimmt das Frontend (app.js).
 */
function fail(string $code, array $extra = [], int $status = 400): never
{
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $code] + $extra);
    exit;
}

function readIntParam(string $name): int
{
    $raw = trim((string)($_GET[$name] ?? ''));
    if ($raw === '' || !preg_match('/^-?\d+$/', $raw)) {
        fail('invalid_int', ['field' => $name]);
    }
    // Überlauf abfangen: außerhalb des int-Bereichs liefert (float) einen anderen Wert.
    if ((string)(int)$raw !== ltrim($raw, '+')) {
        fail('too_large', ['field' => $name]);
    }
    return (int)$raw;
}

/** @return array{0: resource, 1: int} Datei-Handle und Dateigröße */
function openPrimes(): array
{
    if (!is_file(PRIMES_FILE)) {
        fail('file_missing', ['file' => basename(PRIMES_FILE)], 500);
    }
    $fp = fopen(PRIMES_FILE, 'rb');
    $size = filesize(PRIMES_FILE);
    if ($fp === false || $size === false || $size === 0) {
        fail('file_unreadable', [], 500);
    }
    return [$fp, $size];
}

/** Erste Zahl der Datei. */
function firstPrime($fp): int
{
    fseek($fp, 0);
    return (int)fgets($fp);
}

/** Letzte Zahl der Datei (liest nur die letzten Bytes). */
function lastPrime($fp, int $size): int
{
    $back = min($size, 64);
    fseek($fp, $size - $back);
    $chunk = rtrim(fread($fp, $back), "\r\n");
    $pos = strrpos($chunk, "\n");
    return (int)($pos === false ? $chunk : substr($chunk, $pos + 1));
}

/**
 * Binärsuche auf der Textdatei: findet die erste Zeile mit Wert >= $n.
 *
 * @return array{0: int, 1: int}|null [Byte-Offset der Zeile, Wert] oder null,
 *                                    wenn alle Werte kleiner als $n sind.
 */
function lowerBound($fp, int $size, int $n): ?array
{
    $lo = 0;
    $hi = $size;
    $result = null;

    while ($lo < $hi) {
        $mid = intdiv($lo + $hi, 2);
        // Auf den ersten Zeilenanfang >= $mid ausrichten. Gelesen wird ab
        // $mid-1, damit eine exakt bei $mid beginnende Zeile nicht als
        // angeschnitten übersprungen wird.
        if ($mid === 0) {
            fseek($fp, 0);
        } else {
            fseek($fp, $mid - 1);
            fgets($fp);
        }
        $lineStart = ftell($fp);
        $line = $lineStart < $size ? fgets($fp) : false;
        if ($line === false) {
            $hi = $mid;
            continue;
        }
        $value = (int)$line;
        if ($value >= $n) {
            $result = [$lineStart, $value];
            $hi = $mid;
        } else {
            $lo = ftell($fp);
        }
    }

    return $result;
}

/** Wert der Zeile, die direkt vor dem Zeilenanfang $offset endet. */
function lineBefore($fp, int $offset): ?int
{
    if ($offset <= 0) {
        return null;
    }
    $back = min($offset, 64);
    fseek($fp, $offset - $back);
    $chunk = rtrim(fread($fp, $back), "\r\n");
    $pos = strrpos($chunk, "\n");
    return (int)($pos === false ? $chunk : substr($chunk, $pos + 1));
}

/**
 * Byte-Bereich der Datei, der alle Primzahlen in [$from, $to] enthält.
 *
 * @return array{0: int, 1: int}|null [Start-Offset, Länge in Bytes] oder null,
 *                                    wenn der Bereich keine Primzahl enthält.
 */
function rangeOffsets($fp, int $size, int $from, int $to): ?array
{
    $start = lowerBound($fp, $size, max($from, 0));
    if ($start === null || $start[1] > $to) {
        return null;
    }
    $end = lowerBound($fp, $size, $to + 1);
    return [$start[0], ($end !== null ? $end[0] : $size) - $start[0]];
}

[$fp, $size] = openPrimes();
$coverageMin = firstPrime($fp);
$coverageMax = lastPrime($fp, $size);

$action = (string)($_GET['action'] ?? '');

switch ($action) {
    // Eckdaten der geladenen Liste (für die Anzeige im Frontend).
    case 'info':
        respond([
            'min' => $coverageMin,
            'max' => $coverageMax,
            'fileSize' => $size,
            'file' => basename(PRIMES_FILE),
        ]);

    // Alle Primzahlen in [from, to] – ohne Begrenzung. Der passende
    // Dateiausschnitt wird am Stück gelesen und direkt zu JSON umgeformt,
    // statt Zeile für Zeile zu parsen.
    case 'range':
        $from = readIntParam('from');
        $to = readIntParam('to');
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        if ($to > $coverageMax) {
            fail('out_of_range', ['max' => $coverageMax]);
        }

        $csv = '';
        $span = rangeOffsets($fp, $size, $from, $to);
        if ($span !== null) {
            fseek($fp, $span[0]);
            $csv = rtrim(fread($fp, $span[1]), "\r\n");
            $csv = str_replace(["\r\n", "\n"], ',', $csv);
        }
        $count = $csv === '' ? 0 : substr_count($csv, ',') + 1;
        echo '{"ok":true,"from":' . $from . ',"to":' . $to . ',"count":' . $count . ',"primes":[' . $csv . ']}';
        exit;

    // Primzahlen in [from, to] als Textdatei (eine Zahl pro Zeile).
    // Der Dateiausschnitt wird direkt durchgereicht, ohne ihn zu parsen.
    case 'download':
        $from = readIntParam('from');
        $to = readIntParam('to');
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        if ($to > $coverageMax) {
            fail('out_of_range', ['max' => $coverageMax]);
        }

        header('Content-Type: text/plain; charset=utf-8');
        header('Content-Disposition: attachment; filename="prime_' . $from . '-' . $to . '.txt"');
        $span = rangeOffsets($fp, $size, $from, $to);
        if ($span !== null) {
            fseek($fp, $span[0]);
            stream_copy_to_stream($fp, fopen('php://output', 'wb'), $span[1]);
        }
        exit;

    // Ist n eine Primzahl?
    case 'check':
        $n = readIntParam('n');
        if ($n > $coverageMax) {
            fail('out_of_range', ['max' => $coverageMax]);
        }
        $hit = $n >= 2 ? lowerBound($fp, $size, $n) : null;
        respond([
            'n' => $n,
            'isPrime' => $hit !== null && $hit[1] === $n,
        ]);

    // Nächste Primzahl > n und vorherige Primzahl < n.
    case 'neighbors':
        $n = readIntParam('n');

        $next = null;
        if ($n < $coverageMax) {
            $hit = lowerBound($fp, $size, max($n, 0) + 1);
            $next = $hit !== null ? $hit[1] : null;
        }

        $prev = null;
        if ($n > $coverageMin) {
            $hit = lowerBound($fp, $size, $n);
            if ($hit === null) {
                $prev = $coverageMax; // alle Primzahlen der Liste sind < n
            } else {
                $prev = lineBefore($fp, $hit[0]);
            }
        }

        $checkHit = ($n >= 2 && $n <= $coverageMax) ? lowerBound($fp, $size, $n) : null;
        respond([
            'n' => $n,
            'prev' => $prev,
            'next' => $next,
            'isPrime' => $checkHit !== null && $checkHit[1] === $n,
            'coverageMax' => $coverageMax,
        ]);

    default:
        fail('unknown_action');
}
