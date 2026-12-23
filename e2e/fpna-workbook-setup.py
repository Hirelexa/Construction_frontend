#!/usr/bin/env python3
"""Repeatable synthetic setup for the F24 workbook case, through supported business APIs only (no database access).

Creates, if they do not exist yet, a dedicated project "Workbook Acceptance (synthetic)" so the towers carry the
workbook's own names and nothing of another project is touched: towers A, B and C; an approval workflow for sales
plans (one checker level, the same approver role as the demo project); one payment plan per tower (A and B:
10/10/25/55; C: 10/10/25/10/10/10/25); eighteen available flats named WK-<tower>-<n> at the workbook's own area and
rate; a construction-milestone template applied to each tower; the milestone dates that carry each tower's progress
eligibility (A and B: 45% from November; C: 45% to January, 55% February, 65% March, 75% from April); the
payment-milestone mappings that release a stage on its milestone; and a collections bank account for forecasts.
Local synthetic backend only. Usage: LIVE_CREDENTIALS_FILE=... SYNTHETIC_IDS=... python3 e2e/fpna-workbook-setup.py
"""
import json, os, sys, time, urllib.request, urllib.error, uuid

API = os.environ.get('VITE_API_URL', 'http://127.0.0.1:8099').rstrip('/') + '/api/v1'
if not API.startswith(('http://127.0.0.1', 'http://localhost')):
    sys.exit('local backends only')
creds = json.load(open(os.environ['LIVE_CREDENTIALS_FILE']))
DEMO = json.load(open(os.environ['SYNTHETIC_IDS']))['project_id']
NAME = os.environ.get('WB_NAME', 'Workbook Acceptance (synthetic)')
CODE = os.environ.get('WB_CODE', 'workbook-acceptance')
IDS_OUT = os.environ.get('WB_IDS_OUT', 'e2e/fpna-workbook-setup-ids.json')
# With SKIP_MAPPINGS the payment-milestone rules are left to be created in the application UI (Billing & payment rules).
SKIP_MAPPINGS = bool(os.environ.get('SKIP_MAPPINGS'))
_tok = {}

