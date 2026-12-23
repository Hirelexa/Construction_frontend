import sys,json,time
sys.path.insert(0,'/private/tmp/claude-501'); sys.path.insert(0,'/private/tmp/claude-501/rc4')
exec(open('f22_numeric.py').read().split("rows=[]")[0])
T=json.load(open('f22-numeric.json')); tid=T['transfer']
t=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','admin')[1]; print(t['reference'],t['status'],t['reconciliation_status'])
legs={l['project_id']:l for l in t['legs']}
def mdec(project,mid,role,action):
    g=api('GET',f'/projects/{project}/fpna/matches/{mid}',role)[1]; b={'expected_version':g['version'],'action':action,'reason':'F22 reversal '+action}
    if g.get('approval_id') and action!='submit': b['approval_id']=g['approval_id']
    return api('POST',f'/projects/{project}/fpna/matches/{mid}/actions',role,b)
for pj,acct in ((CED,AC),(ISO,IA)):
    leg=legs[pj]
    ms=[m for m in pages(pj,f'matches?start=2026-12-01&end=2026-12-31&account_id={acct}&limit=100') if m['status']=='approved' and any(a['cash_id']==leg['cash_id'] for a in m['data'].get('allocations',[])) and not m['data'].get('reversal_of')]
    m=ms[-1]; d=m['data']
    br=[r for r in pages(pj,f'bank-rows?start=2026-12-01&end=2026-12-31&account_id={acct}&limit=100') if r['id']==d['bank_row_id']][0]
    existing=[x for x in pages(pj,f'matches?start=2026-12-01&end=2026-12-31&account_id={acct}&limit=100') if x['data'].get('reversal_of')==m['id']]
    if existing: rv=existing[-1]; print(' reuse draft',rv['id'][:8],rv['status'])
    else:
        body={**d,'bank_version':br['version'],'allocations':[{**a,'version':a['version']+1} for a in d['allocations']],'reversal_of':m['id'],'reason':'F22 reversal of the match'}
        st,rv=api('POST',f'/projects/{pj}/fpna/matches','accounts',body); print(' reversal proposed',pj[:6],st)
    if rv['status']=='draft': print('  submit',mdec(pj,rv['id'],'admin','submit')[0])
    print('  approve',mdec(pj,rv['id'],'finance_head','approve')[0])
t4=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','admin')[1]; print('after match reversals:',t4['reconciliation_status'],[(l['leg'],l['matched'],l['remaining']) for l in t4['legs']])
r=api('POST',f'/projects/{CED}/fpna/transfers/{tid}/reverse','admin',{'expected_version':t4['version'],'reason':'F22 reversal after review'}); print('transfer reverse',r[0],r[1].get('status') if r[0]==200 else r[1])
h=api('GET',f'/projects/{CED}/fpna/transfers/{tid}/history','admin')[1]['items']; print('history',[x['action'] for x in h])
S4=snap('S5 transfer reversed'); FCr=fcset()
print({k:str(v) for k,v in S4.items() if k!='classes'}); print(json.dumps({k:{kk:vv for kk,vv in v.items() if kk!='id'} for k,v in FCr.items()}))
T['reverse']={'row':{k:str(v) for k,v in S4.items() if k!='classes'},'forecasts':FCr,'history':[x['action'] for x in h],'transfer_status':r[1].get('status') if r[0]==200 else r[0]}
json.dump(T,open('f22-numeric.json','w'),indent=1)
