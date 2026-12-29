"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../assets/edu.js");
const L = require("../assets/layout.js");
const RULES = G.RULES;

// Valid GSTINs built with the real check character: Karnataka (29) and Maharashtra (27).
const gst = (st) => { const b = st + "ABCDE1234F1Z"; return b + G.gstinCheckChar(b); };
const KA = gst("29"), MH = gst("27");
const D = "2026-12-29";
const base = (over) => Object.assign({
  profile: { name: "Example Institute", addr: "1 Main Road", registered: true, gstin: KA, kind: "coaching" },
  date: D, serial: "FEE/26-27/1", serial2: "BOS/26-27/1",
  recipient: { name: "A Student", addr: "Bengaluru", gstin: "", state: "29" },
  lines: []
}, over);

// ---------- Mislead 5: numbers ----------

test("money parser accepts only well-formed thousands commas (trap 25)", () => {
  assert.equal(G.parseMoney("1,00,000").value, 10000000n);   // Indian grouping
  assert.equal(G.parseMoney("100,000").value, 10000000n);    // international grouping
  assert.equal(G.parseMoney("12,34,567.50").value, 123456750n);
  assert.equal(G.parseMoney("25000").value, 2500000n);
  assert.equal(G.parseMoney(".5").value, 50n);
  for (const bad of ["1,5", "1,00,00", "80,50", "1,000,00,000", "-1", "1e3", "1.", "12.345", "₹500"]) {
    const r = G.parseMoney(bad);
    assert.equal(r.ok, false, bad);
    assert.match(r.error, new RegExp(bad.replace(/[.$]/g, "\\$&")), "message quotes what was typed: " + bad);
  }
});

test("every amount the tool writes reads back through the same parser", () => {
  for (const p of [0n, 99n, 123456n, 12345678n, 100000000n, 1234567890n]) {
    assert.equal(G.parseMoney(G.formatINR(p, true)).value, p);
  }
  for (const bp of [0n, 250n, 1800n, 1250n]) assert.equal(G.parseRate(G.formatRate(bp).slice(0, -1)).value, bp);
});

test("tax arithmetic, hand-checked: exclusive, inclusive, IGST", () => {
  assert.deepEqual(G.lineTax(2500000n, 1800n, false, false), { taxable: 2500000n, cgst: 225000n, sgst: 225000n, igst: 0n, tax: 450000n });
  // ₹50,000 including 18%: 50000/1.18 = 42372.88; half of 18% of that = 3813.56 each; value = 50000 - 7627.12
  const inc = G.lineTax(5000000n, 1800n, true, false);
  assert.deepEqual(inc, { taxable: 4237288n, cgst: 381356n, sgst: 381356n, igst: 0n, tax: 762712n });
  assert.equal(inc.taxable + inc.tax, 5000000n, "inclusive fee is preserved to the paisa");
  assert.deepEqual(G.lineTax(1000000n, 1800n, false, true), { taxable: 1000000n, cgst: 0n, sgst: 0n, igst: 180000n, tax: 180000n });
  // odd paisa: ₹100.03 at 9% each half = 9.0027 -> 9.00
  assert.equal(G.lineTax(10003n, 1800n, false, false).cgst, 900n);
});

test("a tax that rounds to nothing is reported as rounding, not as exempt (trap 22)", () => {
  const r = G.compute(base({ lines: [{ head: "coaching", amount: "0.02" }] }));
  assert.equal(r.lines[0].tax, 0n);
  assert.equal(r.lines[0].roundedToZero, true);
  assert.equal(r.docs[0].type, "invoice", "still a taxable supply on a tax invoice");
  assert.ok(r.notes.some((n) => /rounds to ₹0.00/.test(n)));
});

