"use strict";

// --- Übersetzungen / Translations ---
// Neue Sprache hinzufügen: Block kopieren, Kürzel + Texte anpassen.
const I18N = {
  de: {
    locale: "de-DE",
    title: "Primzahlen-Tool",
    coverage: "Liste deckt {min} bis {max} ab",
    rangeTitle: "Primzahlen im Bereich",
    checkTitle: "Primzahl-Check",
    neighborsTitle: "Nächste & vorherige Primzahl",
    from: "Von",
    to: "Bis",
    number: "Zahl",
    show: "Anzeigen",
    check: "Prüfen",
    search: "Suchen",
    phFrom: "z. B. 100",
    phTo: "z. B. 200",
    phCheck: "z. B. 7919",
    phNeighbors: "z. B. 1000",
    rangeMeta: "{count} Primzahlen zwischen {from} und {to}",
    download: "Herunterladen (.txt)",
    isPrime: "{n} ist eine Primzahl ✓",
    notPrime: "{n} ist keine Primzahl ✗",
    selfPrime: "{n} ist selbst eine Primzahl",
    selfNotPrime: "{n} ist keine Primzahl",
    prevPrime: "Vorherige Primzahl",
    nextPrime: "Nächste Primzahl",
    outsideList: "— außerhalb der Liste —",
    footerData: "Datenbasis:",
    footerSearch: "Binärsuche direkt auf der Datei",
    errors: {
      invalid_int: "Bitte eine ganze Zahl eingeben.",
      too_large: "Die Zahl ist zu groß.",
      out_of_range: "Die Liste reicht nur bis {max}.",
      file_missing: "Primzahl-Datei nicht gefunden.",
      file_unreadable: "Primzahl-Datei konnte nicht gelesen werden.",
      unknown_action: "Unbekannte Aktion.",
      network: "Server nicht erreichbar.",
      bad_response: "Ungültige Antwort vom Server.",
    },
  },
  en: {
    locale: "en-US",
    title: "Prime Number Tool",
    coverage: "List covers {min} to {max}",
    rangeTitle: "Primes in a range",
    checkTitle: "Prime check",
    neighborsTitle: "Next & previous prime",
    from: "From",
    to: "To",
    number: "Number",
    show: "Show",
    check: "Check",
    search: "Search",
    phFrom: "e.g. 100",
    phTo: "e.g. 200",
    phCheck: "e.g. 7919",
    phNeighbors: "e.g. 1000",
    rangeMeta: "{count} primes between {from} and {to}",
    download: "Download (.txt)",
    isPrime: "{n} is a prime ✓",
    notPrime: "{n} is not a prime ✗",
    selfPrime: "{n} is itself a prime",
    selfNotPrime: "{n} is not a prime",
    prevPrime: "Previous prime",
    nextPrime: "Next prime",
    outsideList: "— outside the list —",
    footerData: "Data source:",
    footerSearch: "binary search directly on the file",
    errors: {
      invalid_int: "Please enter a whole number.",
      too_large: "The number is too large.",
      out_of_range: "The list only goes up to {max}.",
      file_missing: "Prime number file not found.",
      file_unreadable: "Prime number file could not be read.",
      unknown_action: "Unknown action.",
      network: "Server not reachable.",
      bad_response: "Invalid response from server.",
    },
  },
};

const $ = (id) => document.getElementById(id);

// Standardsprache ist Englisch; eine per Umschalter gewählte Sprache
// wird im Browser gespeichert und wiederverwendet.
let lang = localStorage.getItem("lang");
if (!I18N[lang]) {
  lang = "en";
}
let fmt = new Intl.NumberFormat(I18N[lang].locale);

function t(key, vars = {}) {
  let text = I18N[lang][key] ?? key;
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, typeof value === "number" ? fmt.format(value) : value);
  }
  return text;
}

function errorText(data) {
  const template = I18N[lang].errors[data.error];
  if (!template) return data.error;
  return template.replaceAll("{max}", data.max !== undefined ? fmt.format(data.max) : "");
}

// --- Ergebnisse merken, damit sie beim Sprachwechsel neu gerendert werden ---
const lastRender = {};

function render(key, fn, data) {
  lastRender[key] = { fn, data };
  fn(data);
}

function applyLanguage(newLang) {
  lang = newLang;
  localStorage.setItem("lang", lang);
  fmt = new Intl.NumberFormat(I18N[lang].locale);
  document.documentElement.lang = lang;
  document.title = t("title");

  for (const el of document.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll("[data-i18n-ph]")) {
    el.placeholder = t(el.dataset.i18nPh);
  }
  for (const button of document.querySelectorAll("#lang-switch button")) {
    button.classList.toggle("active", button.dataset.lang === lang);
  }
  for (const { fn, data } of Object.values(lastRender)) {
    fn(data);
  }
}

$("lang-switch").addEventListener("click", (event) => {
  const chosen = event.target.dataset?.lang;
  if (chosen && chosen !== lang) applyLanguage(chosen);
});

// --- API ---
async function api(action, params = {}) {
  const query = new URLSearchParams({ action, ...params });
  const started = performance.now();
  const response = await fetch(`api.php?${query}`);
  const data = await response.json().catch(() => ({ ok: false, error: "bad_response" }));
  data.ms = performance.now() - started;
  return data;
}

