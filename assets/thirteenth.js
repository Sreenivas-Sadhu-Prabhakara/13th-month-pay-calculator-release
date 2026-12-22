/* 13th-month pay (PD 851) — pure logic, no DOM, no network.
   Money is BigInt centavos; months credited are BigInt thousandths of a month.
   Every division is rounded half-up to the last unit, so the register adds up
   exactly. Works as a browser global (window.Thirteenth) and a CommonJS module. */
(function (root) {
  "use strict";

  var MILLI = 1000n;          // thousandths of a month
  var MAX_MONEY = 10n ** 14n; // 1 trillion pesos: far beyond any MSME payroll

  // ---------- numbers ----------

  // Non-negative decimal text -> BigInt with `dp` decimals. "" -> 0n.
  // Invalid, negative or absurd -> null. Commas and spaces ignored; extra digits round half-up.
  function parseScaled(text, dp) {
    var t = String(text == null ? "" : text).trim().replace(/[, ]/g, "");
    if (t === "") return 0n;
    var m = /^(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[1] === "" && !m[2])) return null;
    var frac = m[2] || "";
    var v = BigInt((m[1] || "0") + (frac + "0".repeat(dp)).slice(0, dp));
    if (frac.length > dp && frac.charCodeAt(dp) >= 53) v += 1n; // '5'..'9' rounds up
    return v > MAX_MONEY * 100n ? null : v;
  }
  function parseMoney(t) { return parseScaled(t, 2); }   // pesos -> centavos
  function parseMonths(t) { return parseScaled(t, 3); }  // months -> thousandths

  // Integer division rounded half-up; n >= 0, d > 0.
  function divRound(n, d) {
    if (d <= 0n || n < 0n) throw new RangeError("divRound: needs n >= 0 and d > 0");
    return (n * 2n + d) / (2n * d);
  }

  // Centavos -> "₱12,345.67"; plain = "12345.67" (for CSV).
  function formatPHP(c, plain) {
    var neg = c < 0n, a = neg ? -c : c;
    var whole = (a / 100n).toString(), frac = (a % 100n).toString().padStart(2, "0");
    if (!plain) whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + (plain ? "" : "₱") + whole + "." + frac;
  }
  // 9000n -> "9.000"
  function formatMonths(milli) {
    return (milli / MILLI).toString() + "." + (milli % MILLI).toString().padStart(3, "0");
  }

  // ---------- dates (plain civil dates; no Date object, no timezone) ----------

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function daysInMonth(y, m) {
    if (m === 2) return isLeap(y) ? 29 : 28;
    return (m === 4 || m === 6 || m === 9 || m === 11) ? 30 : 31;
  }
  // "2026-04-01" -> {y,m,d}. Anything else, including "" and 31 April, -> null.
  function parseDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text == null ? "" : text).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
    return { y: y, m: mo, d: d };
  }
  function formatDate(a) {
    return a.y + "-" + String(a.m).padStart(2, "0") + "-" + String(a.d).padStart(2, "0");
  }
  function cmpDate(a, b) { return (a.y - b.y) || (a.m - b.m) || (a.d - b.d); }
  // Days since 1970-01-01 (Howard Hinnant's days_from_civil).
  function dayNumber(a) {
    var y = a.y - (a.m <= 2 ? 1 : 0);
    var era = Math.floor(y / 400);
    var yoe = y - era * 400;
    var doy = Math.floor((153 * (a.m + (a.m > 2 ? -3 : 9)) + 2) / 5) + a.d - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }
  function daysBetween(from, to) { return dayNumber(to) - dayNumber(from); }

  // Days of `year`'s month `m` that fall inside [start, end] (both inclusive).
  function daysInMonthWorked(year, m, start, end) {
    var first = { y: year, m: m, d: 1 };
    var last = { y: year, m: m, d: daysInMonth(year, m) };
    var from = cmpDate(start, first) > 0 ? start : first;
    var to = cmpDate(end, last) < 0 ? end : last;
    if (from.y !== year || to.y !== year || from.m !== m || to.m !== m) return 0;
    return to.d >= from.d ? to.d - from.d + 1 : 0;
  }

  // Whole calendar months from start to end, both inclusive: 10 February to 9 March is one.
  function wholeMonths(start, end) {
    var last = end.d === daysInMonth(end.y, end.m);
    var n = (end.y - start.y) * 12 + end.m - start.m + (last ? 1 : 0);
    return (last ? 1 : end.d + 1) >= start.d ? n : n - 1;
  }

  // ---------- rules and ceilings (defaults the user can edit) ----------

  // The report of compliance goes in online, not on a paper form: Labor Advisory No. 16, series of 2025,
  // reproduced at https://www.grantthornton.com.ph/technical-alerts/outsourcing-alert/2025/guidelines-on-the-payment-of-13th-month-pay/
  // It set 15 January 2026 for 2025 pay. No date had been found for 2026 pay by 22 December 2026, so 15 January
  // is only the expected date for any year not listed here.
  var DOLE_PORTAL = "reports.dole.gov.ph";
  var CONFIRMED_REPORT_DATES = { 2025: "2026-01-15" };

  // What to print beside the report date `by` ({y,m,d}) for pay of `year`.
  function reportLabel(year, by) {
    var label = "Report online at " + DOLE_PORTAL + " on or before";
    var assumed = !CONFIRMED_REPORT_DATES[year] && formatDate(by) === defaultParamText(year).reportBy;
    return assumed ? label + " (expected from last cycle's date, not confirmed: check the portal or your DOLE Regional Office)" : label;
  }

  // Every one of these is shown in an editable field marked "verify against the
  // current circular". They are starting points, not a statement of today's law.
  function defaultParamText(year) {
    return {
      divisor: "12",
      minMonths: "1",
      taxCeiling: "90,000",
      payBy: year + "-12-24",
      reportBy: (year + 1) + "-01-15"
    };
  }
  var PARAM_FIELDS = [
    { key: "divisor", kind: "count", label: "Divide total basic pay by", hint: "PD 851 sets the minimum at one twelfth" },
    { key: "minMonths", kind: "months", label: "Least months worked to qualify", hint: "PD 851: at least one month in the calendar year" },
    { key: "taxCeiling", kind: "money", label: "Tax-exempt ceiling, 13th month + other benefits ₱", hint: "the yearly total above which the excess is taxable" },
    { key: "payBy", kind: "date", label: "Pay on or before", hint: "the statutory deadline for the calendar year" },
    { key: "reportBy", kind: "date", label: "File the DOLE report on or before", hint: "online at " + DOLE_PORTAL + ". Last cycle's deadline was 15 January 2026; check the portal for this one" }
  ];

  // Text -> usable parameters. Returns { params, errors }; params is null when errors exist.
  function parseParams(text, year) {
    var errors = [], p = {};
    var divisor = parseScaled(text.divisor, 0);
    if (divisor == null || divisor < 1n) errors.push("Divide total basic pay by: enter a whole number of 1 or more (PD 851 uses 12).");
    else p.divisor = divisor;
    var minMonths = parseMonths(text.minMonths);
    if (minMonths == null || minMonths > 12000n) errors.push("Least months worked to qualify: enter 0 to 12.");
    else p.minMonths = minMonths;
    var ceiling = parseMoney(text.taxCeiling);
    if (ceiling == null) errors.push("Tax-exempt ceiling: enter an amount in pesos, like 90,000.");
    else p.taxCeiling = ceiling;
    ["payBy", "reportBy"].forEach(function (k) {
      var d = parseDate(text[k]);
      if (!d) errors.push((k === "payBy" ? "Pay on or before" : "File the DOLE report on or before") + ": enter a date as YYYY-MM-DD.");
      else p[k] = d;
    });
    p.year = year;
    return { params: errors.length ? null : p, errors: errors };
  }

  // ---------- the computation ----------

  // e: { rankAndFile, monthly, hired, separated, basicOverride, unpaid, otherBenefits, advance }
  //    monthly/unpaid/otherBenefits/advance are BigInt centavos; basicOverride is
  //    BigInt centavos or null; hired/separated are {y,m,d} or null (open-ended).
  // Returns the full working for one employee, so the register can show every step.
  function computeEmployee(e, p) {
    var jan1 = { y: p.year, m: 1, d: 1 };
    var dec31 = { y: p.year, m: 12, d: 31 };
    var start = e.hired && cmpDate(e.hired, jan1) > 0 ? e.hired : jan1;
    var end = e.separated && cmpDate(e.separated, dec31) < 0 ? e.separated : dec31;

    var months = [], days = 0, basicComputed = 0n, monthsMilli = 0n;
    var employed = cmpDate(start, end) <= 0;
    for (var m = 1; m <= 12; m++) {
      var dim = daysInMonth(p.year, m);
      var worked = employed ? daysInMonthWorked(p.year, m, start, end) : 0;
      months.push({ month: m, days: worked, of: dim });
      days += worked;
      basicComputed += divRound(e.monthly * BigInt(worked), BigInt(dim));
      monthsMilli += divRound(BigInt(worked) * MILLI, BigInt(dim));
    }

    var basicEarned = e.basicOverride == null ? basicComputed : e.basicOverride;
    var unpaid = e.unpaid > basicEarned ? basicEarned : e.unpaid; // never drive basic pay negative
    var basicNet = basicEarned - unpaid;
    var thirteenth = divRound(basicNet, p.divisor);

    var reason = "";
    if (!employed) reason = "not-employed";
    else if (!e.rankAndFile) reason = "managerial";
    // 10 February to 9 March is a month of work although 19/28 + 9/31 adds up to only 0.969.
    else if (monthsMilli < p.minMonths && BigInt(wholeMonths(start, end)) * MILLI < p.minMonths) reason = "short-service";
    var covered = reason === "";

    var due = covered ? thirteenth : 0n;
    var net = due - e.advance;
    var benefits = due + e.otherBenefits;
    var taxable = benefits > p.taxCeiling ? benefits - p.taxCeiling : 0n;

    return {
      months: months, days: days, monthsMilli: monthsMilli,
      basicComputed: basicComputed, basicEarned: basicEarned, unpaid: unpaid, basicNet: basicNet,
      thirteenth: thirteenth, covered: covered, reason: reason,
      due: due, advance: e.advance, net: net, taxable: taxable,
      start: employed ? start : null, end: employed ? end : null
    };
  }

  var REASON_TEXT = {
    "": "Covered",
    "managerial": "Managerial — outside PD 851",
    "short-service": "Under the minimum service",
    "not-employed": "Not employed in the year"
  };
  // "Covered · full year" / "Covered · 8.871 months" and the like.
  function statusText(r) {
    var base = REASON_TEXT[r.reason];
    if (r.reason === "not-employed") return base;
    var span = r.monthsMilli >= 12000n ? "full year" : formatMonths(r.monthsMilli) + " months";
    return base + " · " + span;
  }

  // A saved register as it should look when it is opened on `today` (YYYY-MM-DD). The saved "today" is
  // dropped: an old one shows days left after the deadline has passed. Earlier versions filled in the
  // deadline as the date paid; while that day is still to come, nobody has been paid on it.
  function reopen(saved, today) {
    saved.asof = today;
    if (saved.paidon === saved.rules.payBy && saved.paidon > today) saved.paidon = "";
    return saved;
  }

  // Names on more than one line, ignoring case, spaces and punctuation.
  function listedTwice(names) {
    var seen = {}, out = [];
    names.forEach(function (n) {
      var k = n.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
      if (k && seen[k] === 1) out.push(n.trim());
      seen[k] = (seen[k] || 0) + 1;
    });
    return out;
  }

  // Register totals. `rows` are computeEmployee results.
  function summarize(rows) {
    var t = { headcount: rows.length, covered: 0, benefitted: 0, basicNet: 0n, due: 0n, advance: 0n, net: 0n, taxable: 0n, prorated: 0 };
    rows.forEach(function (r) {
      if (r.covered) {
        t.covered++;
        if (r.due > 0n) t.benefitted++;
        if (r.monthsMilli < 12000n) t.prorated++;
      }
      t.basicNet += r.basicNet;
      t.due += r.due;
      t.advance += r.advance;
      t.net += r.net;
      t.taxable += r.taxable;
    });
    return t;
  }

  // Rows of cells -> CSV text. Text starting with = + - @ gets a leading apostrophe so a
  // spreadsheet does not run an employee name as a formula.
  function csv(rows) {
    return rows.map(function (r) {
      return r.map(function (v) {
        var s = String(v == null ? "" : v);
        if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
        return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\n") + "\n";
  }

  var api = {
    MILLI: MILLI,
    parseMoney: parseMoney, parseMonths: parseMonths, parseScaled: parseScaled, divRound: divRound,
    formatPHP: formatPHP, formatMonths: formatMonths,
    isLeap: isLeap, daysInMonth: daysInMonth, parseDate: parseDate, formatDate: formatDate,
    cmpDate: cmpDate, dayNumber: dayNumber, daysBetween: daysBetween, daysInMonthWorked: daysInMonthWorked,
    wholeMonths: wholeMonths, reopen: reopen, listedTwice: listedTwice,
    defaultParamText: defaultParamText, reportLabel: reportLabel, PARAM_FIELDS: PARAM_FIELDS, parseParams: parseParams,
    computeEmployee: computeEmployee, statusText: statusText, REASON_TEXT: REASON_TEXT,
    summarize: summarize, csv: csv
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Thirteenth = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
