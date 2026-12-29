# Education-services GST exemption & fee-invoice classifier

A free, single-page tool for schools, coaching centres, skilling providers and training
institutes in **India**. It tells you, fee head by fee head, whether a fee is **GST-exempt or
taxable**. It gives the **notification entry and the reasoning** for each answer, computes the
GST, and prints the right fee document with the SAC / HSN code and exemption notes. Part of
the **Open MSME** family of free tools for micro and small businesses in India and the Philippines.

Live: <https://sreenivas-sadhu-prabhakara.github.io/education-services-gst-exemption-fee/>

## What it does

1. **Supplier first.** Choose what kind of supplier you are: a school (pre-school to higher
   secondary), a college or institute giving a qualification recognised by Indian law, an
   ITI / ITC or Modular Employable Skill course provider, an NSDC / NCVET-recognised body, an
   NSDC-approved training partner, or a coaching centre / private trainer.
2. **Then the course, then the fee head.** For each fee (tuition, coaching, vocational / skill
   course, hostel, mess, books, transport, other) the tool returns **Exempt / nil** or
   **Taxable at a rate**. Each answer names the rule it rests on, explains why, and says whether
   the rate is sourced or unconfirmed. It asks for the facts the rule needs. For a recognised
   course, does it lead to the recognised qualification? For entry 69, which scheme, and the
   accreditation reference? For a hostel, the monthly charge and the length of stay?
3. **GST.** Exclusive or tax-inclusive fees, CGST + SGST/UTGST or IGST by place of supply,
   all in integer paise.
4. **The right document.** It prints a fee receipt (unregistered supplier, no GST), a bill
   of supply (only exempt fees), a tax invoice (only taxable fees), or an invoice-cum-bill of
   supply (a mix for an unregistered student or parent). A mix for a registered payer gets two
   documents. The document is stamped **DRAFT** until every unconfirmed rate has been checked
   and every required particular is filled in.

All data stays in your browser's local storage. The page makes no network calls.

## Who it's for

Owners and accountants of coaching centres, skilling providers, pre-schools, schools and
training institutes who are unsure whether their fees attract GST, and who want each fee
document to carry the right code and exemption note.

## Rules it implements

Checked on 29 Dec 2026. Statuses: **sourced** means read in the notification text or an
official CBIC / GST Council document. **Unconfirmed** means the document stays DRAFT until
the operator ticks "I have checked this rate". All rates live in `assets/rules.js` and can be
edited on the page. An edited rate counts as unconfirmed.

| Rule | What the tool does | Source (date read) | Status |
|---|---|---|---|
| Entry 66(a), Notification 12/2017-Central Tax (Rate). "Educational institution", para 2(y)(i)–(iii). "Approved vocational education course", para 2(h) | Covers services by a school, a recognised-qualification course provider or an approved vocational course provider to its own students, including its own hostel, mess and transport: nil. A course outside the recognised qualification or the approved course is taxable. | CBEC flyer *GST on Education Services*, <https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/GST_Education_Services.pdf> (29 Dec 2026) | sourced |
| Entry 69, as substituted by Notification 08/2024-CT(Rate), in force 10 Oct 2024 | Covers NSDC, NCVET, and NCVET-recognised awarding bodies, assessment agencies and accredited training bodies. The course must be under an NSDC scheme, the NSCMRS, or an NSQF-aligned qualification with an NCVET-approved package: nil. Without a scheme it is taxable. Without a proof reference the document stays DRAFT. | <https://gstcouncil.gov.in/sites/default/files/2024-10/ctr-08-2024.pdf> (29 Dec 2026) | sourced |
| Entry 69(f), inserted by Notification 06/2025-CT(Rate) of 16 Jan 2025 | Covers NSDC-approved training partners for the same courses, on documents dated from 16 Jan 2025. Earlier dates are taxable. | <https://gstcouncil.gov.in/sites/default/files/2025-01/ctr06-2025.pdf> (29 Dec 2026) | sourced |
| Entry 12A, inserted by Notification 04/2024-CT(Rate), from 15 Jul 2024 | Covers a hostel run by a supplier that is not an eligible institution: nil if the charge is up to ₹20,000 per person per month and the continuous stay is at least 90 days. Both limits are inclusive. | West Bengal notification 1273-F.T. (corresponding to 04/2024-CT(Rate)), <https://comtax.wb.gov.in/GST/GST_Notifications/1273-FT_20240807.pdf> (29 Dec 2026) | sourced |
| Coaching and other education services not exempt: 18% (heading 9992) | Coaching and test preparation are 18%, whoever supplies them, including coaching for school classes. | CBEC flyer above; Gujarat ruling of May 2026, <https://taxguru.in/?p=1089846> (via the catalog's law check, 22 Dec 2026) | sourced |
| SAC codes 999210–999299, 9963, 9964 | These are the suggested codes on each fee. Each one can be edited. | CBEC flyer above (29 Dec 2026) | sourced |
| Hostel, mess, transport or other service by a supplier that is not an eligible institution | No rule in this tool decides it. The default is 18% ("treat as 18% until shown otherwise"), and it is never shown as exempt. | — | **unconfirmed** |
| Printed books, HSN 4901: nil | Books are goods and follow their own rate. | Secondary only: <https://razorpay.com/learn/gst-on-books/> (29 Dec 2026) | **unconfirmed** |
| Exercise books / notebooks, HSN 4820: nil from 22 Sep 2025 | Before that date they are not in the tool's data. | Secondary only: <https://busy.in/gst-rates/paper/> (29 Dec 2026) | **unconfirmed** |
| Section 32, CGST Act | A supplier that is not registered may not collect GST, so it gets a fee receipt with no tax. | Act text (not re-read for this tool) | sourced in the Act |
| Rules 46, 46A and 49, CGST Rules | These decide the document type and its particulars. | Rules (not re-read for this tool) | see *Scope* |
| Section 12(2), (3), (4) and (5), IGST Act | Place of supply. General rule 12(2): the payer's GSTIN state, otherwise the state on the address record, otherwise the supplier's state. A taxable hostel (12(3), where the property is), mess (12(4), where performed) or a student's transport (12(9)(b), where the passenger boards) is placed in the supplier's state; mixed with fees placed elsewhere, it must go on a separate document. Training to an unregistered person is placed where it is performed (12(5)(b)), so for a student whose address is in another state the document stays DRAFT until you choose 12(5)(b) or 12(2)(b). | CBIC tax information portal, section 12 of the IGST Act, <https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section12_v1.00.html> (29 Dec 2026) | sourced; the choice is **unconfirmed** |
| Live coaching, in person or online, as training under section 12(5): intra-state | Shown as one side of the choice above, never applied without it. Binds only the applicant. | Rajasthan AAR RAJ/AAR/2025-26/23, 25 Mar 2026 (Allen Career Institute), as summarised at <https://www.patronaccounting.com/case-laws/aar/m-s-allen-career-institute-private-limited-raj-aar-2025-26-23-dated-25-03-2026> (29 Dec 2026); order text not read | **unconfirmed** |

