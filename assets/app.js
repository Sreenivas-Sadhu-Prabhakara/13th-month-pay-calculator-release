/* 13th-month pay register — DOM wiring. All arithmetic lives in thirteenth.js. No network. */
(function () {
  "use strict";
  var T = window.Thirteenth;
  var KEY = "omsme-13th-month-v1";
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  var MONEY = [
    { k: "monthly", label: "Monthly basic pay ₱" },
    { k: "basicTotal", label: "Total basic pay earned ₱", hint: "optional — overrides the dates" },
    { k: "unpaid", label: "No-pay days, basic pay lost ₱", hint: "absences without pay" },
    { k: "otherBenefits", label: "Other bonuses this year ₱", hint: "counts towards the ceiling" },
    { k: "advance", label: "Already released ₱", hint: "a mid-year advance" }
  ];
  var ESTAB = ["estab", "nature", "address", "contact", "position", "paidon"];
  var $ = function (id) { return document.getElementById(id); };
  var fmt = T.formatPHP;

  // Element builder: user text only ever goes in through textContent or .value.
  function h(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in attrs || {}) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "value") n.value = attrs[k];
      else if (k === "checked") n.checked = !!attrs[k];
      else if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  // On a phone each row is stacked (tool.css), so every cell carries its column's name.
  function label(table) {
    var heads = table.tHead.rows[0].cells;
    table.querySelectorAll("tbody tr, tfoot tr").forEach(function (r) {
      Array.prototype.forEach.call(r.cells, function (c, i) { c.setAttribute("data-label", heads[i].textContent); });
    });
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  // ---------- persisted state (everything as the text the user typed) ----------

  function blankEmp() {
    return { name: "", rankAndFile: true, hired: "", separated: "", monthly: "", basicTotal: "", unpaid: "", otherBenefits: "", advance: "" };
  }
  function defaults() {
    var year = new Date().getFullYear();
    var S = { year: String(year), asof: todayISO(), rules: T.defaultParamText(year), employees: [blankEmp()] };
    ESTAB.forEach(function (k) { S[k] = ""; });
    return S;
  }
  var S;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked: page still works */ } }
  function who(i) { return S.employees[i].name.trim() || "Employee " + (i + 1); }
  // The year box can be mid-edit ("20"); fall back to this year so nothing crashes.
  function year() {
    var y = parseInt(S.year, 10);
    return (y >= 1900 && y <= 2200) ? y : new Date().getFullYear();
  }

  // ---------- inputs ----------

  function field(label, input, hint) {
    var l = h("label", { for: input.id, text: label });
    if (hint) l.appendChild(h("span", { class: "hint", text: hint }));
    return h("div", { class: "field" }, [l, input]);
  }
  function moneyInput(id, i, key, value) {
    return h("input", { type: "text", inputmode: "decimal", autocomplete: "off", id: id, "data-i": i, "data-k": key, value: value });
  }
  function buildRun() {
    $("year").value = S.year;
    $("asof").value = S.asof;
    ESTAB.forEach(function (k) { $(k).value = S[k]; });
  }
  function buildEmps() {
    var box = clear($("emps"));
    S.employees.forEach(function (e, i) {
      var rf = h("input", { type: "checkbox", id: "e" + i + "-rf", "data-i": i, "data-k": "rankAndFile", checked: e.rankAndFile });
      box.appendChild(h("fieldset", { class: "emp" }, [
        h("legend", { text: "Employee " + (i + 1) }),
        h("div", { class: "rowemp" }, [
          field("Name", h("input", { type: "text", id: "e" + i + "-name", maxlength: "80", autocomplete: "off", "data-i": i, "data-k": "name", value: e.name })),
          field(MONEY[0].label, moneyInput("e" + i + "-monthly", i, "monthly", e.monthly)),
          h("label", { class: "check", for: "e" + i + "-rf" }, [rf, h("span", { text: "Rank-and-file" })]),
          h("button", { type: "button", class: "btn ghost danger", "data-rm": i, "aria-label": "Remove employee " + (i + 1), text: "Remove" })
        ]),
        h("div", { class: "row6" }, [
          field("Date hired", h("input", { type: "date", id: "e" + i + "-hired", "data-i": i, "data-k": "hired", value: e.hired }), "blank: before this year"),
          field("Date separated", h("input", { type: "date", id: "e" + i + "-separated", "data-i": i, "data-k": "separated", value: e.separated }), "blank: still employed")
        ].concat(MONEY.slice(1).map(function (f) {
          return field(f.label, moneyInput("e" + i + "-" + f.k, i, f.k, e[f.k]), f.hint);
        })))
      ]));
    });
    box.querySelectorAll("input[inputmode=decimal]").forEach(markMoney);
    box.querySelectorAll("input[type=date]").forEach(markDate);
  }
  function markMoney(inp) { flag(inp, T.parseMoney(inp.value) == null); }
  function markDate(inp) { flag(inp, inp.value.trim() !== "" && !T.parseDate(inp.value)); }
  function flag(inp, bad) {
    if (bad) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid");
  }
  function buildRules() {
    var box = clear($("rules"));
    T.PARAM_FIELDS.forEach(function (f) {
      var type = f.kind === "date" ? "date" : "text";
      var inp = h("input", { type: type, id: "r-" + f.key, autocomplete: "off", "data-rule": f.key, value: S.rules[f.key] });
      if (type === "text") inp.setAttribute("inputmode", "decimal");
      box.appendChild(field(f.label, inp, f.hint));
    });
  }
  function buildAll() { buildRun(); buildEmps(); buildRules(); render(); }

  // ---------- outputs ----------

  // Typed text -> parsed employees. A bad amount counts as zero and is tallied in `bad`.
  function parsedEmps(bad) {
    function money(t) { var v = T.parseMoney(t); if (v == null) { bad.n++; return 0n; } return v; }
    return S.employees.map(function (e) {
      return {
        rankAndFile: !!e.rankAndFile,
        monthly: money(e.monthly),
        hired: e.hired.trim() === "" ? null : T.parseDate(e.hired),
        separated: e.separated.trim() === "" ? null : T.parseDate(e.separated),
        basicOverride: e.basicTotal.trim() === "" ? null : money(e.basicTotal),
        unpaid: money(e.unpaid),
        otherBenefits: money(e.otherBenefits),
        advance: money(e.advance)
      };
    });
  }
  function tr(cells, cls) {
    return h("tr", { class: cls || null }, cells.map(function (c, i) {
      var num = typeof c === "bigint";
      return h("td", { class: num ? "num" : null, text: num ? fmt(c) : c });
    }));
  }
  function fill(table, rows, foot) {
    var tb = clear(table.tBodies[0]);
    rows.forEach(function (r) { tb.appendChild(r); });
    if (table.tFoot) { clear(table.tFoot); if (foot) table.tFoot.appendChild(foot); }
  }

  var last = null; // latest good computation, reused by the CSV export

  function countdown(p) {
    var asof = T.parseDate(S.asof);
    var by = T.formatDate(p.payBy);
    if (!asof) return { text: "Pay on or before " + by, bad: false };
    var left = T.daysBetween(asof, p.payBy);
    if (left < 0) return { text: by + " — " + (-left) + " day" + (left === -1 ? "" : "s") + " past the deadline", bad: true };
    if (left === 0) return { text: by + " — due today", bad: true };
    return { text: by + " — " + left + " day" + (left === 1 ? "" : "s") + " left", bad: left <= 14 };
  }

  function render() {
    save();
    var y = year();
    $("reg-year").textContent = String(y);

    var pr = T.parseParams(S.rules, y);
    $("rules-err").hidden = $("paused").hidden = !pr.errors.length;
    clear($("rules-err"));
    if (!pr.params) {
      $("rules-err").appendChild(h("ul", null, pr.errors.map(function (e) { return h("li", { text: e }); })));
      last = null;
      $("net-main").textContent = $("net-sub").textContent = $("countdown").textContent = "—";
      clear($("working"));
      fill($("register"), []);
      fill($("dole"), []);
      return;
    }
    var p = pr.params;

    var cd = countdown(p);
    $("countdown").textContent = cd.text;
    $("countdown").className = "fine big" + (cd.bad ? " bad" : "");

    var bad = { n: 0 }, emps = parsedEmps(bad);
    var baddates = S.employees.filter(function (e) {
      return (e.hired.trim() !== "" && !T.parseDate(e.hired)) || (e.separated.trim() !== "" && !T.parseDate(e.separated));
    }).length;
    var rows = emps.map(function (e) { return T.computeEmployee(e, p); });
    var t = T.summarize(rows);
    last = { rows: rows, year: y, params: p };

    $("net-main").textContent = fmt(t.net);
    $("net-sub").textContent = t.covered + " of " + t.headcount + " covered by PD 851" +
      (t.prorated ? ", " + t.prorated + " pro-rated" : "") +
      " · total due " + fmt(t.due) +
      (t.advance > 0n ? " · already released " + fmt(t.advance) : "") +
      (t.taxable > 0n ? " · taxable excess " + fmt(t.taxable) : "");

    var warn = [];
    if (bad.n) warn.push(bad.n + " amount box" + (bad.n > 1 ? "es are" : " is") + " not a valid figure and counted as zero. Use digits only, like 20000 or 20,000.50.");
    if (baddates) warn.push(baddates + " date" + (baddates > 1 ? "s are" : " is") + " not a real date and ignored.");
    var owed = rows.filter(function (r) { return r.net < 0n; }).length;
    if (owed) warn.push(owed + " employee" + (owed > 1 ? "s have" : " has") + " been released more than the amount due.");
    var twice = T.listedTwice(S.employees.map(function (e) { return e.name; }));
    if (twice.length) warn.push("Listed more than once: " + twice.join(", ") + ". The report then counts each line as a person, and the tax-exempt ceiling is tested on each line by itself. Use one line, with the year's total in Total basic pay earned.");
    $("msg").textContent = warn.join(" ");
    $("msg").className = "fine" + (warn.length ? " bad" : "");

    fill($("register"), rows.map(function (r, i) {
      var row = tr([who(i), T.formatMonths(r.monthsMilli), r.basicNet, r.due, r.advance, r.net, r.taxable, T.statusText(r)]);
      row.cells[1].className = "num"; // months are a figure, not a label
      if (!r.covered) row.cells[3].className = "num off";
      return row;
    }), tr(["Total (" + t.headcount + ")", "", t.basicNet, t.due, t.advance, t.net, t.taxable, t.covered + " covered"]));
    label($("register"));

    renderWorking(rows, p);
    renderDole(t, p, y);
  }

  // Per-employee working: the months that were credited, then the arithmetic.
  function renderWorking(rows, p) {
    var box = clear($("working"));
    rows.forEach(function (r, i) {
      var e = S.employees[i];
      var worked = r.months.filter(function (m) { return m.days > 0; });
      var span = worked.map(function (m) {
        return MONTH_NAMES[m.month - 1] + (m.days === m.of ? "" : " (" + m.days + " of " + m.of + " days)");
      }).join(", ") || "no days in " + p.year;
      var lines = [
        tr(["Months credited — " + span, T.formatMonths(r.monthsMilli)]),
        tr([e.basicTotal.trim() === "" ? "Basic pay earned, from the monthly rate and the dates" : "Basic pay earned, as entered from payroll", r.basicEarned])
      ];
      if (r.unpaid > 0n) lines.push(tr(["Less no-pay days", -r.unpaid]));
      lines.push(tr(["Basic pay the 13th month is worked out on", r.basicNet], "sub"));
      lines.push(tr(["Divided by " + p.divisor, r.thirteenth]));
      if (!r.covered) lines.push(tr([T.statusText(r) + " — nothing due under PD 851", 0n], "sub"));
      if (r.advance > 0n) lines.push(tr(["Less already released", -r.advance]));
      if (r.taxable > 0n) lines.push(tr(["Above the tax-exempt ceiling of " + fmt(p.taxCeiling) + " — taxable", r.taxable], "sub"));
      lines.push(tr(["Net to release", r.net], "total"));

      var sum = h("summary", { text: who(i) + " — " + T.statusText(r) });
      sum.appendChild(h("span", { class: "amt", text: fmt(r.net) }));
      box.appendChild(h("details", { class: "work" }, [sum, h("table", { class: "breakdown" }, [h("tbody", null, lines)])]));
    });
  }

  function renderDole(t, p, y) {
    var txt = function (k) { return S[k].trim() || "—"; };
    fill($("dole"), [
      tr(["Establishment", txt("estab")]),
      tr(["Address", txt("address")]),
      tr(["Nature of business", txt("nature")]),
      tr(["Calendar year covered", String(y)]),
      tr(["Total employees in this register", String(t.headcount)]),
      tr(["Workers benefitted (13th-month pay due under PD 851)", String(t.benefitted)]),
      tr(["Total 13th-month pay due for the year", t.due]),
      tr(["Of which already released during the year", t.advance]),
      tr(["Balance to release", t.net], "sub"),
      tr(["Amount above the tax-exempt ceiling (taxable)", t.taxable]),
      tr(["Date or dates paid", txt("paidon")]),
      tr(["Deadline for payment", T.formatDate(p.payBy)]),
      tr([T.reportLabel(y, p.reportBy), T.formatDate(p.reportBy)], "total"),
      tr(["Person in charge", txt("contact") + (S.position.trim() ? " · " + S.position.trim() : "")])
    ]);
  }

  // ---------- events ----------

  $("year").addEventListener("input", function () {
    S.year = $("year").value;
    // the two statutory dates are tied to the year being paid for
    var y = year(), d = T.defaultParamText(y);
    ["payBy", "reportBy"].forEach(function (k) {
      var cur = T.parseDate(S.rules[k]);
      if (!cur || cur.y !== (k === "payBy" ? y : y + 1)) S.rules[k] = d[k];
    });
    buildRules(); render();
  });
  $("asof").addEventListener("input", function () { S.asof = $("asof").value; render(); });
  ESTAB.forEach(function (k) {
    $(k).addEventListener("input", function () { S[k] = $(k).value; render(); });
  });

  $("emps").addEventListener("input", function (ev) {
    var t = ev.target, i = t.getAttribute("data-i"), k = t.getAttribute("data-k");
    if (i == null || !k) return;
    var e = S.employees[+i];
    if (k === "rankAndFile") e.rankAndFile = t.checked;
    else e[k] = t.value;
    if (t.inputMode === "decimal") markMoney(t);
    if (t.type === "date") markDate(t);
    render();
  });
  $("emps").addEventListener("change", function (ev) {
    if (ev.target.type === "checkbox") return; // already handled by the input event
    if (ev.target.type === "date") { markDate(ev.target); render(); }
  });
  $("emps").addEventListener("click", function (ev) {
    var i = ev.target.getAttribute("data-rm");
    if (i == null) return;
    var e = S.employees[+i];
    if ((e.name || e.monthly || e.basicTotal) && !confirm("Remove " + who(+i) + " from the register?")) return;
    S.employees.splice(+i, 1);
    if (!S.employees.length) S.employees.push(blankEmp());
    buildEmps(); render();
  });
  $("add").addEventListener("click", function () {
    S.employees.push(blankEmp());
    buildEmps(); render();
    $("e" + (S.employees.length - 1) + "-name").focus();
  });
  $("example").addEventListener("click", function () {
    var used = S.employees.some(function (e) { return e.name || e.monthly || e.basicTotal; });
    if (used && !confirm("Replace the register with six made-up example employees?")) return;
    var y = year();
    S.employees = [
      { name: "Ana Reyes (cashier)", rankAndFile: true, hired: "", separated: "", monthly: "20,000", basicTotal: "", unpaid: "", otherBenefits: "", advance: "" },
      { name: "Ben Cruz (clerk)", rankAndFile: true, hired: y + "-04-16", separated: "", monthly: "20,000", basicTotal: "", unpaid: "", otherBenefits: "", advance: "3,000" },
      { name: "Carla Lim (driver, resigned)", rankAndFile: true, hired: "", separated: y + "-06-30", monthly: "18,000", basicTotal: "", unpaid: "1,384.62", otherBenefits: "", advance: "" },
      { name: "Dino Santos (branch manager)", rankAndFile: false, hired: "", separated: "", monthly: "95,000", basicTotal: "", unpaid: "", otherBenefits: "", advance: "" },
      { name: "Elena Tan (helper, hired December)", rankAndFile: true, hired: y + "-12-10", separated: "", monthly: "17,000", basicTotal: "", unpaid: "", otherBenefits: "", advance: "" },
      { name: "Fely Gomez (sales supervisor)", rankAndFile: true, hired: "", separated: "", monthly: "85,000", basicTotal: "", unpaid: "", otherBenefits: "20,000", advance: "" }
    ];
    buildEmps(); render();
  });

  $("rules").addEventListener("input", function (ev) {
    var k = ev.target.getAttribute("data-rule");
    if (k) { S.rules[k] = ev.target.value; render(); }
  });
  $("rules-reset").addEventListener("click", function () {
    if (!confirm("Put every rule, ceiling and date back to the built-in figures?")) return;
    S.rules = T.defaultParamText(year());
    buildRules(); render();
  });
  $("clear").addEventListener("click", function () {
    if (!confirm("Delete every employee, the establishment details and the edited rules from this browser?")) return;
    S = defaults();
    buildAll();
  });

  $("print").addEventListener("click", function () { window.print(); });
  $("csv").addEventListener("click", function () {
    if (!last) return;
    var plain = function (c) { return fmt(c, true); };
    var out = [["Employee", "Rank-and-file", "Date hired", "Date separated", "Months credited",
      "Basic pay earned", "13th month due", "Already released", "Net to release", "Taxable excess", "Status"]];
    last.rows.forEach(function (r, i) {
      var e = S.employees[i];
      out.push([who(i), e.rankAndFile ? "yes" : "no", e.hired, e.separated, T.formatMonths(r.monthsMilli),
        plain(r.basicNet), plain(r.due), plain(r.advance), plain(r.net), plain(r.taxable), T.statusText(r)]);
    });
    var t = T.summarize(last.rows);
    out.push(["Total", "", "", "", "", plain(t.basicNet), plain(t.due), plain(t.advance), plain(t.net), plain(t.taxable), t.covered + " covered"]);

    var a = h("a", { download: "13th-month-" + last.year + ".csv" });
    a.href = URL.createObjectURL(new Blob([T.csv(out)], { type: "text/csv" }));
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });

  // ---------- start ----------

  // A page left open overnight takes the new day when it is looked at again.
  var openedOn = todayISO();
  document.addEventListener("visibilitychange", function () {
    if (document.hidden || openedOn === todayISO()) return;
    S.asof = openedOn = todayISO();
    buildRun(); render();
  });

  // Saved state from an older or damaged copy must not break the page: fall back to a clean start.
  try {
    S = JSON.parse(localStorage.getItem(KEY));
    if (!S || !S.rules || !Array.isArray(S.employees) || !S.employees.length) throw new Error("no saved state");
    ESTAB.forEach(function (k) { if (typeof S[k] !== "string") S[k] = ""; });
    T.reopen(S, openedOn);
    buildAll();
  } catch (e) {
    S = defaults();
    buildAll();
  }
})();
