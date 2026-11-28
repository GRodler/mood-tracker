// ─── brain.js ─────────────────────────────────────────────────────────
// Visual habit tracking reward: renders a responsive SVG brain in lateral
// profile (side view, facing right) where each active habit is represented
// by a colored neural pathway. Pathway visibility and thickness scale with
// the habit's current streak.
// Pure rendering on existing habit and streak data (NO new Supabase calls).
// ─────────────────────────────────────────────────────────────────────

// ─── Constants & Configuration ─────────────────────────────────────
const BRAIN_CONFIG = {
  // Streak thresholds (in days)
  STREAK_ZERO: 0,
  STREAK_MIN_ACTIVE: 1,
  STREAK_PRE_AUTO: 65,
  STREAK_AUTOMATIC: 66,   // 66 days: average time for habit automaticity
  STREAK_MAX: 100,        // 100+ days: fully established neural pathway

  // Pathway intensity anchor points (linearly interpolated)
  OPACITY_ZERO: 0.06,         // Ghost path: faint reminder of an inactive habit
  INTENSITY_MIN_ACTIVE: 0.10, // Just started (1 day)
  INTENSITY_PRE_AUTO: 0.55,   // Growing strength (65 days)
  INTENSITY_AUTOMATIC: 0.60,  // Established habit (66 days)
  INTENSITY_MAX: 1.0,         // Fully lit (100+ days)

  // Stroke width anchors (in pixels)
  STROKE_WIDTH_MIN: 1.5,
  STROKE_WIDTH_MAX: 3.5,
};

// Fixed palette of distinct, color-blind-friendly colors that look clear
// on both light (#faf9f7) and dark (#26262b) surfaces.
const BRAIN_PALETTE = [
  "#2078E5", // royal blue
  "#2B9A66", // emerald green
  "#E5484D", // coral red
  "#E58B00", // warm amber
  "#8E4EC6", // purple
  "#0E9384", // teal
  "#4F5BD5", // indigo / navy
  "#D6407C", // rose
  "#0091B8", // cyan
  "#D9531E", // vibrant orange
  "#6E56CF", // violet
  "#46A758", // leaf green
];

// SVG XML namespace
const SVG_NS = "http://www.w3.org/2000/svg";

// Hand-drawn closed lateral brain boundary path (viewBox 0 0 440 320).
const BRAIN_OUTLINE_PATH = [
  "M 196 295",
  "C 197 270, 203 245, 208 226",
  "C 216 222, 228 221, 240 220",
  "C 252 222, 266 218, 276 212",
  "C 288 206, 298 196, 306 182",
  "C 310 174, 308 166, 298 162",
  "C 312 162, 326 160, 338 156",
  "C 350 152, 362 146, 370 138",
  "C 378 130, 382 118, 378 108",
  "C 374 98, 366 90, 356 82",
  "C 346 74, 336 68, 322 62",
  "C 310 56, 298 52, 284 48",
  "C 270 44, 256 42, 240 40",
  "C 224 38, 208 40, 192 44",
  "C 176 48, 160 54, 146 62",
  "C 132 70, 118 80, 106 94",
  "C 94 108, 84 122, 80 138",
  "C 76 154, 80 170, 90 184",
  "C 98 194, 110 202, 122 206",
  "C 118 212, 112 218, 108 226",
  "C 102 236, 106 248, 116 256",
  "C 128 266, 146 268, 162 262",
  "C 174 256, 182 246, 184 235",
  "C 182 250, 178 272, 175 295",
  "C 175 301, 196 301, 196 295",
  "Z"
].join(" ");

// Internal anatomical sulci & gyri folds for visual structure in lateral view.
const BRAIN_INTERNAL_FOLDS = [
  "M 298 162 C 285 160, 260 155, 235 145 C 215 138, 195 142, 180 152",
  "M 285 188 C 265 192, 242 190, 222 178 C 205 168, 185 174, 170 185",
  "M 240 42 C 238 68, 246 95, 238 120 C 235 132, 240 140, 245 144",
  "M 284 50 C 280 75, 290 98, 282 125 C 280 135, 288 145, 295 152",
  "M 356 84 C 335 88, 312 85, 292 92",
  "M 368 120 C 350 126, 332 122, 314 130",
  "M 192 46 C 196 72, 188 98, 192 122",
  "M 185 92 C 160 96, 138 108, 118 124",
  "M 125 152 C 105 154, 90 162, 85 172",
  "M 112 210 C 132 216, 156 225, 182 234",
  "M 116 230 C 132 232, 152 235, 172 236",
  "M 112 244 C 128 246, 148 248, 168 246",
  "M 124 256 C 138 258, 152 257, 162 252"
];

