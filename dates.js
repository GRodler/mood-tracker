// ─── dates.js ────────────────────────────────────────────────────────
// Shared date utilities for formatting, parsing, shifting days, and labels.
// All calculations use local dates to avoid timezone and DST offset bugs.
// ─────────────────────────────────────────────────────────────────────

/**
 * Format a Date object to "YYYY-MM-DD" in the local timezone.
 *
 * @param {Date} d
 * @returns {string}
 */
function formatLocalDate(d) {
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, "0");
  const dd   = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Return today's date as an ISO date string (YYYY-MM-DD) in the local timezone.
 *
 * @returns {string}
 */
function todayISO() {
  return formatLocalDate(new Date());
}

/**
 * Parse an ISO date string "YYYY-MM-DD" into a local midnight Date object.
 *
 * @param {string} isoStr
 * @returns {Date}
 */
function parseLocalDate(isoStr) {
  const [y, m, d] = isoStr.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Shift a Date object by a given number of days.
 *
 * @param {Date} d
 * @param {number} offsetDays
 * @returns {Date}
 */
function shiftLocalDate(d, offsetDays) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offsetDays);
}

/**
 * Format an ISO date string like "2026-10-25" to a short display label like "25 Oct".
 *
 * @param {string} isoStr
 * @returns {string}
 */
function shortDate(isoStr) {
  const d = new Date(isoStr + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Format an ISO date string like "2026-10-25" to a full display label like "25 Oct 2026".
 *
 * @param {string} isoStr
 * @returns {string}
 */
function longDate(isoStr) {
  const d = new Date(isoStr + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Aliases for compatibility
const toLocalISO = formatLocalDate;
const formatLocalDateStr = formatLocalDate;
const parseLocal = parseLocalDate;
const shift = shiftLocalDate;

// Export for Node/CommonJS test runners if present
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    formatLocalDate,
    todayISO,
    parseLocalDate,
    shiftLocalDate,
    shortDate,
    longDate,
    toLocalISO,
    formatLocalDateStr,
    parseLocal,
    shift,
  };
}
