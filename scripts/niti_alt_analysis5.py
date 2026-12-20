import json,math,statistics as st,sys
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
syms=load(S)
sgn=lambda x:(1 if x>0 else -1) if x else 0
SPLIT='2023-07-01'
# 종목별·기간별 평균 이동(ATR 단위): 그 기간의 '기울기'. 앞/뒤 기간 따로 빼서 기간마다의 추세도 제거합니다.
DRIFT={}
for k,rows in syms.items():
    for H in (1,5,20):
        for half in ('앞','뒤'):
            xs=[(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr'] for i in range(len(rows)-H) if (rows[i]['t']<SPLIT)==(half=='앞')]
            DRIFT[(k,H,half)]=st.mean(xs) if xs else 0
def run(sel,H,period=None):
    xs=[];pos=neg=0
    for k,rows in syms.items():
        ys=[];last=-10**9
        for i in range(25,len(rows)-H):
            half='앞' if rows[i]['t']<SPLIT else '뒤'
            if period and period!=half: continue
            if i-last<H: continue
            d=sel(k,rows,i)
            if not d: continue
            last=i; y=d*((rows[i+H]['c']-rows[i]['c'])/rows[i]['atr']-DRIFT[(k,H,half)]); xs.append(y); ys.append(y)
        _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
    m,n,t=tstat(xs); return f"{m:+.3f} (t {t:+.1f}, +{pos}/-{neg})"
def er(rows,i,L=20):
    if i<L: return None
    p=sum(abs(rows[j]['c']-rows[j-1]['c']) for j in range(i-L+1,i+1)); return abs(rows[i]['c']-rows[i-L]['c'])/p if p>0 else None
for k,rows in syms.items():
    v=sorted(abs(r['orig']) for r in rows); thr=v[int(.8*len(v))]
    a=[abs(r['orig']) for r in rows]; ma=[sum(a[i-19:i+1])/20 if i>=19 else None for i in range(len(rows))]
    e=[er(rows,i) for i in range(len(rows))]; es=sorted(x for x in e if x is not None); ehi=es[2*len(es)//3]
    for i,r in enumerate(rows):
        h=[m for m in ma[max(0,i-250):i] if m is not None]
        r['reg']=(ma[i]>=sorted(h)[len(h)//2]) if ma[i] is not None and len(h)>=120 else None
        r['mom']=sgn(r['c']-rows[i-20]['c']) if i>=20 else 0
        r['erhi']=e[i] is not None and e[i]>=ehi
        r['strong']=abs(r['orig'])>=thr
print('기울기(종목·기간별 평균 이동)를 뺀 초과 이동, ATR 단위. 앞=2020-01~2023-06, 뒤=2023-07~')
tests=[
 ('모멘텀 (모든 날)',lambda k,R,i:R[i]['mom']),
 ('모멘텀 · NITI 추세 시기',lambda k,R,i:R[i]['mom'] if R[i]['reg'] is True else 0),
 ('모멘텀 · NITI 횡보 시기',lambda k,R,i:R[i]['mom'] if R[i]['reg'] is False else 0),
 ('모멘텀 · 효율비 상위 1/3',lambda k,R,i:R[i]['mom'] if R[i]['erhi'] else 0),
 ('모멘텀 · 추세 시기+효율비 상위',lambda k,R,i:R[i]['mom'] if R[i]['erhi'] and R[i]['reg'] is True else 0),
 ('상승 모멘텀만 · 추세 시기',lambda k,R,i:1 if R[i]['reg'] is True and R[i]['mom']==1 else 0),
 ('하락 모멘텀만 · 추세 시기',lambda k,R,i:-1 if R[i]['reg'] is True and R[i]['mom']==-1 else 0),
 ('추세일 (오늘 방향)',lambda k,R,i:R[i]['td']),
 ('강한 상승일',lambda k,R,i:1 if R[i]['strong'] and R[i]['orig']>0 else 0),
 ('강한 하락일',lambda k,R,i:-1 if R[i]['strong'] and R[i]['orig']<0 else 0),
 ('원래 NITI MA 부호(방향)',lambda k,R,i:sgn(sum(R[j]['orig'] for j in range(i-19,i+1)))),
]
print(f"  {'':28}{'5일':22}{'20일':22}{'20일 앞':22}{'20일 뒤'}")
for name,f in tests:
    print(f"  {name:28}{run(f,5):22}{run(f,20):22}{run(f,20,'앞'):22}{run(f,20,'뒤')}")