// Spatially distributed anchor regions across the lateral profile.
const BRAIN_REGIONS = [
  { x: 345, y: 110, dx: -0.85, dy:  0.35 },
  { x: 310, y:  75, dx: -0.70, dy:  0.70 },
  { x: 330, y: 145, dx: -0.80, dy: -0.35 },
  { x: 250, y:  65, dx: -0.35, dy:  0.90 },
  { x: 195, y:  70, dx:  0.45, dy:  0.85 },
  { x: 140, y:  95, dx:  0.85, dy:  0.50 },
  { x:  95, y: 155, dx:  0.95, dy: -0.20 },
  { x: 285, y: 180, dx: -0.85, dy: -0.50 },
  { x: 235, y: 195, dx: -0.35, dy: -0.90 },
  { x: 175, y: 160, dx:  0.70, dy: -0.65 },
  { x: 230, y: 125, dx:  0.75, dy:  0.60 },
  { x: 135, y: 240, dx:  0.80, dy: -0.55 },
];

const sessionColorCache = new Map();
let activeHighlightedHabitId = null;

// ─── Pure Functions ────────────────────────────────────────────────

/**
 * 32-bit FNV-1a string hash. Deterministic across all environments.
 */
function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/**
 * Mulberry32 PRNG. Produces a deterministic pseudo-random number generator
 * function seeded by a 32-bit integer.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pure function: converts current streak days into a normalized intensity number in [0, 1].
 *
 * Anchor points:
 * - 0 days    → 0.0 (barely visible ghost path)
 * - 1–65 days → grows smoothly from 0.10 up to 0.55
 * - 66 days   → 0.60 (habit automaticity threshold)
 * - 100+ days → 1.0 (fully established / maximum intensity)
 *
 * @param {number} days
 * @returns {number} number between 0 and 1
 */
function streakToIntensity(days) {
  const d = Math.max(0, Number(days) || 0);

  if (d <= BRAIN_CONFIG.STREAK_ZERO) return 0;
  if (d >= BRAIN_CONFIG.STREAK_MAX) return 1;

  if (d < BRAIN_CONFIG.STREAK_AUTOMATIC) {
    const span = BRAIN_CONFIG.STREAK_PRE_AUTO - BRAIN_CONFIG.STREAK_MIN_ACTIVE;
    const progress = (d - BRAIN_CONFIG.STREAK_MIN_ACTIVE) / span;
    return BRAIN_CONFIG.INTENSITY_MIN_ACTIVE +
      progress * (BRAIN_CONFIG.INTENSITY_PRE_AUTO - BRAIN_CONFIG.INTENSITY_MIN_ACTIVE);
  }

  const span = BRAIN_CONFIG.STREAK_MAX - BRAIN_CONFIG.STREAK_AUTOMATIC;
  const progress = (d - BRAIN_CONFIG.STREAK_AUTOMATIC) / span;
  return BRAIN_CONFIG.INTENSITY_AUTOMATIC +
    progress * (BRAIN_CONFIG.INTENSITY_MAX - BRAIN_CONFIG.INTENSITY_AUTOMATIC);
}

/**
 * Pure function: converts an intensity number t in [0, 1] into styling properties.
 *
 * @param {number} t - intensity in [0, 1]
 * @returns {{ opacity: number, strokeWidth: number, glow: boolean }}
 */
