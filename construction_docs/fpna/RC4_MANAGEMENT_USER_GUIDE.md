# Management user guide (Finance Head, Project Manager, Administrator)

## What you see

**Financial overview** (CFO overview): approved budget, consumed, open commitments, collections, financing received, actual outflow and cleared balance, a monthly cash chart and the sources behind the figures; a switch between This project and Organization (needs the organization grant). Missing sources read "unavailable", never zero. Loans are financing, never revenue; a budget allocation is not cash spent; recognized revenue is unavailable (no accounting source).

## Decisions you make

**Approvals and insights > Financial approvals**: budgets, movements, bank matches, transfers, facilities, closes. Open the item, read its business impact, **Approve**, **Return** or **Reject** with a reason. You never decide what you prepared. Administrator has no automatic approval authority.

## Cash and forecasts

- **Cash flow and forecasts > Rolling cash flow:** run a forecast (opening source required, reserve, include new funding). Snapshots as of a past date are labelled **Historical** and never change; as of today they are **Rolling**.
- **Forecast history:** every snapshot with how it was made; **Recalculate** makes a new snapshot and never changes the original; tick two and **Compare** for the server's flags and a month-by-month comparison with variance.
- **Consolidated forecast:** organization view (organization grant); internal transfers are left out once both legs are matched.
- **Cash inflows:** the new **Collection status** column separates cleared, pending bank clearance, outstanding demand, **overdue by N days** and **unbilled projections**.

## Control

- **Department financial access** (Finance Head, Accounts Checker): assign departments, read effective access and the change history. A person with nothing assigned sees nothing.
- **Month close:** prepare, clear blockers, submit; an independent checker approves; reopening needs an independent approval.
- **Audit and reports:** prepare Excel or CSV; downloading needs the download grant.

## New in this release (awaiting the backend)

- **Approval policies** (Configuration and access): amount-based approval levels, validated and previewed, activated by a different person (`APPROVAL_POLICY_USER_GUIDE.md`).
- **Access requests and the Employee register** (Department financial access): organization-wide changes need a second person.
- **Collections by original date**, **By classification** (internal transfers excluded from consolidated external totals), **Unused budget**, **Budget recommendations**, **Your prepared reports**.
  These parts say "waiting for the server" until the backend serves its RC4.3.2 operations.
