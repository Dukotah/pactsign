/* PactSign — client-side freelance / agency contract generator.
 *
 * HARD PRIVACY GUARANTEE: this file makes ZERO network calls. There is no
 * fetch / XMLHttpRequest / WebSocket / sendBeacon / Image-ping anywhere in it.
 * Everything the user types is used only to (a) render the live preview in this
 * tab and (b) build the files the user explicitly downloads. Nothing leaves the
 * browser.
 *
 * SECURITY: all user-supplied text reaches the DOM exclusively through
 * textContent / createTextNode (never innerHTML). The downloaded .html file is
 * assembled by escaping every user value with escapeHtml() before it is placed
 * in markup, so pasted names/scope text cannot inject script or break the
 * document. The .md and .txt exports are plain strings.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ *
   * Small DOM + text helpers
   * ------------------------------------------------------------------ */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text; // escaped by the DOM
    return node;
  }

  // Escape for safe insertion into the *downloaded* HTML string. The on-page
  // preview never uses this (it uses textContent) — this is only for the
  // serialized .html export.
  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function trim(v) { return (v == null ? "" : String(v)).trim(); }

  /* ------------------------------------------------------------------ *
   * Currency + number formatting
   * ------------------------------------------------------------------ */
  var CURRENCY_SYMBOL = {
    USD: "$", EUR: "€", GBP: "£", CAD: "$", AUD: "$", NZD: "$", other: ""
  };

  function formatMoney(amountStr, currency) {
    var sym = CURRENCY_SYMBOL[currency] || "";
    var n = parseFloat(amountStr);
    if (!isFinite(n) || n < 0) return null;
    // Group with thousands separators; keep cents only when present.
    var hasCents = Math.round(n * 100) % 100 !== 0;
    var formatted = n.toLocaleString("en-US", {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2
    });
    var code = currency && currency !== "other" ? " " + currency : "";
    // e.g. "$3,500 USD" or "3,500" when currency is 'other'
    return sym + formatted + code;
  }

  function formatDate(iso) {
    if (!iso) return null;
    // iso is yyyy-mm-dd from <input type=date>. Parse as local date.
    var parts = iso.split("-");
    if (parts.length !== 3) return null;
    var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10), d = parseInt(parts[2], 10);
    if (!y || !m || !d) return null;
    var date = new Date(y, m - 1, d);
    var months = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    return months[date.getMonth()] + " " + date.getDate() + ", " + date.getFullYear();
  }

  function ordinalNet(days) {
    var n = parseInt(days, 10);
    if (!n || n <= 0) return "due on receipt";
    return "due within " + n + " day" + (n === 1 ? "" : "s") + " of the invoice date (Net " + n + ")";
  }

  /* ------------------------------------------------------------------ *
   * Placeholder fallbacks — when a field is empty, the preview shows a
   * highlighted placeholder so the user knows what's missing, but exports
   * use the same bracketed token so a printed draft is still coherent.
   * ------------------------------------------------------------------ */
  function ph(value, placeholder) {
    var v = trim(value);
    return v ? { text: v, isPlaceholder: false } : { text: "[" + placeholder + "]", isPlaceholder: true };
  }

  /* ------------------------------------------------------------------ *
   * Read the form into a normalized model object.
   * ------------------------------------------------------------------ */
  function readForm() {
    function val(id) { var n = document.getElementById(id); return n ? n.value : ""; }
    function checked(id) { var n = document.getElementById(id); return !!(n && n.checked); }

    var ctype = "services";
    var radios = document.getElementsByName("ctype");
    for (var i = 0; i < radios.length; i++) if (radios[i].checked) ctype = radios[i].value;

    return {
      type: ctype,
      provName: val("f-prov-name"),
      provAddr: val("f-prov-addr"),
      clientName: val("f-client-name"),
      clientAddr: val("f-client-addr"),
      date: val("f-date"),
      scope: val("f-scope"),
      currency: val("f-currency"),
      fee: val("f-fee"),
      deposit: val("f-deposit"),
      net: val("f-net"),
      lateFee: checked("f-latefee"),
      notice: val("f-notice"),
      includeIp: checked("f-ip"),
      includeConf: checked("f-conf"),
      includeIndep: checked("f-indep"),
      includeLiability: checked("f-liability"),
      law: val("f-law")
    };
  }

  /* ------------------------------------------------------------------ *
   * The contract model: title, roles, recital, and an ordered list of
   * clauses. Each clause is { heading, paras:[string], list:[string]? }.
   * This single structure feeds the preview AND all three exporters, so
   * every format stays in perfect sync.
   * ------------------------------------------------------------------ */
  function buildContract(m) {
    var isNda = m.type === "nda";
    var isRetainer = m.type === "retainer";

    var title = isNda ? "Mutual Non-Disclosure Agreement"
      : isRetainer ? "Monthly Retainer Agreement"
      : "Independent Services Agreement";

    // Roles
    var providerRole = isNda ? "Party A" : "Provider";
    var clientRole = isNda ? "Party B" : "Client";

    var prov = ph(m.provName, isNda ? "Party A name" : "Your name / business");
    var client = ph(m.clientName, isNda ? "Party B name" : "Client name / business");
    var dateObj = formatDate(m.date);
    var date = dateObj ? { text: dateObj, isPlaceholder: false } : { text: "[Effective date]", isPlaceholder: true };
    var law = ph(m.law, "governing law / region");

    var clauses = [];
    var n = 0;
    function clause(heading, paras, list) {
      n += 1;
      clauses.push({ num: n, heading: heading, paras: paras || [], list: list || null });
    }

    // ---- Recital sentence (rendered above the numbered clauses) ----
    var recital;
    if (isNda) {
      recital = "This Mutual Non-Disclosure Agreement (the “Agreement”) is entered into as of " +
        date.text + " by and between " + prov.text + " (“Party A”) and " + client.text +
        " (“Party B”), who each wish to explore a potential business relationship and may disclose confidential information to one another for that purpose. Party A and Party B are each a “Party” and together the “Parties.”";
    } else {
      recital = "This " + title + " (the “Agreement”) is entered into as of " + date.text +
        " by and between " + prov.text + " (the “Provider”) and " + client.text +
        " (the “Client”). The Provider agrees to provide, and the Client agrees to engage the Provider for, the services described below, on the terms set out in this Agreement.";
    }

    // Placeholder flags collected from recital pieces for status messaging.
    var placeholders = [];
    if (prov.isPlaceholder) placeholders.push(isNda ? "Party A name" : "your name");
    if (client.isPlaceholder) placeholders.push(isNda ? "Party B name" : "client name");
    if (date.isPlaceholder) placeholders.push("effective date");

    // ---- NDA branch ----
    if (isNda) {
      clause("Purpose", [
        "The Parties wish to evaluate a potential business relationship (the “Purpose”). In connection with the Purpose, each Party may disclose to the other certain confidential and proprietary information."
      ]);
      clause("Definition of Confidential Information", [
        "“Confidential Information” means any non-public information disclosed by one Party (the “Disclosing Party”) to the other (the “Receiving Party”), whether oral, written, or electronic, that is marked or would reasonably be understood to be confidential. It includes business plans, customer and supplier lists, financial information, designs, source code, processes, and know-how."
      ]);
      clause("Exclusions", ["Confidential Information does not include information that:"], [
        "is or becomes publicly available through no fault of the Receiving Party;",
        "was rightfully known to the Receiving Party before disclosure;",
        "is rightfully received from a third party without a duty of confidentiality; or",
        "is independently developed by the Receiving Party without use of the Confidential Information."
      ]);
      clause("Obligations of the Receiving Party", [
        "Each Receiving Party agrees to (a) use the Confidential Information solely for the Purpose; (b) protect it using at least the same degree of care it uses for its own confidential information, and no less than a reasonable degree of care; and (c) not disclose it to any third party except to its employees, contractors, or advisors who need to know it for the Purpose and who are bound by confidentiality obligations at least as protective as this Agreement."
      ]);
      var ndaTermSentence = "This Agreement begins on the Effective Date and continues for two (2) years, unless terminated earlier by either Party on " +
        netNoticeText(m.notice) + ". The confidentiality obligations survive for three (3) years after the disclosure of the relevant Confidential Information.";
      clause("Term", [ndaTermSentence]);
      clause("Return or Destruction", [
        "On written request, or on termination of this Agreement, the Receiving Party will promptly return or destroy all Confidential Information in its possession and, if requested, confirm in writing that it has done so."
      ]);
      clause("No License or Warranty", [
        "Nothing in this Agreement grants either Party any license or ownership rights in the other Party's Confidential Information. All Confidential Information is provided “as is,” without warranty of any kind."
      ]);
      clause("Remedies", [
        "Each Party acknowledges that a breach of this Agreement may cause irreparable harm for which monetary damages would be inadequate, and that the non-breaching Party is entitled to seek injunctive relief in addition to any other remedies available at law or in equity."
      ]);
    } else {
      // ---- Services / Retainer shared clauses ----

      // 1. Scope
      var scope = ph(m.scope, "description of the services / deliverables");
      if (scope.isPlaceholder) placeholders.push("scope of work");
      if (isRetainer) {
        clause("Services", [
          "During the term of this Agreement, the Provider will provide the following ongoing services to the Client on a monthly retainer basis:",
          scope.text,
          "The Client may request work within this scope during each monthly period. Work outside this scope will be agreed separately in writing before it begins."
        ]);
      } else {
        clause("Scope of Services", [
          "The Provider will provide the following services and deliverables to the Client (the “Services”):",
          scope.text,
          "Any work requested by the Client that is outside the Services described above is a change to scope and will be agreed in writing, including any adjustment to fees and timeline, before that work begins."
        ]);
      }

      // 2. Fees & payment (varies by type)
      var feeClause = buildFeeClause(m, isRetainer, placeholders);
      clause(isRetainer ? "Retainer Fee & Payment" : "Fees & Payment", feeClause.paras, feeClause.list);

      // 3. Term & termination
      clause("Term & Termination", buildTermParas(m, isRetainer));

      // Optional: independent contractor
      if (m.includeIndep) {
        clause("Independent Contractor", [
          "The Provider is an independent contractor, not an employee, partner, or agent of the Client. The Provider is responsible for its own taxes, insurance, equipment, and the manner and means by which the Services are performed. Nothing in this Agreement creates an employment or joint-venture relationship between the Parties."
        ]);
      }

      // Optional: IP ownership
      if (m.includeIp) {
        clause("Intellectual Property", [
          "On the Provider's receipt of full payment of all amounts due under this Agreement, the Provider assigns to the Client all right, title, and interest in the final deliverables created specifically for the Client under this Agreement.",
          "The Provider retains ownership of any pre-existing materials, tools, libraries, and general know-how used to create the deliverables, and grants the Client a non-exclusive, perpetual license to use those pre-existing materials only as incorporated into the deliverables. Until full payment is received, the Provider retains all rights in the deliverables.",
          "The Provider may display the deliverables and describe the engagement in its portfolio and marketing, excluding any Confidential Information."
        ]);
      }

      // Optional: confidentiality
      if (m.includeConf) {
        clause("Confidentiality", [
          "Each Party may receive non-public information belonging to the other in the course of this engagement. Each Party agrees to keep the other's confidential information in confidence, to use it only to perform this Agreement, and not to disclose it to third parties without consent, except as required by law. This obligation survives termination of this Agreement for two (2) years."
        ]);
      }

      // Optional: limitation of liability
      if (m.includeLiability) {
        clause("Limitation of Liability", [
          "To the maximum extent permitted by law, neither Party is liable to the other for any indirect, incidental, special, or consequential damages. Each Party's total aggregate liability arising out of or related to this Agreement will not exceed the total fees paid or payable by the Client under this Agreement. Nothing in this clause limits liability that cannot be limited by law."
        ]);
      }

      // Warranties / standard
      clause("Warranties", [
        "The Provider warrants that the Services will be performed in a professional and workmanlike manner consistent with generally accepted industry standards. Except as expressly stated, the Services and deliverables are provided without other warranties of any kind, express or implied."
      ]);
    }

    // ---- Shared closing clauses (both branches) ----
    clause("Governing Law", [
      "This Agreement is governed by and construed in accordance with the laws of " + law.text +
      ", without regard to its conflict-of-laws rules. The Parties submit to the exclusive jurisdiction of the courts located in " + law.text + " for any dispute arising under this Agreement."
    ]);
    if (law.isPlaceholder) placeholders.push("governing law");

    clause("Entire Agreement", [
      "This Agreement is the entire agreement between the Parties regarding its subject matter and supersedes all prior discussions and agreements. It may be amended only in writing signed by both Parties. If any provision is held unenforceable, the remaining provisions stay in full effect. A failure to enforce any provision is not a waiver of it."
    ]);

    clause("Signatures", [
      "By signing below, each Party agrees to the terms of this Agreement as of the Effective Date."
    ]);

    return {
      title: title,
      providerRole: providerRole,
      clientRole: clientRole,
      provider: prov,
      client: client,
      providerAddr: trim(m.provAddr),
      clientAddr: trim(m.clientAddr),
      date: date,
      recital: recital,
      clauses: clauses,
      placeholders: placeholders,
      isNda: isNda
    };
  }

  function netNoticeText(notice) {
    var n = parseInt(notice, 10) || 14;
    return n + " day" + (n === 1 ? "" : "s") + "' written notice";
  }

  function buildFeeClause(m, isRetainer, placeholders) {
    var money = formatMoney(m.fee, m.currency);
    var feeText = money || "[total fee]";
    if (!money) placeholders.push("fee amount");
    var paras = [];
    var list = null;

    if (isRetainer) {
      paras.push("In consideration for the Services, the Client will pay the Provider a recurring retainer fee of " +
        feeText + " per month.");
      paras.push("The retainer fee is invoiced at the start of each monthly period and is " + ordinalNet(m.net) +
        ". The retainer covers the agreed scope of work for that month; unused capacity does not roll over to the following month unless the Parties agree otherwise in writing.");
    } else {
      var deposit = parseInt(m.deposit, 10);
      paras.push("In consideration for the Services, the Client will pay the Provider a total fee of " + feeText + ".");
      if (deposit && deposit > 0 && deposit < 100) {
        paras.push("A non-refundable deposit of " + deposit +
          "% of the total fee is payable before work begins. The remaining balance is invoiced on completion of the Services and is " +
          ordinalNet(m.net) + ".");
      } else if (deposit === 100) {
        paras.push("The full fee is payable in advance before work begins.");
      } else {
        paras.push("The fee is invoiced on completion of the Services and is " + ordinalNet(m.net) + ".");
      }
    }

    if (m.lateFee) {
      paras.push("Invoices not paid by their due date accrue interest at 1.5% per month (or the maximum rate permitted by law, if lower) on the outstanding balance. The Provider may suspend the Services until overdue amounts are paid in full.");
    }

    return { paras: paras, list: list };
  }

  function buildTermParas(m, isRetainer) {
    var notice = netNoticeText(m.notice);
    if (isRetainer) {
      return [
        "This Agreement begins on the Effective Date and continues on a month-to-month basis until terminated. Either Party may terminate this Agreement for any reason on " + notice + " to the other Party.",
        "On termination, the Client will pay the Provider for all Services performed and any retainer period that has begun, up to the effective date of termination. Either Party may also terminate immediately if the other materially breaches this Agreement and fails to cure the breach within ten (10) days of written notice."
      ];
    }
    return [
      "This Agreement begins on the Effective Date and continues until the Services are completed and all amounts are paid, unless terminated earlier. Either Party may terminate this Agreement for any reason on " + notice + " to the other Party.",
      "On termination, the Client will pay the Provider for all Services performed and expenses incurred up to the effective date of termination. Either Party may terminate immediately if the other materially breaches this Agreement and fails to cure the breach within ten (10) days of written notice."
    ];
  }

  var DISCLAIMER_TEXT = "This document is a template generated by PactSign and is provided for general informational purposes only. It is not legal advice and is not a substitute for advice from a qualified attorney licensed in the relevant jurisdiction. Laws vary by location and circumstance. Have a lawyer review this contract before you sign or rely on it.";

  /* ------------------------------------------------------------------ *
   * RENDER: build the live preview using safe DOM construction only.
   * No innerHTML with user data anywhere in this function.
   * ------------------------------------------------------------------ */
  function renderPreview(contract, container) {
    container.textContent = ""; // clear (no user data)

    container.appendChild(el("h1", "doc-title", contract.title));
    container.appendChild(el("p", "doc-sub", "Effective " + contract.date.text));

    // Unmissable disclaimer at the top of every generated contract.
    var disc = el("div", "doc-disclaimer");
    disc.appendChild(el("strong", null, "Template, not legal advice. "));
    disc.appendChild(document.createTextNode(DISCLAIMER_TEXT));
    container.appendChild(disc);

    // Recital
    container.appendChild(el("p", "recital", contract.recital));

    // Party blocks
    var pb = el("div", "party-block");
    pb.appendChild(buildPartyCard(contract.providerRole, contract.provider, contract.providerAddr));
    pb.appendChild(buildPartyCard(contract.clientRole, contract.client, contract.clientAddr));
    container.appendChild(pb);

    // Clauses
    for (var i = 0; i < contract.clauses.length; i++) {
      var c = contract.clauses[i];
      var h = el("h2", "clause");
      h.appendChild(el("span", "cl-num", c.num + "."));
      h.appendChild(document.createTextNode(c.heading));
      container.appendChild(h);

      for (var p = 0; p < c.paras.length; p++) {
        container.appendChild(renderParaWithPlaceholders(c.paras[p]));
      }
      if (c.list && c.list.length) {
        var ul = el("ul");
        for (var li = 0; li < c.list.length; li++) {
          ul.appendChild(el("li", null, c.list[li]));
        }
        container.appendChild(ul);
      }

      // Signature blocks render inside the final "Signatures" clause.
      if (c.heading === "Signatures") {
        container.appendChild(buildSignatureGrid(contract));
      }
    }

    // Footer line on the document itself.
    var foot = el("p", "doc-foot");
    foot.appendChild(document.createTextNode("Generated with PactSign · A Copper Bay Labs product · Template only — not legal advice."));
    container.appendChild(foot);
  }

  // Highlight [bracketed placeholders] in the on-page preview so the user can
  // see what still needs filling, while keeping the surrounding text safe.
  function renderParaWithPlaceholders(text) {
    var p = el("p");
    var re = /\[[^\]]+\]/g;
    var last = 0, match;
    while ((match = re.exec(text)) !== null) {
      if (match.index > last) {
        p.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      p.appendChild(el("span", "placeholder-mark", match[0]));
      last = match.index + match[0].length;
    }
    if (last < text.length) p.appendChild(document.createTextNode(text.slice(last)));
    return p;
  }

  function buildPartyCard(role, party, addr) {
    var card = el("div", "party");
    card.appendChild(el("p", "pty-role", role));
    var nameEl = el("p", "pty-name");
    if (party.isPlaceholder) {
      nameEl.appendChild(el("span", "placeholder-mark", party.text));
    } else {
      nameEl.textContent = party.text;
    }
    card.appendChild(nameEl);
    if (addr) card.appendChild(el("p", "pty-meta", addr));
    return card;
  }

  function buildSignatureGrid(contract) {
    var grid = el("div", "sig-grid");
    grid.appendChild(buildSigBlock(contract.providerRole, contract.provider));
    grid.appendChild(buildSigBlock(contract.clientRole, contract.client));
    return grid;
  }

  function buildSigBlock(role, party) {
    var b = el("div", "sig-block");
    b.appendChild(el("div", "sig-line"));
    b.appendChild(el("p", "sig-cap", "Signature · Date"));
    var nameLine = el("p", "sig-name");
    nameLine.appendChild(document.createTextNode(role + ": "));
    if (party.isPlaceholder) {
      nameLine.appendChild(el("span", "placeholder-mark", party.text));
    } else {
      nameLine.appendChild(document.createTextNode(party.text));
    }
    b.appendChild(nameLine);
    return b;
  }

  /* ------------------------------------------------------------------ *
   * EXPORT: HTML (standalone, styled, self-contained, escaped)
   * ------------------------------------------------------------------ */
  function toHtml(contract) {
    var out = [];
    out.push("<!doctype html>");
    out.push('<html lang="en"><head><meta charset="utf-8">');
    out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
    out.push("<title>" + escapeHtml(contract.title) + "</title>");
    out.push("<style>");
    out.push("body{font-family:Georgia,'Times New Roman',serif;color:#1d2127;line-height:1.6;max-width:720px;margin:40px auto;padding:0 24px;background:#fff}");
    out.push("h1{font-size:26px;text-align:center;margin:0 0 4px}");
    out.push(".sub{text-align:center;color:#666;font-size:14px;margin:0 0 24px}");
    out.push(".disclaimer{background:#f9f0dd;border:1px solid #ecd9b3;border-left:4px solid #a9711a;padding:11px 15px;margin:0 0 24px;font-size:13px;color:#6e4d12;font-family:Arial,Helvetica,sans-serif}");
    out.push(".recital{margin:0 0 22px}");
    out.push("h2{font-size:17px;margin:24px 0 7px}");
    out.push("h2 .num{color:#8f4a22;margin-right:8px}");
    out.push("p{margin:0 0 11px}ul{margin:0 0 12px;padding-left:22px}li{margin:0 0 5px}");
    out.push(".parties{display:flex;gap:20px;margin:0 0 8px;flex-wrap:wrap}");
    out.push(".party{flex:1 1 240px;border:1px solid #e3ddd1;border-radius:8px;padding:12px 14px;background:#fcfaf7}");
    out.push(".party .role{font-size:11px;font-weight:bold;letter-spacing:.06em;text-transform:uppercase;color:#8f4a22;margin:0 0 4px;font-family:Arial,Helvetica,sans-serif}");
    out.push(".party .nm{font-weight:bold;margin:0 0 2px}.party .meta{font-size:13px;color:#666;margin:0;white-space:pre-line}");
    out.push(".sigs{display:flex;gap:28px;margin:30px 0 0;flex-wrap:wrap}");
    out.push(".sig{flex:1 1 240px}.sig .line{border-bottom:1.5px solid #1d2127;height:34px;margin:0 0 6px}");
    out.push(".sig .cap{font-size:12px;color:#666;margin:0;font-family:Arial,Helvetica,sans-serif}");
    out.push(".sig .nm{font-weight:bold;margin:10px 0 0;font-size:14px}");
    out.push(".docfoot{margin:34px 0 0;padding-top:14px;border-top:1px solid #eee;font-size:12px;color:#999;text-align:center;font-family:Arial,Helvetica,sans-serif}");
    out.push("@media print{body{margin:0}.disclaimer{border-color:#999}}");
    out.push("</style></head><body>");

    out.push("<h1>" + escapeHtml(contract.title) + "</h1>");
    out.push('<p class="sub">Effective ' + escapeHtml(contract.date.text) + "</p>");
    out.push('<div class="disclaimer"><strong>Template, not legal advice.</strong> ' + escapeHtml(DISCLAIMER_TEXT) + "</div>");
    out.push('<p class="recital">' + escapeHtml(contract.recital) + "</p>");

    out.push('<div class="parties">');
    out.push(partyHtml(contract.providerRole, contract.provider, contract.providerAddr));
    out.push(partyHtml(contract.clientRole, contract.client, contract.clientAddr));
    out.push("</div>");

    for (var i = 0; i < contract.clauses.length; i++) {
      var c = contract.clauses[i];
      out.push('<h2><span class="num">' + c.num + '.</span>' + escapeHtml(c.heading) + "</h2>");
      for (var p = 0; p < c.paras.length; p++) {
        out.push("<p>" + escapeHtml(c.paras[p]) + "</p>");
      }
      if (c.list && c.list.length) {
        out.push("<ul>");
        for (var li = 0; li < c.list.length; li++) out.push("<li>" + escapeHtml(c.list[li]) + "</li>");
        out.push("</ul>");
      }
      if (c.heading === "Signatures") {
        out.push('<div class="sigs">');
        out.push(sigHtml(contract.providerRole, contract.provider));
        out.push(sigHtml(contract.clientRole, contract.client));
        out.push("</div>");
      }
    }

    out.push('<p class="docfoot">Generated with PactSign &middot; A Copper Bay Labs product &middot; Template only &mdash; not legal advice.</p>');
    out.push("</body></html>");
    return out.join("\n");
  }

  function partyHtml(role, party, addr) {
    var h = '<div class="party"><p class="role">' + escapeHtml(role) + '</p><p class="nm">' +
      escapeHtml(party.text) + "</p>";
    if (addr) h += '<p class="meta">' + escapeHtml(addr) + "</p>";
    return h + "</div>";
  }

  function sigHtml(role, party) {
    return '<div class="sig"><div class="line"></div><p class="cap">Signature &middot; Date</p>' +
      '<p class="nm">' + escapeHtml(role) + ": " + escapeHtml(party.text) + "</p></div>";
  }

  /* ------------------------------------------------------------------ *
   * EXPORT: Markdown
   * ------------------------------------------------------------------ */
  function toMarkdown(contract) {
    var L = [];
    L.push("# " + contract.title);
    L.push("");
    L.push("*Effective " + contract.date.text + "*");
    L.push("");
    L.push("> **Template, not legal advice.** " + DISCLAIMER_TEXT);
    L.push("");
    L.push(contract.recital);
    L.push("");
    L.push("**" + contract.providerRole + ":** " + contract.provider.text +
      (contract.providerAddr ? "  \n" + contract.providerAddr.replace(/\n/g, ", ") : ""));
    L.push("");
    L.push("**" + contract.clientRole + ":** " + contract.client.text +
      (contract.clientAddr ? "  \n" + contract.clientAddr.replace(/\n/g, ", ") : ""));
    L.push("");

    for (var i = 0; i < contract.clauses.length; i++) {
      var c = contract.clauses[i];
      L.push("## " + c.num + ". " + c.heading);
      L.push("");
      for (var p = 0; p < c.paras.length; p++) { L.push(c.paras[p]); L.push(""); }
      if (c.list && c.list.length) {
        for (var li = 0; li < c.list.length; li++) L.push("- " + c.list[li]);
        L.push("");
      }
      if (c.heading === "Signatures") {
        L.push("");
        L.push("| " + contract.providerRole + " | " + contract.clientRole + " |");
        L.push("| --- | --- |");
        L.push("| _______________________ | _______________________ |");
        L.push("| Signature / Date | Signature / Date |");
        L.push("| " + contract.provider.text + " | " + contract.client.text + " |");
        L.push("");
      }
    }
    L.push("---");
    L.push("");
    L.push("*Generated with PactSign — a Copper Bay Labs product. Template only, not legal advice.*");
    return L.join("\n");
  }

  /* ------------------------------------------------------------------ *
   * EXPORT: plain text
   * ------------------------------------------------------------------ */
  function toText(contract) {
    var L = [];
    var titleUpper = contract.title.toUpperCase();
    L.push(titleUpper);
    L.push("Effective " + contract.date.text);
    L.push("");
    L.push(wrap("TEMPLATE, NOT LEGAL ADVICE. " + DISCLAIMER_TEXT, 78));
    L.push("");
    L.push(wrap(contract.recital, 78));
    L.push("");
    L.push(contract.providerRole.toUpperCase() + ": " + contract.provider.text);
    if (contract.providerAddr) L.push("  " + contract.providerAddr.replace(/\n/g, ", "));
    L.push(contract.clientRole.toUpperCase() + ": " + contract.client.text);
    if (contract.clientAddr) L.push("  " + contract.clientAddr.replace(/\n/g, ", "));
    L.push("");

    for (var i = 0; i < contract.clauses.length; i++) {
      var c = contract.clauses[i];
      L.push(c.num + ". " + c.heading.toUpperCase());
      for (var p = 0; p < c.paras.length; p++) { L.push(wrap(c.paras[p], 78)); L.push(""); }
      if (c.list && c.list.length) {
        for (var li = 0; li < c.list.length; li++) L.push(wrap("  - " + c.list[li], 78));
        L.push("");
      }
      if (c.heading === "Signatures") {
        L.push("");
        L.push(contract.providerRole + ":");
        L.push("  ____________________________     Date: ______________");
        L.push("  " + contract.provider.text);
        L.push("");
        L.push(contract.clientRole + ":");
        L.push("  ____________________________     Date: ______________");
        L.push("  " + contract.client.text);
        L.push("");
      }
    }
    L.push("----------------------------------------------------------------------");
    L.push("Generated with PactSign - a Copper Bay Labs product.");
    L.push("Template only, not legal advice.");
    return L.join("\n");
  }

  // Simple greedy word-wrap for the .txt export.
  function wrap(text, width) {
    var words = String(text).split(/\s+/);
    var lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!line) { line = w; }
      else if ((line + " " + w).length <= width) { line += " " + w; }
      else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    return lines.join("\n");
  }

  /* ------------------------------------------------------------------ *
   * Download helper — builds a Blob and triggers a save. No network.
   * ------------------------------------------------------------------ */
  function downloadFile(filename, mime, content) {
    var blob = new Blob([content], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function slugFor(contract) {
    var base = contract.provider.isPlaceholder ? contract.title : contract.title + " " + contract.provider.text;
    var slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return slug || "contract";
  }

  /* ------------------------------------------------------------------ *
   * Clipboard copy (HTML as text). No network; uses async clipboard with
   * a hidden-textarea + execCommand fallback.
   * ------------------------------------------------------------------ */
  function copyText(text, btn) {
    var original = btn.getAttribute("data-label") || "Copy";
    function done(ok) {
      if (ok) {
        btn.classList.add("copied");
        setTimeout(function () { btn.classList.remove("copied"); }, 1800);
      } else {
        var dt = btn.querySelector(".default-text");
        if (dt) { var prev = dt.textContent; dt.textContent = "Copy failed"; setTimeout(function () { dt.textContent = prev; }, 1800); }
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      done(!!ok);
    } catch (e) { done(false); }
  }

  /* ------------------------------------------------------------------ *
   * Conditional form UI: show/hide fields based on the selected type.
   * ------------------------------------------------------------------ */
  function applyTypeUI(type) {
    var isNda = type === "nda";
    var isRetainer = type === "retainer";

    // Sections that don't apply to an NDA.
    show("fs-fees", !isNda);
    show("fs-clauses", !isNda);
    // Scope is reframed for NDA (NDA has its own purpose clause, no scope field).
    show("fs-scope", !isNda);

    // Deposit + project-fee only make sense for project-based services.
    show("fld-deposit", !isNda && !isRetainer);

    // Relabel a few fields per type.
    var legScope = document.getElementById("leg-scope");
    var lblScope = document.getElementById("lbl-scope");
    var scopeHint = document.getElementById("scope-hint");
    var lblFee = document.getElementById("lbl-fee");
    var legFees = document.getElementById("leg-fees");
    var lblProv = document.getElementById("lbl-prov");
    var lblClient = document.getElementById("lbl-client");
    var partiesHint = document.getElementById("parties-hint");

    if (isRetainer) {
      if (legScope) legScope.textContent = "3. Ongoing services";
      if (lblScope) lblScope.textContent = "Description of the ongoing work";
      if (scopeHint) scopeHint.textContent = "What you'll handle each month — be specific about what the retainer covers.";
      if (lblFee) lblFee.textContent = "Monthly retainer fee";
      if (legFees) legFees.textContent = "4. Retainer fee & payment";
    } else {
      if (legScope) legScope.textContent = "3. Scope of work";
      if (lblScope) lblScope.textContent = "Description of services / deliverables";
      if (scopeHint) scopeHint.textContent = "Describe what's being delivered. Be specific — this is the heart of the contract.";
      if (lblFee) lblFee.textContent = "Project fee";
      if (legFees) legFees.textContent = "4. Fees & payment";
    }

    if (isNda) {
      if (lblProv) lblProv.textContent = "Party A — your name or business";
      if (lblClient) lblClient.textContent = "Party B — other party";
      if (partiesHint) partiesHint.textContent = "An NDA is mutual — both sides can disclose and must protect each other's information.";
    } else {
      if (lblProv) lblProv.textContent = "Your name or business";
      if (lblClient) lblClient.textContent = "Client name or business";
      if (partiesHint) partiesHint.textContent = "You're the provider; your client is the other party.";
    }
  }

  function show(id, visible) {
    var n = document.getElementById(id);
    if (n) n.hidden = !visible;
  }

  /* ------------------------------------------------------------------ *
   * Status messaging — announce remaining placeholders politely.
   * ------------------------------------------------------------------ */
  function updateStatus(contract, statusEl, liveEl) {
    var msg;
    if (contract.placeholders.length === 0) {
      msg = "Ready. All required fields are filled — copy or download below.";
    } else {
      var uniq = [];
      for (var i = 0; i < contract.placeholders.length; i++) {
        if (uniq.indexOf(contract.placeholders[i]) === -1) uniq.push(contract.placeholders[i]);
      }
      msg = "Still to fill: " + uniq.join(", ") + ".";
    }
    if (statusEl) statusEl.textContent = msg;
    if (liveEl) liveEl.textContent = msg;
  }

  /* ------------------------------------------------------------------ *
   * Example data
   * ------------------------------------------------------------------ */
  function fillExample() {
    setRadio("ctype", "services");
    setVal("f-prov-name", "Jordan Rivera Design LLC");
    setVal("f-prov-addr", "118 Maple Street, Suite 4\nPortland, OR 97204\nUSA");
    setVal("f-client-name", "Northwind Coffee Co.");
    setVal("f-client-addr", "2200 Harbor Blvd\nSeattle, WA 98101\nUSA");
    setVal("f-date", todayIso());
    setVal("f-scope", "Design and build a five-page marketing website for Northwind Coffee Co., including a responsive layout, a menu page, a store-locator map, a contact form, and basic on-page SEO. Includes two rounds of revisions on the design before development begins. Hosting setup and ongoing maintenance are not included.");
    setVal("f-currency", "USD");
    setVal("f-fee", "6500");
    setVal("f-deposit", "50");
    setVal("f-net", "14");
    setChecked("f-latefee", true);
    setVal("f-notice", "14");
    setChecked("f-ip", true);
    setChecked("f-conf", true);
    setChecked("f-indep", true);
    setChecked("f-liability", true);
    setVal("f-law", "State of Oregon, USA");
  }

  function setVal(id, v) { var n = document.getElementById(id); if (n) n.value = v; }
  function setChecked(id, v) { var n = document.getElementById(id); if (n) n.checked = v; }
  function setRadio(name, value) {
    var rs = document.getElementsByName(name);
    for (var i = 0; i < rs.length; i++) rs[i].checked = (rs[i].value === value);
  }
  function todayIso() {
    var d = new Date();
    var mm = String(d.getMonth() + 1).padStart(2, "0");
    var dd = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + mm + "-" + dd;
  }

  /* ------------------------------------------------------------------ *
   * Wire-up
   * ------------------------------------------------------------------ */
  function init() {
    var form = document.getElementById("contract-form");
    var preview = document.getElementById("contract-preview");
    var statusEl = document.getElementById("preview-status");
    var liveEl = document.getElementById("ps-status");
    if (!form || !preview) return;

    var current = null; // latest built contract model

    function rebuild() {
      var model = readForm();
      applyTypeUI(model.type);
      current = buildContract(model);
      renderPreview(current, preview);
      updateStatus(current, statusEl, liveEl);
    }

    // Live updates on any input/change within the form.
    form.addEventListener("input", rebuild);
    form.addEventListener("change", rebuild);

    // Default the effective date to today on first load.
    var dateField = document.getElementById("f-date");
    if (dateField && !dateField.value) dateField.value = todayIso();

    // Export buttons
    wire("copy-html-btn", function (btn) { copyText(toHtml(current), btn); });
    wire("dl-html-btn", function () { downloadFile(slugFor(current) + ".html", "text/html", toHtml(current)); });
    wire("dl-md-btn", function () { downloadFile(slugFor(current) + ".md", "text/markdown", toMarkdown(current)); });
    wire("dl-txt-btn", function () { downloadFile(slugFor(current) + ".txt", "text/plain", toText(current)); });
    wire("print-btn", function () { window.print(); });

    // Form helpers
    wire("example-btn", function () { fillExample(); rebuild(); preview.scrollIntoView({ behavior: "smooth", block: "nearest" }); });
    wire("reset-btn", function () {
      form.reset();
      setRadio("ctype", "services");
      if (dateField) dateField.value = todayIso();
      rebuild();
    });

    function wire(id, handler) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", function (e) { e.preventDefault(); handler(b); });
    }

    rebuild(); // initial render
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
