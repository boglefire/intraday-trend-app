import json,math,statistics as st,sys,bisect
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
syms=load(S)
sgn=lambda x:(1 if x>0 else -1) if x else 0
SPLIT='2023-07-01'
def er(rows,i,L=20):
    if i<L: return None
    p=sum(abs(rows[j]['c']-rows[j-1]['c']) for j in range(i-L+1,i+1)); return abs(rows[i]['c']-rows[i-L]['c'])/p if p>0 else None
for k,rows in syms.items():
    a=[abs(r['orig']) for r in rows]; ma=[sum(a[i-19:i+1])/20 if i>=19 else None for i in range(len(rows))]
    e=[er(rows,i) for i in range(len(rows))]
    es=sorted(x for x in e if x is not None); ehi_full=es[2*len(es)//3]
    for i,r in enumerate(rows):
        h=[m for m in ma[max(0,i-250):i] if m is not None]
        r['reg']=(ma[i]>=sorted(h)[len(h)//2]) if ma[i] is not None and len(h)>=120 else None
        r['mom']=sgn(r['c']-rows[i-20]['c']) if i>=20 else 0
        r['erhi_full']=e[i] is not None and e[i]>=ehi_full
        p=sorted(x for x in e[max(0,i-250):i] if x is not None)
        r['erhi_roll']=e[i] is not None and len(p)>=120 and e[i]>=p[2*len(p)//3]
        r['ok_roll']=len(p)>=120
def run(sel,H,period=None,delay=0,tilt=True):
    xs=[];pos=neg=0
    for k,rows in syms.items():
        # drift per half
        D={}
        for half in ('a','b'):
            m=[(rows[i+H+delay]['c']-rows[i+delay]['c'])/rows[i]['atr'] for i in range(len(rows)-H-delay) if (rows[i]['t']<SPLIT)==(half=='a')]
            D[half]=st.mean(m) if m and tilt else 0
        ys=[];last=-10**9
        for i in range(25,len(rows)-H-delay):
            half='a' if rows[i]['t']<SPLIT else 'b'
            if period and period!=half: continue
            if i-last<H: continue
            d=sel(rows[i])
            if not d: continue
            last=i; y=d*((rows[i+H+delay]['c']-rows[i+delay]['c'])/rows[i]['atr']-D[half]); xs.append(y); ys.append(y)
        _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
    m,n,t=tstat(xs); return f"{m:+.3f} (t {t:+.1f}, n={n}, +{pos}/-{neg})"
both_ok=lambda r:r['ok_roll'] and r['reg'] is not None
T=[
 ('모멘텀 (같은 표본)', lambda r: r['mom'] if both_ok(r) else 0),
 ('효율비 상위 · 전체기간 기준(기존)', lambda r: r['mom'] if both_ok(r) and r['erhi_full'] else 0),
 ('효율비 상위 · 과거 250일 기준', lambda r: r['mom'] if both_ok(r) and r['erhi_roll'] else 0),
 ('추세시기+효율비 · 전체기간(기존)', lambda r: r['mom'] if both_ok(r) and r['reg'] and r['erhi_full'] else 0),
 ('추세시기+효율비 · 과거 250일', lambda r: r['mom'] if both_ok(r) and r['reg'] and r['erhi_roll'] else 0),
 ('추세시기만', lambda r: r['mom'] if both_ok(r) and r['reg'] else 0),
 ('추세일', lambda r: r['td'] if both_ok(r) else 0),
]
print('20일, 기울기 뺀 값. 진입 = 신호 당일 종가 / 다음 날 종가')
for name,f in T:
    print(f"  {name:28} 당일 {run(f,20)} | 하루 늦게 {run(f,20,delay=1)} | 앞 {run(f,20,'a')} | 뒤 {run(f,20,'b')}")
print('\n기울기를 빼지 않은 값(기울기 계산에 미래 평균을 쓰지 않음)')
for name,f in T[:5]:
    print(f"  {name:28} {run(f,20,tilt=False)}")
