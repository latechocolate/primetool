"use strict";

const fmt = new Intl.NumberFormat("de-DE");
const $ = (id) => document.getElementById(id);

async function api(action, params = {}) {
  const query = new URLSearchParams({ action, ...params });
  const started = performance.now();
  const response = await fetch(`api.php?${query}`);
  const data = await response.json().catch(() => ({ ok: false, error: "Ungültige Antwort vom Server." }));
  data.ms = performance.now() - started;
  return data;
}

function showError(box, message) {
  box.hidden = false;
  box.innerHTML = "";
  const p = document.createElement("p");
  p.className = "error";
  p.textContent = message;
  box.appendChild(p);
}

function meta(text) {
  const p = document.createElement("p");
  p.className = "meta";
  p.textContent = text;
  return p;
}

// Formular-Handling: Button sperren, Aktion ausführen, Fehler anzeigen
function onSubmit(formId, boxId, handler) {
  const form = $(formId);
  const box = $(boxId);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      await handler(box);
    } catch {
      showError(box, "Server nicht erreichbar.");
    } finally {
      button.disabled = false;
    }
  });
}

// --- Primzahlen im Bereich ---
onSubmit("range-form", "range-result", async (box) => {
  const data = await api("range", { from: $("range-from").value.trim(), to: $("range-to").value.trim() });
  if (!data.ok) return showError(box, data.error);

  box.hidden = false;
  box.innerHTML = "";

  let info = `${fmt.format(data.count)} Primzahlen zwischen ${fmt.format(data.from)} und ${fmt.format(data.to)}`;
  if (data.truncated) info += ` (Anzeige auf die ersten ${fmt.format(data.limit)} begrenzt)`;
  box.appendChild(meta(`${info} · ${data.ms.toFixed(0)} ms`));

  if (data.count > 0) {
    const grid = document.createElement("div");
    grid.className = "prime-grid";
    for (const p of data.primes) {
      const chip = document.createElement("span");
      chip.textContent = fmt.format(p);
      grid.appendChild(chip);
    }
    box.appendChild(grid);
  }
});

// --- Primzahl-Check ---
onSubmit("check-form", "check-result", async (box) => {
  const data = await api("check", { n: $("check-n").value.trim() });
  if (!data.ok) return showError(box, data.error);

  box.hidden = false;
  box.innerHTML = "";
  const verdict = document.createElement("span");
  verdict.className = `verdict ${data.isPrime ? "yes" : "no"}`;
  verdict.textContent = data.isPrime
    ? `${fmt.format(data.n)} ist eine Primzahl ✓`
    : `${fmt.format(data.n)} ist keine Primzahl ✗`;
  box.appendChild(verdict);
  box.appendChild(meta(`${data.ms.toFixed(0)} ms`));
});

// --- Nächste & vorherige Primzahl ---
onSubmit("neighbors-form", "neighbors-result", async (box) => {
  const data = await api("neighbors", { n: $("neighbors-n").value.trim() });
  if (!data.ok) return showError(box, data.error);

  box.hidden = false;
  box.innerHTML = "";

  let note = `${fmt.format(data.n)} ist ${data.isPrime ? "selbst eine Primzahl" : "keine Primzahl"}`;
  box.appendChild(meta(`${note} · ${data.ms.toFixed(0)} ms`));

  const wrap = document.createElement("div");
  wrap.className = "neighbors";
  const cells = [
    ["Vorherige Primzahl", data.prev],
    ["Nächste Primzahl", data.next],
  ];
  for (const [label, value] of cells) {
    const cell = document.createElement("div");
    cell.className = "neighbor";
    const l = document.createElement("span");
    l.className = "label";
    l.textContent = label;
    const v = document.createElement("span");
    v.className = "value";
    v.textContent = value !== null ? fmt.format(value) : "— außerhalb der Liste —";
    cell.append(l, v);
    wrap.appendChild(cell);
  }
  box.appendChild(wrap);
});

// --- Abdeckung der Liste anzeigen ---
(async () => {
  const data = await api("info");
  if (data.ok) {
    $("coverage").textContent =
      `Liste deckt ${fmt.format(data.min)} bis ${fmt.format(data.max)} ab`;
    $("file-name").textContent = data.file;
  } else {
    $("coverage").textContent = data.error;
  }
})();
