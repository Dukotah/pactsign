# PactSign

**Generate a clean freelance or agency contract in minutes — free, no signup.**

PactSign is a client-side contract generator. Pick a contract type, fill a short
form, and it builds a tidy, ready-to-send document with a live preview — then
copy it as HTML or download it as `.html`, `.md`, or `.txt`. Three templates are
included:

- **Independent Services Agreement** — one-off / project work.
- **Monthly Retainer** — ongoing work billed monthly.
- **Mutual NDA** — two-way confidentiality before a deal.

A **Copper Bay Labs** product.

- **Live:** https://dukotah.github.io/pactsign/
- **100% client-side.** Everything runs in your browser. The party names,
  addresses, scope, and fees you type are never uploaded, transmitted, logged,
  or stored. There is no backend — open the Network tab and watch: nothing
  leaves the page. It even works offline once loaded.

## Templates, not legal advice

PactSign produces **general templates**, not legal advice, and it is not a law
firm. Contract law varies by jurisdiction and situation. Every document it
generates carries a visible disclaimer. **Have a qualified lawyer review any
contract before you sign or send it.**

## Features

- Three contract types with type-aware fields and clause sets.
- Conditional clauses that renumber automatically: IP ownership, confidentiality,
  independent-contractor status, limitation of liability, late-payment interest.
- Smart payment language driven by deposit %, currency, and net terms.
- Live preview that updates as you type, with `[bracketed]` highlights for any
  field still to fill.
- Export: **Copy HTML**, download **.html / .md / .txt**, and **Print**
  (use "Save as PDF" in the print dialog for a PDF).
- A signature block for each party, and the disclaimer, in every export.

## Run it locally

No build step, no dependencies. Just open `index.html` in any modern browser:

```
git clone https://github.com/dukotah/pactsign.git
cd pactsign
# open index.html (double-click, or `start index.html` on Windows)
```

Because everything runs locally, you can disconnect from the network and it
still works.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The generator: form + live preview + export toolbar. |
| `app.js` | Contract engine: model, safe-DOM preview, HTML/MD/TXT exporters. |
| `styles.css` | Copper Bay Labs design system + generator/preview styles. |
| `about.html` | How it works, the templates, clauses, and the disclaimer. |
| `404.html` | Branded not-found page. |
| `favicon.svg` | Document + signature mark. |
| `og-template.html` | Source for the 1200×630 social card (render to `og-image.png`). |
| `robots.txt`, `sitemap.xml` | SEO. |
| `BUILD-NOTES.md` | What shipped, the parked paid tier, limitations, follow-ups. |

## Roadmap

A paid **send-for-signature** tier with a tamper-evident audit trail, signed-doc
archive, and email notifications is planned on top of this free generator. See
[BUILD-NOTES.md](BUILD-NOTES.md) for details.

If you're launching a site to land clients, pair PactSign with
[ComplyKit](https://dukotah.github.io/complykit/) for your privacy policy and
terms of service.

---

A [Copper Bay Labs](https://copperbaytech.com) product. Templates only — not a
law firm and not legal advice.