function intensityToStyle(t) {
  const clampedT = Math.max(0, Math.min(1, Number(t) || 0));

  let opacity;
  if (clampedT <= 0) {
    opacity = BRAIN_CONFIG.OPACITY_ZERO;
  } else if (clampedT < BRAIN_CONFIG.INTENSITY_MIN_ACTIVE) {
    const ratio = clampedT / BRAIN_CONFIG.INTENSITY_MIN_ACTIVE;
    opacity =
      BRAIN_CONFIG.OPACITY_ZERO +
      ratio * (BRAIN_CONFIG.INTENSITY_MIN_ACTIVE - BRAIN_CONFIG.OPACITY_ZERO);
  } else {
    opacity = clampedT;
  }

  const strokeWidth =
    BRAIN_CONFIG.STROKE_WIDTH_MIN +
    clampedT * (BRAIN_CONFIG.STROKE_WIDTH_MAX - BRAIN_CONFIG.STROKE_WIDTH_MIN);
  const glow = clampedT >= 1.0;

  return {
    opacity: Math.round(opacity * 1000) / 1000,
    strokeWidth: Math.round(strokeWidth * 100) / 100,
    glow,
  };
}

/**
 * Assign each habit a color deterministically from its id hash.
 *
 * @param {Array<{ id: string, name: string }>} habitsList
 * @returns {Map<string, string>} habitId -> hex color
 */