function showError(box, data) {
  box.hidden = false;
  box.innerHTML = "";
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = errorText(data);
  box.appendChild(p);
}

function meta(text) {
  const p = document.createElement("p");
  p.className = "meta";
  p.textContent = text;
  return p;
}

// Formular-Handling: Button sperren, Aktion ausführen, Ergebnis rendern
function onSubmit(formId, handler) {
  const form = $(formId);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await handler();
    } catch {
      showError(form.parentElement.querySelector(".result"), { error: "network" });
    } finally {
      button.disabled = false;
    }
  });
}

// --- Primzahlen im Bereich ---
// Ab dieser Anzahl werden die Zahlen als Textblock statt als einzelne
// Chips gerendert – das bleibt auch bei Hunderttausenden Zahlen flüssig.
const CHIP_LIMIT = 5000;

function renderRange(data) {
  const box = $("range-result");
  if (!data.ok) return showError(box, data);
  box.hidden = false;
  box.innerHTML = "";

  const head = document.createElement("div");
  head.className = "result-head";
  const info = t("rangeMeta", { count: data.count, from: data.from, to: data.to });
  head.appendChild(meta(`${info} · ${data.ms.toFixed(0)} ms`));
  if (data.count > 0) {
    const link = document.createElement("a");
    link.className = "download";
    link.href = `api.php?action=download&from=${data.from}&to=${data.to}`;
    link.setAttribute("download", `prime_${data.from}-${data.to}.txt`);
    link.textContent = t("download");
    head.appendChild(link);
  }
  box.appendChild(head);

  if (data.count > CHIP_LIMIT) {
    // In Blöcke aufgeteilt, damit der Browser nur den sichtbaren Teil
    // layoutet (content-visibility) – bleibt auch bei 600.000+ Zahlen flott.
    const block = document.createElement("div");
    block.className = "prime-text";
    const frag = document.createDocumentFragment();
    const CHUNK = 2000;
    for (let i = 0; i < data.primes.length; i += CHUNK) {
      const part = document.createElement("div");
      part.textContent = data.primes.slice(i, i + CHUNK).join("  ");
      frag.appendChild(part);
    }
    block.appendChild(frag);
    box.appendChild(block);
  } else if (data.count > 0) {
    const grid = document.createElement("div");
    grid.className = "prime-grid";
    const frag = document.createDocumentFragment();
    for (const p of data.primes) {
      const chip = document.createElement("span");
      chip.textContent = fmt.format(p);
      frag.appendChild(chip);
    }
    grid.appendChild(frag);
    box.appendChild(grid);
  }
}

onSubmit("range-form", async () => {
  const data = await api("range", { from: $("range-from").value.trim(), to: $("range-to").value.trim() });
  render("range", renderRange, data);
});

// --- Primzahl-Check ---
function renderCheck(data) {
  const box = $("check-result");
  if (!data.ok) return showError(box, data);
  box.hidden = false;
  box.innerHTML = "";
  const verdict = document.createElement("span");
  verdict.className = `verdict ${data.isPrime ? "yes" : "no"}`;
  verdict.textContent = t(data.isPrime ? "isPrime" : "notPrime", { n: data.n });
  box.appendChild(verdict);
  box.appendChild(meta(`${data.ms.toFixed(0)} ms`));
}

onSubmit("check-form", async () => {
  const data = await api("check", { n: $("check-n").value.trim() });
  render("check", renderCheck, data);
});

// --- Nächste & vorherige Primzahl ---
function renderNeighbors(data) {
  const box = $("neighbors-result");
  if (!data.ok) return showError(box, data);
  box.hidden = false;
  box.innerHTML = "";

  const note = t(data.isPrime ? "selfPrime" : "selfNotPrime", { n: data.n });
  box.appendChild(meta(`${note} · ${data.ms.toFixed(0)} ms`));

  const wrap = document.createElement("div");
  wrap.className = "neighbors";
  const cells = [
    [t("prevPrime"), data.prev],
    [t("nextPrime"), data.next],
  ];
  for (const [label, value] of cells) {
    const cell = document.createElement("div");
    cell.className = "neighbor";
    const l = document.createElement("span");
    l.className = "label";
    l.textContent = label;
    const v = document.createElement("span");
    v.className = "value";
    v.textContent = value !== null ? fmt.format(value) : t("outsideList");
    cell.append(l, v);
    wrap.appendChild(cell);
  }
  box.appendChild(wrap);
}

onSubmit("neighbors-form", async () => {
  const data = await api("neighbors", { n: $("neighbors-n").value.trim() });
  render("neighbors", renderNeighbors, data);
});

// --- Abdeckung der Liste anzeigen ---
function renderInfo(data) {
  if (data.ok) {
    $("coverage").textContent = t("coverage", { min: data.min, max: data.max });
    $("file-name").textContent = data.file;
  } else {
    $("coverage").textContent = errorText(data);
  }
}

applyLanguage(lang);

(async () => {
  try {
    render("info", renderInfo, await api("info"));
  } catch {
    render("info", renderInfo, { ok: false, error: "network" });
  }
})();