test("place of supply: other state on record -> IGST; registered payer -> its GSTIN state; none -> own state", () => {
  let r = G.compute(base({ recipient: { name: "S", state: "27", pos: "there:27" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.inter, true); assert.equal(r.lines[0].igst, 180000n); assert.equal(r.lines[0].cgst, 0n); assert.equal(r.draft, false, r.issues.join("|"));
  r = G.compute(base({ recipient: { name: "Co", gstin: MH, state: "29" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.posState, "27"); assert.equal(r.inter, true);
  r = G.compute(base({ recipient: { name: "S", state: "" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.inter, false); assert.ok(r.notes.some((n) => /12\(2\)\(b\)\(ii\)/.test(n)));
});

// ---------- Mislead 1: exempting because the supplier "is an institute" ----------

test("supplier first: a recognised college's course is exempt only when it leads to a recognised qualification", () => {
  assert.equal(G.classify({ head: "tuition", qualifies: true }, "recognised", D).status, "exempt");
  const c = G.classify({ head: "tuition", qualifies: false }, "recognised", D);
  assert.equal(c.status, "taxable"); assert.equal(c.rateBp, 1800n);
});

test("ITI course is exempt only when confirmed as an approved vocational education course", () => {
  assert.equal(G.classify({ head: "skill", qualifies: true }, "iti", D).ref, RULES.entry66.ref);
  assert.equal(G.classify({ head: "skill", qualifies: false }, "iti", D).status, "taxable");
  assert.equal(G.classify({ head: "tuition", qualifies: true }, "iti", D).status, "exempt", "an ITI's course fee is routed to the skill rule");
});

test("entry 69 needs a listed scheme, a proof reference, and for NSDC training partners a date from 16 Jan 2025", () => {
  assert.equal(G.classify({ head: "skill", scheme: "" }, "ncvet", D).status, "taxable");
  const ok = G.classify({ head: "skill", scheme: "nsqf", proof: "AB/123" }, "ncvet", D);
  assert.equal(ok.status, "exempt"); assert.equal(ok.needs.length, 0); assert.match(ok.note, /AB\/123/);
  const noProof = G.classify({ head: "skill", scheme: "nsqf", proof: " " }, "ncvet", D);
  assert.equal(noProof.status, "exempt"); assert.equal(noProof.needs.length, 1);
  assert.equal(G.classify({ head: "skill", scheme: "nsdp", proof: "x" }, "tp", "2025-01-15").status, "taxable");
  const tp = G.classify({ head: "skill", scheme: "nsdp", proof: "x" }, "tp", "2025-01-16");
  assert.equal(tp.status, "exempt"); assert.match(tp.ref, /69\(f\)/);
  // a missing proof stamps the whole document DRAFT
  const r = G.compute(base({ profile: { name: "T", addr: "A", registered: true, gstin: KA, kind: "ncvet" }, lines: [{ head: "skill", scheme: "nsqf", amount: "8000" }] }));
  assert.equal(r.draft, true); assert.ok(r.issues.some((i) => /accreditation/.test(i)));
});

test("documents dated before the tool's rules start are refused, not classified", () => {
  const r = G.compute(base({ date: "2024-10-09", lines: [{ head: "coaching", amount: "100" }] }));
  assert.equal(r.ok, false); assert.equal(r.docs.length, 0);
  assert.ok(r.errors.some((e) => /10 Oct 2024/.test(e)));
});

// ---------- Mislead 2: coaching passed off as school tuition ----------

test("coaching is 18% whoever supplies it, and a coaching centre's 'tuition' is not school education", () => {
  for (const k of Object.keys(G.KINDS)) {
    const c = G.classify({ head: "coaching" }, k, D);
    assert.equal(c.status, "taxable", k); assert.equal(c.rateBp, 1800n); assert.equal(c.sac, "999293");
  }
  const t = G.classify({ head: "tuition", level: "secondary" }, "coaching", D);
  assert.equal(t.status, "taxable"); assert.match(t.why.join(" "), /not an educational institution/);
  assert.equal(G.classify({ head: "tuition", level: "primary" }, "school", D).sac, "999220");
});

// ---------- Mislead 3: GST where it can't be charged, wrong document ----------

test("unregistered supplier: plain fee receipt, no GST on any line, and an inclusive fee is flagged", () => {
  const r = G.compute(base({ profile: { name: "Tutor", addr: "A", registered: false, gstin: "", kind: "coaching" },
    lines: [{ head: "coaching", amount: "12,000", inclusive: true }] }));
  assert.equal(r.docs[0].type, "receipt");
  assert.equal(r.lines[0].tax, 0n); assert.equal(r.lines[0].total, 1200000n);
  assert.ok(r.notes.some((n) => /section 32/.test(n)));
  assert.ok(r.issues.some((i) => /cannot include GST/.test(i)));
});

test("document type follows the mix: bill of supply, tax invoice, invoice-cum-bill, or two documents", () => {
  const school = { name: "S", addr: "A", registered: true, gstin: KA, kind: "school" };
  let r = G.compute(base({ profile: school, lines: [{ head: "tuition", amount: "30000" }, { head: "transport", amount: "6000" }] }));
  assert.deepEqual(r.docs.map((d) => d.type), ["bill"]); assert.equal(r.docs[0].totals.tax, 0n);
  r = G.compute(base({ lines: [{ head: "coaching", amount: "30000" }] }));
  assert.deepEqual(r.docs.map((d) => d.type), ["invoice"]);
  const mixed = [{ head: "tuition", amount: "30000" }, { head: "coaching", amount: "10000" }];
  r = G.compute(base({ profile: school, lines: mixed }));
  assert.deepEqual(r.docs.map((d) => d.type), ["combined"]);
  assert.equal(r.docs[0].totals.tax, 180000n);
  r = G.compute(base({ profile: school, recipient: { name: "Sponsor Co", gstin: MH }, lines: mixed }));
  assert.deepEqual(r.docs.map((d) => d.type + ":" + d.serialKey), ["invoice:serial", "bill:serial2"]);
  r = G.compute(base({ profile: school, recipient: { name: "Sponsor Co", gstin: MH }, serial2: "FEE/26-27/1", lines: mixed }));
  assert.ok(r.issues.some((i) => /different numbers/.test(i)));
});

test("bad GSTINs are refused instead of guessed", () => {
  const bad = KA.slice(0, 14) + (KA[14] === "A" ? "B" : "A");
  assert.equal(G.checkGstin(bad).ok, false);
  const r = G.compute(base({ profile: { name: "X", addr: "A", registered: true, gstin: bad, kind: "coaching" }, lines: [{ head: "coaching", amount: "1" }] }));
  assert.equal(r.ok, false);
});

// ---------- Mislead 4: an unsourced rate shown as settled ----------

test("guidance and secondary-source rates stamp DRAFT until confirmed, and the tick lapses when the context changes", () => {
  const ln = { head: "hostel", amount: "9000" };
  let r = G.compute(base({ lines: [ln] }));
  assert.equal(r.lines[0].cls.ruleStatus, "guidance"); assert.equal(r.draft, true);
  const key = G.confirmKey(r.lines[0].cls, "hostel", "coaching");
  r = G.compute(base({ lines: [Object.assign({}, ln, { confirmed: key })] }));
  assert.equal(r.draft, false, r.issues.join("|"));
  r = G.compute(base({ lines: [Object.assign({}, ln, { head: "mess", confirmed: key })] }));
  assert.equal(r.draft, true, "a tick given for the hostel does not carry to the mess");
  const books = G.compute(base({ lines: [{ head: "books", bookType: "printed", amount: "800" }] }));
  assert.equal(books.lines[0].cls.ruleStatus, "secondary"); assert.equal(books.draft, true);
});

test("an edited rate is marked edited and needs a fresh tick", () => {
  const rules = JSON.parse(JSON.stringify(RULES, (k, v) => (typeof v === "bigint" ? v.toString() : v)));
  rules.entry12A.maxPerMonth = RULES.entry12A.maxPerMonth;
  rules.rates.edu.bp = 1200; rules.rates.edu.edited = true;
  const r = G.compute(base({ rules, lines: [{ head: "coaching", amount: "1000" }] }));
  assert.equal(r.lines[0].rateBp, 1200n); assert.equal(r.lines[0].cls.ruleStatus, "edited"); assert.equal(r.draft, true);
});

test("hostel by a non-institution: entry 12A only within its limits, inclusive", () => {
  const h = (m, d) => G.classify({ head: "hostel", monthly: m, days: d }, "coaching", D);
  assert.equal(h(2000000n, 90).status, "exempt");
  assert.equal(h(2000001n, 90).status, "taxable");
  assert.equal(h(2000000n, 89).status, "taxable");
  assert.equal(h(null, null).ruleStatus, "guidance");
  assert.equal(G.classify({ head: "hostel" }, "school", D).status, "exempt", "school's own hostel: entry 66(a)");
});

// ---------- Mislead 6: a missing rule must not read as exempt ----------

test("'other' fees, unknown books and an undecided supplier are never exempt by default", () => {
  for (const k of Object.keys(G.KINDS)) {
    const o = G.classify({ head: "other" }, k, D);
    assert.equal(o.status, "taxable", k); assert.notEqual(o.ruleStatus, "sourced");
  }
  assert.equal(G.classify({ head: "books", bookType: "other" }, "school", D).status, "taxable");
  assert.equal(G.classify({ head: "books", bookType: "notebook" }, "school", "2025-09-21").ruleStatus, "guidance");
  assert.equal(G.classify({ head: "tuition" }, "unsure", D).status, "taxable");
  assert.equal(G.classify({ head: "tuition" }, "", D).status, "refused");
});

// ---------- the printed document ----------

test("layout: DRAFT stamp, exemption notes, no tax columns on a bill of supply, disclaimer present", () => {
  const school = { name: "S <b>", addr: "A", registered: true, gstin: KA, kind: "school" };
  const ctx = base({ profile: school, lines: [{ head: "tuition", amount: "30000" }] });
  const res = G.compute(ctx);
  const html = L.renderDocs(res, ctx);
  assert.equal(res.draft, false, res.issues.join("|"));
  assert.doesNotMatch(html, /DRAFT/);
  assert.match(html, /Bill of supply/); assert.match(html, /entry 66\(a\)/); assert.doesNotMatch(html, /<th[^>]*>CGST/);
  assert.match(html, /S &lt;b&gt;/, "names are escaped");
  assert.match(html, /not a published form/);
  const draft = base({ lines: [{ head: "other", amount: "100" }] });
  assert.match(L.renderDocs(G.compute(draft), draft), /DRAFT/);
});

// ---------- Review, 29 Dec 2026 ----------

test("review: section 12(2) is only the general rule — hostel and mess stay in the supplier's state, coaching to an outstation student needs a choice", () => {
  // unregistered student with a Maharashtra address, live coaching in Karnataka: disputed, so DRAFT until chosen
  let r = G.compute(base({ recipient: { name: "S", state: "27" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.posAsk, true); assert.equal(r.posChoice, true); assert.equal(r.draft, true);
  assert.ok(r.issues.some((x) => /12\(5\)\(b\)/.test(x) && /12\(2\)\(b\)/.test(x)), r.issues.join("|"));
  r = G.compute(base({ recipient: { name: "S", state: "27", pos: "here:27" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.inter, false); assert.equal(r.posState, "29"); assert.equal(r.lines[0].cgst, 90000n); assert.equal(r.lines[0].sgst, 90000n); assert.equal(r.draft, false, r.issues.join("|"));
  // a choice made for another state lapses
  r = G.compute(base({ recipient: { name: "S", state: "32", pos: "here:27" }, lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.posChoice, true);
  // a taxable mess fee paid by a Maharashtra company: 12(4), Karnataka, CGST + SGST, no choice asked
  const tick = (head) => "coaching:" + head + ":residual:1800";
  r = G.compute(base({ recipient: { name: "Co", gstin: MH }, lines: [{ head: "mess", amount: "12000", confirmed: tick("mess") }] }));
  assert.equal(r.inter, false); assert.equal(r.posAsk, false); assert.equal(r.lines[0].cgst, 108000n); assert.ok(r.notes.some((n) => /12\(3\), 12\(4\) and 12\(9\)\(b\)/.test(n)));
  // a taxable hostel for an outstation student: 12(3), CGST + SGST
  r = G.compute(base({ recipient: { name: "S", state: "27" }, lines: [{ head: "hostel", amount: "75000", monthly: "25000", days: "90", confirmed: tick("hostel") }] }));
  assert.equal(r.inter, false); assert.equal(r.lines[0].sgst, 675000n); assert.equal(r.draft, false, r.issues.join("|"));
  // a student's transport boards here (12(9)(b)); a registered payer's transport follows the payer (12(9)(a))
  r = G.compute(base({ recipient: { name: "S", state: "27" }, lines: [{ head: "transport", amount: "8000", confirmed: tick("transport") }] }));
  assert.equal(r.inter, false); assert.equal(r.posAsk, false);
  r = G.compute(base({ recipient: { name: "Co", gstin: MH }, lines: [{ head: "transport", amount: "8000", confirmed: tick("transport") }] }));
  assert.equal(r.inter, true);
  // coaching to the registered company (its state) plus mess (our state) cannot share one document
  r = G.compute(base({ recipient: { name: "Co", gstin: MH }, lines: [{ head: "coaching", amount: "10000" }, { head: "mess", amount: "12000", confirmed: tick("mess") }] }));
  assert.equal(r.ok, false); assert.ok(r.errors.some((x) => /separate document/.test(x)));
  // the same student in the supplier's own state: nothing to choose
  r = G.compute(base({ lines: [{ head: "coaching", amount: "10000" }] }));
  assert.equal(r.posAsk, false); assert.equal(r.inter, false);
});

test("review: an unknown choice sent straight to compute() is refused, never matched as an institution, scheme or state", () => {
  for (const junk of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
    let r = G.compute(base({ profile: { name: "X", addr: "Y", registered: true, gstin: KA, kind: junk }, lines: [{ head: "hostel", amount: "50000" }] }));
    assert.equal(r.ok, false, "kind " + junk); assert.ok(r.errors.some((x) => /kind of supplier/.test(x)));
    r = G.compute(base({ lines: [{ head: junk, amount: "1000" }] }));
    assert.equal(r.ok, false, "head " + junk);
    r = G.compute(base({ profile: { name: "X", addr: "Y", registered: true, gstin: KA, kind: "ncvet" }, lines: [{ head: "skill", amount: "1000", scheme: junk, proof: "P1" }] }));
    assert.equal(r.lines[0].cls.status, "taxable", "scheme " + junk);
    r = G.compute(base({ recipient: { name: "S", state: junk }, lines: [{ head: "coaching", amount: "1000" }] }));
    assert.equal(r.inter, false, "state " + junk); assert.equal(r.posState, "29");
    r = G.compute(base({ profile: { name: "X", addr: "Y", registered: true, gstin: KA, kind: "school" }, lines: [{ head: "tuition", amount: "1000", level: junk }] }));
    assert.equal(r.lines[0].sac, "999231", "level " + junk);
  }
});

test("review: the shared default rate says it also covers uniforms, stationery and kits", () => {
  assert.match(RULES.rates.residual.label, /uniforms, stationery, kits/);
  assert.match(RULES.rates.residual.label, /One rate for all of them/);
});
