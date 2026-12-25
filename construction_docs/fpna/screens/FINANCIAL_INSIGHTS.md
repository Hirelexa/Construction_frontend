# Financial insights: recommendations and rule runs

Source: `screens/Insights.tsx`, `Recommendations.tsx`.
- Budget recommendations: calculated by rules; filter by Status (open, converted, dismissed, past expiry, all). Converting prepares a draft request (carry-forward request, retain, surrender or lapse) with a reason; a different person must approve. Dismiss needs a reason. A recommendation never moves money. The new kind "carry expiry" warns of carried budget about to expire.
- Insight rule runs: rule, period, status, insights created, duplicates skipped, started, error. "Run rules now" (needs `fpna_policy:manage`) opens a dialog: Month (YYYY-MM) and the rules to run; rules read authorized figures and create insights, changing no budget.
