"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../assets/thirteenth.js");

const P = (pesos) => BigInt(Math.round(pesos * 100)); // pesos -> centavos, for readable fixtures
const D = T.parseDate;

function params(over) {
  const text = Object.assign(T.defaultParamText(2026), over || {});
  const { params, errors } = T.parseParams(text, 2026);
  assert.deepEqual(errors, [], "fixture params must parse");
  return params;
}
function emp(over) {
  return Object.assign({
    rankAndFile: true, monthly: P(20000), hired: null, separated: null,
    basicOverride: null, unpaid: 0n, otherBenefits: 0n, advance: 0n
  }, over || {});
}

// ---------- money and rounding ----------

test("parseMoney: blank is zero, commas allowed, junk and negatives rejected", () => {
  assert.equal(T.parseMoney(""), 0n);
  assert.equal(T.parseMoney("  "), 0n);
  assert.equal(T.parseMoney("20000"), 2000000n);
  assert.equal(T.parseMoney("20,000.50"), 2000050n);
  assert.equal(T.parseMoney(".5"), 50n);
  assert.equal(T.parseMoney("20000.555"), 2000056n); // third decimal rounds half-up
  assert.equal(T.parseMoney("20000.554"), 2000055n);
  assert.equal(T.parseMoney("-5"), null);
  assert.equal(T.parseMoney("abc"), null);
  assert.equal(T.parseMoney("1e5"), null);
  assert.equal(T.parseMoney("9".repeat(20)), null); // absurd amount
});

test("divRound rounds half-up and refuses a bad divisor", () => {
  assert.equal(T.divRound(10n, 4n), 3n);  // 2.5 -> 3
  assert.equal(T.divRound(9n, 4n), 2n);   // 2.25 -> 2
  assert.equal(T.divRound(11n, 4n), 3n);  // 2.75 -> 3
  assert.equal(T.divRound(0n, 12n), 0n);
  assert.throws(() => T.divRound(5n, 0n), RangeError);
  assert.throws(() => T.divRound(-5n, 2n), RangeError);
});

test("formatPHP groups thousands and keeps two decimals", () => {
  assert.equal(T.formatPHP(2000000n), "₱20,000.00");
  assert.equal(T.formatPHP(1416667n), "₱14,166.67");
  assert.equal(T.formatPHP(5n), "₱0.05");
  assert.equal(T.formatPHP(-250050n), "-₱2,500.50");
  assert.equal(T.formatPHP(1416667n, true), "14166.67"); // CSV form: no symbol, no commas
});

test("formatMonths shows three decimals", () => {
  assert.equal(T.formatMonths(12000n), "12.000");
  assert.equal(T.formatMonths(8500n), "8.500");
  assert.equal(T.formatMonths(710n), "0.710");
});

// ---------- dates ----------

test("leap years and month lengths", () => {
  assert.equal(T.isLeap(2024), true);
  assert.equal(T.isLeap(2026), false);
  assert.equal(T.isLeap(2000), true);
  assert.equal(T.isLeap(1900), false);
  assert.equal(T.daysInMonth(2024, 2), 29);
  assert.equal(T.daysInMonth(2026, 2), 28);
  assert.equal(T.daysInMonth(2026, 4), 30);
  assert.equal(T.daysInMonth(2026, 12), 31);
});

test("parseDate accepts only real ISO dates", () => {
  assert.deepEqual(D("2026-04-01"), { y: 2026, m: 4, d: 1 });
  assert.equal(D(""), null);
  assert.equal(D("2026-02-30"), null);
  assert.equal(D("2026-13-01"), null);
  assert.equal(D("2026-4-1"), null);
  assert.equal(D("01/04/2026"), null);
  assert.deepEqual(D("2024-02-29"), { y: 2024, m: 2, d: 29 });
  assert.equal(D("2026-02-29"), null);
});

test("dayNumber and daysBetween count calendar days", () => {
  assert.equal(T.dayNumber(D("1970-01-01")), 0);
  assert.equal(T.dayNumber(D("2000-03-01")), 11017);
  assert.equal(T.daysBetween(D("2026-12-01"), D("2026-12-24")), 23);
  assert.equal(T.daysBetween(D("2026-12-24"), D("2026-12-01")), -23);
  assert.equal(T.daysBetween(D("2024-02-28"), D("2024-03-01")), 2); // leap day counted
});