function assignHabitColors(habitsList) {
  const usedColors = new Set();
  const colorMap = new Map();

  for (const habit of habitsList) {
    if (sessionColorCache.has(habit.id)) {
      const cached = sessionColorCache.get(habit.id);
      usedColors.add(cached);
      colorMap.set(habit.id, cached);
    }
  }

  const unassigned = habitsList
    .filter(h => !colorMap.has(h.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  for (const habit of unassigned) {
    const hash = hashString(habit.id);
    let slot = hash % BRAIN_PALETTE.length;
    let attempts = 0;

    while (usedColors.has(BRAIN_PALETTE[slot]) && attempts < BRAIN_PALETTE.length) {
      slot = (slot + 1) % BRAIN_PALETTE.length;
      attempts++;
    }

    const assignedColor = BRAIN_PALETTE[slot];
    usedColors.add(assignedColor);
    colorMap.set(habit.id, assignedColor);
    sessionColorCache.set(habit.id, assignedColor);
  }

  return colorMap;
}

// ─── Deterministic Pathway Generation ──────────────────────────────

function generatePathwayData(habitId, habitIndex, streak, totalHabits) {
  const hash = hashString(habitId);
  const rng = mulberry32(hash);

  const regionIndex = (hash + habitIndex) % BRAIN_REGIONS.length;
  const region = BRAIN_REGIONS[regionIndex];

  const x0 = region.x + (rng() - 0.5) * 14;
  const y0 = region.y + (rng() - 0.5) * 14;

  let curX = x0;
  let curY = y0;
  const waypoints = [{ x: curX, y: curY }];
  const segCommands = [];

  const stepCount = 3;
  for (let s = 0; s < stepCount; s++) {
    const stepLength = 32 + rng() * 26;
    const baseAngle = Math.atan2(region.dy, region.dx);
    const angleJitter = (rng() - 0.5) * 1.1;
    const angle = baseAngle + angleJitter;

    const nextX = curX + Math.cos(angle) * stepLength;
    const nextY = curY + Math.sin(angle) * stepLength;

    const ctrl1Dist = stepLength * 0.44;
    const ctrl2Dist = stepLength * 0.44;
    const c1Angle = angle + (rng() - 0.5) * 0.7;
    const c2Angle = angle + (rng() - 0.5) * 0.7;

    const c1x = curX + Math.cos(c1Angle) * ctrl1Dist;
    const c1y = curY + Math.sin(c1Angle) * ctrl1Dist;
    const c2x = nextX - Math.cos(c2Angle) * ctrl2Dist;
    const c2y = nextY - Math.sin(c2Angle) * ctrl2Dist;

    segCommands.push(
      `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${nextX.toFixed(1)} ${nextY.toFixed(1)}`
    );

    curX = nextX;
    curY = nextY;
    waypoints.push({ x: curX, y: curY });
  }

  const mainPathD = `M ${x0.toFixed(1)} ${y0.toFixed(1)} ${segCommands.join(" ")}`;

  let branchCount = 1;
  if (streak >= BRAIN_CONFIG.STREAK_AUTOMATIC) {
    branchCount = 3;
  } else if (streak >= 30) {
    branchCount = 2;
  }

  if (totalHabits > 12) {
    branchCount = Math.min(1, branchCount);
  }

  const branches = [];
  const nodes = [];

  nodes.push({ x: curX, y: curY });

  for (let b = 0; b < branchCount; b++) {
    const attachIdx = 1 + (b % 2);
    const basePoint = waypoints[attachIdx] || waypoints[1];

    const branchDirection = b % 2 === 0 ? 1 : -1;
    const branchAngle =
      Math.atan2(region.dy, region.dx) +
      branchDirection * (1.1 + rng() * 0.6);

    const branchLength = 20 + rng() * 24;
    const endX = basePoint.x + Math.cos(branchAngle) * branchLength;
    const endY = basePoint.y + Math.sin(branchAngle) * branchLength;

    const midCtrlX =
      basePoint.x +
      Math.cos(branchAngle) * (branchLength * 0.5) +
      (rng() - 0.5) * 8;
    const midCtrlY =
      basePoint.y +
      Math.sin(branchAngle) * (branchLength * 0.5) +
      (rng() - 0.5) * 8;

    branches.push(
      `M ${basePoint.x.toFixed(1)} ${basePoint.y.toFixed(1)} Q ${midCtrlX.toFixed(1)} ${midCtrlY.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`
    );

    nodes.push({ x: endX, y: endY });
  }

  return { mainPathD, branches, nodes };
}

// ─── Highlight & Interactivity Helpers ─────────────────────────────

function setHabitHighlight(habitId) {
  activeHighlightedHabitId = habitId;

  const svgWrap = document.getElementById("brain-svg-container");
  const legendWrap = document.getElementById("brain-legend");
  if (!svgWrap || !legendWrap) return;

  svgWrap.classList.add("has-highlight");
  legendWrap.classList.add("has-highlight");

  const allPathwayGroups = svgWrap.querySelectorAll(".neural-pathway-group");
  allPathwayGroups.forEach(g => {
    const isTarget = g.getAttribute("data-habit-id") === habitId;
    g.classList.toggle("is-highlighted", isTarget);
    g.classList.toggle("is-dimmed", !isTarget);
  });

  const allLegendRows = legendWrap.querySelectorAll(".brain-legend-row");
  allLegendRows.forEach(row => {
    const isTarget = row.getAttribute("data-habit-id") === habitId;
    row.classList.toggle("is-active", isTarget);
    row.classList.toggle("is-dimmed", !isTarget);
  });
}

function clearHabitHighlight() {
  activeHighlightedHabitId = null;

  const svgWrap = document.getElementById("brain-svg-container");
  const legendWrap = document.getElementById("brain-legend");
  if (!svgWrap || !legendWrap) return;

  svgWrap.classList.remove("has-highlight");
  legendWrap.classList.remove("has-highlight");

  const allPathwayGroups = svgWrap.querySelectorAll(".neural-pathway-group");
  allPathwayGroups.forEach(g => {
    g.classList.remove("is-highlighted", "is-dimmed");
  });

  const allLegendRows = legendWrap.querySelectorAll(".brain-legend-row");
  allLegendRows.forEach(row => {
    row.classList.remove("is-active", "is-dimmed");
  });
}

function toggleHabitHighlight(habitId) {
  if (activeHighlightedHabitId === habitId) {
    clearHabitHighlight();
  } else {
    setHabitHighlight(habitId);
  }
}

// ─── DOM Building (Safe, createElementNS & textContent) ────────────

function createBrainSvgElement() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 440 320");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "auto");
  svg.setAttribute("role", "img");
  svg.setAttribute("class", "brain-svg");

  const defs = document.createElementNS(SVG_NS, "defs");

  const filter = document.createElementNS(SVG_NS, "filter");
  filter.setAttribute("id", "brain-neural-glow");
  filter.setAttribute("x", "-40%");
  filter.setAttribute("y", "-40%");
  filter.setAttribute("width", "180%");
  filter.setAttribute("height", "180%");

  const feBlur = document.createElementNS(SVG_NS, "feGaussianBlur");
  feBlur.setAttribute("stdDeviation", "3");
  feBlur.setAttribute("result", "blur");

  const feMerge = document.createElementNS(SVG_NS, "feMerge");
  const feNode1 = document.createElementNS(SVG_NS, "feMergeNode");
  feNode1.setAttribute("in", "blur");
  const feNode2 = document.createElementNS(SVG_NS, "feMergeNode");
  feNode2.setAttribute("in", "SourceGraphic");

  feMerge.appendChild(feNode1);
  feMerge.appendChild(feNode2);
  filter.appendChild(feBlur);
  filter.appendChild(feMerge);
  defs.appendChild(filter);

  const clipPath = document.createElementNS(SVG_NS, "clipPath");
  clipPath.setAttribute("id", "brain-cortex-clip");

  const clipPathShape = document.createElementNS(SVG_NS, "path");
  clipPathShape.setAttribute("d", BRAIN_OUTLINE_PATH);
  clipPath.appendChild(clipPathShape);
  defs.appendChild(clipPath);

  svg.appendChild(defs);

  const outlinePath = document.createElementNS(SVG_NS, "path");
  outlinePath.setAttribute("d", BRAIN_OUTLINE_PATH);
  outlinePath.setAttribute("class", "brain-cortex-outline");
  svg.appendChild(outlinePath);

  const foldsGroup = document.createElementNS(SVG_NS, "g");
  foldsGroup.setAttribute("class", "brain-cortex-folds");
  for (const foldD of BRAIN_INTERNAL_FOLDS) {
    const foldPath = document.createElementNS(SVG_NS, "path");
    foldPath.setAttribute("d", foldD);
    foldsGroup.appendChild(foldPath);
  }
  svg.appendChild(foldsGroup);

  const pathwaysContainer = document.createElementNS(SVG_NS, "g");
  pathwaysContainer.setAttribute("clip-path", "url(#brain-cortex-clip)");
  pathwaysContainer.setAttribute("class", "brain-pathways-container");
  svg.appendChild(pathwaysContainer);

  return { svg, pathwaysContainer };
}

function createPathwayGroup(habit, habitIndex, streak, color, totalHabits) {
  const intensity = streakToIntensity(streak);
  const style = intensityToStyle(intensity);
  const data = generatePathwayData(habit.id, habitIndex, streak, totalHabits);

  const group = document.createElementNS(SVG_NS, "g");
  group.setAttribute("class", "neural-pathway-group" + (style.glow ? " is-glowing" : ""));
  group.setAttribute("data-habit-id", habit.id);
  group.style.opacity = style.opacity;

  // Main axon pathway
  const mainPath = document.createElementNS(SVG_NS, "path");
  mainPath.setAttribute("d", data.mainPathD);
  mainPath.setAttribute("class", "neural-line neural-main");
  mainPath.setAttribute("stroke", color);
  mainPath.setAttribute("stroke-width", String(style.strokeWidth));
  mainPath.setAttribute("stroke-linecap", "round");
  mainPath.setAttribute("stroke-linejoin", "round");
  mainPath.setAttribute("fill", "none");
  if (style.glow) {
    mainPath.setAttribute("filter", "url(#brain-neural-glow)");
  }
  group.appendChild(mainPath);

  // Dendrite branches
  for (const branchD of data.branches) {
    const branchPath = document.createElementNS(SVG_NS, "path");
    branchPath.setAttribute("d", branchD);
    branchPath.setAttribute("class", "neural-line neural-branch");
    branchPath.setAttribute("stroke", color);
    branchPath.setAttribute("stroke-width", String(Math.max(1, style.strokeWidth * 0.75)));
    branchPath.setAttribute("stroke-linecap", "round");
    branchPath.setAttribute("stroke-linejoin", "round");
    branchPath.setAttribute("fill", "none");
    if (style.glow) {
      branchPath.setAttribute("filter", "url(#brain-neural-glow)");
    }
    group.appendChild(branchPath);
  }

  // Synapse nodes / terminal dots
  const nodeRadius = Math.max(2, style.strokeWidth * 0.9);
  for (const node of data.nodes) {
    const circle = document.createElementNS(SVG_NS, "circle");
    circle.setAttribute("cx", node.x.toFixed(1));
    circle.setAttribute("cy", node.y.toFixed(1));
    circle.setAttribute("r", nodeRadius.toFixed(1));
    circle.setAttribute("fill", color);
    circle.setAttribute(
      "class",
      "neural-node" + (style.glow ? " synapse-pulse" : "")
    );
    if (style.glow) {
      circle.setAttribute("filter", "url(#brain-neural-glow)");
    }
    group.appendChild(circle);
  }

  return group;
}

function createLegendRow(habit, streak, color) {
  const row = document.createElement("div");
  row.className = "brain-legend-row";
  row.setAttribute("role", "button");
  row.setAttribute("tabindex", "0");
  row.setAttribute("data-habit-id", habit.id);
  row.setAttribute(
    "aria-label",
    `${habit.name}, current streak ${streak} ${streak === 1 ? "day" : "days"}`
  );

  const dot = document.createElement("span");
  dot.className = "brain-legend-dot";
  dot.style.backgroundColor = color;

  const nameEl = document.createElement("span");
  nameEl.className = "brain-legend-name";
  nameEl.textContent = habit.name;

  const streakEl = document.createElement("span");
  streakEl.className = "brain-legend-streak";
  streakEl.textContent = String(streak);
  if (streak >= BRAIN_CONFIG.STREAK_MAX) {
    streakEl.title = "Fully lit (100+ days)";
  }

  row.appendChild(dot);
  row.appendChild(nameEl);
  row.appendChild(streakEl);

  row.addEventListener("mouseenter", () => setHabitHighlight(habit.id));
  row.addEventListener("mouseleave", () => clearHabitHighlight());
  row.addEventListener("click", () => toggleHabitHighlight(habit.id));
  row.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleHabitHighlight(habit.id);
    }
  });

  return row;
}

