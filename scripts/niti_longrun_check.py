# 2001년부터의 장기 검증: 2001~2019(표본 밖)와 2020~(규칙 고른 기간)를 나눠 20일·5일 초과 이동을 봅니다.
# 실행: python scripts/niti_longrun_check.py <작업 폴더: alt_common.py와 alt-series-2001.json> <시작 날짜, 예: 2001-01-01>
# alt-series-2001.json은 /api/krx를 종목·계산 방식마다 startDate=max(2001-03-20, 시작 해)로 받은 것입니다.
import sys
CUT=sys.argv[2]
import json,math,statistics as st,sys,bisect
S=sys.argv[1]
exec(open(S+'/niti_alt_common.py' if __import__('os').path.exists(S+'/niti_alt_common.py') else S+'/alt_common.py',encoding='utf-8').read().replace('/alt-series.json','/alt-series-2001.json'))
syms={k:[r for r in v if r['t']>=CUT] for k,v in load(S).items()}
syms={k:v for k,v in syms.items() if len(v)>400}
sgn=lambda x:(1 if x>0 else -1) if x else 0
SPLIT='2020-01-01'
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
print('종목',len(syms),'일수',sum(len(r) for r in syms.values()),'2020 전 일수',sum(1 for r in syms.values() for x in r if x['t']<SPLIT))
def drift(H,period=None):
    m=[(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr'] for rows in syms.values() for i in range(25,len(rows)-H) if period is None or (rows[i]['t']<SPLIT)==(period=='a')]
    return f"{st.mean(m):+.3f}"
print('아무 날이나 20일 들고 있을 때(기울기): 전체',drift(20),'| 2001~2019',drift(20,'a'),'| 2020~',drift(20,'b'))
for H in (5,20):
    print(f'\n{H}일, 기울기 뺀 값. 전체 | 2001~2019(표본 밖) | 2020~(규칙 고른 기간) | 하루 늦게 진입')
    for name,f in T:
        print(f"  {name:24} {run(f,H)} | {run(f,H,'a')} | {run(f,H,'b')} | {run(f,H,delay=1)}")
print('\n기울기를 빼지 않은 값 (20일)')
for name,f in T:
    print(f"  {name:24} {run(f,20,tilt=False)} | {run(f,20,'a',tilt=False)} | {run(f,20,'b',tilt=False)}")
