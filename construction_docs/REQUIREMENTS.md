# Construction OS: Final UI Requirements (v2, for review)

**Status:** DRAFT. Waiting for approval before any build work starts.
**Sources:** `Bonsai OS — module screens.pdf` (8 reference screens, read-only, will not be edited), the 2026-11-19 product review call (transcript in this folder, git-ignored), and the module notes added on 2026-11-19.
**Scope:** Frontend UI + **mock data only**, using the existing pattern in `src/modules/crm` (services over an in-memory store). No backend.

**What changed since v1:** Partners and HRMS removed. Role-visibility matrix removed (only the permission-controlled Owners fields remain). The PDF is now the design source for the shell, theme and side nav. Owners, Finance, Inventory and Marketing sections rewritten from the module notes. A consolidated checklist of missing UI is in §9.

Legend: ✅ screen exists in the PDF · 🟡 in the PDF but needs additions · 🔴 required, no screen in the PDF.

---

## 1. Design source and shell

- **Match the PDF exactly:** layout, colours, type, spacing, card styles, chips, and icons. The repo's current teal/green theme is replaced by the PDF's navy and blue theme. Tokens go in `src/shared/styles/theme.css` (values to be measured from the PDF; nothing hard-coded in components).
- **Side nav (icon rail) must match the PDF**, top to bottom: Dashboard, Marketing, ~~Partners~~, Sales, Inventory\*, Finance, Owners, then the user avatar ("PK") at the bottom. Partners is removed per decision, so **6 items**.
  - \*"Inventory" is shown as in the PDF until the new name is decided (see §6). The label lives in one constant so renaming is a one-line change.
- **Top bar (from the PDF):** Bonsai logo, **project switcher** ("Cedar · 3 towers · 240 flats"), global search "Search or jump to… Ctrl K", notifications bell.
- Rail item → route: `/dashboard`, `/marketing`, `/sales/*` (the Sales feature), `/inventory`, `/finance/*`, `/owners/*`.
- The existing "Control center" overview and its 25-item text sidebar are retired from the main navigation (decision to confirm, Q1).
- Formats: ₹ in Indian grouping (₹1,12,00,000; shorthand Cr / L), dates like "17 Nov 2026".
- Role handling for now: only the **"Preview as"** switch (Project admin / Sales executive) that the PDF already shows on Owners > Bookings. No full permission matrix yet.

## 2. Dashboard ✅ (PDF p1)

Build exactly as the PDF: greeting and project date, hero summary ("64% sold, 79% collected" + sentence), three progress tiles (Flats sold, Collected, Lead to booking), **This month** funnel (Leads, Site visits, Bookings; "By channel" button), **Your day** agenda, **Cash in hand** card with "Money map" button, **Availability by tower** stacked bars with legend and "Elevations" button, **Collections to chase** list with Remind buttons and "All invoices" button, "Share update" button.

Needed on top:
- 🔴 "By channel" opens the Marketing channel view; "Money map" opens Finance cash flow; "Elevations" opens Inventory; "All invoices" opens Finance invoices; "Remind" triggers the same reminder toast as Finance.
- 🔴 Share update: simple modal with a generated summary and a copy button (UI only).
- All numbers on the dashboard are **computed from the same mock data** as the other modules, not typed in (see §10).

## 3. Marketing 🟡 (PDF p2 + notes)

Built from the PDF: header with date range, **Connect channel** and **Add spend** buttons, insight banner, a card per channel (Google Ads, Instagram, Facebook, AI calling, WhatsApp, AI chatbot, Walk-in & referral) with leads / spend / cost per lead / bookings, **All channels** total card, **Value map** bubble chart (This month / Quarter), **Spend log**, **Newest leads** table with "Open in Sales".