test("daysInMonthWorked clips the employment span to one month", () => {
  const jan1 = D("2026-01-01"), dec31 = D("2026-12-31");
  assert.equal(T.daysInMonthWorked(2026, 2, jan1, dec31), 28);
  assert.equal(T.daysInMonthWorked(2026, 4, D("2026-04-16"), dec31), 15);
  assert.equal(T.daysInMonthWorked(2026, 4, jan1, D("2026-04-16")), 16);
  assert.equal(T.daysInMonthWorked(2026, 4, D("2026-05-01"), dec31), 0);
  assert.equal(T.daysInMonthWorked(2026, 4, D("2026-04-10"), D("2026-04-10")), 1);
});

// ---------- the 13th-month computation ----------

test("full-year employee gets one month of basic pay", () => {
  const r = T.computeEmployee(emp(), params());
  assert.equal(r.monthsMilli, 12000n);
  assert.equal(r.days, 365);
  assert.equal(r.basicEarned, P(240000));
  assert.equal(r.thirteenth, P(20000));
  assert.equal(r.due, P(20000));
  assert.equal(r.net, P(20000));
  assert.equal(r.covered, true);
  assert.equal(T.statusText(r), "Covered · full year");
});

test("the 12 monthly slices add back to exactly 12 months of basic pay", () => {
  // Odd salary, leap year: per-month rounding must not leak a centavo.
  const p = params();
  p.year = 2024;
  const r = T.computeEmployee(emp({ monthly: P(17333.33) }), p);
  assert.equal(r.days, 366);
  assert.equal(r.basicEarned, P(17333.33) * 12n);
  assert.equal(r.thirteenth, P(17333.33));
});

test("mid-year joiner is pro-rated by whole months", () => {
  const r = T.computeEmployee(emp({ hired: D("2026-04-01") }), params());
  assert.equal(r.monthsMilli, 9000n);           // April to December
  assert.equal(r.basicEarned, P(180000));
  assert.equal(r.thirteenth, P(15000));
  assert.equal(T.statusText(r), "Covered · 9.000 months");
});

test("mid-month joiner is pro-rated by the days of that month", () => {
  const r = T.computeEmployee(emp({ hired: D("2026-04-16") }), params());
  assert.equal(r.monthsMilli, 8500n);           // 15 of April's 30 days + 8 whole months
  assert.equal(r.basicEarned, P(170000));
  assert.equal(r.thirteenth, 1416667n);          // 170,000 / 12 = 14,166.666... -> 14,166.67
});

test("leaver is pro-rated to the separation date", () => {
  const r = T.computeEmployee(emp({ separated: D("2026-06-30") }), params());
  assert.equal(r.monthsMilli, 6000n);
  assert.equal(r.thirteenth, P(10000));
  assert.equal(r.covered, true);
});

test("joiner and leaver inside the same year", () => {
  const r = T.computeEmployee(emp({ hired: D("2026-03-01"), separated: D("2026-08-15") }), params());
  assert.equal(r.days, 31 + 30 + 31 + 30 + 31 + 15);
  assert.equal(r.monthsMilli, 1000n * 5n + 484n); // 15/31 of August rounds to 0.484
  assert.equal(r.basicEarned, P(100000) + T.divRound(P(20000) * 15n, 31n));
});

test("dates outside the calendar year fall away", () => {
  const p = params();
  const before = T.computeEmployee(emp({ hired: D("2020-01-01") }), p);
  assert.equal(before.monthsMilli, 12000n);     // hired years ago: still a full year
  const left = T.computeEmployee(emp({ separated: D("2025-11-30") }), p);
  assert.equal(left.reason, "not-employed");
  assert.equal(left.due, 0n);
  assert.equal(left.monthsMilli, 0n);
  assert.equal(T.statusText(left), "Not employed in the year");
  const later = T.computeEmployee(emp({ hired: D("2027-02-01") }), p);
  assert.equal(later.reason, "not-employed");
  const sameDay = T.computeEmployee(emp({ hired: D("2026-12-31"), separated: D("2026-12-31") }), p);
  assert.equal(sameDay.days, 1);
  assert.equal(sameDay.reason, "short-service");
});

test("under the minimum service is computed but not due", () => {
  const r = T.computeEmployee(emp({ hired: D("2026-12-10") }), params());
  assert.equal(r.monthsMilli, 710n);            // 22 of December's 31 days
  assert.ok(r.thirteenth > 0n);                 // the working is still shown
  assert.equal(r.due, 0n);
  assert.equal(r.covered, false);
  assert.equal(T.statusText(r), "Under the minimum service · 0.710 months");
  // a whole December is exactly one month, so it qualifies
  const dec = T.computeEmployee(emp({ hired: D("2026-12-01") }), params());
  assert.equal(dec.monthsMilli, 1000n);
  assert.equal(dec.covered, true);
  // and the bar itself is editable
  const relaxed = T.computeEmployee(emp({ hired: D("2026-12-10") }), params({ minMonths: "0.5" }));
  assert.equal(relaxed.covered, true);
});