The printed layout is **this tool's own working layout**, listing the particulars it reads in
rules 46, 46A and 49. It is not a published form. Check it against the current rules before you
rely on it. The layout lives in one file, `assets/layout.js`.

## Install and run

No build step, no dependencies. Serve the folder and open it:

```sh
python3 -m http.server 8137
```

then visit <http://localhost:8137/>. Tests (Node 18+):

```sh
node --test
```

`assets/rules.js` holds every rate, date and code with its source. `assets/edu.js` holds the
pure classification and arithmetic (BigInt paise and basis points, no floats). `assets/layout.js`
renders the document, and `assets/app.js` wires the page. The tests in `test/edu.test.cjs` are
grouped by the six ways the tool could mislead its user:

1. Exempting a fee because the supplier calls itself an institution, though the course does
   not qualify (or is dated before the rule).
2. Coaching for school classes passed off as exempt school tuition.
3. GST charged where it cannot be, or the wrong document (unregistered supplier, exempt-only
   fees, a mix for a registered payer).
4. An unsourced or edited rate shown as settled.
5. Wrong arithmetic: inclusive fees, IGST versus CGST + SGST, paisa rounding, a tax that rounds
   to zero, and commas typed in amounts (`1,5` is refused, not read as 15).
6. A fee with no rule in the tool reading as exempt.

## Scope and accuracy

- **Not tax advice.** It reads the rules as of 29 Dec 2026. Advance rulings on coaching and
  skilling differ from state to state.
- It does not decide **composite / bundled supplies**, such as one inseparable boarding-school
  fee. It does not cover a contractor's supply billed directly to students, entrance-exam fees
  (entry 66(aa)), or supplies made *to* an institution (entry 66(b)).
- It does not track your turnover or the registration threshold. It does not file returns,
  generate e-invoices (IRN), or keep a register of issued documents. You keep the document
  numbers in sequence.
- Goods rates beyond printed books and notebooks (uniforms, stationery, kits) are not held.
  They share one editable default rate with every other fee the tool has no rule for (hostel,
  mess and transport by a non-institution, "other"). If two such fees need different rates,
  put them on separate documents.
- Transport for a student with no GSTIN is placed where the passenger boards (section 12(9)(b));
  the tool takes that as your state. For a registered payer it follows the payer (12(9)(a)).
- Documents dated before 10 Oct 2024 are refused, because the tool's entry 69 rules start then.
- **Privacy:** what you type stays in this browser's local storage, on this device. Anyone who
  can use this browser profile can read it. If the saved data cannot be read, it is kept under
  a separate name and nothing is overwritten until you choose to start fresh.

MIT licensed.
