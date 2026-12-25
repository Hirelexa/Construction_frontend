# Financial insights guide

**Where:** FP&A > Approvals and insights > **Financial insights** (the CFO overview links to it). **Who:** a role that can view insights; running an analysis and converting an insight need the run grant; a department-limited person sees only their department's insights. (The screen was called "AI insights"; its insights are produced by deterministic rules and are labelled **Calculated by rules**. No model is used.)

## What you see

Each insight shows the issue, the period, the supporting figures, the evidence and its as-of date, the sources it rests on, its status and expiry. Confidence is shown as "not stated", never invented. Two kinds exist on the running backend today: **collection risk** and **underspend** (unused budget). Other kinds the business listed (overrun, excessive commitments, cash shortage, upcoming debt obligations, financing dependency, campaign efficiency, unmatched transactions, pending approvals) are produced by the backend's rule set when it runs them; they are not on the demo database yet, and the screen shows only what the server returns.

## What you can do

1. Choose the **Forecast** and **Month**, then **Analyse**.
2. Open an insight to read its evidence and sources.
3. **Mark reviewed** or **Dismiss**, each with a reason.
4. **Create a budget proposal**: opens a preview of the suggested movement. Nothing is saved until you submit it, and then it follows maker and checker approval like any other movement. An expired suggestion cannot be converted, and one insight converts at most once (a second attempt is refused).

Not offered: assigning an owner to an insight, and preparing a collection follow-up from it (the contract has no such action). An insight never moves money.

## Budget recommendations and rule runs (RC4.3.2, awaiting the backend)

Two panels sit above the analysis form. **Budget recommendations** lists suggestions (unused budget, overspend, projected overrun, month end) with the period, amount, suggested action, explanation, evidence figures, owner role, expiry and status. **Prepare request** chooses what to prepare (carry-forward request, retain, surrender or lapse) and a reason, and creates a **draft** only; **Dismiss** needs a reason. An expired recommendation cannot be converted. **Insight rule runs** shows each rule's runs (period, status, insights created, duplicates skipped, error); a person who may manage policies can **Run rules now** for a month and a chosen set of rules (month end, unused budget, overspend, projected overrun, delayed collections, cash shortage, upcoming debt obligations, channel efficiency, financing dependency, pending approvals, unmatched bank transactions). Running the rules changes no budget. Until the backend serves them these panels say they are waiting for the server.

## Notifications are not actions

Reading or marking a notification does not complete the business step. A pending approval is an action-required item in **Financial approvals**, and stays there until someone decides it.

## Common questions

| Question                             | Answer                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Why is there no insight for X?       | the rule has not run for this project, or the server has no source for it; the screen never invents one |
| It says "expired"                    | analyse again; an old suggestion cannot be converted                                                    |
| Who approves the proposal I created? | the checker of budget movements, never you                                                              |
