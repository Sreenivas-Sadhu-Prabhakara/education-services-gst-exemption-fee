/* Education-services GST classifier — DOM wiring. Decisions and arithmetic live in edu.js, the document in layout.js. No network. */
(function () {
  "use strict";
  var G = window.EduGST, Lay = window.EduLayout, R = G.RULES, esc = Lay.esc;
  var KEY = "omsme-edu-gst-v1";
  var $ = function (id) { return document.getElementById(id); };

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function blankLine() { return { head: "", desc: "", amount: "", inclusive: false, sac: "", level: "", qualifies: false, scheme: "", proof: "", monthly: "", days: "", bookType: "", confirmed: "" }; }
  function blankDraft() { return { date: "", serial: "", serial2: "", recipient: { name: "", addr: "", gstin: "", state: "", pos: "" }, lines: [blankLine()] }; }
  function defaults() { return { v: 1, profile: { kind: "", name: "", addr: "", registered: true, gstin: "" }, rates: {}, draft: blankDraft() }; }

  // ---------- storage: an unreadable file is kept and refused, never silently replaced ----------
  var S, blocked = false, raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  if (raw == null) S = defaults();
  else {
    try {
      S = JSON.parse(raw);
      if (!S || S.v !== 1 || !S.profile || !S.draft || !Array.isArray(S.draft.lines) || !S.draft.recipient || typeof S.rates !== "object") throw new Error("shape");
    } catch (e) {
      blocked = true; S = defaults();
      try { localStorage.setItem(KEY + "-unreadable", raw); } catch (e2) { /* keep the original key untouched then */ }
      $("store-bad").hidden = false;
    }
  }
  function save() {
    if (blocked) return;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { $("res-sub").textContent = "This browser refused to save: your entries will be lost when you close the page."; }
  }
  $("store-fresh").addEventListener("click", function () { blocked = false; $("store-bad").hidden = true; save(); });

  // ---------- rates: defaults from rules.js, edits from the user ----------
  var rateErrors = [];
  function rules() {
    var rates = {}; rateErrors = [];
    Object.keys(R.rates).forEach(function (k) {
      var d = R.rates[k], r = Object.assign({}, d), typed = S.rates[k];
      if (typed != null && String(typed).trim() !== "") {
        var p = G.parseRate(typed);
        if (!p.ok || p.value > 10000n) rateErrors.push("Rate for \"" + d.label + "\": " + (p.ok ? "more than 100%." : p.error));
        else if (Number(p.value) !== d.bp) { r.bp = Number(p.value); r.edited = true; }
      }
      rates[k] = r;
    });
    return Object.assign({}, R, { rates: rates });
  }

  // ---------- section 1 ----------
  var P = S.profile;
  $("p-kind").value = G.KINDS[P.kind] ? P.kind : "";
  $("p-name").value = P.name || ""; $("p-addr").value = P.addr || ""; $("p-gstin").value = P.gstin || "";
  document.querySelector("input[name=p-reg][value=" + (P.registered ? "yes" : "no") + "]").checked = true;
  $("p-kind").addEventListener("change", function () {
    P.kind = G.KINDS[this.value] ? this.value : "";
    S.draft.lines.forEach(function (l) { l.qualifies = false; l.scheme = ""; l.proof = ""; l.confirmed = ""; }); // facts about the old supplier type no longer hold
    save(); renderLines(); refresh();
  });
  [["p-name", "name"], ["p-addr", "addr"], ["p-gstin", "gstin"]].forEach(function (f) {
    $(f[0]).addEventListener("input", function () { P[f[1]] = this.value.trim(); save(); refresh(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("input[name=p-reg]"), function (r) {
    r.addEventListener("change", function () { P.registered = this.value === "yes"; save(); renderLines(); refresh(); });
  });
  function kindMsg() {
    var m = {
      school: "Entry 66(a) can apply to fees for your own students.",
      recognised: "Entry 66(a) applies only to courses that lead to the recognised qualification. You will confirm this for each course.",
      iti: "Entry 66(a) applies only to approved vocational education courses (para 2(h)).",
      ncvet: "Entry 69 can apply to courses under an NSDC scheme, the NSCMRS, or an NSQF-aligned qualification. Keep proof of recognition.",
      tp: "Entry 69(f) applies from 16 Jan 2025, only to the listed courses. Keep proof of NSDC approval.",
      coaching: "No education exemption covers coaching or private training: those fees are 18%.",
      unsure: "Until you know, the tool treats your fees as taxable and asks you to confirm each rate."
    }[P.kind];
    $("p-kind-msg").textContent = m || "Choose one to see how your fees are treated.";
    $("p-gstin-box").hidden = !P.registered;
    var g = P.gstin ? G.checkGstin(P.gstin) : null;
    $("p-gstin-msg").textContent = !P.registered ? "" : g ? (g.ok ? "State: " + G.STATES[g.state] + " (" + g.state + ")" : g.error) : "Enter your GSTIN.";
    $("p-gstin-msg").className = "fine" + (P.registered && (!g || !g.ok) ? " bad" : "");
  }

  // ---------- section 2: fee lines ----------
  function opts(map, sel, placeholder) {
    return (placeholder ? "<option value=''>" + esc(placeholder) + "</option>" : "") + Object.keys(map).map(function (k) {
      return "<option value='" + esc(k) + "'" + (k === sel ? " selected" : "") + ">" + esc(map[k]) + "</option>";
    }).join("");
  }
  function field(i, k, label, inner, hint) {
    return "<div class='field'><label for='l" + i + "-" + k + "'>" + esc(label) + (hint ? " <span class='hint'>" + esc(hint) + "</span>" : "") + "</label>" + inner + "</div>";
  }
  function text(i, k, v, extra) { return "<input type='text' id='l" + i + "-" + k + "' data-k='" + k + "' value='" + esc(v) + "'" + (extra || "") + ">"; }
  function check(i, k, on, label) { return "<label class='check'><input type='checkbox' id='l" + i + "-" + k + "' data-k='" + k + "'" + (on ? " checked" : "") + "> " + esc(label) + "</label>"; }

  function facts(i, l) {
    var k = P.kind, h = l.head, out = "";
    if (h === "tuition" && k === "school") out += field(i, "level", "Level", "<select id='l" + i + "-level' data-k='level'>" + opts({ pre: "Pre-school / pre-primary", primary: "Primary", secondary: "Secondary or higher secondary" }, l.level || "secondary") + "</select>");
    if (h === "tuition" && k === "recognised") out += check(i, "qualifies", l.qualifies, "This course leads to a degree, diploma or board qualification recognised by Indian law (not a certificate or add-on course, not a foreign qualification)");
    if ((h === "skill" || h === "tuition") && k === "iti") out += check(i, "qualifies", l.qualifies, "This is an ITI/ITC course in a designated trade affiliated to NCVET or SCVT, or an NCVET-approved Modular Employable Skill course");
    if ((h === "skill" || h === "tuition") && (k === "ncvet" || k === "tp")) {
      out += field(i, "scheme", "The course is", "<select id='l" + i + "-scheme' data-k='scheme'>" + opts(G.SCHEMES, l.scheme, "None of these / not sure") + "</select>");
      out += field(i, "proof", "Accreditation / approval reference", text(i, "proof", l.proof, " placeholder='e.g. the NCVET or NSDC approval number'"), "printed on the document");
    }
    if (h === "hostel" && !{ school: 1, recognised: 1, iti: 1 }[k]) {
      out += "<div class='row2'>" + field(i, "monthly", "Charge per person per month", "<div class='inp has-pre'><span class='pre'>₹</span>" + text(i, "monthly", l.monthly, " inputmode='decimal'") + "</div>", "for entry 12A") +
        field(i, "days", "Continuous stay", "<div class='inp has-suf'>" + text(i, "days", l.days, " inputmode='numeric'") + "<span class='suf'>days</span></div>") + "</div>";
    }
    if (h === "books") out += field(i, "bookType", "What is it?", "<select id='l" + i + "-bookType' data-k='bookType'>" + opts({ printed: "Printed books (HSN 4901)", notebook: "Exercise books / notebooks (HSN 4820)", other: "Uniforms, stationery, kits, other goods" }, l.bookType, "Choose") + "</select>");
    return out;
  }
  function renderLines() {
    $("lines").innerHTML = S.draft.lines.map(function (l, i) {
      return "<div class='line' data-i='" + i + "'>" +
        "<div class='linehead'><h3>Fee " + (i + 1) + "</h3>" + (S.draft.lines.length > 1 ? "<button class='btn ghost rm' type='button' data-act='rm'>Remove <span class='sr'>fee " + (i + 1) + "</span></button>" : "") + "</div>" +
        "<div class='row3'>" +
        field(i, "head", "Fee head", "<select id='l" + i + "-head' data-k='head'>" + opts(G.HEADS, l.head, "Choose a fee head") + "</select>") +
        field(i, "desc", "Description on the document", text(i, "desc", l.desc, " placeholder='e.g. Term 2 tuition, Class 9'")) +
        field(i, "amount", "Amount", "<div class='inp has-pre'><span class='pre'>₹</span>" + text(i, "amount", l.amount, " inputmode='decimal' placeholder='0.00'") + "</div>") +
        "</div>" +
        (P.registered ? check(i, "inclusive", l.inclusive, "This amount already includes GST") : "") +
        facts(i, l) +
        field(i, "sac", "SAC / HSN code", text(i, "sac", l.sac, " inputmode='numeric' maxlength='8'"), "leave blank to use the suggested code") +
        "<div class='verdict' id='v" + i + "'></div></div>";
    }).join("");
  }
  $("lines").addEventListener("input", function (e) {
    var k = e.target.getAttribute("data-k"), box = e.target.closest(".line");
    if (!k || !box || e.target.type === "checkbox" || e.target.tagName === "SELECT") return;
    S.draft.lines[+box.getAttribute("data-i")][k] = e.target.value;
    save(); refresh();
  });
  $("lines").addEventListener("change", function (e) {
    var k = e.target.getAttribute("data-k"), box = e.target.closest(".line");
    if (!k || !box) return;
    var l = S.draft.lines[+box.getAttribute("data-i")];
    if (k === "confirmed") l.confirmed = e.target.checked ? e.target.value : "";
    else if (e.target.type === "checkbox") { l[k] = e.target.checked; if (k !== "inclusive") l.confirmed = ""; }
    else if (e.target.tagName === "SELECT") {
      l[k] = e.target.value;
      if (k === "head") { var keep = { head: l.head, desc: l.desc, amount: l.amount, inclusive: l.inclusive }; Object.assign(l, blankLine(), keep); } // dependent facts belong to the old head
      l.confirmed = "";
      save(); renderLines(); refresh(); return;
    }
    save(); refresh();
  });
  $("lines").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act=rm]");
    if (!b) return;
    S.draft.lines.splice(+b.closest(".line").getAttribute("data-i"), 1);
    save(); renderLines(); refresh();
  });
  $("add-line").addEventListener("click", function () {
    S.draft.lines.push(blankLine()); save(); renderLines(); refresh();
    $("l" + (S.draft.lines.length - 1) + "-head").focus();
  });

  var STATUS = { sourced: "Sourced: see Rates & sources", secondary: "Unconfirmed: secondary sources only", guidance: "Unconfirmed: cautious default, not a rule", edited: "Unconfirmed: rate edited by you" };
  function verdict(i, rs) {
    var l = S.draft.lines[i], box = $("v" + i);
    if (!box) return;
    if (!l.head) { box.innerHTML = "<p class='fine'>Choose a fee head to see its GST treatment.</p>"; return; }
    var mo = G.parseMoney(l.monthly), dy = String(l.days || "").trim();
    var date = G.isISODate(S.draft.date) ? S.draft.date : today();
    var c = G.classify({ head: l.head, level: l.level, qualifies: l.qualifies, scheme: l.scheme, proof: l.proof, bookType: l.bookType,
      monthly: mo.ok && !mo.empty ? mo.value : null, days: /^\d{1,4}$/.test(dy) ? +dy : null }, P.kind, date, rs);
    if (c.status === "refused") { box.innerHTML = "<p class='fine bad'>" + esc(c.why[0]) + "</p>"; return; }
    var head = c.status === "exempt" ? "Exempt / nil" : "Taxable · " + G.formatRate(c.rateBp);
    var h = "<div class='badge " + (c.status === "exempt" ? "s-ok" : "s-tax") + "'>" + esc(head) + (P.registered ? "" : " <span class='hint'>but you are not registered, so no GST is charged</span>") + "</div>" +
      "<p class='ref'><b>" + esc(c.ref) + "</b> · <span class='" + (c.ruleStatus === "sourced" ? "" : "warnt") + "'>" + esc(STATUS[c.ruleStatus]) + "</span></p>" +
      "<ul class='why'>" + c.why.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>";
    if (!G.isISODate(S.draft.date)) h += "<p class='fine'>Judged as at today: enter the document date in section 3.</p>";
    if (P.registered && c.ruleStatus !== "sourced") {
      var key = G.confirmKey(c, l.head, P.kind);
      h += "<label class='check confirm'><input type='checkbox' id='l" + i + "-confirmed' data-k='confirmed' value='" + esc(key) + "'" + (l.confirmed === key ? " checked" : "") + "> I have checked this rate (" + esc(G.formatRate(c.rateBp)) + ") for this fee against the current rules</label>";
    }
    box.innerHTML = h;
  }

  // ---------- section 3 ----------
  var DR = S.draft;
  $("r-state").insertAdjacentHTML("beforeend", Object.keys(G.STATES).map(function (k) { return "<option value='" + k + "'>" + esc(G.STATES[k]) + " (" + k + ")</option>"; }).join(""));
  function fillDraft() {
    DR = S.draft;
    $("d-date").value = DR.date || ""; $("d-serial").value = DR.serial || ""; $("d-serial2").value = DR.serial2 || "";
    $("r-name").value = DR.recipient.name || ""; $("r-addr").value = DR.recipient.addr || ""; $("r-gstin").value = DR.recipient.gstin || "";
    $("r-state").value = G.STATES[DR.recipient.state] ? DR.recipient.state : "";
  }
  [["d-date", "date"], ["d-serial", "serial"], ["d-serial2", "serial2"]].forEach(function (f) {
    $(f[0]).addEventListener("input", function () { DR[f[1]] = this.value.trim(); save(); refresh(); });
  });
  [["r-name", "name"], ["r-addr", "addr"], ["r-gstin", "gstin"], ["r-state", "state"]].forEach(function (f) {
    $(f[0]).addEventListener(f[0] === "r-state" ? "change" : "input", function () { DR.recipient[f[1]] = this.value.trim(); save(); refresh(); });
  });
  // the choice is stored with the state it was made for, so it lapses when the student's state changes
  $("r-pos").addEventListener("change", function () { DR.recipient.pos = this.value && last ? this.value + ":" + last.generalPos : ""; save(); refresh(); });
  $("d-today").addEventListener("click", function () { DR.date = today(); $("d-date").value = DR.date; save(); refresh(); });

  // ---------- result ----------
  var last = null;
  function list(id, title, items) {
    var el = $(id);
    el.hidden = !items.length;
    el.innerHTML = items.length ? "<b>" + esc(title) + "</b><ul>" + items.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : "";
  }
  function refresh() {
    var focusId = document.activeElement && document.activeElement.id;
    var rs = rules();
    kindMsg();
    S.draft.lines.forEach(function (_, i) { verdict(i, rs); });
    var ctx = { profile: P, date: DR.date, serial: DR.serial, serial2: DR.serial2, recipient: DR.recipient, lines: S.draft.lines, rules: rs };
    var res = G.compute(ctx);
    if (rateErrors.length) { res.errors = rateErrors.concat(res.errors); res.ok = false; res.docs = []; res.draft = true; }
    last = res;
    $("d-serial2-box").hidden = res.docs.length < 2;
    $("r-pos-box").hidden = !res.posAsk;
    var pos = String(DR.recipient.pos || "").split(":");
    $("r-pos").value = res.posAsk && pos[1] === res.generalPos ? pos[0] : "";
    list("res-err", "Cannot build the document yet:", res.errors);
    list("res-iss", "DRAFT until these are resolved:", res.ok ? res.issues : []);
    list("res-notes", "Notes:", res.ok ? res.notes : []);
    if (!res.ok) { $("res-v").textContent = "—"; $("res-sub").textContent = "Fix the items below."; }
    else {
      var tot = res.docs.reduce(function (a, d) { return { total: a.total + d.totals.total, tax: a.tax + d.totals.tax }; }, { total: 0n, tax: 0n });
      $("res-v").textContent = res.docs.map(function (d) { return d.title; }).join(" + ");
      $("res-sub").textContent = "Total " + G.formatINR(tot.total) + " · GST " + G.formatINR(tot.tax) + (res.inter ? " (IGST)" : "") + (res.draft ? " · DRAFT: " + res.issues.length + " item" + (res.issues.length === 1 ? "" : "s") + " to resolve" : " · ready to print");
    }
    $("docs").innerHTML = Lay.renderDocs(res, ctx);
    $("print").disabled = !res.ok;
    if (focusId && document.activeElement && document.activeElement.id !== focusId && $(focusId)) $(focusId).focus();
  }
  $("print").addEventListener("click", function () { if (last && last.ok) window.print(); });
  $("new-doc").addEventListener("click", function () {
    if (!window.confirm("Clear the fee heads, student and document number? Section 1 and your rates stay.")) return;
    S.draft = blankDraft(); save(); fillDraft(); renderLines(); refresh();
  });

  // ---------- rates table ----------
  function renderRates() {
    var rs = rules();
    $("rate-table").tBodies[0].innerHTML = Object.keys(R.rates).map(function (k) {
      var d = R.rates[k], r = rs.rates[k], typed = S.rates[k] != null ? S.rates[k] : G.formatRate(BigInt(d.bp)).slice(0, -1);
      var st = r.edited ? "Edited by you (default " + G.formatRate(BigInt(d.bp)) + ")" : { sourced: "Sourced", secondary: "Unconfirmed: secondary sources", guidance: "Unconfirmed: default, not a rule" }[d.status];
      return "<tr><td data-label='Covers'>" + esc(d.label) + "</td>" +
        "<td data-label='Rate %' class='num'><input type='text' inputmode='decimal' data-rate='" + k + "' value='" + esc(typed) + "' aria-label='Rate for " + esc(d.label) + "'></td>" +
        "<td data-label='Status'>" + esc(st) + "</td><td data-label='Reference'>" + esc(d.ref) + (d.sources.length ? "<br>" + d.sources.map(function (u) { return "<a href='" + esc(u) + "' rel='noopener'>" + esc(u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)) + "</a>"; }).join("<br>") : "") + "</td></tr>";
    }).join("");
    $("rates-msg").textContent = rateErrors.join(" ");
  }
  $("rate-table").addEventListener("input", function (e) {
    var k = e.target.getAttribute("data-rate");
    if (!k) return;
    S.rates[k] = e.target.value.trim(); save(); refresh();
    $("rates-msg").textContent = rateErrors.join(" ");
  });
  $("rate-table").addEventListener("change", function () { renderRates(); });
  $("rates-reset").addEventListener("click", function () { S.rates = {}; save(); renderRates(); refresh(); });
  $("fixed-rules").innerHTML = [
    [R.entry66.ref + ": services by an educational institution (para 2(y)) to its students, faculty and staff: nil.", R.entry66.source],
    [R.entry69.ref + ", from 10 Oct 2024: NSDC, NCVET, NCVET-recognised awarding bodies, assessment agencies and accredited training bodies, for the listed courses: nil.", R.entry69.sources[0]],
    [R.entry69.tpRef + ", from 16 Jan 2025: training partners approved by NSDC, same courses: nil.", R.entry69.sources[1]],
    [R.entry12A.ref + ", from 15 Jul 2024: accommodation up to " + G.formatINR(R.entry12A.maxPerMonth) + " per person per month, at least " + R.entry12A.minDays + " continuous days: nil. (Read in the corresponding West Bengal notification.)", R.entry12A.source],
    ["SAC codes for education (heading 9992) as listed in the CBEC flyer \"GST on Education Services\".", R.entry66.source]
  ].map(function (x) { return "<li>" + esc(x[0]) + " <a href='" + esc(x[1]) + "' rel='noopener'>source</a></li>"; }).join("");

  fillDraft(); renderLines(); renderRates(); refresh();
})();
