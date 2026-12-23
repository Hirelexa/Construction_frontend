import json,uuid,sys,time,urllib.request
from decimal import Decimal as D
sys.path.insert(0,'/private/tmp/claude-501'); sys.path.insert(0,'/private/tmp/claude-501/rc4')
import live
from live import login,B
CED='aa3f7a34-0e23-4989-ad4e-b1b13823fc86'; ISO='5cb72a43-f326-4676-8e02-a95651277979'
AC='2a1c88f5-2801-4e73-8519-8f065ea82113'
IA=live.api('GET',f'/projects/{ISO}/bank-accounts','admin')[1][0]['id']
tag=uuid.uuid4().hex[:6]; AMT='328000.00'; MONTH=('2026-12-01','2026-12-31')
def api(m,path,role,body=None): return live.api(m,path,role,body,'f22-'+uuid.uuid4().hex[:12] if m=='POST' else None)
def pages(project,qs,role='admin'):
    out=[];cur=None
    while True:
        s,r=api('GET',f'/projects/{project}/fpna/{qs}'+(f'&cursor={cur}' if cur else ''),role)
        assert s==200,(s,r); out+=r['items']; cur=r.get('next_cursor')
        if not cur: return out
def cash(project,scope):
    t={}
    for d in ('in','out'):
        for it in pages(project,f'cash?start={MONTH[0]}&end={MONTH[1]}&scope={scope}&direction={d}&limit=100'):
            k=(d,it['class']); t[k]=t.get(k,D(0))+D(it['amount'])
    return t
def newest(scope):
    its=pages(CED,f'forecasts?scope={scope}&limit=100'); return max(its,key=lambda f:f['generated_at'])
def dec_period(f): 
    p=[x for x in f['periods'] if x['start']=='2026-12-01'][0]; return p
def runfc(project,scope,opening):
    body={'scope':scope,'as_of':'2026-12-23','start':'2026-12-01','months':2,'grain':'month','opening_source_id':opening,'reserve':'0.00','include_financing':True}
    st,j=api('POST',f'/projects/{project}/fpna/forecasts/run','admin',body); assert st in (200,201,202),(st,j)
    for i in range(40):
        r=api('GET',f'/projects/{project}/fpna/jobs/{j["id"]}','admin')[1]
        if r['state'] in ('succeeded','failed'): break
        time.sleep(6)
    f=api('GET',f'/projects/{project}/fpna/forecasts/{r["result_id"]}','admin')[1]; p=dec_period(f)
    cv=[c for c in f['coverage'] if c['source']=='internal_transfers']
    return {'id':f['id'],'other_in':p['other_in'],'operating_out':p['operating_out'],'closing':p['closing'],'transfers':(cv[0]['status'] if cv else 'none')}
def fcset(): return {'cedar':runfc(CED,'project',AC),'isolation':runfc(ISO,'project',IA),'org':runfc(CED,'organization',AC)}
def wait_forecast(scope,after,note):
    for i in range(30):
        f=newest(scope)
        if f['generated_at']>after: return f
        time.sleep(10)
    print('  (no automatic refresh seen for',scope,note,')'); return newest(scope)
def snap(label,after=None):
    ts=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
    c,i,o=cash(CED,'project'),cash(ISO,'project'),cash(CED,'organization')
    g=lambda t,d: sum((v for (dd,cl),v in t.items() if dd==d),D(0))
    cl=lambda t,d: t.get((d,'transfer'),D(0))
    row={'label':label,'cedar_out':g(c,'out'),'cedar_in':g(c,'in'),'iso_out':g(i,'out'),'iso_in':g(i,'in'),'org_in':g(o,'in'),'org_out':g(o,'out'),'classes':{f'{k[0]}:{k[1]}':str(v) for k,v in o.items()}}
    return row