test("managerial staff are outside PD 851 but stay in the register", () => {
  const r = T.computeEmployee(emp({ rankAndFile: false }), params());
  assert.equal(r.basicEarned, P(240000));
  assert.equal(r.thirteenth, P(20000));
  assert.equal(r.due, 0n);
  assert.equal(r.reason, "managerial");
});

test("no-pay deductions come off basic pay and never push it negative", () => {
  const p = params();
  const r = T.computeEmployee(emp({ unpaid: P(12000) }), p);
  assert.equal(r.basicNet, P(228000));
  assert.equal(r.thirteenth, P(19000));
  const over = T.computeEmployee(emp({ unpaid: P(999999) }), p);
  assert.equal(over.unpaid, P(240000));
  assert.equal(over.basicNet, 0n);
  assert.equal(over.thirteenth, 0n);
});

test("a payroll total overrides the computed basic pay", () => {
  const r = T.computeEmployee(emp({ hired: D("2026-04-01"), basicOverride: P(195500) }), params());
  assert.equal(r.basicComputed, P(180000));     // what the dates imply
  assert.equal(r.basicEarned, P(195500));       // what payroll says
  assert.equal(r.thirteenth, 1629167n);         // 195,500 / 12 = 16,291.666... -> 16,291.67
  assert.equal(r.monthsMilli, 9000n);           // the span is still reported
  const zero = T.computeEmployee(emp({ basicOverride: 0n }), params());
  assert.equal(zero.basicEarned, 0n);           // an explicit zero is honoured, not ignored
});

test("an advance already released is netted off, even past the amount due", () => {
  const r = T.computeEmployee(emp({ advance: P(8000) }), params());
  assert.equal(r.due, P(20000));
  assert.equal(r.net, P(12000));
  const over = T.computeEmployee(emp({ advance: P(25000) }), params());
  assert.equal(over.net, P(-5000));
});

test("the tax-exempt ceiling applies to the 13th month plus other benefits", () => {
  const p = params();
  const under = T.computeEmployee(emp({ monthly: P(20000) }), p);
  assert.equal(under.taxable, 0n);
  const big = T.computeEmployee(emp({ monthly: P(95000) }), p);
  assert.equal(big.due, P(95000));
  assert.equal(big.taxable, P(5000));
  const withBonus = T.computeEmployee(emp({ monthly: P(85000), otherBenefits: P(20000) }), p);
  assert.equal(withBonus.taxable, P(15000));
  const moved = T.computeEmployee(emp({ monthly: P(95000) }), params({ taxCeiling: "100,000" }));
  assert.equal(moved.taxable, 0n);
});

test("a changed divisor changes every figure", () => {
  const r = T.computeEmployee(emp(), params({ divisor: "24" }));
  assert.equal(r.thirteenth, P(10000));
});

// ---------- register totals, parameters, CSV ----------

test("summarize adds the register up", () => {
  const p = params();
  const rows = [
    T.computeEmployee(emp({ monthly: P(20000) }), p),                          // 20,000
    T.computeEmployee(emp({ monthly: P(18000), hired: D("2026-04-01") }), p),  // 13,500, pro-rated
    T.computeEmployee(emp({ monthly: P(65000), rankAndFile: false }), p),      // not covered
    T.computeEmployee(emp({ monthly: P(20000), advance: P(5000) }), p)         // 20,000 less 5,000
  ];
  const t = T.summarize(rows);
  assert.equal(t.headcount, 4);
  assert.equal(t.covered, 3);
  assert.equal(t.prorated, 1);
  assert.equal(t.due, P(53500));
  assert.equal(t.advance, P(5000));
  assert.equal(t.net, P(48500));
  assert.equal(t.taxable, 0n);
  assert.equal(T.summarize([]).due, 0n);
});

