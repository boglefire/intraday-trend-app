import json,math,statistics as st,sys
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
syms=load(S)
print('종목',len(syms))
def regime(rows):
    # 백테스트와 같은 정의: 원래 NITI MA20 >= 그 전 250일 MA 중앙값
    v=[abs(r['orig']) for r in rows]; ma=[sum(v[i-19:i+1])/20 if i>=19 else None for i in range(len(rows))]
    reg=[None]*len(rows)
    for i in range(len(rows)):
        hist=[m for m in ma[max(0,i-250):i] if m is not None]
        if ma[i] is None or len(hist)<120: continue
        reg[i]=ma[i]>=sorted(hist)[len(hist)//2]
    return reg
for rows in syms.values():
    rg=regime(rows)
    for i,r in enumerate(rows): r['reg']=rg[i]; r['open']=r['c']-r['body']
def mom(rows,i,L=20): return (rows[i]['c']-rows[i-L]['c']) if i>=L else None
def er(rows,i,L=20):
    if i<L: return None
    path=sum(abs(rows[j]['c']-rows[j-1]['c']) for j in range(i-L+1,i+1)); return abs(rows[i]['c']-rows[i-L]['c'])/path if path>0 else None
SPLIT='2023-07-01'
def fwd(rows,i,H,d): return d*(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr']
def collect(sel,H,period=None):
    xs=[];pos=neg=0
    for rows in syms.values():
        ys=[]; last=-10**9
        for i in range(25,len(rows)-H):
            if period=='앞' and rows[i]['t']>=SPLIT: continue
            if period=='뒤' and rows[i]['t']<SPLIT: continue
            if i-last<H: continue
            d=sel(rows,i)
            if not d: continue
            last=i; y=fwd(rows,i,H,d); xs.append(y); ys.append(y)
        _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
    m,n,t=tstat(xs); return f"{m:+.3f} (t {t:+.1f}, n={n}, +{pos}/-{neg})"
sgn=lambda x:(1 if x>0 else -1) if x else 0
print('\n[G] NITI 시기를 추세 추종 필터로: 20일 모멘텀 방향으로 앞으로 5·20일')
for name,f in [('모든 날',lambda R,i:sgn(mom(R,i))),('추세 시기(NITI MA 높음)',lambda R,i:sgn(mom(R,i)) if R[i]['reg'] else 0),('횡보 시기(NITI MA 낮음)',lambda R,i:sgn(mom(R,i)) if R[i]['reg'] is False else 0)]:
    print(f"  {name:22} 5일 {collect(f,5)} | 20일 {collect(f,20)}")
print('\n[H] 여러 날 효율비 ER20 = |20일 종가 변화| ÷ 20일 일간 변화 절댓값 합 (높을수록 매끈한 추세)')
for name,f in [('ER 상위 1/3',lambda R,i:sgn(mom(R,i)) if (e:=er(R,i)) is not None and e>=R[0]['er_hi'] else 0),('ER 중간',lambda R,i:sgn(mom(R,i)) if (e:=er(R,i)) is not None and R[0]['er_lo']<=e<R[0]['er_hi'] else 0),('ER 하위 1/3',lambda R,i:sgn(mom(R,i)) if (e:=er(R,i)) is not None and e<R[0]['er_lo'] else 0)]:
    for rows in syms.values():
        es=sorted(e for i in range(20,len(rows)) if (e:=er(rows,i)) is not None); rows[0]['er_lo']=es[len(es)//3]; rows[0]['er_hi']=es[2*len(es)//3]
    print(f"  {name:12} 모멘텀 방향 5일 {collect(f,5)} | 20일 {collect(f,20)}")
print('  ER과 NITI MA의 상관(종목별 평균):', end=' ')
cs=[]
for rows in syms.values():
    v=[abs(r['orig']) for r in rows]; xs=[];ys=[]
    for i in range(40,len(rows),5):
        e=er(rows,i); 
        if e is None: continue
        xs.append(sum(v[i-19:i+1])/20); ys.append(e)
    cs.append(st.correlation(xs,ys))
print(f"{st.mean(cs):+.3f}")
print('\n[I] 일간 수익률 자기상관(오늘 종가 변화와 내일 종가 변화의 상관), 시기별 (+면 추세, -면 되돌림)')
for name,cond in [('추세 시기',lambda r:r['reg'] is True),('횡보 시기',lambda r:r['reg'] is False),('ER 상위 1/3',None)]:
    cs=[]
    for rows in syms.values():
        xs=[];ys=[]
        for i in range(21,len(rows)-1):
            r=rows[i]
            ok=cond(r) if cond else ((e:=er(rows,i)) is not None and e>=rows[0]['er_hi'])
            if not ok or r['cc']!=r['cc'] or rows[i+1]['cc']!=rows[i+1]['cc']: continue
            xs.append(r['cc']/r['atr']); ys.append(rows[i+1]['cc']/r['atr'])
        if len(xs)>50: cs.append(st.correlation(xs,ys))
    print(f"  {name:10} 평균 {st.mean(cs):+.3f}  양수 {sum(c>0 for c in cs)}/{len(cs)}  (|r|>0.1: +{sum(c>0.1 for c in cs)}/-{sum(c<-0.1 for c in cs)})")
print('\n[J] 갭 행동: 시가 갭이 0.3 ATR 이상인 날 (24시간 시장인 코인 제외)')
gg=[];gf=[];nxt=[]
for k,rows in syms.items():
    if k.startswith(('KRW-','BTC','ETH','SOL','BNB','OPENAI')): continue
    for i in range(1,len(rows)-1):
        r=rows[i]; gap=r['open']-rows[i-1]['c']
        if abs(gap)<0.3*r['atr']: continue
        d=sgn(gap); gg.append(1 if d*r['body']>0 else 0); gf.append(1 if (d>0 and r['c']<=rows[i-1]['c']) or (d<0 and r['c']>=rows[i-1]['c']) else 0)
        nxt.append(d*rows[i+1]['cc']/r['atr'])
m,n,t=tstat(nxt)
print(f"  n={len(gg)}  장중에 갭 방향으로 더 감 {100*st.mean(gg):.1f}%  그날 갭을 다 메움 {100*st.mean(gf):.1f}%  다음 날 갭 방향 종가 변화 {m:+.3f} (t {t:+.1f})")
print('\n[K] 기간을 나눠 다시 보기: 앞 = 2020-01~2023-06, 뒤 = 2023-07~2026-12')
tests=[('추세일 20일',lambda R,i:R[i]['td'],20),('깔끔(몸통 비율 상위 40%) 5일',lambda R,i:R[i]['dir'] if R[i]['br']==R[i]['br'] and R[i]['br']>=R[0]['br60'] else 0,5),('강함+깔끔 5일',lambda R,i:R[i]['dir'] if R[i]['br']==R[i]['br'] and R[i]['br']>=R[0]['br50'] and abs(R[i]['orig'])>=R[0]['o50'] else 0,5),('20일 모멘텀 20일',lambda R,i:sgn(mom(R,i)),20),('모멘텀×추세 시기 20일',lambda R,i:sgn(mom(R,i)) if R[i]['reg'] else 0,20),('원래 MA 부호 20일',lambda R,i:sgn(sum(R[j]['orig'] for j in range(i-19,i+1))),20)]
for rows in syms.values():
    b=sorted(r['br'] for r in rows if r['br']==r['br']); rows[0]['br60']=b[int(.6*len(b))]; rows[0]['br50']=b[len(b)//2]
    o=sorted(abs(r['orig']) for r in rows); rows[0]['o50']=o[len(o)//2]
for name,f,H in tests:
    print(f"  {name:22} 앞 {collect(f,H,'앞')} | 뒤 {collect(f,H,'뒤')}")
print('\n[L] 종목 고르기: 매월 첫 거래일에 NITI MA 상위 1/3 vs 하위 1/3 종목, 다음 20일 모멘텀 방향 성과')
dates=sorted({r['t'] for rows in syms.values() for r in rows})
months=sorted({t[:7] for t in dates})
idx={k:{r['t']:i for i,r in enumerate(rows)} for k,rows in syms.items()}
hi=[];lo=[]
for mth in months:
    cands=[]
    for k,rows in syms.items():
        first=next((i for t,i in idx[k].items() if t.startswith(mth)),None)
        if first is None or first<40 or first+20>=len(rows): continue
        v=sum(abs(rows[j]['orig']) for j in range(first-19,first+1))/20; d=sgn(mom(rows,first))
        if d: cands.append((v,fwd(rows,first,20,d)))
    if len(cands)<9: continue
    cands.sort(); n=len(cands)//3; lo+=[y for _,y in cands[:n]]; hi+=[y for _,y in cands[-n:]]
for name,xs in [('NITI MA 상위',hi),('NITI MA 하위',lo)]:
    m,n,t=tstat(xs); print(f"  {name}: {m:+.3f} ATR (t {t:+.1f}, n={n})")