// ─── Entry Point ───────────────────────────────────────────────────

/**
 * Render the Brain visualization and habit pathway legend.
 *
 * @param {Array<{ id: string, name: string, archived?: boolean }>} habits
 * @param {Map<string, { current: number, best: number }>} streaksByHabitId
 */
function renderBrain(habits, streaksByHabitId) {
  try {
    const svgWrap = document.getElementById("brain-svg-container");
    const legendWrap = document.getElementById("brain-legend");
    const emptyStateEl = document.getElementById("brain-empty-state");

    if (!svgWrap || !legendWrap) {
      console.warn("Brain DOM containers not found; skipping renderBrain.");
      return;
    }

    svgWrap.innerHTML = "";
    legendWrap.innerHTML = "";
    clearHabitHighlight();

    const activeHabits = (habits || []).filter(h => !h.archived);
    const { svg, pathwaysContainer } = createBrainSvgElement();

    if (activeHabits.length === 0) {
      svg.setAttribute("aria-label", "Lateral brain visualization outline. Add a habit to start growing pathways.");
      svgWrap.appendChild(svg);
      if (emptyStateEl) {
        emptyStateEl.style.display = "block";
      }
      return;
    }

    if (emptyStateEl) {
      emptyStateEl.style.display = "none";
    }

    svg.setAttribute(
      "aria-label",
      `Lateral brain view with ${activeHabits.length} ${activeHabits.length === 1 ? "habit pathway" : "habit pathways"}`
    );

    const colorMap = assignHabitColors(activeHabits);

    activeHabits.forEach((habit, index) => {
      const streakInfo = streaksByHabitId
        ? streaksByHabitId.get(habit.id) || { current: 0, best: 0 }
        : { current: 0, best: 0 };
      const currentStreak = Math.max(0, streakInfo.current || 0);
      const color = colorMap.get(habit.id) || BRAIN_PALETTE[0];

      const pathwayGroup = createPathwayGroup(
        habit,
        index,
        currentStreak,
        color,
        activeHabits.length
      );
      pathwaysContainer.appendChild(pathwayGroup);

      const legendRow = createLegendRow(habit, currentStreak, color);
      legendWrap.appendChild(legendRow);
    });

    svgWrap.appendChild(svg);
  } catch (err) {
    console.error("renderBrain error:", err);
  }
}
