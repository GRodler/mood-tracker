// ─── app.js ─────────────────────────────────────────────────────────
// UI logic: wires up the form, draws the chart, computes stats.
// All database work is done through db.js (loadEntries, saveEntry, loadEntryByDay).
// Date helpers are provided by dates.js.
// ─────────────────────────────────────────────────────────────────────

// ─── Constants ─────────────────────────────────────────────────────
const MOOD_DANGER_LOW = 4;
const MOOD_DANGER_HIGH = 8;
const COLOR_ACCENT = "#F29100";
const COLOR_ACCENT_BG = "rgba(242, 145, 0, 0.12)";
const COLOR_MEAN_LINE = "rgba(242, 145, 0, 0.45)";
const COLOR_DANGER_BAND = "rgba(214, 60, 60, 0.08)";
const COLOR_SAFE_BAND = "rgba(46, 158, 90, 0.08)";

// ─── DOM references ────────────────────────────────────────────────
const inputDate    = document.getElementById("input-date");
const inputMood    = document.getElementById("input-mood");
const moodDisplay  = document.getElementById("mood-display");
const inputNote    = document.getElementById("input-note");
const charCurrent  = document.getElementById("char-current");
const btnSave      = document.getElementById("btn-save");
const saveFeedback = document.getElementById("save-feedback");
const chartScroll  = document.getElementById("chart-scroll");
const chartInner   = document.getElementById("chart-inner");
const emptyState   = document.getElementById("empty-state");

// Stat elements
const statAvg    = document.getElementById("stat-avg");
const statAvg7   = document.getElementById("stat-avg7");
const statCount  = document.getElementById("stat-count");
const statBest   = document.getElementById("stat-best");
const statLow    = document.getElementById("stat-low");
const statDanger = document.getElementById("stat-danger");

// ─── State ─────────────────────────────────────────────────────────
let entries = [];       // all mood entries, kept in sync
let moodChart = null;   // Chart.js instance (created once, updated later)

// ─── Math & Data Helpers ───────────────────────────────────────────

/** Round a number to 1 decimal place. */
function round1(n) {
  return Math.round(n * 10) / 10;
}

/** Calculate the average mood of an array of entries (or numbers). */
function average(data) {
  if (!data || data.length === 0) return 0;
  const sum = data.reduce((s, e) => s + (typeof e === "number" ? e : e.mood), 0);
  return sum / data.length;
}

// ─── Feedback Helper ───────────────────────────────────────────────

/**
 * Show a temporary success/error feedback message on a given element.
 * Each element keeps its own timer so messages do not collide.
 *
 * @param {HTMLElement} element - feedback container element
 * @param {string} msg - message to show
 * @param {boolean} success - true for success, false for error
 */
function showFeedback(element, msg, success) {
  if (!element) return;
  element.textContent = msg;
  element.className = "save-feedback " + (success ? "success" : "error");
  clearTimeout(element._feedbackTimer);
  element._feedbackTimer = setTimeout(() => {
    element.textContent = "";
    element.className = "save-feedback";
  }, 3000);
}

// ─── Initialisation ────────────────────────────────────────────────

// Set the date picker to today on load.
inputDate.value = todayISO();

// When the slider moves, update the big number beside it.
inputMood.addEventListener("input", () => {
  moodDisplay.textContent = inputMood.value;
});

// Live character counter for the note field.
inputNote.addEventListener("input", () => {
  charCurrent.textContent = inputNote.value.length;
});

// ─── Pre-fill form when changing date ──────────────────────────────
// If the user picks a date that already has an entry, fill in its values.
inputDate.addEventListener("change", async () => {
  const day = inputDate.value;
  if (!day) return;

  try {
    const existing = await loadEntryByDay(day);
    if (existing) {
      inputMood.value = existing.mood;
      moodDisplay.textContent = existing.mood;
      inputNote.value = existing.note || "";
      charCurrent.textContent = (existing.note || "").length;
    } else {
      // Reset to defaults for a new day
      inputMood.value = 5;
      moodDisplay.textContent = "5";
      inputNote.value = "";
      charCurrent.textContent = "0";
    }
  } catch (err) {
    // Silently ignore — form still works, just no pre-fill
    console.warn("Could not pre-fill:", err.message);
  }
});