Required by the notes:
- 🔴 **Capture leads from every channel:** Instagram, Google Ads (the transcript's "AdSense"), Facebook, plus the existing AI calling, WhatsApp, AI chatbot. Each channel shows connected / built-in / manual state.
- 🔴 **Marketing of the project overall, not just AI calling and WhatsApp.** Add offline/physical channels alongside the digital ones: e.g. hoardings, newspaper, events/exhibitions, channel partners/brokers (as a *source*, not a Partners module), walk-in, referral. Channel list is data-driven, so adding a channel needs no code change.
- 🔴 **Lead source recorded on every lead:** source, sub-source, campaign (these fields already exist on the CRM lead). The lead list and lead detail show it, and Newest leads on this page reads from the same leads.
- 🔴 **Spend tracked per source/channel:** Add spend drawer (channel, date, campaign, amount, note, attach invoice/receipt); Spend log filterable by channel and date range; synced vs manual vs invoice badges as in the PDF.
- 🔴 **Leads vs spend → cost per lead → which channels are worth paying for:** every channel card and the Value map derive cost per lead, share of leads that visit the site, and bookings from the leads and spend data. A small ranked table ("worth paying for") accompanies the bubble chart.
- 🔴 **Connect channel** flow (drawer): choose physical or digital, then the sub-channel; shows connected state. Mock only.
- 🔴 **By-channel filter** on leads (opened from the Dashboard button).
- 🔴 **Duplicate leads:** the same person arriving from two channels is stored once; the lead shows a "merged duplicate" chip and a small duplicates log.
- 🔴 **Digital assets and bulk campaign** (from the call): asset library (brochures, plans, images) and a "send to all leads" wizard (audience, asset, preview, confirm). UI only.

## 4. Sales ✅ (existing CRM, no PDF screen)

Keep `src/modules/crm` (Leads, Opportunities, Bookings, Documents) under the **Sales** rail item. Required changes:
- 🟡 Restyle to the new PDF theme and top bar.
- 🔴 Lead "Source / Sub-source / Campaign" fields drive the Marketing numbers (see §3).
- 🔴 "Book this flat" in Inventory starts a booking for a chosen lead.
- Sales Bookings stays the light list. **Owners > Bookings is the extended version** (§7). Both read one bookings dataset.

## 5. Finance 🟡 (PDF p4–6 + notes)

Sub-tabs as in the PDF: **Invoices & payments · Cash flow & P&L · Reconciliation**.

Rules from the notes:
- **Customer invoices only**, raised to buyers as receipts/demand invoices. **No vendor invoices.**
- **No GST filing** (the PDF footer already says so).
- Do **not** copy PropFlow: not just totals plus a payments list.

### 5.1 Invoices & payments ✅🟡
Built from the PDF: four KPI tiles (Invoiced, Received, Pending, Overdue), All/Open/Overdue/Paid filter, invoice list, invoice detail (billed to, agreement value, milestone, share, amount, received, balance, % paid), payment timeline with Reconciled / Match suggested chips, Raise invoice, Send reminder, PDF, Record payment.
- 🔴 **Payments tracked against each invoice**, showing **received** and **pending** amounts on the list row and in the detail (partly paid shows both).
- 🔴 **Raise invoice** drawer (buyer/booking search, milestone, amount, due date) and **Record payment** drawer (mode, amount, reference, date, optional receipt upload). The buyer search works by phone, last name, or email.
- 🔴 **Milestone setup** (name, % of agreement value, status). Marking a milestone complete creates the due invoice and schedules the reminder (preview only).
- 🔴 PDF export: a printable invoice view.

### 5.2 Cash flow & P&L ✅🟡
Built from the PDF: Invested + Inflow − Outflow = Cash in hand strip, monthly cash-flow chart (Monthly / Quarterly), outflow by head, P&L statement and waterfall.
- 🔴 **Cash flow covers inflow, outflow and investment:** how much was invested (equity + loan) and how much is coming in (collections received plus expected from open invoices). Add **Add investment** and **Add expense** drawers (the PDF has the buttons only).
- 🔴 **P&L derived from the above:** revenue from invoices/payments (percentage-of-completion), costs from expense entries, marketing from the Marketing spend log. No manual P&L entry.
- Expense entries are outflow records, not vendor invoices.

### 5.3 Reconciliation ✅🔴
Built from the PDF p6: statement header, 142 of 149 matched, Upload statement, Auto-match, Matching workspace (To review / Matched / All), bank vs books pairs with Match / Not a match / Create receipt / Apply to invoice / Record interest / Record charges, uncleared deposits and unpresented cheques, reconciliation summary, Close November.
- 🔴 **The CTO wants proper reconciliation, pulled from the recording.** The recording was not available while writing this, so the PDF p6 screen is the baseline. **Action: provide the recording/clip file** so extra states can be extracted (e.g. upload flow, matched view, month-closed state).
- Needed states: upload statement dialog, empty state, matched tab, month closed (locked) state.

## 6. Inventory (unit inventory) 🟡 (PDF p3 + notes)

- **Meaning:** unit inventory (flats and car parking), **not construction materials**. It lists flats and parking with a status (available, booked, etc.).
- 🔴 **Rename the module.** "Inventory" clashes with Inventory in BOQ Studio, where it means construction material. **The new name is undecided.** Until decided, the PDF label stays and sits in one constant. Candidates to choose from: **Units**, **Unit availability**, **Sales inventory**, **Flats & parking**.
- Built from the PDF: status counters, Type and Facing filters, tower elevation grid (O/N/H/B/R), Elevation/List toggle, car parking grid with legend (Allotted, For separate sale, Free, Linked to selected flat), selected-flat panel (area, rate, price breakup, parking link), Price list, Open units for booking.
- 🔴 **"Open for booking" state:** per-unit toggle ("Sales can book this flat now. Switch off to hold it back"), plus the bulk action "Open units for booking". Sales sees only open units as bookable.
- 🔴 **List view** for flats and for parking (status, type, facing, price, linked parking).
- 🔴 **Book this flat → lead picker** and **Hold 48 h** with a countdown and who placed the hold.
- 🔴 Multiple basements in parking (switcher).
- Status vocabulary (from the PDF): Not released, Open for booking, On hold, Booked, Registered. The notes' "available" = Open for booking.

## 7. Owners 🟡 (PDF p7–8 + notes)

Two sub-tabs as in the PDF: **Bookings · Owner directory**.

### 7.1 Bookings ✅🔴
Similar to Sales Bookings, **with many more fields**. Built from the PDF: summary strip, tower/status filters, Columns, Export, Add booking, "Preview as", base columns (Booking, Owner · Unit, Booked on, Agreement value, Received, Balance, Status).

**Extended columns (to be listed and approved).** Four are shown in the PDF; the rest are proposed from the existing booking form and the call:

| # | Column | In PDF? |
|---|---|---|
| 1 | Agreement No. | ✅ |
| 2 | Agreement Date | ✅ |
| 3 | Registration No. | ✅ |
| 4 | Stamp Duty | ✅ |
| 5 | Registration Date | proposed |
| 6 | Co-owner / joint purchaser | proposed |
| 7 | Home loan: bank | proposed |
| 8 | Home loan: sanctioned amount | proposed |
| 9 | Loan status (applied / sanctioned / disbursed) | proposed |
| 10 | Corpus fund | proposed |
| 11 | Maintenance deposit | proposed |
| 12 | KYC status | proposed |
| 13 | Parking slot(s) | proposed |
| 14 | Relationship manager | proposed |
| 15 | Possession date (est.) | proposed |
| 16 | Lead source | proposed |

- 🔴 **Access to the extended fields is permission-controlled.** The demo user (Sales executive) **cannot see them; their manager (Project admin) can.** Implement as a flag the "Preview as" switch toggles; when hidden, the columns, the column-chooser entries and the export all exclude them, and the header shows the PDF's "EXTENDED FIELDS · PROJECT ADMIN ACCESS" band only for admins.
- 🔴 Booking detail page and **Add booking** form (reuse the CRM booking form, add the extended sections).
- 🔴 Documents on a booking: upload the signed agreement.

### 7.2 Owner directory ✅🔴
Built from the PDF: card/table toggle, filters (KYC pending, NRI, 2+ units, tower), owner cards, **detail panel with tabs Profile · Units · Payments · Documents**, Export, Send update to owners.
- 🔴 **No Communication tab.** Calls and WhatsApp live in the AI calling product. Keep the note and the Call/Email buttons as in the PDF.
- 🔴 **Documents tab with upload** (missing from the PDF): list with type, date, uploader, download, replace.
- 🔴 **Contract template and generation** (from the call): a template with placeholders (unit, floor, customer name/number, block), generate for a booking, export/print two copies, then upload the physically signed scan. Digital signature is out of scope.
- 🔴 Table view of the directory (the PDF shows cards only).
- 🔴 Send update to owners: compose + audience + confirm (UI only).

## 8. Out of scope (removed)

- **Partners** (rail item and page). Brokers appear only as a lead *source* in Marketing.
- **HRMS** (employees, attendance, payroll).
- Full role/permission matrix (decide later). Digital signatures. Backend/API. GST filing. Vendor invoices. Communication tab. PropFlow-style finance.

## 9. Missing / required UI checklist (for review)

Items marked "PDF" exist and need only to be built faithfully; **everything else needs a new screen, drawer, or state with no reference design**. Please review; anything you strike will not be built.

**Shell and theme**
- [ ] Navy/blue theme tokens from the PDF; restyle of the existing CRM
- [ ] Top bar with project switcher dropdown, Ctrl K search overlay, notifications panel
- [ ] Icon rail with 6 items (PDF)
- [ ] "Preview as" role switch available app-wide

**Dashboard**
- [ ] Whole page (PDF) · [ ] Share-update modal · [ ] Navigation wiring of the 5 card buttons

**Marketing**
- [ ] Page (PDF) · [ ] Connect channel drawer · [ ] Add spend drawer · [ ] Spend log filters
- [ ] Offline channel cards (hoarding, newspaper, events) · [ ] Ranked "worth paying for" table
- [ ] Lead source shown on lead list/detail · [ ] By-channel lead filter · [ ] Duplicate-merged chip + log
- [ ] Digital assets library · [ ] Bulk campaign wizard

**Sales (existing)**
- [ ] Restyle · [ ] Lead-picker hand-off from Inventory

**Inventory (name TBD)**
- [ ] Page, elevation, parking, selected-flat panel (PDF) · [ ] Flats list view · [ ] Parking list view
- [ ] Open-for-booking toggle and bulk action · [ ] Book-this-flat lead picker · [ ] Hold 48 h flow
- [ ] Basement switcher · [ ] Price list view · [ ] Rename decision

**Finance**
- [ ] Invoices & payments list + detail (PDF) · [ ] Raise invoice drawer · [ ] Record payment drawer with buyer search
- [ ] Received/pending on list rows · [ ] Milestone setup · [ ] Printable invoice
- [ ] Cash flow & P&L (PDF) · [ ] Add investment drawer · [ ] Add expense drawer · [ ] Expected-inflow forecast
- [ ] Reconciliation (PDF) · [ ] Upload statement dialog · [ ] Matched tab · [ ] Month-closed state · [ ] Extra states from the recording

**Owners**
- [ ] Bookings list (PDF) · [ ] Extended-columns set + permission hiding · [ ] Booking detail · [ ] Add booking form
- [ ] Owner directory cards + detail (PDF) · [ ] Directory table view · [ ] Documents tab with upload
- [ ] Contract template + generate/export + signed-scan upload · [ ] Send-update dialog

**Cross-cutting**
- [ ] Empty / loading / error states · [ ] Toast on every action · [ ] CSV/XLSX export on the lists · [ ] Tablet-width layouts

## 10. Mock data to prepare (Cedar project, from the PDF numbers)

Mock data is generated so the **totals on every page agree**.

| Dataset | Key figures to reproduce |
|---|---|
| Project | Cedar · 3 towers (A: 14 floors/84 flats, B: 14/84, C: 12/72) · 240 flats; Maple, Birch empty |
| Units | Status mix 64 open / 22 not released / 12 hold / 118 booked / 24 registered; type, facing, floor, price, parking link |
| Parking | 260 slots, Basement 1 bays 1–40, status allotted / separate sale / free |
| Leads | 412 this month across 7 channels (128/96/74/52/38/16/8), source, sub-source, campaign, stage; 64 site visits; 9 bookings |
| Channels and spend | Per-channel spend (₹4,60,200 total), spend log entries, cost per lead per channel |
| Bookings | 142 bookings, ₹148.6 Cr agreement value, ₹61.2 Cr received, 96 loans, 18 agreements pending; extended fields filled for all |
| Owners | 128 owners of 142 units, KYC state, NRI flag, loan + RM, co-owners |
| Invoices and payments | 148 invoices (₹10.47 Cr), 41 open (₹2.15 Cr), 9 overdue (₹38.4 L), payments with reconciled / suggested states |
| Cash flow | Invested ₹42.00 Cr (equity 30 + loan 12), inflow ₹31.60 Cr, outflow ₹38.90 Cr, monthly series Jun–Nov, outflow by head, P&L lines |
| Bank statement | 149 lines, 142 matched, 7 to review incl. the seven examples on PDF p6 |
| Documents | Per-owner documents, contract template, digital assets |

**Inconsistency in the PDF to resolve:** the Dashboard says 154 of 240 flats are sold, while Inventory shows 118 booked + 24 registered = 142 (matching the 142 bookings). 154 = 142 + 12 on hold. **Proposal:** Dashboard counts "sold" as booked + registered (142, 59%), or relabels it "sold or held". Please confirm which.

## 11. Open questions

1. Retire the current "Control center" overview and use the PDF workspace as the main app? (Assumed yes.)
2. Confirm the PDF's navy/blue theme replaces the repo theme. (Assumed yes.)
3. **New name for the Inventory module** (candidates in §6).
4. Confirm the **extended booking columns** (§7.1), especially the 12 proposed ones.
5. **Send the reconciliation recording clip** (§5.3).
6. Dashboard "sold" definition (see §10).
7. Contract template format: placeholders on an uploaded document (recommended), or an in-app editor?
8. Offline marketing channels: confirm the starter list (hoardings, newspaper, events, brokers, walk-in, referral).
9. Demo date, so phases can be cut to fit.

---

## 12. Build status (2026-11-19)

All screens in §9 are built on **mock data** and pass `npm run lint`, `vitest` (56 tests) and `npm run build`. Nothing is committed or branched (a Jira ticket key is still needed).

**Decisions applied**
- Module name stays **Inventory** (one constant: `INVENTORY_LABEL` in `src/shared/layout/navigation.ts`).
- Mock values do **not** have to match the PDF. Every total on every page is **computed** from one dataset (`src/shared/data`), so pages always agree. The dashboard "sold" count is booked + registered.
- The other open questions were left on the recommended defaults: PDF navy/blue theme replaces the old teal; Control center retired from the nav (still reachable at `/overview`); extended booking columns = the 16 listed in §7.1; contract template = editable text with `{{placeholders}}`; digital signature out of scope.
- Routes: `/dashboard`, `/marketing`, `/sales/*` (Sales), `/inventory`, `/finance/{invoices,cash-flow,reconciliation}`, `/owners/{bookings,directory}`.

**Known gaps / deviations**
- Reconciliation is built from PDF page 6 only; the CTO's recording was not available, so extra states from it are not covered.
- Sales Bookings (CRM store) and Owners Bookings (shared dataset) are still **two separate datasets**. "Book this flat" and "Add booking" create records in the shared dataset only.
- Parking is modelled as 2 basements × 40 bays (80 slots), not 260.
- Only Cedar has data; Maple and Birch show an empty state in the new modules.
- Files uploaded in the mock only keep their name and size.
- Pre-existing: `npm run format:check` flags a few old files (CRLF line endings on this machine), unrelated to this work.

### Code organisation (2026-11-20)

The whole requirement is the **CRM module**: `src/modules/crm/{dashboard,marketing,sales,inventory,finance,owners}`,
exposed through `@modules/crm`. "CRM" no longer appears in the UI, URLs or storage keys. Sales moved from `/crm/*` to
`/sales/*` (`src/modules/crm/sales`), and the booking-owner column is now "Sales executive".
