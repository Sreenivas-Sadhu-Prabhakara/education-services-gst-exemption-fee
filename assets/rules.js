/* Every rate, threshold, date and code this tool uses, in ONE place, each with its source.
   status: "sourced"   = read in the notification text or an official CBIC/GST Council document
           "secondary" = only secondary sources were found: shown as unconfirmed, DRAFT until the operator confirms
           "guidance"  = no rule in this tool decides it: a cautious default, DRAFT until the operator confirms
   Rates are basis points (1800 = 18%). Money is paise. Dates ISO. Checked 29 Dec 2026. */
(function (root) {
  "use strict";
  var RULES = {
    checked: "2026-12-29",
    // Earliest invoice date this tool will classify: the day entry 69 took its current wording.
    validFrom: "2024-10-10",

    rates: {
      edu: {
        bp: 1800, status: "sourced",
        label: "Education services not exempt (coaching, test preparation, courses outside entry 66/69)",
        ref: "Notification 11/2017-CT(Rate), heading 9992 (18%); coaching at 18% confirmed again in a May 2026 Gujarat ruling",
        sources: ["https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/GST_Education_Services.pdf", "https://taxguru.in/?p=1089846"]
      },
      residual: {
        bp: 1800, status: "guidance",
        label: "Every fee no rule in this tool decides: hostel, mess or transport by a supplier that is not an eligible institution, uniforms, stationery, kits and other fees. One rate for all of them",
        ref: "No rule in this tool decides it. 18% is a cautious default until you or your adviser confirm the right rate",
        sources: []
      },
      book4901: {
        bp: 0, status: "secondary",
        label: "Printed books (HSN 4901)",
        ref: "Nil rate in secondary sources. Not checked against the notification text",
        sources: ["https://razorpay.com/learn/gst-on-books/"]
      },
      book4820: {
        bp: 0, status: "secondary", from: "2025-09-22",
        label: "Exercise books and notebooks (HSN 4820), from 22 Sep 2025",
        ref: "Nil from 22 Sep 2025 in secondary sources. Not checked against the notification text",
        sources: ["https://busy.in/gst-rates/paper/"]
      }
    },

    // Entry 12A, Notification 12/2017-CT(Rate), inserted by 04/2024-CT(Rate) from 15 Jul 2024:
    // accommodation of value up to Rs 20,000 per person per month, for at least 90 continuous days.
    entry12A: {
      from: "2024-07-15", maxPerMonth: 2000000n, minDays: 90,
      ref: "Entry 12A, Notification 12/2017-CT(Rate), inserted by 04/2024-CT(Rate)",
      source: "https://comtax.wb.gov.in/GST/GST_Notifications/1273-FT_20240807.pdf"
    },

    // Entry 69 as substituted by 08/2024-CT(Rate) from 10 Oct 2024; item (f) added by 06/2025-CT(Rate) of 16 Jan 2025.
    entry69: {
      from: "2024-10-10", tpFrom: "2025-01-16",
      ref: "Entry 69, Notification 12/2017-CT(Rate), as substituted by 08/2024-CT(Rate)",
      tpRef: "Entry 69(f), Notification 12/2017-CT(Rate), inserted by 06/2025-CT(Rate)",
      sources: ["https://gstcouncil.gov.in/sites/default/files/2024-10/ctr-08-2024.pdf", "https://gstcouncil.gov.in/sites/default/files/2025-01/ctr06-2025.pdf"]
    },

    entry66: {
      ref: "Entry 66(a), Notification 12/2017-CT(Rate)",
      source: "https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/GST_Education_Services.pdf"
    },

    // SAC codes from the CBEC flyer "GST on Education Services" (annexure to Notification 11/2017-CT(Rate)).
    sac: {
      "999210": "Pre-primary education services",
      "999220": "Primary education services",
      "999231": "Secondary education services, general",
      "999232": "Secondary education services, technical and vocational",
      "999241": "Higher education services, general",
      "999242": "Higher education services, technical",
      "999243": "Higher education services, vocational",
      "999249": "Other higher education services",
      "999259": "Specialised education services",
      "999291": "Cultural education services",
      "999292": "Sports and recreation education services",
      "999293": "Commercial training and coaching services",
      "999294": "Other education and training services n.e.c.",
      "999299": "Other educational support services",
      "9963": "Accommodation, food and beverage services",
      "9964": "Passenger transport services",
      "4901": "Printed books (HSN)",
      "4820": "Exercise books and notebooks (HSN)"
    }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = RULES;
  else root.EduRules = RULES;
})(this);
