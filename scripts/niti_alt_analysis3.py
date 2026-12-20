import json,math,statistics as st,sys
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
syms=load(S)
sgn=lambda x:(1 if x>0 else -1) if x else 0
SPLIT='2023-07-01'
VAL={'원래':lambda r:abs(r['orig']),'갭 포함':lambda r:abs(r['cc']/r['atr']) if r['cc']==r['cc'] else float('nan'),
 '몸통 비율':lambda r:r['br'],'강도×깔끔함':lambda r:abs(r['orig'])*r['br'] if r['br']==r['br'] else float('nan'),
 '꼬리 차감':lambda r:abs(r['wk']),'추세일만':lambda r:abs(r['td'])*abs(r['orig'])}
def prep(rows,name):
    v=[VAL[name](r) for r in rows]
    ma=[None]*len(rows)
    for i in range(19,len(rows)):
        w=[x for x in v[i-19:i+1] if x==x]
        if len(w)>=15: ma[i]=sum(w)/len(w)
    reg=[None]*len(rows)
    for i in range(len(rows)):
        hist=[m for m in ma[max(0,i-250):i] if m is not None]
        if ma[i] is None or len(hist)<120: continue
        reg[i]=ma[i]>=sorted(hist)[len(hist)//2]
    return reg
def er(rows,i,L=20):
    if i<L: return None
    p=sum(abs(rows[j]['c']-rows[j-1]['c']) for j in range(i-L+1,i+1)); return abs(rows[i]['c']-rows[i-L]['c'])/p if p>0 else None
for rows in syms.values():
    e=[er(rows,i) for i in range(len(rows))]
    es=sorted(x for x in e if x is not None); hi=es[2*len(es)//3]
    for i,r in enumerate(rows): r['erhi']= e[i] is not None and e[i]>=hi
def run(sel,H,period=None):
    xs=[];pos=neg=0
    for k,rows in syms.items():
        ys=[];last=-10**9
        for i in range(25,len(rows)-H):
            t=rows[i]['t']
            if period=='앞' and t>=SPLIT or period=='뒤' and t<SPLIT: continue
            if i-last<H: continue
            d=sel(k,rows,i)
            if not d: continue
            last=i; y=d*(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr']; xs.append(y); ys.append(y)
        _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
    m,n,t=tstat(xs); return m,n,t,pos,neg
fmt=lambda x:f"{x[0]:+.3f} (t {x[2]:+.1f}, n={x[1]}, +{x[3]}/-{x[4]})"
REG={name:{k:prep(rows,name) for k,rows in syms.items()} for name in VAL}
mom=lambda rows,i:sgn(rows[i]['c']-rows[i-20]['c'])
print('[N] 각 방식의 20일 평균이 높은 시기(그 전 250일 중앙값 이상) vs 낮은 시기에 20일 모멘텀을 따랐을 때')
print(f"  {'방식':10} {'높은 시기 5일':34} {'낮은 시기 5일':34} {'높은 시기 20일':34} {'낮은 시기 20일'}")
base5=run(lambda k,R,i:mom(R,i),5); base20=run(lambda k,R,i:mom(R,i),20)
print(f"  {'(필터 없음)':10} {fmt(base5):34} {'':34} {fmt(base20)}")
for name in VAL:
    hi5=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is True else 0,5); lo5=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is False else 0,5)
    hi20=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is True else 0,20); lo20=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is False else 0,20)
    print(f"  {name:10} {fmt(hi5):34} {fmt(lo5):34} {fmt(hi20):34} {fmt(lo20)}")
print('\n[O] 기간 나눠 보기: 높은 시기 모멘텀 20일, 앞(2020-01~2023-06) / 뒤(2023-07~)')
for name in VAL:
    a=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is True else 0,20,'앞'); b=run(lambda k,R,i:mom(R,i) if REG[name][k][i] is True else 0,20,'뒤')
    print(f"  {name:10} 앞 {fmt(a):36} 뒤 {fmt(b)}")
print('\n[P] 효율비 상위 1/3과 함께: (효율비 상위) AND (각 방식 높은 시기) 모멘텀 5·20일')
e5=run(lambda k,R,i:mom(R,i) if R[i]['erhi'] else 0,5); e20=run(lambda k,R,i:mom(R,i) if R[i]['erhi'] else 0,20)
print(f"  {'효율비만':10} 5일 {fmt(e5):36} 20일 {fmt(e20)}")
for name in VAL:
    a=run(lambda k,R,i:mom(R,i) if R[i]['erhi'] and REG[name][k][i] is True else 0,5); b=run(lambda k,R,i:mom(R,i) if R[i]['erhi'] and REG[name][k][i] is True else 0,20)
    c=run(lambda k,R,i:mom(R,i) if R[i]['erhi'] and REG[name][k][i] is False else 0,20)
    print(f"  {name:10} 5일 {fmt(a):36} 20일 {fmt(b):36} (효율비 상위인데 이 방식 낮은 시기 20일 {fmt(c)})")
print('\n[Q] 각 방식의 오늘 값(부호 있는 값) 상위 20% 날 → 오늘 방향으로 5·20일, 기간 나눠서')
SIG={'원래':lambda r:r['orig'],'갭 포함':lambda r:r['cc']/r['atr'] if r['cc']==r['cc'] else 0,'몸통 비율':lambda r:r['dir']*r['br'] if r['br']==r['br'] else 0,
     '강도×깔끔함':lambda r:r['orig']*(r['br'] if r['br']==r['br'] else 0),'꼬리 차감':lambda r:r['wk'],'추세일만':lambda r:r['td']*abs(r['orig'])}
for name,f in SIG.items():
    thr={k:sorted(abs(f(r)) for r in rows)[int(.8*len(rows))] for k,rows in syms.items()}
    sel=lambda k,R,i,f=f:sgn(f(R[i])) if abs(f(R[i]))>=thr[k] and f(R[i]) else 0
    out=[fmt(run(sel,H,p)) for H in (5,20) for p in ('앞','뒤')]
    print(f"  {name:10} 5일 앞 {out[0]} | 5일 뒤 {out[1]}\n  {'':10} 20일 앞 {out[2]} | 20일 뒤 {out[3]}")
print('\n[R] 시기 판단이 서로 얼마나 같나: 원래와 각 방식의 높은/낮은 시기가 같은 날의 비율')
for name in VAL:
    same=tot=0
    for k in syms:
        for a,b in zip(REG['원래'][k],REG[name][k]):
            if a is None or b is None: continue
            tot+=1; same+=a==b
    print(f"  {name:10} {100*same/tot:.0f}%")