rows=[]
rows.append(snap('S0 baseline')); FC={'S0':fcset()}
f0=newest('organization'); P0=dec_period(f0)
body={'destination_project_id':ISO,'source_account_id':AC,'destination_account_id':IA,'amount':AMT,'currency':'INR','transfer_date':'2026-12-23','reference':f'F22N-{tag}','reason':'Numeric elimination check (synthetic)'}
st,t=api('POST',f'/projects/{CED}/fpna/transfers','accounts',body); assert st==201,(st,t); tid=t['id']; print('created',t['reference'],t['status'])
def act(role,action,reason=None,project=CED):
    g=api('GET',f'/projects/{project}/fpna/transfers/{tid}',role)[1]; b={'expected_version':g['version'],'action':action,'reason':reason or 'F22 '+action}
    if g.get('approval_id') and action not in('submit','cancel'): b['approval_id']=g['approval_id']
    return api('POST',f'/projects/{project}/fpna/transfers/{tid}/actions',role,b)
checks=[]
def chk(n,ok,note=''): checks.append((n,ok,note)); print(('pass' if ok else 'FAIL').ljust(5),n,'|',note)
stale=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','accounts')[1]['version']
chk('submit',act('accounts','submit')[0]==200)
chk('duplicate submission refused',act('accounts','submit')[0] in (409,422),act('accounts','submit')[0])
chk('stale version refused',api('POST',f'/projects/{CED}/fpna/transfers/{tid}/actions','finance_head',{'expected_version':stale,'action':'approve','reason':'stale'})[0] in (409,403,422))
chk('maker cannot approve own transfer',act('accounts','approve')[0]==403)
chk('checker without act grant cannot approve',act('accounts_checker','approve')[0]==403)
chk('receiving side cannot decide',act('finance_head','approve',project=ISO)[0] in (403,404),act('finance_head','approve',project=ISO)[0])
r=act('finance_head','approve','Approved by the finance head'); chk('independent approval',r[0]==200 and r[1]['status']=='approved',r[0])
tA=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()); rows.append(snap('S1 approved (legs planned)'))
g=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','accounts')[1]
r=api('POST',f'/projects/{CED}/fpna/transfers/{tid}/record','accounts',{'expected_version':g['version'],'executed_on':'2026-12-23','external_reference':'UTR'+tag,'reason':'Bank confirmed'}); chk('record',r[0]==200 and r[1]['status']=='recorded',r[0])
rows.append(snap('S2 recorded, not yet matched')); FC['S2']=fcset()
def statement(project,account,csv,role='finance_head'):
    req=urllib.request.Request(B+f'/projects/{project}/bank-statements?bank_account_id={account}&dry_run=false',data=csv.encode(),headers={'Authorization':'Bearer '+login(role),'Content-Type':'text/csv','X-File-Name':f'f22-{tag}.csv'},method='POST')
    return json.loads(urllib.request.urlopen(req).read())
statement(CED,AC,f"date,description,debit,credit,balance\n2026-12-23,TRF OUT F22-{tag},{AMT},,\n"); statement(ISO,IA,f"date,description,debit,credit,balance\n2026-12-23,TRF IN F22-{tag},,{AMT},\n")
def row(project,account,direction):
    return [x for x in pages(project,f'bank-rows?start=2026-12-01&end=2026-12-31&account_id={account}&unmatched_only=true&limit=50') if x['amount']==AMT and x['direction']==direction][0]
rs,rd=row(CED,AC,'out'),row(ISO,IA,'in')
# a mismatching bank row on the destination (different amount) must stay visible and unmatched
statement(ISO,IA,f"date,description,debit,credit,balance\n2026-12-23,STRAY CREDIT {tag},,111.00,\n")
g=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','accounts')[1]
st,rc=api('POST',f'/projects/{CED}/fpna/transfers/{tid}/reconcile','accounts',{'reason':'Both rows match','legs':[{'leg':'source','bank_row_id':rs['id'],'bank_version':rs['version']},{'leg':'destination','bank_row_id':rd['id'],'bank_version':rd['version']}]}); chk('reconcile proposes both matches',st==201,st)
mids=[(m['project_id'],m['match_id']) for m in rc['matches']]
tB=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
rows.append(snap('S3a matches proposed, none approved'))
def mdec(project,mid,role,action):
    g=api('GET',f'/projects/{project}/fpna/matches/{mid}',role)[1]; b={'expected_version':g['version'],'action':action,'reason':'F22 match '+action}
    if g.get('approval_id') and action!='submit': b['approval_id']=g['approval_id']
    return api('POST',f'/projects/{project}/fpna/matches/{mid}/actions',role,b)
