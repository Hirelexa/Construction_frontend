# RC4 financial acceptance journeys (F03, F11, F14, F22, F24)

Automated browser journeys (playwright-core with the installed Chrome, sign-in via `e2e/lib-live.mjs`) for the lead to run once
the backend publishes its fixes. Each journey reads the before and after balances from the server (API), checks what the screen
shows against them, prints PASS / FAIL per check and writes `e2e/accept-<id>-results.json` (status, evidence, every check with the
server value and the screen value). A check is never passed by assumption.

| Exit code | Meaning                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| 0         | every check passed                                                                          |
| 1         | at least one check failed                                                                   |
| 2         | BLOCKED: the starting state or a dependency is not as documented; nothing was changed after |

Journeys that create records (F03, F22, F24) only do so with `--execute`. Without it they run their preflight and screen reads and
stop before the first record is created. `ACCEPT_PROBE=1` (read-only only) lets F03 and F24 continue past a failed preflight to
validate the screen reads; they still end BLOCKED.

```sh
export LIVE_CREDENTIALS_FILE=<the local credentials file>
node e2e/accept-f11.mjs                # read-only journey
node e2e/accept-f14.mjs                # read-only journey
node e2e/accept-f03.mjs --execute      # after the F03 reseed
node e2e/accept-f22.mjs --execute      # creates one synthetic transfer and reverses it
node e2e/accept-f24.mjs --execute      # after the refresh fix and with a worker running
```

Screenshots go to `construction_docs/fpna/screenshots/acceptance` (`SHOT_DIR` overrides). Sign-ins: one browser session per account
per run, saved cookies reused; API tokens cached for 12 minutes (shared with the other live scripts). Accounts used: F03
`accounts_maker_2` (maker) and `finance_head` (approver); F11 and F14 `finance_head`; F22 `pm` (maker), `finance_head` (approver,
reverser), `accounts_checker` (recorder); F24 `accounts_checker` (watcher) and `pm` (synthetic expense).

## F03: ₹2 lakh eligible unused budget carried April -> May (`e2e/accept-f03.mjs`)

Fixture ids are read from `../Implementation_References/RC4_runtime/f03-f11-synthetic.json` at run time (a reseed is picked up).

1. Preflight (server): plan active; carry line April baseline ₹10,00,000, approved movements ₹0, revised ₹10,00,000, consumed
   ₹7,00,000, of which unpaid ₹1,00,000, open commitments ₹1,00,000, cleared cash ₹6,00,000, transferable ₹2,00,000; May
   movements ₹0, revised ₹10,00,000; no pending adjustment in April; the fixture file agrees with the scenario. Any difference:
   BLOCKED with the list of differences. The project's cash register (whole fiscal year, both directions) is snapshotted.
2. Screens before (maker): Carry screen offers the line with the server transferable; ₹2,00,001 is refused on screen and cannot be
   previewed; Budget utilisation shows the April and May rows exactly as the server.
3. `--execute`: server refuses a ₹2,00,001 preview; the maker previews ₹2,00,000 on the Carry screen (April ₹10,00,000 -> ₹8,00,000,
   May ₹10,00,000 -> ₹12,00,000 on screen), saves the draft (server: legs −₹2,00,000 / +₹2,00,000, draft changes nothing), submits
   from the Movements list; the maker is not offered Approve and the server does not list it; the Finance Head approves on screen.
4. After (server): April movements −₹2,00,000, revised ₹8,00,000, transferable ₹0, consumption unchanged; May revised
   ₹12,00,000; annual original and revised totals unchanged; no cash entry created, changed or removed. After (screen): the same
   figures on Budget utilisation.

## F11: facility draw is financing; cash before expenses ₹3.5 crore (`e2e/accept-f11.mjs`, read-only)

Server: facility sanctioned ₹5 crore, drawn ₹2 crore, undrawn ₹3 crore (= sanctioned − drawn), outstanding ₹2 crore; draw event
approved; bank opening ₹50 lakh; the only financing inflow is the ₹2 crore draw, linked to the draw event; no operating inflow
carries the draw; the receipt is a cleared operating ₹1 crore; recognized revenue null; a forecast version exists (else BLOCKED),
not stale; its first period opening ₹50 lakh + collected ₹1 crore + financing in ₹2 crore, operating and investing out ₹0, closing
₹3.5 crore. Screens: Facilities row, Cash inflows (draw under "Financing received (loans) — not revenue", receipt in the operating
list, operating total = server), Forecast opened by id (period row, and the version shown is the one asked for).

## F14: with financing vs without new borrowing (`e2e/accept-f14.mjs`, read-only)

Fixture `f14-synthetic.json` (project `32488132-…`). Server: the two saved forecasts differ only in `include_financing`; January
with financing ₹50 lakh + ₹1 crore + ₹5 lakh + ₹50 lakh − ₹1.2 crore = ₹85 lakh, without ₹35 lakh; period by period every column
difference is attributed (financing in, and opening / closing / available by the loan carried); any other difference is reported as
unexplained and fails; the server comparison says not identical, same cutoff and scenario. Screens: both forecasts opened by id,
every cell of every period equal to the server, January ₹85,00,000 vs ₹35,00,000 with the ₹50,00,000 in the financing-in column.
Nothing is run or saved.

