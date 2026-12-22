# 13th-month pay calculator and release register

A single-page tool that works out each employee's **13th-month pay** under **Presidential
Decree No. 851**, pro-rates the mid-year joiners and leavers that cause most of the December
arguments, nets off anything already released, flags the part above the tax-exempt ceiling,
and prints the **payout register** and the figures for the online **DOLE report of compliance**.

Part of the **Open MSME** family of free tools for micro and small businesses in India and
the Philippines. Everything runs in your browser — no accounts, no uploads, no network calls.

**Live:** <https://sreenivas-sadhu-prabhakara.github.io/13th-month-pay-calculator-release/>

## What it does

For each employee you enter the monthly basic pay and, where they did not work the whole
year, the date hired and the date separated. The tool then:

1. Works out **basic pay earned in the calendar year**, one month at a time. A whole month
   counts in full; a partial month counts as that month's days worked over that month's
   length, so 16 April to 31 December is 8.500 months, not "about nine".
2. Deducts any **no-pay** amount (absences without pay) from that base.
3. Divides by twelve to get the **13th-month pay**.
4. Nets off anything **already released** during the year, and says so when an advance was
   larger than the amount finally due.
5. Marks who is **not covered** — managerial staff, and anyone under the qualifying service —
   while still showing the computed figure, because many employers pay them anyway.
6. Adds the **other bonuses** you enter, compares the yearly total against the **tax-exempt
   ceiling**, and shows the excess as taxable compensation.
7. Produces the **payout register** (printable, and downloadable as CSV), a per-employee
   **working** that shows every step, and a **DOLE report of compliance** worksheet with the
   establishment details and the figures to enter online at <https://reports.dole.gov.ph/>.

If payroll already holds the exact basic pay earned — a mid-year raise, a daily-paid worker —
put that figure in **Total basic pay earned** and it is used instead of the dates. For piece-rate
staff it is the year's total earnings. For staff on a fixed wage plus commission it depends on the
year: for 2026 pay DOLE leaves the commission out unless it is part of basic salary; for 2025 pay it
counted it.

The countdown always starts from today's date, not from the day the register was last saved.

Money is held in whole centavos as integers from end to end, so the register adds up exactly;
there is no binary floating point anywhere in the arithmetic.

## Who it's for

Philippine MSME owners and HR or payroll staff who run the 13th month by hand each December
for a handful to a few dozen employees, and who need a register and a compliance report they
can show.

## The rules it implements