// ─── Save handler ──────────────────────────────────────────────────
btnSave.addEventListener("click", async () => {
  const day  = inputDate.value;
  const mood = parseFloat(inputMood.value);
  const note = inputNote.value.trim().slice(0, 500); // enforce max length

  if (!day) {
    showFeedback(saveFeedback, "Please pick a date.", false);
    return;
  }

  btnSave.disabled = true;
  try {
    await saveEntry(day, mood, note);
    showFeedback(saveFeedback, "✓ Saved!", true);

    // Reload mood data so the chart and stats reflect the change.
    await refreshAll();
  } catch (err) {
    console.error("Save failed:", err);
    showFeedback(saveFeedback, "Error: " + err.message, false);
  } finally {
    btnSave.disabled = false;
  }
});

// ─── Data loading & refresh ────────────────────────────────────────

/** Reload entries from the database, then update the chart and stats. */
async function refreshAll() {
  try {
    entries = await loadEntries();
    updateStats(entries);
    updateChart(entries);
  } catch (err) {
    console.error("Failed to load entries:", err);
    showFeedback(saveFeedback, "Could not load data: " + err.message, false);
  }
}

// ─── Stats ─────────────────────────────────────────────────────────

function updateStats(data) {
  if (data.length === 0) {
    statAvg.textContent    = "—";
    statAvg7.textContent   = "—";
    statCount.textContent  = "0";
    statBest.textContent   = "—";
    statLow.textContent    = "—";
    statDanger.textContent = "0";
    return;
  }

  // All-time average
  statAvg.textContent = round1(average(data));

  // Last-7-days average (by most recent 7 entries, not calendar days)
  const last7 = data.slice(-7);
  statAvg7.textContent = round1(average(last7));

  // Count
  statCount.textContent = data.length;

  // Best day (highest mood)
  const best = data.reduce((a, b) => (b.mood > a.mood ? b : a));
  statBest.textContent = shortDate(best.day);

  // Lowest day
  const low = data.reduce((a, b) => (b.mood < a.mood ? b : a));
  statLow.textContent = shortDate(low.day);

  // Danger days: mood outside the safe 4–8 band
  const dangerCount = data.filter(e => e.mood <= MOOD_DANGER_LOW || e.mood >= MOOD_DANGER_HIGH).length;
  statDanger.textContent = dangerCount;
}

// ─── Chart Plugins ─────────────────────────────────────────────────

/**
 * Chart.js plugin: paints coloured horizontal bands behind the chart.
 *   0–4  → transparent red   (danger zone — too low)
 *   4–8  → transparent green (safe zone)
 *   8–10 → transparent red   (danger zone — too high)
 */
const zoneBackgroundPlugin = {
  id: "zoneBackground",
  beforeDraw(chart) {
    const { ctx, chartArea: { left, right }, scales: { y } } = chart;

    function fillBand(low, high, colour) {
      const yTop    = y.getPixelForValue(high);
      const yBottom = y.getPixelForValue(low);
      ctx.fillStyle = colour;
      ctx.fillRect(left, yTop, right - left, yBottom - yTop);
    }

    ctx.save();
    fillBand(0, MOOD_DANGER_LOW, COLOR_DANGER_BAND);
    fillBand(MOOD_DANGER_LOW, MOOD_DANGER_HIGH, COLOR_SAFE_BAND);
    fillBand(MOOD_DANGER_HIGH, 10, COLOR_DANGER_BAND);
    ctx.restore();
  }
};

Chart.register(zoneBackgroundPlugin);

/**
 * Chart.js plugin: draws a dashed horizontal line at the mean mood.
 */
const meanLinePlugin = {
  id: "meanLine",
  afterDraw(chart) {
    const mean = chart.options.plugins.meanLine?.value;
    if (mean == null) return;

    const yScale = chart.scales.y;
    const yPixel = yScale.getPixelForValue(mean);

    const ctx = chart.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = COLOR_MEAN_LINE;
    ctx.lineWidth = 1.5;
    ctx.moveTo(chart.chartArea.left, yPixel);
    ctx.lineTo(chart.chartArea.right, yPixel);
    ctx.stroke();
    ctx.restore();
  }
};