def call(method, path, body=None, role='admin', key=None):
    if role not in _tok:
        for attempt in range(8):  # sign-in is throttled (5 a minute): wait and try again
            try:
                r = urllib.request.urlopen(urllib.request.Request(API + '/auth/login', data=json.dumps(creds[role]).encode(), headers={'Content-Type': 'application/json'}))
                _tok[role] = json.load(r)['access_token']
                break
            except urllib.error.HTTPError as e:
                if e.code != 429 or attempt == 7: raise
                time.sleep(20)
    h = {'Authorization': 'Bearer ' + _tok[role], 'Content-Type': 'application/json'}
    if key or method == 'POST': h['Idempotency-Key'] = key or uuid.uuid4().hex
    req = urllib.request.Request(API + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        r = urllib.request.urlopen(req); t = r.read(); return r.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read()
        try: return e.code, json.loads(t)
        except Exception: return e.code, t[:200]

def ok(r, *good):
    if r[0] not in (good or (200, 201)): sys.exit(f'FAILED {r[0]} {json.dumps(r[1])[:300]}')
    return r[1]

projects = ok(call('GET', '/projects?limit=100&offset=0'))['items']
mine = next((p for p in projects if p['name'] == NAME), None)
P = (mine or ok(call('POST', '/projects', {'name': NAME, 'code': CODE, 'city': 'Pune', 'status': 'active'}), 201))['id']
print('project', P[:8], 'existing' if mine else 'created')
# Approval workflow for sales plans: one checker level, the approver role of the demo project's sales-plan flow.
have_wf = [w for w in ok(call('GET', f'/projects/{P}/approval-workflows'))['items'] if w['subject_type'] == 'sales_plan' and w['status'] == 'active']
if not have_wf:
    # The approver is a role of the project's team with a member: copy the demo project's sales-plan approver.
    roles = ok(call('GET', f'/projects/{DEMO}/team-roles'))
    roles = roles['items'] if isinstance(roles, dict) else roles
    demo_role = next(r for r in roles if r['name'] == 'sales_plan approver')
    employee = next(m for m in ok(call('GET', f'/projects/{DEMO}/team-members'))['items'] if m['role_id'] == demo_role['id'])['employee_id']
    mine_roles = ok(call('GET', f'/projects/{P}/team-roles'))
    mine_roles = mine_roles['items'] if isinstance(mine_roles, dict) else mine_roles
    role_row = next((r for r in mine_roles if r['name'] == 'sales_plan approver'), None) or ok(call('POST', f'/projects/{P}/team-roles', {'name': 'sales_plan approver'}), 201)
    if not any(m['role_id'] == role_row['id'] for m in ok(call('GET', f'/projects/{P}/team-members'))['items']):
        ok(call('POST', f'/projects/{P}/team-members', {'role_id': role_row['id'], 'employee_id': employee, 'allocation_percent': '100.00'}), 201)
    role = role_row['id']
    wf = next((w for w in ok(call('GET', f'/projects/{P}/approval-workflows'))['items'] if w['subject_type'] == 'sales_plan'), None) or ok(call('POST', f'/projects/{P}/approval-workflows', {'name': 'sales_plan flow', 'subject_type': 'sales_plan', 'status': 'draft'}), 201)
    if not ok(call('GET', f"/projects/{P}/approval-levels?workflow_id={wf['id']}"))['items']:
        ok(call('POST', f'/projects/{P}/approval-levels', {'workflow_id': wf['id'], 'level_order': 1, 'name': 'Checker', 'approver_role_id': role}), 201)
    ok(call('PUT', f"/projects/{P}/approval-workflows/{wf['id']}", {'name': wf['name'], 'subject_type': 'sales_plan', 'status': 'active'}))
    print('sales plan workflow created')
# The workbook: per month, the (area, rate) of the flat sold in tower A, B and C.
GRID = [
    [(2450, 7900), (2285, 7950), (1875, 8000)], [(2070, 8000), (2070, 8000), (1785, 8100)],
    [(2285, 7950), (2070, 8000), (1785, 8100)], [(2285, 8000), (2070, 8000), (2055, 8100)],
    [(2450, 7900), (2070, 8000), (1785, 8100)], [(2070, 8000), (2285, 8000), (2055, 8100)],
]
RELEASE = {'A': {3: '2026-11-01'}, 'B': {3: '2026-11-01'}, 'C': {3: '2026-11-01', 4: '2027-02-01', 5: '2027-03-01', 6: '2027-04-01'}}
pp = f'/projects/{P}'
structure = ok(call('GET', pp + '/structure'))['towers']
existing_towers = {t['name']: t['id'] for t in structure}
towers = {n: existing_towers.get(n) or ok(call('POST', pp + '/towers', {'name': n, 'floors': 12}), 201)['id'] for n in 'ABC'}
print('towers', {k: v[:8] for k, v in towers.items()})

def stages(*parts):
    return [{'name': a, 'percent': b, 'trigger': c, 'due_in_days': 30 if c == 'on_agreement' else 0 if c == 'on_booking' else 7} for a, b, c in parts]
have = {p['name']: p for p in ok(call('GET', pp + '/payment-plans'))}
def plan(name, default, tower, parts):
    if name in have: return have[name]
    body = {'name': name, 'is_default': default, 'milestones': stages(*parts)}
    if tower: body['tower_id'] = towers[tower]
    return ok(call('POST', pp + '/payment-plans', body), 201)
AB = [('Booking', '10', 'on_booking'), ('Agreement', '10', 'on_agreement'), ('Stage A', '25', 'on_stage'), ('Rest', '55', 'on_stage')]
CC = [('Booking', '10', 'on_booking'), ('Agreement', '10', 'on_agreement'), ('Stage 3', '25', 'on_stage'), ('Stage 4', '10', 'on_stage'), ('Stage 5', '10', 'on_stage'), ('Stage 6', '10', 'on_stage'), ('Rest', '25', 'on_stage')]
plans = {t: plan(f'WB Plan {t}', t == 'A', t, CC if t == 'C' else AB) for t in 'ABC'}  # the import gives every line the project's default plan
print('payment plans', {k: v['id'][:8] for k, v in plans.items()})

unit_types = ok(call('GET', pp + '/units?limit=1'))['items']
unit_type = unit_types[0]['unit_type_id'] if unit_types else ok(call('POST', pp + '/unit-types', {'name': '3 BHK', 'bedrooms': 3, 'sort_order': 1}), 201)['id']
existing = {(u['number'], u['tower_id']): u['id'] for u in ok(call('GET', pp + '/units?limit=100&q=WK-'))['items'] if u['number'].startswith('WK-')}
units = {}
for m, cells in enumerate(GRID):
    for t, (area, rate) in zip('ABC', cells):
        number = f'WK-{t}-{m + 1:02d}'
        units[(m, t)] = existing.get((number, towers[t])) or ok(call('POST', pp + '/units', {
            'tower_id': towers[t], 'unit_type_id': unit_type, 'number': number, 'floor': m + 1, 'position': 50 + m, 'facing': 'East',
            'carpet_area': str(area - 100), 'saleable_area': str(area), 'base_rate': str(rate), 'floor_rise_amount': '0.00', 'view_charge_amount': '0.00'}), 201)['id']
print('flats', len(units))

tpl = next((t for t in ok(call('GET', pp + '/milestone-templates')) if t['name'] == 'WB construction stages'), None)
if not tpl:
    tpl = ok(call('POST', pp + '/milestone-templates', {'name': 'WB construction stages', 'is_default': False, 'items': [
        {'code': f'S{s:02d}', 'name': f'Stage {s}', 'trigger_type': 'unit_construction', 'default_percent': '25', 'due_in_days': 7, 'requires_evidence': False} for s in (3, 4, 5, 6)]}), 201)
existing_maps = {(m['payment_plan_id'], m['sequence'], m['scope'].get('tower_id')) for m in ok(call('GET', pp + '/payment-milestone-mappings'))['items']}
for tower, by_seq in RELEASE.items():
    call('POST', pp + f"/milestone-templates/{tpl['id']}/apply", {'tower_id': towers[tower]})
    mine = ok(call('GET', pp + f'/unit-milestones?tower_id={towers[tower]}'))
    first = units[(0, tower)]
    for seq, when in by_seq.items():
        ms = next(m for m in mine if m['unit_id'] == first and m['code'] == f'S{seq:02d}')
        ok(call('PATCH', pp + f"/unit-milestones/{ms['id']}/dates", {'baseline_date': when, 'revised_forecast_date': when}))
        pl = plans[tower]
        if SKIP_MAPPINGS or (pl['id'], seq, towers[tower]) in existing_maps: continue
        stg = next(m for m in pl['milestones'] if m['seq'] == seq)
        ok(call('POST', pp + '/payment-milestone-mappings', {
            'payment_plan_id': pl['id'], 'plan_version': pl.get('version', 1), 'sequence': seq, 'trigger': 'on_stage', 'scope': {'kind': 'tower', 'tower_id': towers[tower]},
            'offset_days': stg['due_in_days'], 'certificate_policy': 'required', 'milestone_id': ms['id'], 'percentage': stg['percent']}), 201)
print('milestones applied and mapped; setup complete')
accounts = ok(call('GET', pp + '/bank-accounts'))
if not accounts:
    ok(call('POST', pp + '/bank-accounts', {'name': 'Collections', 'bank_name': 'Synthetic Bank', 'account_last4': '0077', 'account_type': 'current', 'opening_balance': '5000000.00', 'opening_date': '2026-09-22'}), 201)
json.dump({'project_id': P, 'towers': towers, 'plans': {k: v['id'] for k, v in plans.items()}}, open(IDS_OUT, 'w'), indent=1)
