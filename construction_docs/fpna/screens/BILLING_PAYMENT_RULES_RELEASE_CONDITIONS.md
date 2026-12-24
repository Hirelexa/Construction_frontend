# Billing and payment rules: Release conditions

Source: `src/modules/project-management/planning/payment-rules/ReleaseConditions.tsx` (operations `rc432ListReleaseRules`, `rc432SetReleaseCondition`). Route `/project-management/payment-rules`; needs `billing_rules:view`, changing needs `billing_rules:edit`.
Table: Order, Applies to (whole project, one tower, one unit), Rule, Waits for, State (Condition met / Waiting). Conditions: as each milestone is certified; when the unit's own milestone is certified; when the tower's milestone is certified; when every unit has certified the milestone. "Change condition" asks for the new condition (must differ) and a reason (3+ characters). The state shown is the server's.