Chart.register(meanLinePlugin);

// ─── Chart Creation & Update ───────────────────────────────────────

/** Detect if dark mode is active for chart text/grid colours. */
function isDarkMode() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function chartColors() {
  const dark = isDarkMode();
  return {
    text:  dark ? "#c8c8c8" : "#555",
    grid:  dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
    point: dark ? "#fdb644" : COLOR_ACCENT,
    bg:    dark ? "#26262b" : "#ffffff",
  };
}

/**
 * Build the reusable Chart.js configuration once.
 * Tooltips dynamically read dates and notes from chart.data on each render.
 */
function createChartConfig() {
  const colors = chartColors();
  return {
    type: "line",
    data: {
      labels: [],
      datasets: [{
        label: "Mood",
        data: [],
        borderColor: COLOR_ACCENT,
        backgroundColor: COLOR_ACCENT_BG,
        pointBackgroundColor: colors.point,
        pointBorderColor: colors.point,
        pointRadius: 5,
        pointHoverRadius: 8,
        borderWidth: 2.5,
        tension: 0.35,
        fill: false,
      }],
      days: [],
      notes: [],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "nearest",
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.bg,
          titleColor: colors.text,
          bodyColor: colors.text,
          borderColor: COLOR_ACCENT,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: false,
          callbacks: {
            title(items) {
              const day = items[0]?.chart?.data?.days?.[items[0].dataIndex];
              return day ? longDate(day) : "";
            },
            label(item) {
              return "Mood: " + item.raw;
            },
            afterLabel(item) {
              const note = item.chart?.data?.notes?.[item.dataIndex];
              return note ? "📝 " + note : "";
            },
          },
        },
        meanLine: {
          value: null,
        },
      },
      scales: {
        y: {
          min: 0,
          max: 10,
          ticks: {
            stepSize: 2,
            color: colors.text,
            font: { size: 12 },
          },
          grid: {
            color: colors.grid,
          },
          border: { display: false },
        },
        x: {
          ticks: {
            color: colors.text,
            font: { size: 11 },
            maxRotation: 45,
            minRotation: 0,
          },
          grid: { display: false },
          border: { display: false },
        },
      },
    },
  };
}

/** Synchronize chart colors with current theme. */
function applyChartColors(chart) {
  const c = chartColors();
  chart.options.scales.y.ticks.color = c.text;
  chart.options.scales.y.grid.color  = c.grid;
  chart.options.scales.x.ticks.color = c.text;
  chart.data.datasets[0].pointBackgroundColor = c.point;
  chart.data.datasets[0].pointBorderColor = c.point;
  chart.options.plugins.tooltip.backgroundColor = c.bg;
  chart.options.plugins.tooltip.titleColor = c.text;
  chart.options.plugins.tooltip.bodyColor  = c.text;
}

/**
 * Create or update the Chart.js line chart.
 * Reuses the existing chart instance without rebuilding or copying properties one by one.
 */
function updateChart(data) {
  const canvas = document.getElementById("mood-chart");

  if (data.length === 0) {
    emptyState.style.display = "block";
    chartInner.style.display = "none";
    if (moodChart) { moodChart.destroy(); moodChart = null; }
    return;
  }
  emptyState.style.display = "none";
  chartInner.style.display = "block";

  // Compute inner width: at least the viewport, or days * 56px
  const dayWidth = 56;
  const minWidth = Math.max(chartScroll.clientWidth, data.length * dayWidth);
  chartInner.style.width = minWidth + "px";

  if (!moodChart) {
    moodChart = new Chart(canvas, createChartConfig());
  }

  // Update data & mean line in-place
  moodChart.data.labels = data.map(e => shortDate(e.day));
  moodChart.data.datasets[0].data = data.map(e => e.mood);
  moodChart.data.days = data.map(e => e.day);
  moodChart.data.notes = data.map(e => e.note || "");
  moodChart.options.plugins.meanLine.value = round1(average(data));

  applyChartColors(moodChart);
  moodChart.update();

  // Scroll to the far right so recent entries are visible
  requestAnimationFrame(() => {
    chartScroll.scrollLeft = chartScroll.scrollWidth;
  });
}