test("DOLE's own worked figures for 2026 (Labor Advisory 21, series of 2026) come out the same", () => {
  const p = T.parseParams(T.defaultParamText(2026), 2026).params;
  const due = (basic) => T.formatPHP(T.computeEmployee({
    rankAndFile: true, monthly: 0n, hired: null, separated: null, basicOverride: T.parseMoney(basic),
    unpaid: 0n, otherBenefits: 0n, advance: 0n
  }, p).due);
  assert.equal(due("228,010.04"), "₱19,000.84");
  assert.equal(due("120,000.00"), "₱10,000.00"); // piece rate: total earnings
  assert.equal(due("235,560.04"), "₱19,630.00"); // fixed wage, the ₱30,000 commission left out
});

test("a whole calendar month of work qualifies, one day less does not", () => {
  const p = T.parseParams(T.defaultParamText(2026), 2026).params;
  const covered = (hired, separated) => T.computeEmployee({
    rankAndFile: true, monthly: 2000000n, hired: T.parseDate(hired), separated: T.parseDate(separated), basicOverride: null,
    unpaid: 0n, otherBenefits: 0n, advance: 0n
  }, p).covered;
  assert.equal(covered("2026-02-10", "2026-03-09"), true);
  assert.equal(covered("2026-02-10", "2026-03-08"), false);
  assert.equal(covered("2026-12-01", ""), true);
  assert.equal(covered("2026-12-02", ""), false);
  assert.equal(covered("2025-12-10", "2026-01-31"), true); // counted from 1 January
  assert.equal(covered("2025-12-10", "2026-01-30"), false);
  assert.equal(covered("2026-01-31", "2026-02-28"), true);
});

test("a register opened later counts from that day, and an unpaid date is not shown as paid", () => {
  const saved = (paidon) => ({ asof: "2026-12-10", paidon, rules: T.defaultParamText(2026) });
  assert.equal(T.reopen(saved(""), "2026-12-24").asof, "2026-12-24");
  assert.equal(T.reopen(saved("2026-12-24"), "2026-12-22").paidon, "");
  assert.equal(T.reopen(saved("2026-12-24"), "2026-12-24").paidon, "2026-12-24");
  assert.equal(T.reopen(saved("18 December"), "2026-12-22").paidon, "18 December");
});

test("one person on two lines is named, and a line with nothing due is not a worker benefitted", () => {
  assert.deepEqual(T.listedTwice(["Ana Reyes", "ana  reyes.", "", "", "Ben Cruz", "Ana Reyes"]), ["ana  reyes."]);
  const r = (due) => ({ covered: true, monthsMilli: 12000n, basicNet: 0n, due, advance: 0n, net: due, taxable: 0n });
  assert.equal(T.summarize([r(100n), r(0n)]).benefitted, 1);
});

test("the DOLE report is filed online, and only a published date reads as confirmed", () => {
  const d = (y) => T.parseDate(T.defaultParamText(y).reportBy);
  assert.equal(T.reportLabel(2025, d(2025)), "Report online at reports.dole.gov.ph on or before");
  assert.match(T.reportLabel(2026, d(2026)), /reports\.dole\.gov\.ph.*expected.*not confirmed/);
  // A date the user typed from a DOLE notice is theirs, not our guess.
  assert.doesNotMatch(T.reportLabel(2026, T.parseDate("2027-01-20")), /expected/);
  assert.match(T.PARAM_FIELDS.find((f) => f.key === "reportBy").hint, /online at reports\.dole\.gov\.ph/);
});

test("parseParams reports every bad field and blocks the result", () => {
  const bad = T.parseParams({ divisor: "0", minMonths: "x", taxCeiling: "-1", payBy: "24-12-2026", reportBy: "" }, 2026);
  assert.equal(bad.params, null);
  assert.equal(bad.errors.length, 5);
  const good = T.parseParams(T.defaultParamText(2026), 2026);
  assert.deepEqual(good.errors, []);
  assert.equal(good.params.divisor, 12n);
  assert.equal(good.params.taxCeiling, P(90000));
  assert.deepEqual(good.params.payBy, { y: 2026, m: 12, d: 24 });
  assert.deepEqual(good.params.reportBy, { y: 2027, m: 1, d: 15 });
});

test("csv quotes separators and defuses spreadsheet formulas", () => {
  assert.equal(T.csv([["a", "b"], ["1", "2"]]), "a,b\n1,2\n");
  assert.equal(T.csv([["Santos, Ana"]]), '"Santos, Ana"\n');
  assert.equal(T.csv([['He said "hi"']]), '"He said ""hi"""\n');
  assert.equal(T.csv([["=cmd()"]]), "'=cmd()\n");
  assert.equal(T.csv([["-5000.00"]]), "-5000.00\n"); // a negative amount is not a formula
});
