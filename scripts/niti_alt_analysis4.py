import json,math,statistics as st,sys
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
syms=load(S)
sgn=lambda x:(1 if x>0 else -1) if x else 0
SPLIT='2023-07-01'
def run(sel,H,period=None,fixed=None):
    xs=[];pos=neg=0
    for k,rows in syms.items():
        ys=[];last=-10**9
        for i in range(25,len(rows)-H):
            t=rows[i]['t']
            if period=='앞' and t>=SPLIT or period=='뒤' and t<SPLIT: continue
            if i-last<H: continue
            d=sel(k,rows,i)
            if not d: continue
            last=i; y=(fixed if fixed is not None else d)*(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr']; xs.append(y); ys.append(y)
        _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
    m,n,t=tstat(xs); return f"{m:+.3f} (t {t:+.1f}, n={n}, +{pos}/-{neg})"
for k,rows in syms.items():
    v=sorted(abs(r['orig']) for r in rows); thr=v[int(.8*len(v))]
    up=[max(0,r['orig']) for r in rows]; dn=[max(0,-r['orig']) for r in rows]
    for i,r in enumerate(rows):
        r['strong']=abs(r['orig'])>=thr
        r['upma']=sum(up[i-19:i+1])/20 if i>=19 else None
        r['dnma']=sum(dn[i-19:i+1])/20 if i>=19 else None
        r['sma']=(r['upma']-r['dnma']) if i>=19 else None
        r['mom']=sgn(r['c']-rows[i-20]['c']) if i>=20 else 0
print('[S1] 강한 날(|NITI| 상위 20%)을 상승일·하락일로 나눠: 오늘 방향으로 1·5·20일 (값은 그 방향으로 간 거리, ATR)')
for name,f in [('강한 상승일',lambda k,R,i:1 if R[i]['strong'] and R[i]['orig']>0 else 0),('강한 하락일',lambda k,R,i:-1 if R[i]['strong'] and R[i]['orig']<0 else 0)]:
    print(f"  {name}: 1일 {run(f,1)} | 5일 {run(f,5)} | 20일 {run(f,20)}")
print('  참고: 그 기간 아무 날이나 상승 쪽으로 20일', run(lambda k,R,i:1,20))
print('\n[S2] 상승 NITI MA(상승일만 평균)와 하락 NITI MA(하락일만 평균) — 어느 쪽이 큰가(방향 NITI MA 부호)를 추세 방향으로')
print('  방향 NITI MA 부호         5일', run(lambda k,R,i:sgn(R[i]['sma']) if R[i]['sma'] is not None else 0,5), '| 20일', run(lambda k,R,i:sgn(R[i]['sma']) if R[i]['sma'] is not None else 0,20))
print('  (비교) 20일 모멘텀        5일', run(lambda k,R,i:R[i]['mom'],5), '| 20일', run(lambda k,R,i:R[i]['mom'],20))
print('  둘이 같은 방향일 때       5일', run(lambda k,R,i:R[i]['mom'] if R[i]['sma'] is not None and sgn(R[i]['sma'])==R[i]['mom'] else 0,5), '| 20일', run(lambda k,R,i:R[i]['mom'] if R[i]['sma'] is not None and sgn(R[i]['sma'])==R[i]['mom'] else 0,20))
print('  둘이 엇갈릴 때(모멘텀 방향) 5일', run(lambda k,R,i:R[i]['mom'] if R[i]['sma'] is not None and sgn(R[i]['sma'])==-R[i]['mom'] else 0,5), '| 20일', run(lambda k,R,i:R[i]['mom'] if R[i]['sma'] is not None and sgn(R[i]['sma'])==-R[i]['mom'] else 0,20))
print('\n[S3] 상승 강도·하락 강도 각각이 높은 시기(종목 안 상위 1/3): 앞으로 20일 상승 쪽 거리(+면 올랐음)')
for k,rows in syms.items():
    u=sorted(r['upma'] for r in rows if r['upma'] is not None); d=sorted(r['dnma'] for r in rows if r['dnma'] is not None)
    for r in rows: r['uh']=r['upma'] is not None and r['upma']>=u[2*len(u)//3]; r['dh']=r['dnma'] is not None and r['dnma']>=d[2*len(d)//3]
for name,f in [('상승 강도 높음',lambda k,R,i:1 if R[i]['uh'] and not R[i]['dh'] else 0),('하락 강도 높음',lambda k,R,i:1 if R[i]['dh'] and not R[i]['uh'] else 0),('둘 다 높음(크게 출렁임)',lambda k,R,i:1 if R[i]['uh'] and R[i]['dh'] else 0),('둘 다 낮음',lambda k,R,i:1 if not R[i]['uh'] and not R[i]['dh'] else 0)]:
    print(f"  {name:22} 5일 {run(f,5,fixed=1)} | 20일 {run(f,20,fixed=1)}")
print('\n[S4] 비대칭: 추세 시기(원래 NITI MA 높음)에 모멘텀이 상승일 때와 하락일 때 따로 (모멘텀 방향으로 간 거리)')
def reg_of(rows):
    v=[abs(r['orig']) for r in rows]; ma=[sum(v[i-19:i+1])/20 if i>=19 else None for i in range(len(rows))]
    out=[None]*len(rows)
    for i in range(len(rows)):
        h=[m for m in ma[max(0,i-250):i] if m is not None]
        if ma[i] is not None and len(h)>=120: out[i]=ma[i]>=sorted(h)[len(h)//2]
    return out
REG={k:reg_of(rows) for k,rows in syms.items()}
for name,cond,dirn in [('추세 시기·상승 모멘텀',True,1),('추세 시기·하락 모멘텀',True,-1),('횡보 시기·상승 모멘텀',False,1),('횡보 시기·하락 모멘텀',False,-1)]:
    f=lambda k,R,i,cond=cond,dirn=dirn: dirn if REG[k][i] is cond and R[i]['mom']==dirn else 0
    print(f"  {name:20} 5일 {run(f,5)} | 20일 {run(f,20)} | 20일 앞 {run(f,20,'앞')} | 뒤 {run(f,20,'뒤')}")
print('\n[S5] 시장 묶음별: 강한 상승일·강한 하락일 다음 20일 (그 방향으로)')
groups={'국내선물':['코스피200','미니코스피200','코스닥150','미국달러','10년국채'],'해외선물':['MES','MNQ','MYM','MCL','MGC','MHG','NG','ZL','ZM','ZW','LE','6J','GXM','OMK','VN'],'지수':[k for k in syms if k.startswith('IDX')],'코인':['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','KRW-BTC','KRW-ETH','KRW-SOL']}
full=syms
for g,ks in groups.items():
    syms={k:full[k] for k in ks if k in full}
    print(f"  {g:5} 상승일 {run(lambda k,R,i:1 if R[i]['strong'] and R[i]['orig']>0 else 0,20)} | 하락일 {run(lambda k,R,i:-1 if R[i]['strong'] and R[i]['orig']<0 else 0,20)}")
syms=full