// ─── Dark-mode change listener ─────────────────────────────────────
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (moodChart && entries.length) {
    applyChartColors(moodChart);
    moodChart.update();
  }
});

// ─── Boot ──────────────────────────────────────────────────────────
refreshAll();

// ─── Export: CSV ────────────────────────────────────────────────────

document.getElementById("btn-csv").addEventListener("click", () => {
  if (entries.length === 0) {
    showFeedback(saveFeedback, "No data to export.", false);
    return;
  }

  const header = "date,mood,note";
  const rows = entries.map(e => {
    const safeNote = '"' + (e.note || "").replace(/"/g, '""') + '"';
    return `${e.day},${e.mood},${safeNote}`;
  });
  const csv = [header, ...rows].join("\n");

  downloadFile(csv, "vibe-mood-data.csv", "text/csv");
});

// ─── Export: TXT ────────────────────────────────────────────────────

document.getElementById("btn-txt").addEventListener("click", () => {
  if (entries.length === 0) {
    showFeedback(saveFeedback, "No data to export.", false);
    return;
  }

  const lines = [
    "vibe — mood tracker data",
    "Exported: " + new Date().toLocaleString(),
    "─".repeat(40),
    "",
  ];

  entries.forEach(e => {
    lines.push(`${longDate(e.day)}  |  Mood: ${e.mood}`);
    if (e.note) lines.push(`  📝 ${e.note}`);
    lines.push("");
  });

  // Summary
  const avg = round1(average(entries));
  lines.push("─".repeat(40));
  lines.push(`Total entries: ${entries.length}`);
  lines.push(`All-time average: ${avg}`);

  downloadFile(lines.join("\n"), "vibe-mood-data.txt", "text/plain");
});

// ─── Export: PDF (chart image) ──────────────────────────────────────

document.getElementById("btn-pdf").addEventListener("click", () => {
  if (!moodChart || entries.length === 0) {
    showFeedback(saveFeedback, "No chart to export.", false);
    return;
  }

  try {
    const offCanvas = document.createElement("canvas");
    offCanvas.width  = 1200;
    offCanvas.height = 500;

    const labels = entries.map(e => shortDate(e.day));
    const moods  = entries.map(e => e.mood);

    const offChart = new Chart(offCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Mood",
          data: moods,
          borderColor: "#000",
          backgroundColor: "transparent",
          pointBackgroundColor: "#000",
          pointBorderColor: "#000",
          pointRadius: 4,
          borderWidth: 2,
          tension: 0.3,
          fill: false,
        }],
      },
      options: {
        responsive: false,
        animation: false,
        plugins: {
          legend: { display: false },
          meanLine: false,
          zoneBackground: false,
        },
        scales: {
          y: {
            min: 0, max: 10,
            ticks: { stepSize: 2, color: "#333", font: { size: 13 } },
            grid: { color: "#ddd" },
            border: { color: "#999" },
          },
          x: {
            ticks: { color: "#333", font: { size: 11 }, maxRotation: 45, minRotation: 0 },
            grid: { display: false },
            border: { color: "#999" },
          },
        },
      },
      plugins: [],
    });

    const imgData = offCanvas.toDataURL("image/png", 1);
    offChart.destroy();

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 15;

    doc.setFontSize(16);
    doc.setTextColor("#000");
    doc.text("Mood over time", margin, margin + 4);

    doc.setFontSize(10);
    doc.setTextColor("#555");
    const first = longDate(entries[0].day);
    const last  = longDate(entries[entries.length - 1].day);
    const avg   = round1(average(entries));
    doc.text(`${first} to ${last}  |  ${entries.length} entries  |  avg ${avg}`, margin, margin + 11);

    const imgTop = margin + 16;
    const imgW = pageW - margin * 2;
    const imgH = pageH - imgTop - margin;
    doc.addImage(imgData, "PNG", margin, imgTop, imgW, imgH);

    doc.save("vibe-mood-chart.pdf");
  } catch (err) {
    console.error("PDF export failed:", err);
    showFeedback(saveFeedback, "PDF error: " + err.message, false);
  }
});

// ─── Download helper ────────────────────────────────────────────────

/** Trigger a browser download for a text blob. */
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  requestAnimationFrame(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}