## F22: internal transfer, zero unexplained residue (`e2e/accept-f22.mjs`)

Birch -> Workbook Acceptance, ₹1,75,000, day 2026-12-23 (`F22_DAY`). At every state (S0 before, S0b draft, S1 approved, S2
recorded, S3 both legs matched, S4 matches reversed, S5 transfer reversed) six registers are read in full from the server for the
day and for a wide window: Birch out / in, Workbook in / out (project) and the organization external out / in. Against S0, every
rupee is attributed to an entry: a leg of this transfer (`transfer:<reference>`) or another named entry (id, obligation, source,
stage, due and cleared dates, and whether it was new, removed, changed amount or moved into or out of the day). Expected leg
movement: +₹1,75,000 on Birch out and Workbook in from S1 to S4, ₹0 everywhere else and after reversal. A register that moved by
anything else fails that state with the unexplained amount and the entries behind it; S5 must be ₹0 unexplained everywhere.
Also: maker cannot approve, recorder is a third person, reversal refused while matched, transfer history complete, audit listing
keeps both legs while live, organization overview outflow never moves. Screens at S0, S3 and S5: Birch outflows, Workbook
inflows and organization outflows totals equal the server, and the leg is listed only on the project registers while live.

The previous run (`e2e/fpna-f22-final-ui.mjs`, 28/29) ended with Workbook inflow +₹1,26,000 after reversal; it appeared at the
match reversal (S4). This journey names the entry behind such an amount instead of only the total.

## F24: eight-month workbook and automatic refresh (`e2e/accept-f24.mjs`)

Server first: the historical reference snapshot (as of 2026-11-01, financing, pinned) and the newest historical snapshot each
equal the workbook in 8 of 8 months (Nov ₹52,52,075 … Jun ₹1,78,65,025). Then the refresh machinery: freshness of the newest
historical and newest rolling forecast with the refresh job's state, attempts and error. A job carrying an error -> BLOCKED with
the error; a stale forecast whose job stays queued for `F24_WORKER_WAIT` seconds (default 45) -> BLOCKED (no worker). Screens: the
reference opened by id shows all eight months; the freshness bar states the server job state, and a job whose last attempt failed
must be shown as failed.

`--execute`: the watcher keeps the Forecast screen open and never presses Run (any `POST forecasts/run` from the page fails the
check); `pm` records a synthetic ₹1,25,000 expense; within `F24_WAIT` seconds (default 420) the server must make a new automatic
historical snapshot (fails early on a new job error) and the screen must show a new forecast. The refreshed snapshot: cutoff kept,
pinned, has a parent, 8 of 8 months equal, cumulative to April ₹12,37,38,050 and to June ₹16,36,82,550, reference unchanged; on
screen by id all eight months and the Historical label, kept after a browser refresh.

## Read-only validation on 2026-12-24 (before the backend fixes)

| Journey     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F03 (probe) | 5/5 screen checks PASS (Carry option, ₹2,00,001 refusal, Budget utilisation April and May rows equal the server), then **BLOCKED**: April movements −₹2,20,000, revised ₹7,80,000, consumed ₹6,00,000, unpaid ₹0, commitments ₹0, transferable ₹1,80,000; May +₹2,20,000, revised ₹12,20,000. The fixture is consumed; the reseed is pending.                                                                                                                        |
| F11         | 18/18 PASS. A forecast version now exists (`b0c78ec8`, as of 2026-12-23, not stale): opening ₹50,00,000, collected ₹1,00,00,000, financing in ₹2,00,00,000, closing ₹3,50,00,000. The draw's cash stage is `recorded` (not cleared until a bank match).                                                                                                                                                                                                              |
| F14         | 11/11 PASS: ₹85,00,000 vs ₹35,00,000, difference ₹50,00,000 entirely in financing in, ₹0 unexplained, screen equal to the server in every cell.                                                                                                                                                                                                                                                                                                                      |
| F22 (read)  | 6/6 PASS at S0: Birch out ₹12,14,000, Workbook in ₹14,26,000 (includes the ₹1,26,000 left by the earlier run), organization out ₹1,98,000, screens equal the server. Lifecycle not run.                                                                                                                                                                                                                                                                              |
| F24 (probe) | Reference and newest historical snapshot 8/8; reference on screen 8/8; freshness bar shows "Recalculation pending" for a queued job. **BLOCKED**: refresh job `3e672bf6` queued, attempt 2, error `column "settled_on" does not exist` (refund_requests). FAIL found on screen: a job whose last attempt failed is shown only as "pending … A refresh is queued"; the error is not shown (frontend `recalculationState` ignores `error` unless `state` is `failed`). |

## Blocked, and on whom

- **F03**: backend reseed of the F03 fixture (starting figures above). Then `node e2e/accept-f03.mjs --execute`.
- **F24**: backend refresh query (`refund_requests.settled_on`) and a running worker. Then `--execute`. The screen finding (failed
  attempt shown as pending) is a frontend item for after the freeze.
- **F22**: not blocked by preflight; it creates one synthetic transfer, so it is left to the lead to run with `--execute` after the
  backend's reversal fix.
- **F11, F14**: not blocked; both pass now.