for pj,mid in mids:
    s=mdec(pj,mid,'accounts','submit'); s2=s
    if s[0]!=200 and s2[0]!=200: s3=mdec(pj,mid,'admin','submit'); print('  submit via admin',s3[0])
    chk('unauthorized approval refused (admin is not the Checker)',mdec(pj,mid,'admin','approve')[0]==403)
    a=mdec(pj,mid,'finance_head','approve'); chk(f'match approved by the Checker ({pj[:6]})',a[0]==200,a[0])
tC=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
t3=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','accounts')[1]; chk('transfer reconciled, nothing remaining',t3['reconciliation_status']=='reconciled' and all(l['remaining']=='0.00' for l in t3['legs']),t3['reconciliation_status'])
rows.append(snap('S3 both legs matched')); FC['S3']=fcset()
fN=wait_forecast('organization',tC,'after matching'); PN=dec_period(fN)
chk('stray mismatching bank row stays unmatched and visible',any(x['amount']=='111.00' for x in pages(ISO,'bank-rows?start=2026-12-01&end=2026-12-31&account_id='+IA+'&unmatched_only=true&limit=50')))
chk('reverse refused while a leg is matched',api('POST',f'/projects/{CED}/fpna/transfers/{tid}/reverse','admin',{'expected_version':t3['version'],'reason':'while matched'})[0]==409)
# undo the matches: a compensating match is proposed, submitted and approved
for pj,mid in mids:
    g=api('GET',f'/projects/{pj}/fpna/matches/{mid}','admin')[1]
    st,rv=api('POST',f'/projects/{pj}/fpna/matches','accounts',{**g['data'],'reversal_of':mid,'reason':'F22 reversal of the match'})
    if st==201:
        sub=mdec(pj,rv['id'],'admin','submit'); ap=mdec(pj,rv['id'],'finance_head','approve'); print('  match reversed',pj[:6],st,sub[0],ap[0])
    else: print('  match reversal',pj[:6],st,str(rv)[:200])
t4=api('GET',f'/projects/{CED}/fpna/transfers/{tid}','accounts')[1]
r=api('POST',f'/projects/{CED}/fpna/transfers/{tid}/reverse','admin',{'expected_version':t4['version'],'reason':'F22 reversal after review'}); chk('independent reversal',r[0]==200 and r[1]['status']=='reversed',(r[0],t4['reconciliation_status']))
rows.append(snap('S4 reversed')); FC['S4']=fcset()
h=api('GET',f'/projects/{CED}/fpna/transfers/{tid}/history','admin')[1]['items']; chk('history complete',[x['action'] for x in h][:2]==['created','submit'] and 'recorded' in [x['action'] for x in h] and 'reversed' in [x['action'] for x in h],[x['action'] for x in h])
print()
print('| state | Cedar out | Cedar in | Isolation out | Isolation in | Org in | Org out | Org net |')
for r in rows: print('|',r['label'],'|',*(f"{r[k]:,.2f}" for k in ('cedar_out','cedar_in','iso_out','iso_in','org_in','org_out')),'|',f"{r['org_in']-r['org_out']:,.2f}",'|')
print(json.dumps(FC,indent=1)); print('org forecast Dec other_in/operating_out/closing: baseline',P0['other_in'],P0['operating_out'],P0['closing'],'| after matching',PN['other_in'],PN['operating_out'],PN['closing'])
json.dump({'forecasts':FC,'tag':tag,'transfer':tid,'amount':AMT,'rows':[{k:(str(v) if isinstance(v,D) else v) for k,v in r.items()} for r in rows],'checks':checks,'forecast_baseline':{'id':f0['id'],'generated_at':f0['generated_at'],'dec':P0},'forecast_matched':{'id':fN['id'],'generated_at':fN['generated_at'],'dec':PN}},open('f22-numeric.json','w'),indent=1)
print('FAILED:',[c for c in checks if not c[1]])
