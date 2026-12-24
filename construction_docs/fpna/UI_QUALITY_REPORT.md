# RC4.3.2 UI quality report (responsive, accessibility, money formatting)

Script: `e2e/fpna-responsive-final.mjs` (results: `e2e/fpna-responsive-final-results.json`; screenshots: `construction_docs/fpna/screenshots/final/`, emails masked, synthetic data only).
Run: 28 views x 7 widths (320, 375, 390, 768, 1024, 1440, 1920) = 182 checks, read only (dialogs opened and closed with Escape, nothing saved). Plus 403 and waiting-for-server states at 375.

## Result
- Horizontal page overflow: none at any width. Dialog overflow: none. Clipped text (outside the sidebar): none. Controls without an accessible name: none. Raw 2-decimal numbers in table cells: none. Indian digit grouping: correct in all rupee amounts seen.
- Escape closes every dialog opened. Server states: a refused (403) call and a call that never answers both render without overflow.
- Flagged (42 of 182, one defect repeating at every width): focus is not moved into a dialog.

## Defects for the code owners
1. `src/shared/components/Modal.tsx` (Panel/Modal/Drawer): no focus management. When a dialog or drawer opens, focus stays on the opening button behind it; the next Tab goes to the page behind (verified: after "New policy", Tab lands on a select outside the dialog). Needs autofocus of the first control or the dialog, a focus trap and focus return on close. Affects New policy, Policy history drawer, New unused-budget policy, Assign a department, Request department access, Ask for a later expiry.
2. `src/modules/crm/finance/fpna/UnusedActions.tsx` (Line and month options): label uses `(transferable ${r.transferable})`, the raw server string (for example 2000000.00), not rupee Indian format. Use displayMoney.
3. Carry screen, Movements table (`screens/CarryView.tsx` table "Applied" column): raw ISO timestamps such as 2026-12-24T03:49:19.878153Z are shown. Format as a date/time.
4. Approval policies, Unused-budget policies panel: for the policy admin account the list says "You cannot open unused-budget policies" yet the "New unused-budget policy" button is shown and opens a dialog. Hide the button or explain.
5. At 320 and 375 px tables are narrower than their content and scroll inside the panel (for example the pool ledger shows Date and Entry only, text cut at the edge). No overflow, but there is no visual cue that the table scrolls.

## Not reachable with the available accounts (not verified in the browser)
- Edit policy and Activate policy dialogs: Cedar has only retired policies (no draft or active ones).
- "Ask for a later expiry" on Cedar, and the extension approve/reject dialogs: no extendable carried balance there (the F03 dialog opened and was checked).
- Run insight rules dialog: the Run rules now button is absent for policy_admin and finance_head on Cedar.
- Release conditions panel on Billing & Payment Rules: pm is redirected to Area & Building Configuration and finance_head sees "Only the people who manage projects or inventory can open Project setup". An account with access to that page is needed. The panel's code was read, not rendered.
- Pool release dialog-free form and UnusedActions preview results were viewed only as empty forms (no Preview was run: read only).

## Views checked
Policies register + preview + unused-budget policies (policy_admin, policy_viewer, viewer); New policy dialog incl. approver picker; History drawer; New unused-budget policy dialog; Department access register and requests (finance_head, viewer); Assign a department and Request access dialogs; Carry screen with UnusedActions, pool ledger, carried validity (pm, Cedar and F03; viewer); Ask for a later expiry (F03); Annual planner reconciliation; Cash inflows (collections by original date, by classification); Audit and reports with Your prepared reports; Financial insights; Payment rules (redirected for both accounts tried). Only the focus defect is flagged by the script; items 2 to 5 came from reading the code and screenshots.
