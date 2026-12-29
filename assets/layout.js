/* The fee document layout — the ONLY place it is defined. This is this tool's own working layout listing the
   particulars of rules 46, 46A and 49 of the CGST Rules; it is not a prescribed form. Pure: returns an HTML string. */
(function (root) {
  "use strict";
  var G = (typeof module !== "undefined" && module.exports) ? require("./edu.js") : root.EduGST;
  var fmt = G.formatINR, pct = G.formatRate;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function niceDate(iso) {
    if (!G.isISODate(iso)) return iso || "—";
    return +iso.slice(8) + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+iso.slice(5, 7) - 1] + " " + iso.slice(0, 4);
  }
  function stateLabel(code) { return code && G.STATES[code] ? G.STATES[code] + " (" + code + ")" : "—"; }
  function td(label, v, cls) { return "<td data-label='" + esc(label) + "'" + (cls ? " class='" + cls + "'" : "") + ">" + v + "</td>"; }

  // res = EduGST.compute(...) result; ctx = { profile, recipient, date, serial, serial2 }
  function renderDocs(res, ctx) {
    if (!res.ok) return "";
    var p = ctx.profile, rc = ctx.recipient;
    var levy = res.supplierState && G.UTGST[res.supplierState] ? "UTGST" : "SGST";
    return res.docs.map(function (d) {
      var taxCols = d.type === "invoice" || d.type === "combined";
      var h = "<article class='doc" + (res.draft ? " is-draft" : "") + "'>";
      if (res.draft) h += "<p class='stamp'>DRAFT — not for issue. Resolve the items listed above first.</p>";
      h += "<div class='dochead'><div><h3>" + esc(d.title) + "</h3><div class='dk'>" + esc(d.rule) + "</div></div>" +
        "<div class='docright'>No. <b>" + esc(ctx[d.serialKey] || "—") + "</b><br>Date: " + esc(niceDate(ctx.date)) + "</div></div>";
      h += "<div class='parties'><div><div class='dk'>Supplier</div><b>" + esc(p.name || "—") + "</b><br>" + esc(p.addr || "") +
        "<br>" + (p.registered ? "GSTIN: " + esc(String(p.gstin || "").toUpperCase()) : "Not registered for GST") + "</div>" +
        "<div><div class='dk'>Student / payer</div><b>" + esc(rc.name || "—") + "</b>" + (rc.addr ? "<br>" + esc(rc.addr) : "") +
        (res.recipientRegistered ? "<br>GSTIN: " + esc(String(rc.gstin).toUpperCase()) : "") +
        (p.registered ? "<br>Place of supply: " + esc(stateLabel(res.posState)) : "") + "</div></div>";

      h += "<div class='tablewrap' tabindex='0'><table class='breakdown doctable'><thead><tr><th>#</th><th>Description</th><th>SAC / HSN</th><th class='num'>" + (taxCols ? "Taxable value" : "Amount") + "</th>";
      if (taxCols) h += "<th class='num'>Rate</th>" + (res.inter ? "<th class='num'>IGST</th>" : "<th class='num'>CGST</th><th class='num'>" + levy + "</th>") + "<th class='num'>Total</th>";
      h += "</tr></thead><tbody>";
      d.lines.forEach(function (l) {
        var ex = l.rateBp === 0n;
        h += "<tr>" + td("#", l.n) + td("Description", esc(l.desc) + (ex && l.cls.note && p.registered ? "<div class='exnote'>" + esc(l.cls.note) + "</div>" : "")) +
          td("SAC / HSN", esc(l.sac || "—")) + td(taxCols ? "Taxable value" : "Amount", fmt(l.taxable), "num");
        if (taxCols) {
          h += td("Rate", ex ? "Exempt / nil" : pct(l.rateBp), "num");
          h += res.inter ? td("IGST", fmt(l.igst), "num") : td("CGST " + (ex ? "" : pct(l.rateBp / 2n)), fmt(l.cgst), "num") + td(levy + " " + (ex ? "" : pct(l.rateBp / 2n)), fmt(l.sgst), "num");
          h += td("Total", fmt(l.total), "num");
        }
        h += "</tr>";
      });
      h += "</tbody></table></div>";

      var t = d.totals, rows = [];
      if (taxCols) {
        rows.push(["Taxable value", fmt(t.taxable)]);
        if (res.inter) rows.push(["IGST", fmt(t.igst)]); else { rows.push(["CGST", fmt(t.cgst)]); rows.push([levy, fmt(t.sgst)]); }
      }
      h += "<table class='breakdown totals'><tbody>" + rows.map(function (r) { return "<tr><td>" + r[0] + "</td><td class='num'>" + r[1] + "</td></tr>"; }).join("") +
        "<tr class='total'><td>Total</td><td class='num'>" + fmt(t.total) + "</td></tr></tbody></table>";
      if (taxCols) h += "<p class='dk'>Tax payable on reverse charge: No.</p>";
      if (d.type === "bill") h += "<p class='dk'>No GST is charged on this bill of supply: every item is exempt or nil-rated, for the reason given against it.</p>";
      if (d.type === "receipt") h += "<p class='dk'>The supplier is not registered under GST and has not charged any GST.</p>";
      h += "<p class='sign'>Signature of supplier or authorised representative</p>";
      h += "<p class='layoutnote'>Layout: this tool's own working layout, listing the particulars it reads in rules 46, 46A and 49 of the CGST Rules. It is not a published form. Check it against the current rules before relying on it.</p>";
      return h + "</article>";
    }).join("");
  }

  var api = { renderDocs: renderDocs, esc: esc, niceDate: niceDate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.EduLayout = api;
})(this);