| Rule | What the tool does with it |
| --- | --- |
| **Presidential Decree No. 851** (13th Month Pay Law) | Pays rank-and-file employees one twelfth of the basic salary earned in the calendar year |
| **Revised Guidelines on the Implementation of the 13th Month Pay Law** | Pro-rates employees who worked at least one month in the year; keeps overtime, premium pay, night shift differential, holiday pay, allowances and unused-leave conversion out of the base; credits an advance already released |
| **DOLE Labor Advisory No. 21, series of 2026** | For 2026 pay: deadline 24 December 2026, no exemption or deferment, total earnings as the base for piece-rate staff, and commission left out unless it is part of basic salary. Source: [SunStar, 10 November 2026](https://www.sunstar.com.ph/manila/dole-clarifies-13th-month-pay-rules-ensures-workers-receive-rightful-benefits), which prints DOLE's worked figures (the tests use them); "no exemptions or deferments" is from the [Daily Tribune](https://tribune.net.ph/2026/11/09/dole-reminds-employers-of-deadline-for-13th-month-pay). The advisory itself was not read |
| **DOLE Labor Advisory No. 16, series of 2025** | For 2025 pay: fixed wage **and** commission in the base. Source: [Grant Thornton](https://www.grantthornton.com.ph/technical-alerts/outsourcing-alert/2025/guidelines-on-the-payment-of-13th-month-pay/) |
| **DOLE report of compliance** | Lays out the establishment details and the payout figures to enter in the DOLE Online Compliance Portal, <https://reports.dole.gov.ph/>, by the date you set. Source: Labor Advisory No. 16, series of 2025, as [reproduced by Grant Thornton](https://www.grantthornton.com.ph/technical-alerts/outsourcing-alert/2025/guidelines-on-the-payment-of-13th-month-pay/) on 23 December 2025 (read 22 December 2026) |
| **Income-tax exemption for 13th month pay and other benefits**: ₱90,000 a year, [BIR Revenue Regulations No. 11-2018](https://bir-cdn.bir.gov.ph/local/pdf/RR%20No.%2011-2018.pdf), Section 2.78.1(B)(11) | Flags the yearly total above the ceiling you enter as taxable compensation |

Five figures are deliberately left as **editable fields marked "verify against the current
circular"**, because they change and the issuance in force for the year you are paying is the
one that counts:

| Field | Built-in starting point |
| --- | --- |
| Divide total basic pay by | 12 — PD 851 sets the minimum at one twelfth |
| Least months worked to qualify | 1 month in the calendar year. A whole calendar month counts whatever its days, so 10 February to 9 March qualifies |
| Tax-exempt ceiling, 13th month + other benefits | ₱90,000 for the year |
| Pay on or before | 24 December of the year being paid. For 2026: Labor Advisory No. 21, series of 2026, as [reported by the Daily Tribune](https://tribune.net.ph/2026/11/10/dole-issues-13th-month-pay-rules) on 11 November 2026 |
| File the DOLE report on or before | 15 January of the following year. Confirmed only for 2025 pay (15 January 2026, Labor Advisory No. 16, series of 2025). No date or portal notice for 2026 pay was found by 22 December 2026, so the page marks 15 January 2027 as expected: check the portal or your DOLE Regional Office |

No rate, ceiling or date is hard-wired: change one and every figure on the page updates.

## Install and run

It is a static page — no build step, no dependencies, no network calls. Open `index.html`
directly, or serve the folder:

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/13th-month-pay-calculator-release.git
cd 13th-month-pay-calculator-release
python3 -m http.server 8234
```

Then visit <http://localhost:8234/>.

To run the tests for the core logic (Node 18 or newer, no packages to install):

```sh
node --test
```

The arithmetic lives in `assets/thirteenth.js` as pure functions with no DOM and no browser
APIs, so the same file is imported by the test and loaded by the page. `assets/app.js` is only
the wiring. `test/thirteenth.test.cjs` covers the rounding, the calendar maths, pro-ration for
joiners and leavers, the exclusions, the ceiling, the register totals and the CSV escaping.

## Scope and accuracy

This is a working aid for HR and payroll, **not legal or tax advice**, and not a filing.

- It does not submit anything to DOLE or the BIR, reproduce an official form, or compute a
  penalty for late payment.
- A partial month is pro-rated by **calendar days of that month**. If your payroll pro-rates
  by working days, or the employee is daily-paid, enter the actual payroll figure under
  **Total basic pay earned** instead; the dates then serve only as reporting detail.
- It takes your word on what counts as basic pay. It cannot tell an allowance that has been
  integrated into basic salary from one that has not, and it does not read a payroll file.
- A mid-year salary change is not derived from the dates — enter the payroll total. Do not list
  the employee twice: the report would count two people and the ceiling would be tested on each
  line by itself. The page warns when a name appears twice.
- It does not decide who is rank-and-file and who is managerial, and does not handle
  government employees, household workers, employees paid purely on commission,
  boundary or task basis, or a CBA more generous than the law.
- Withholding tax on the taxable excess is not computed; that belongs in the payroll run for
  the month you release it.
- Nothing leaves your device. Names, pay and establishment details are kept in this browser's
  local storage; clearing site data removes them.

Check the current DOLE and BIR issuances, and your accountant, before you release the money or
file the report.

MIT licensed.
