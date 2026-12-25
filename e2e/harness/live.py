import json,sys,urllib.request,urllib.error
B='http://127.0.0.1:8099/api/v1'
import os,time
TF='/private/tmp/claude-501/.live_tokens.json'
def _load():
    try: return json.load(open(TF))
    except Exception: return {}
def login(role='admin'):
    t=_load(); e=t.get(role)
    if e and e['exp']>time.time(): return e['tok']
    c=json.load(open('/private/tmp/claude-501/demo_credentials.json'))[role]
    r=json.load(urllib.request.urlopen(urllib.request.Request(B+'/auth/login',data=json.dumps(c).encode(),headers={'Content-Type':'application/json'}),timeout=15))
    t[role]={'tok':r['access_token'],'exp':time.time()+600}
    open(TF,'w').write(json.dumps(t)); os.chmod(TF,0o600)
    return r['access_token']
def api(method,path,role='admin',body=None,key=None):
    h={'Authorization':'Bearer '+login(role),'Content-Type':'application/json'}
    if key: h['Idempotency-Key']=key
    req=urllib.request.Request(B+path,data=json.dumps(body).encode() if body is not None else None,headers=h,method=method)
    try:
        r=urllib.request.urlopen(req,timeout=30); t=r.read(); return r.status,(json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t=e.read(); 
        try: return e.code,json.loads(t)
        except Exception: return e.code,t[:300]

def upload(path,role,purpose_or_none,filename,content,mime,key,field='file'):
    import uuid as _u
    bd='----b'+_u.uuid4().hex
    parts=[]
    if purpose_or_none: parts.append(f'--{bd}\r\nContent-Disposition: form-data; name="purpose"\r\n\r\n{purpose_or_none}\r\n'.encode())
    parts.append(f'--{bd}\r\nContent-Disposition: form-data; name="{field}"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'.encode()+content+b'\r\n')
    parts.append(f'--{bd}--\r\n'.encode())
    req=urllib.request.Request(B+path,data=b''.join(parts),headers={'Authorization':'Bearer '+login(role),'Content-Type':'multipart/form-data; boundary='+bd,'Idempotency-Key':key},method='POST')
    try:
        r=urllib.request.urlopen(req,timeout=30); return r.status,json.loads(r.read())
    except urllib.error.HTTPError as e:
        t=e.read()
        try: return e.code,json.loads(t)
        except Exception: return e.code,t[:300]
PDF=b'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'
