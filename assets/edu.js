/* Education-services GST classifier — pure logic, no DOM, no network.
   Money is BigInt paise, rates BigInt basis points (1800n = 18%), dates ISO "YYYY-MM-DD".
   Order of decision (as the law reads): who the supplier is -> which course -> which fee head.
   Browser global window.EduGST; CommonJS for node --test. */
(function (root) {
  "use strict";
  var RULES = (typeof module !== "undefined" && module.exports) ? require("./rules.js") : root.EduRules;
  var BP = 10000n;
  // Lookups keyed by a choice have no prototype, so an unknown choice such as "constructor" is refused, never matched.
  function dict(o) { return Object.assign(Object.create(null), o); }

  // ---------- numbers ----------

  // Non-negative decimal with at most `dp` decimals -> { ok, value: BigInt scaled by 10^dp }.
  // A comma is accepted only as a whole thousands separator: Indian (1,00,000) or international (100,000).
  function parseNumber(text, dp) {
    var t = String(text == null ? "" : text).trim();
    if (t === "") return { ok: true, value: 0n, empty: true };
    var m = /^(\d[\d,]*)?(?:\.(\d+))?$/.exec(t);
    if (!m || (m[1] === undefined && m[2] === undefined)) return { ok: false, error: "\"" + t + "\" is not a number the tool can read. Type digits only, e.g. 25000 or 25,000.50." };
    var whole = m[1] || "0", frac = m[2] || "";
    if (whole.indexOf(",") >= 0) {
      if (!/^\d{1,3}(,\d{3})+$/.test(whole) && !/^\d{1,2}(,\d{2})*,\d{3}$/.test(whole))
        return { ok: false, error: "\"" + t + "\" has a comma in the wrong place. Group as 1,00,000 or 100,000, or leave commas out; use a full stop for decimals." };
      whole = whole.replace(/,/g, "");
    }
    if (frac.length > dp) return { ok: false, error: "\"" + t + "\" has more than " + dp + " decimal places." };
    while (frac.length < dp) frac += "0";
    return { ok: true, value: BigInt(whole + frac) };
  }
  function parseMoney(t) { return parseNumber(t, 2); } // rupees -> paise
  function parseRate(t) { return parseNumber(t, 2); }  // percent -> basis points

  // Integer division rounded half away from zero; d > 0.
  function divRound(n, d) {
    if (n < 0n) return -divRound(-n, d);
    return (n * 2n + d) / (2n * d);
  }

  // Paise -> "₹1,23,456.78" (Indian grouping). noSymbol drops the ₹ (the result reads back through parseMoney).
  function formatINR(paise, noSymbol) {
    var neg = paise < 0n, a = neg ? -paise : paise;
    var r = (a / 100n).toString(), p = (a % 100n).toString().padStart(2, "0");
    if (r.length > 3) r = r.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + r.slice(-3);
    return (neg ? "-" : "") + (noSymbol ? "" : "₹") + r + "." + p;
  }
  function formatRate(bp) {
    var s = (bp / 100n).toString(), f = (bp % 100n).toString().padStart(2, "0").replace(/0+$/, "");
    return s + (f ? "." + f : "") + "%";
  }

  function isISODate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
    var d = new Date(s + "T00:00:00Z");
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }

  // ---------- GSTIN ----------

  var CH = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  var STATES = dict({
    "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand",
    "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
    "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya",
    "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
    "24": "Gujarat", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "29": "Karnataka",
    "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry",
    "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh"
  });
  var UTGST = dict({ "04": 1, "26": 1, "31": 1, "35": 1, "38": 1 }); // UTs without a legislature levy UTGST

  function gstinCheckChar(first14) {
    var sum = 0;
    for (var i = 0; i < 14; i++) {
      var p = CH.indexOf(first14[i]) * (i % 2 ? 2 : 1);
      sum += Math.floor(p / 36) + (p % 36);
    }
    return CH[(36 - (sum % 36)) % 36];
  }
  function checkGstin(g) {
    g = String(g || "").trim().toUpperCase();
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return { ok: false, error: "A GSTIN is 15 characters: 2-digit state code, PAN, entity number, 'Z', check character." };
    if (!STATES[g.slice(0, 2)]) return { ok: false, error: "Unknown state code " + g.slice(0, 2) + " in the GSTIN." };
    if (gstinCheckChar(g) !== g[14]) return { ok: false, error: "The GSTIN's check character does not match: look for a typo." };
    return { ok: true, gstin: g, state: g.slice(0, 2) };
  }
  function validSerial(s) { return /^[A-Za-z0-9\/-]{1,16}$/.test(String(s || "")); }

  // ---------- classification ----------

  var KINDS = dict({
    school: "School: pre-school to higher secondary or equivalent",
    recognised: "College or institute whose course leads to a qualification recognised by Indian law",
    iti: "ITI / ITC or Modular Employable Skill course provider (approved vocational education course)",
    ncvet: "NSDC, NCVET, or an NCVET-recognised awarding body, assessment agency or accredited training body",
    tp: "Training partner approved by NSDC",
    coaching: "Coaching centre, tuition class, test-prep or other private training",
    unsure: "Not sure"
  });
  var ELIGIBLE = dict({ school: 1, recognised: 1, iti: 1 }); // "educational institution", para 2(y)
  var HEADS = dict({
    tuition: "Tuition / course fee",
    coaching: "Coaching, tuition class or test preparation",
    skill: "Vocational / skill course fee",
    hostel: "Hostel (accommodation)",
    mess: "Mess / food",
    books: "Books and study material",
    transport: "Transport",
    other: "Other fee"
  });
  var SCHEMES = dict({
    nsdp: "National Skill Development Programme, or another scheme run by NSDC",
    nscmrs: "A course under the National Skill Certification and Monetary Reward Scheme",
    nsqf: "An NSQF-aligned qualification with an NCVET-approved qualification package"
  });

  function rateOf(rules, key) {
    var r = rules.rates[key];
    return { bp: BigInt(r.bp), status: r.edited ? "edited" : r.status, ref: r.edited ? "Rate edited by you (default: " + r.ref + ")" : r.ref };
  }
  function exempt(ref, why, sac, note) { return { status: "exempt", rateBp: 0n, ruleStatus: "sourced", ref: ref, why: why, sac: sac, note: note, needs: [] }; }
  function fromRate(rules, key, why, sac, note) {
    var r = rateOf(rules, key);
    return { status: r.bp === 0n ? "exempt" : "taxable", rateBp: r.bp, ruleStatus: r.status, ref: r.ref, why: why, sac: sac, note: note || "", needs: [], rateKey: key };
  }
  function edu18(rules, why, sac) { return fromRate(rules, "edu", why, sac || "999293"); }

  var E66 = "Exempt under entry 66(a) of Notification 12/2017-Central Tax (Rate): service by an educational institution to its students.";

  // One fee head -> verdict. kind = supplier type (KINDS), date = invoice date.
  function classify(line, kind, date, rules) {
    rules = rules || RULES;
    var head = line.head;
    if (!KINDS[kind]) return { status: "refused", why: ["Choose what kind of supplier you are first: the answer depends on it."], needs: [] };
    if (!HEADS[head]) return { status: "refused", why: ["Choose a fee head."], needs: [] };
    var elig = !!ELIGIBLE[kind];
    var e66 = rules.entry66.ref;

    if (head === "tuition" && (kind === "iti" || kind === "ncvet" || kind === "tp")) head = "skill"; // their course fee is a skill course

    if (head === "coaching") {
      return edu18(rules, [
        "Coaching and test preparation are taxable at 18%, including coaching for school classes (Gujarat ruling, May 2026).",
        elig ? "If this is the school's or college's own prescribed curriculum taught to its enrolled students, it is tuition, not coaching: choose Tuition instead." : "Private coaching does not lead to a qualification recognised by law, so it is outside entry 66."
      ], "999293");
    }

    if (head === "tuition") {
      if (kind === "school") {
        var sac = line.level === "pre" ? "999210" : line.level === "primary" ? "999220" : "999231";
        return exempt(e66, [
          "Your institution provides pre-school to higher-secondary education, so it is an educational institution (para 2(y)(i)).",
          "Tuition to its own students is exempt under entry 66(a)."
        ], sac, E66);
      }
      if (kind === "recognised") {
        if (line.qualifies) return exempt(e66, [
          "The course leads to a qualification recognised by Indian law, so your institution is an educational institution for it (para 2(y)(ii)).",
          "Tuition to its own students is exempt under entry 66(a)."
        ], "999241", E66);
        return edu18(rules, [
          "You have not confirmed that this course leads to a qualification recognised by Indian law. Certificate, add-on and foreign-qualification courses are not covered by para 2(y)(ii).",
          "Tick the box only if the course is part of the curriculum for a recognised degree, diploma or board qualification."
        ], "999294");
      }
      return edu18(rules, [
        kind === "unsure"
          ? "You have not said what kind of supplier you are, so this fee is treated as taxable until shown otherwise."
          : "A coaching centre or private trainer is not an educational institution under para 2(y), even when it teaches the school syllabus.",
        "Only a school, a college giving a recognised qualification, or an approved vocational course provider can use entry 66."
      ], "999293");
    }

    if (head === "skill") {
      if (kind === "iti") {
        if (line.qualifies) return exempt(e66, [
          "The course is an approved vocational education course (para 2(h)): an ITI/ITC course in a designated trade, affiliated to NCVET or SCVT, or an NCVET-approved Modular Employable Skill course.",
          "That makes the provider an educational institution (para 2(y)(iii)); the course fee is exempt under entry 66(a)."
        ], "999232", E66);
        return edu18(rules, ["You have not confirmed that this is an approved vocational education course under para 2(h). Other courses run by the same institute are taxable."], "999294");
      }
      if (kind === "ncvet" || kind === "tp") {
        var e = rules.entry69, ref = kind === "tp" ? e.tpRef : e.ref;
        if (kind === "tp" && date < e.tpFrom) return edu18(rules, ["Entry 69(f), for NSDC-approved training partners, applies only from 16 Jan 2025. This invoice is dated earlier."], "999294");
        if (!SCHEMES[line.scheme]) return edu18(rules, [
          "Entry 69 covers only services in relation to an NSDC scheme, an NSCMRS course, or an NSQF-aligned qualification with an NCVET-approved qualification package.",
          "Choose which one this course falls under. Until you do, the fee is treated as taxable."
        ], "999294");
        var v = exempt(ref, [
          kind === "tp" ? "The supplier is a training partner approved by NSDC (entry 69(f))." : "The supplier is NSDC, NCVET, or an awarding body, assessment agency or training body recognised by or accredited with NCVET (entry 69(a)–(e)).",
          "The course is: " + SCHEMES[line.scheme] + "."
        ], "999294", "Nil rate under " + ref + ". Course: " + SCHEMES[line.scheme] + "." + (String(line.proof || "").trim() ? " Accreditation / approval ref: " + String(line.proof).trim() + "." : ""));
        if (!String(line.proof || "").trim()) v.needs.push("enter the accreditation or approval reference that proves entry 69 applies");
        return v;
      }
      return edu18(rules, [
        elig ? "Your supplier type does not cover a separate vocational course. If the course is part of your recognised curriculum, choose Tuition instead."
             : "Only an approved ITI/ITC/MES provider (entry 66) or an NCVET/NSDC-recognised body (entry 69) can supply a skill course without GST."
      ], "999294");
    }

    if (head === "hostel" || head === "mess" || head === "transport") {
      var hsac = head === "transport" ? "9964" : "9963";
      if (elig) return exempt(e66, [
        "Your institution is an educational institution (para 2(y)), and this is its own service to its own students: exempt under entry 66(a).",
        "If an outside contractor supplies this and bills the student, it is their supply, not yours, and this tool does not classify it."
      ], hsac, E66);
      if (head === "hostel") {
        var a = rules.entry12A, per = line.monthly, days = line.days;
        if (per != null && per > 0n && days != null && date >= a.from) {
          if (per <= a.maxPerMonth && days >= a.minDays) return exempt(a.ref, [
            "Accommodation of " + formatINR(per) + " per person per month (not more than " + formatINR(a.maxPerMonth) + "), for a continuous stay of " + days + " days (at least " + a.minDays + "): entry 12A."
          ], "9963", "Exempt under " + a.ref + ": value up to " + formatINR(a.maxPerMonth) + " per person per month, stay of at least " + a.minDays + " continuous days.");
          var fail = per > a.maxPerMonth ? formatINR(per) + " per person per month is above " + formatINR(a.maxPerMonth) : "a stay of " + days + " days is shorter than " + a.minDays;
          return fromRate(rules, "residual", ["Entry 12A does not apply: " + fail + ".", "No other rule in this tool decides the hostel rate for a supplier that is not an eligible institution."], "9963");
        }
        return fromRate(rules, "residual", ["Enter the charge per person per month and the length of stay to test entry 12A (up to " + formatINR(a.maxPerMonth) + " a month, at least " + a.minDays + " days)."], "9963");
      }
      var w = ["Your supplier type is not an educational institution under para 2(y), so entry 66(a) does not cover this.", "No rule in this tool decides its rate."];
      if (kind === "ncvet" || kind === "tp") w.push("Entry 69 covers \"any services\" by these bodies in relation to the listed courses: ask your adviser whether this is covered.");
      return fromRate(rules, "residual", w, hsac);
    }

    if (head === "books") {
      var bw = ["Books are goods: the education exemptions in entry 66 and 69 cover services, so books follow their own goods rate.",
                "If books are part of one inseparable bundled fee with tuition, the whole bundle may follow the tuition: ask your adviser."];
      if (line.bookType === "printed") return fromRate(rules, "book4901", bw, "4901", "Printed books, HSN 4901: nil rate.");
      if (line.bookType === "notebook") {
        if (date >= rules.rates.book4820.from) return fromRate(rules, "book4820", bw, "4820", "Exercise books / notebooks, HSN 4820: nil rate.");
        return fromRate(rules, "residual", ["Notebooks before 22 Sep 2025 are not in this tool's data."].concat(bw), "4820");
      }
      return fromRate(rules, "residual", ["Uniforms, stationery and kits each have their own goods rate, and this tool does not hold them."].concat(bw), "");
    }

    // "other"
    return fromRate(rules, "residual", ["This fee head is not in this tool's rules. It is treated as 18% until you or your adviser show otherwise; it is never shown as exempt by default."], "");
  }

  // ---------- tax ----------

  // amount: paise. inclusive: amount already contains the GST. inter: IGST instead of CGST + SGST.
  // Rounding: half away from zero to the paisa, per line. Inclusive amounts: taxable + tax == amount exactly.
  function lineTax(amount, rateBp, inclusive, inter) {
    if (rateBp === 0n) return { taxable: amount, cgst: 0n, sgst: 0n, igst: 0n, tax: 0n };
    var taxable = inclusive ? divRound(amount * BP, BP + rateBp) : amount;
    var cgst = 0n, sgst = 0n, igst = 0n;
    if (inter) igst = divRound(taxable * rateBp, BP);
    else { cgst = divRound(taxable * rateBp, 2n * BP); sgst = cgst; }
    var tax = cgst + sgst + igst;
    if (inclusive) taxable = amount - tax;
    return { taxable: taxable, cgst: cgst, sgst: sgst, igst: igst, tax: tax };
  }

  // ---------- the whole fee document ----------

  // input: { profile:{name, addr, registered, gstin, kind}, date, serial, serial2,
  //          recipient:{name, addr, gstin, state}, lines:[{head, desc, amount, inclusive, sac, level, qualifies,
  //          scheme, proof, monthly, days, bookType, confirmed}], rules }   (amount/monthly/days are typed strings)
  function compute(input) {
    var rules = input.rules || RULES, p = input.profile || {}, rc = input.recipient || {};
    var errors = [], issues = [], notes = [];
    var date = input.date;
    if (!isISODate(date)) errors.push("Enter the invoice date.");
    else if (date < rules.validFrom) errors.push("This tool's rules cover fee documents dated from 10 Oct 2024. Earlier dates are not in its data.");
    if (!KINDS[p.kind]) errors.push("Choose what kind of supplier you are (section 1).");
    if (!(input.lines || []).length) errors.push("Add at least one fee head.");

    var supplierState = null;
    if (p.registered) {
      var g = checkGstin(p.gstin);
      if (!g.ok) errors.push("Your GSTIN: " + g.error);
      else supplierState = g.state;
    }
    var rcReg = false, posState = supplierState;
    if (String(rc.gstin || "").trim()) {
      var rg = checkGstin(rc.gstin);
      if (!rg.ok) errors.push("Student / payer GSTIN: " + rg.error);
      else { rcReg = true; posState = rg.state; }
    } else if (rc.state && STATES[rc.state]) posState = rc.state;
    else if (p.registered) notes.push("No state on record for the student or payer: the place of supply is your own state (section 12(2)(b)(ii), IGST Act).");

    var lines = [];
    (input.lines || []).forEach(function (ln, i) {
      var n = i + 1, amt = parseMoney(ln.amount);
      if (!amt.ok) { errors.push("Fee " + n + ": " + amt.error); return; }
      if (amt.value <= 0n) { errors.push("Fee " + n + ": enter the amount."); return; }
      var monthly = null, days = null;
      if (ln.head === "hostel") {
        var mo = parseMoney(ln.monthly);
        if (!mo.ok) { errors.push("Fee " + n + ", charge per month: " + mo.error); return; }
        monthly = mo.empty ? null : mo.value;
        var dy = String(ln.days == null ? "" : ln.days).trim();
        if (dy !== "" && !/^\d{1,4}$/.test(dy)) { errors.push("Fee " + n + ": length of stay must be a whole number of days."); return; }
        days = dy === "" ? null : +dy;
      }
      var c = classify({ head: ln.head, level: ln.level, qualifies: !!ln.qualifies, scheme: ln.scheme, proof: ln.proof, monthly: monthly, days: days, bookType: ln.bookType }, p.kind, isISODate(date) ? date : rules.validFrom, rules);
      if (c.status === "refused") { errors.push("Fee " + n + ": " + c.why[0]); return; }
      var rateBp = p.registered ? c.rateBp : 0n;
      var sac = String(ln.sac || "").trim() || c.sac;
      var confirmed = !p.registered || c.ruleStatus === "sourced" || String(ln.confirmed || "") === confirmKey(c, ln.head, p.kind);
      var row = { n: n, head: ln.head, desc: String(ln.desc || "").trim() || HEADS[ln.head], amount: amt.value, cls: c, sac: sac, confirmed: confirmed,
                  rateBp: rateBp, inclusive: !!ln.inclusive && p.registered };
      lines.push(row);
      if (!confirmed) issues.push("Fee " + n + " (" + row.desc + "): the " + formatRate(c.rateBp) + " rate is " + ({ secondary: "from secondary sources only", guidance: "a cautious default, not a rule", edited: "edited by you" }[c.ruleStatus] || "unconfirmed") + ". Check it, then tick \"I have checked this rate\".");
      c.needs.forEach(function (x) { issues.push("Fee " + n + ": " + x + "."); });
      if (p.registered && !/^\d{4}(\d{2})?(\d{2})?$/.test(sac)) issues.push("Fee " + n + ": enter the SAC / HSN code (4, 6 or 8 digits).");
      if (!p.registered && ln.inclusive) issues.push("Fee " + n + ": you are not registered, so the fee cannot include GST. Untick \"includes GST\".");
    });

    // Place of supply. Section 12(2) is only the general rule: it does not apply to the services in 12(3) to 12(14).
    // Hostel (12(3): where the property is), mess (12(4): where performed) and, for a student with no GSTIN,
    // transport (12(9)(b): where the passenger boards) are placed in the supplier's state.
    // Training to an unregistered person is placed where it is performed (12(5)(b)): disputed for coaching, so the user decides.
    var posChoice = false, posAsk = false, general = posState;
    var taxed = lines.filter(function (l) { return l.rateBp > 0n; });
    var here = taxed.filter(function (l) { return l.head === "hostel" || l.head === "mess" || (l.head === "transport" && !rcReg); });
    if (p.registered && supplierState && general && general !== supplierState && taxed.length) {
      if (here.length === taxed.length) {
        posState = supplierState;
        notes.push("Hostel, mess and a student's transport are placed where they are supplied (section 12(3), 12(4) and 12(9)(b), IGST Act), taken here as your own state: CGST + " + (UTGST[supplierState] ? "UTGST" : "SGST") + ", whatever the payer's state.");
      } else {
        if (!rcReg) {
          posAsk = true;
          var ch = String(rc.pos || "");
          if (ch === "here:" + general) { posState = supplierState; notes.push("Place of supply: your state, where the classes are given (section 12(5)(b), IGST Act), as you chose in section 3."); }
          else if (ch === "there:" + general) notes.push("Place of supply: " + STATES[general] + ", the student's address on record (section 12(2)(b)(i), IGST Act), as you chose in section 3.");
          else {
            posChoice = true;
            issues.push("Place of supply: the student's address is in " + STATES[general] + ", not your state, and the rule is disputed. Live classes, in person or online, are training supplied where they are given (section 12(5)(b), IGST Act; Rajasthan advance ruling RAJ/AAR/2025-26/23, 25 Mar 2026): your state, CGST + SGST. Otherwise the general rule, the address on record (section 12(2)(b)), gives IGST. Choose one in section 3, or ask your adviser.");
          }
        }
        if (!posChoice && posState !== supplierState && here.length) errors.push("Hostel, mess and a student's transport are placed in your own state (section 12(3), 12(4) and 12(9)(b), IGST Act), but the other taxable fees here are placed in " + STATES[posState] + ". Put those fees on a separate document.");
      }
    }
    var inter = !!(p.registered && supplierState && posState && posState !== supplierState);
    lines.forEach(function (row) {
      var t = lineTax(row.amount, row.rateBp, row.inclusive, inter);
      row.taxable = t.taxable; row.cgst = t.cgst; row.sgst = t.sgst; row.igst = t.igst; row.tax = t.tax; row.total = t.taxable + t.tax;
      row.roundedToZero = row.rateBp > 0n && t.tax === 0n;
      if (row.roundedToZero) notes.push("Fee " + row.n + " is taxable, but at " + formatINR(row.amount) + " the tax rounds to ₹0.00. Rounding is the reason, not an exemption.");
    });

    if (!String(p.name || "").trim()) issues.push("Enter your institution's name (section 1).");
    if (!String(p.addr || "").trim()) issues.push("Enter your institution's address (section 1).");
    if (!String(rc.name || "").trim()) issues.push("Enter the student's or payer's name.");

    var docs = [];
    if (!errors.length) {
      var taxed = lines.filter(function (l) { return l.rateBp > 0n; }), nil = lines.filter(function (l) { return l.rateBp === 0n; });
      if (!p.registered) {
        docs.push(doc("receipt", "serial", lines));
        notes.push("You are not registered for GST, so you may not collect GST (section 32, CGST Act). This is a fee receipt with no tax.");
        if (lines.some(function (l) { return l.cls.rateBp > 0n; })) notes.push("Some fees would be taxable if you were registered. Once your aggregate turnover crosses the registration threshold (check current rules), you must register and charge GST on them.");
      } else if (!taxed.length) docs.push(doc("bill", "serial", nil));
      else if (!nil.length) docs.push(doc("invoice", "serial", taxed));
      else if (!rcReg) docs.push(doc("combined", "serial", lines));
      else { docs.push(doc("invoice", "serial", taxed)); docs.push(doc("bill", "serial2", nil)); }
      docs.forEach(function (d) {
        var s = input[d.serialKey];
        if (!validSerial(s)) issues.push((docs.length > 1 ? DOC_TITLES[d.type] + ": " : "") + "enter a document number of up to 16 letters, digits, - or / (rule 46 / 49).");
      });
      if (docs.length === 2 && String(input.serial || "").trim() && String(input.serial).trim() === String(input.serial2 || "").trim()) issues.push("The tax invoice and the bill of supply need different numbers.");
    }
    if (isISODate(date) && date > rules.checked.slice(0, 4) + "-12-31") notes.push("This date is after the year the rules were checked (" + rules.checked + "). Check for later notifications.");

    return { ok: !errors.length, errors: errors, issues: issues, notes: notes, lines: lines, docs: docs, draft: !!(errors.length || issues.length),
             supplierState: supplierState, posState: posState, inter: inter, recipientRegistered: rcReg, posChoice: posChoice, posAsk: posAsk, generalPos: general };
  }

  // What a "checked" tick is bound to: supplier type, fee head, which rate and its value. Change any and the tick lapses.
  function confirmKey(c, head, kind) { return [kind, head, c.rateKey || "rule", String(c.rateBp)].join(":"); }

  var DOC_TITLES = { receipt: "Fee receipt", bill: "Bill of supply", invoice: "Tax invoice", combined: "Invoice-cum-bill of supply" };
  var DOC_RULES = {
    receipt: "Unregistered supplier: no GST may be collected (section 32, CGST Act)",
    bill: "Rule 49, CGST Rules (exempt and nil-rated supplies)",
    invoice: "Section 31, CGST Act and rule 46, CGST Rules",
    combined: "Rule 46A, CGST Rules (taxable and exempt supplies to an unregistered recipient)"
  };
  function doc(type, serialKey, lines) {
    var t = { taxable: 0n, cgst: 0n, sgst: 0n, igst: 0n, tax: 0n, total: 0n };
    lines.forEach(function (l) { Object.keys(t).forEach(function (k) { t[k] += l[k]; }); });
    return { type: type, title: DOC_TITLES[type], rule: DOC_RULES[type], serialKey: serialKey, lines: lines, totals: t };
  }

  var api = {
    RULES: RULES, KINDS: KINDS, HEADS: HEADS, SCHEMES: SCHEMES, STATES: STATES, UTGST: UTGST, DOC_TITLES: DOC_TITLES,
    parseNumber: parseNumber, parseMoney: parseMoney, parseRate: parseRate, divRound: divRound, formatINR: formatINR, formatRate: formatRate,
    isISODate: isISODate, checkGstin: checkGstin, gstinCheckChar: gstinCheckChar, validSerial: validSerial,
    classify: classify, confirmKey: confirmKey, lineTax: lineTax, compute: compute
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EduGST = api;
})(this);
