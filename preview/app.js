/* Embodiment Log — mockup interactions */

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderRadar() {
  const cols = 54;
  const rows = 24;
  const cx = 27;
  const cy = 12;
  const grid = Array.from({ length: rows }, () => Array(cols).fill(" "));

  const put = (x, y, char) => {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px > 0 && px < cols - 1 && py > 0 && py < rows - 1) {
      grid[py][px] = char;
    }
  };

  for (let x = 0; x < cols; x += 1) {
    grid[0][x] = "-";
    grid[rows - 1][x] = "-";
  }
  for (let y = 0; y < rows; y += 1) {
    grid[y][0] = "|";
    grid[y][cols - 1] = "|";
  }
  [[0, 0], [cols - 1, 0], [0, rows - 1], [cols - 1, rows - 1]].forEach(([x, y]) => {
    grid[y][x] = "+";
  });

  // Concentric range rings, flattened to compensate for character aspect ratio.
  for (const [radius, char] of [[3, "."], [6, "*"], [9, "."]]) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.006) {
      put(cx + Math.cos(angle) * radius * 1.35, cy + Math.sin(angle) * radius * 0.62, char);
    }
  }

  // Radial ticks every 45 degrees.
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
    for (let radius = 1; radius <= 10; radius += 0.5) {
      const x = Math.round(cx + Math.cos(angle) * radius * 1.35);
      const y = Math.round(cy + Math.sin(angle) * radius * 0.62);
      if (grid[y] && grid[y][x] === " ") put(x, y, ".");
    }
  }

  // Deterministic sensor noise.
  let seed = 7;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 24; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = random() * 8.5;
    put(
      cx + Math.cos(angle) * radius * 1.35,
      cy + Math.sin(angle) * radius * 0.62,
      random() > 0.7 ? "*" : "."
    );
  }

  // Center crosshair and operator position.
  for (let i = 1; i <= 3; i += 1) {
    put(cx - i, cy, "-");
    put(cx + i, cy, "-");
    put(cx, cy - i, "|");
    put(cx, cy + i, "|");
  }
  put(cx, cy, "@");

  // A single sweep line.
  for (let radius = 0.8; radius < 10; radius += 0.4) {
    put(
      cx + Math.cos(-0.9) * radius * 1.35,
      cy + Math.sin(-0.9) * radius * 0.62,
      "/"
    );
  }

  // Dotted ray toward the detected object.
  const objectX = 41;
  const objectY = 8;
  for (let t = 0; t <= 1; t += 0.03) {
    const x = cx + (objectX + 2 - cx) * t;
    const y = cy + (objectY + 1 - cy) * t;
    if (grid[Math.round(y)] && grid[Math.round(y)][Math.round(x)] === " ") {
      put(x, y, ".");
    }
  }

  // Detected object bounding box.
  ["+---+", "|###|", "+---+"].forEach((line, dy) => {
    for (let dx = 0; dx < line.length; dx += 1) {
      put(objectX + dx, objectY + dy, line[dx]);
    }
  });

  const putText = (x, y, text) => {
    for (let i = 0; i < text.length; i += 1) {
      if (text[i] !== " ") put(x + i, y, text[i]);
    }
  };
  putText(2, 1, "RANGE / 270");
  putText(38, 1, "SWEEP 012");
  putText(2, rows - 2, "DETECTED 01   RANGE 4.2M   CONF 0.91   12 HZ");

  const classFor = (char) => {
    if (char === "@" || char === "#") return "hot";
    if (char === "*") return "star";
    if (char === "/") return "sweep";
    return "";
  };

  let html = "";
  for (let y = 0; y < rows; y += 1) {
    let run = "";
    let currentClass = "";

    const flush = () => {
      if (!run) return;
      html += currentClass
        ? `<span class="${currentClass}">${escapeHtml(run)}</span>`
        : escapeHtml(run);
      run = "";
    };

    for (let x = 0; x < cols; x += 1) {
      const char = grid[y][x];
      const charClass = classFor(char);
      if (charClass !== currentClass) {
        flush();
        currentClass = charClass;
      }
      run += char;
    }
    flush();
    if (y < rows - 1) html += "\n";
  }

  document.getElementById("radar").innerHTML = html;
}

function initClock() {
  const clock = document.getElementById("clock");
  if (!clock) return;

  const tick = () => {
    clock.textContent = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date());
  };

  tick();
  window.setInterval(tick, 1000);
}

function initLens() {
  const toggle = document.querySelector(".lens-toggle");
  const layer = document.querySelector(".lens-layer");
  const scanline = document.querySelector(".scanline");
  const count = document.querySelector("[data-count]");
  if (!toggle || !layer || !scanline || !count) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lensOn = false;
  let ticking = false;

  const buildBoxes = () => {
    layer.innerHTML = "";
    if (!lensOn) return;

    let visible = 0;
    document.querySelectorAll("[data-detect]").forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.width === 0 || rect.height === 0) {
        return;
      }

      const box = document.createElement("div");
      box.className = "lens-box";
      box.style.left = `${rect.left}px`;
      box.style.top = `${rect.top}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      if (rect.top < 24) box.classList.add("label-inside");

      const label = document.createElement("span");
      label.className = "lens-label";
      label.innerHTML = `${escapeHtml(element.dataset.detect || "OBJECT")} <span class="conf">${escapeHtml(element.dataset.conf || "0.90")}</span>`;
      box.appendChild(label);
      layer.appendChild(box);
      visible += 1;
    });

    count.textContent = String(visible).padStart(2, "0");
  };

  const setLens = (on) => {
    lensOn = on;
    document.body.classList.toggle("lens-on", on);
    toggle.setAttribute("aria-pressed", String(on));
    toggle.innerHTML = `[ PERCEPTION: ${on ? "ON" : "OFF"} ] <kbd>P</kbd>`;

    if (on) {
      buildBoxes();
    } else {
      layer.innerHTML = "";
      count.textContent = "00";
    }
  };

  toggle.hidden = false;
  toggle.addEventListener("click", () => setLens(!lensOn));

  window.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping = target instanceof Element && target.closest("input, textarea, select");
    if (event.key.toLowerCase() === "p" && !event.metaKey && !event.ctrlKey && !event.altKey && !isTyping) {
      setLens(!lensOn);
    }
  });

  window.addEventListener("scroll", () => {
    if (!lensOn || ticking) return;
    ticking = true;
    window.requestAnimationFrame(() => {
      buildBoxes();
      ticking = false;
    });
  }, { passive: true });

  window.addEventListener("resize", () => {
    if (lensOn) buildBoxes();
  });

  window.addEventListener("pointermove", (event) => {
    if (!lensOn || reduceMotion) return;
    scanline.style.transform = `translateY(${event.clientY}px)`;
  });

  return setLens;
}

renderRadar();
initClock();
const setLens = initLens();

// Development-only helper: open index.html?flat=1 for a full-page preview
// without the viewport-height hero, or ?shot=work to jump to a section.
const params = new URLSearchParams(window.location.search);
if (params.has("flat")) document.body.classList.add("flat");
if (params.has("lens") && setLens) setLens(true);
