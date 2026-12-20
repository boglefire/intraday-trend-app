import json,math,statistics as st,sys,time
S=sys.argv[1]
exec(open(S+'/alt_common.py',encoding='utf-8').read())
sgn=lambda x:(1 if x>0 else -1) if x else 0
res={}
for sym in ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']:
    hs=json.load(open(f"{S}/hourly/{sym}.json"))
    days={}
    for t,o,h,l,c in hs:
        d=time.strftime('%Y-%m-%d',time.gmtime(t/1000)); days.setdefault(d,[]).append((o,h,l,c))
    rows=[]
    for d in sorted(days):
        hh=days[d]
        if len(hh)<22: continue
        o=hh[0][0]; c=hh[-1][3]; h=max(x[1] for x in hh); l=min(x[2] for x in hh)
        path=abs(hh[0][3]-o)+sum(abs(hh[i][3]-hh[i-1][3]) for i in range(1,len(hh)))
        rows.append(dict(t=d,o=o,h=h,l=l,c=c,path=path))
    # ATR Wilder 20
    atr=None; trs=[]
    for i,r in enumerate(rows):
        if i>0:
            pc=rows[i-1]['c']; tr=max(r['h']-r['l'],abs(r['h']-pc),abs(r['l']-pc)); trs.append(tr)
            if len(trs)==20: atr=sum(trs)/20
            elif len(trs)>20: atr=(atr*19+tr)/20
        r['atr']=atr; b=r['c']-r['o']; r['body']=b; r['dir']=sgn(b)
        r['pe']=abs(b)/r['path'] if r['path']>0 else float('nan')
        r['br']=abs(b)/(r['h']-r['l']) if r['h']>r['l'] else float('nan')
        r['orig']=b/atr if atr else None
    res[sym]=[r for r in rows if r['atr']]
print('일수', {k:len(v) for k,v in res.items()})
cs=[st.correlation([r['pe'] for r in v if r['pe']==r['pe'] and r['br']==r['br']],[r['br'] for r in v if r['pe']==r['pe'] and r['br']==r['br']]) for v in res.values()]
print('장중 경로 효율과 몸통 비율의 상관:', [round(c,2) for c in cs])
print('경로 효율 분포(BTC): 중앙값 %.2f, 상위 20%% %.2f' % (st.median(r['pe'] for r in res['BTCUSDT']), sorted(r['pe'] for r in res['BTCUSDT'])[int(.8*len(res['BTCUSDT']))]))
def q(vals,p): s=sorted(x for x in vals if x==x); return s[int(p*(len(s)-1))]
print('\n[M1] 장중 경로 효율 5분위 → 오늘 방향으로 다음 날 / 5일 / 20일 (종가, ATR 단위, 겹침 없이 · 4코인 합산)')
for k in range(5):
    out=[]
    for H in (1,5,20):
        xs=[]
        for rows in res.values():
            lo=q([r['pe'] for r in rows],k/5); hi=q([r['pe'] for r in rows],(k+1)/5); last=-10**9
            for i in range(len(rows)-H):
                r=rows[i]
                if r['dir']==0 or not(lo<=r['pe']<=hi) or i-last<H: continue
                last=i; xs.append(r['dir']*(rows[i+H]['c']-r['c'])/r['atr'])
        m,n,t=tstat(xs); out.append(f"{H}일 {m:+.3f} (t {t:+.1f}, n={n})")
    print(f"  Q{k+1} ", ' | '.join(out))
print('\n[M2] 같은 기준으로 몸통 비율 5분위 (비교용, 같은 코인·같은 일봉)')
for k in range(5):
    out=[]
    for H in (1,5,20):
        xs=[]
        for rows in res.values():
            lo=q([r['br'] for r in rows],k/5); hi=q([r['br'] for r in rows],(k+1)/5); last=-10**9
            for i in range(len(rows)-H):
                r=rows[i]
                if r['dir']==0 or not(r['br']==r['br'] and lo<=r['br']<=hi) or i-last<H: continue
                last=i; xs.append(r['dir']*(rows[i+H]['c']-r['c'])/r['atr'])
        m,n,t=tstat(xs); out.append(f"{H}일 {m:+.3f} (t {t:+.1f})")
    print(f"  Q{k+1} ", ' | '.join(out))
print('\n[M3] 20일 평균의 예측력: 다음 5일 변동폭(범위÷ATR)과의 상관 / 모멘텀 필터(상위 1/3일 때 20일 모멘텀 방향 20일 성과)')
for name,f in [('원래 NITI',lambda r:abs(r['orig'])),('몸통 비율',lambda r:r['br']),('장중 경로 효율',lambda r:r['pe']),('강도×경로 효율',lambda r:abs(r['orig'])*r['pe'])]:
    cs=[];xs=[]
    for rows in res.values():
        v=[f(r) for r in rows]; a=[];b=[]
        ma=[st.mean([x for x in v[i-19:i+1] if x==x]) if i>=19 else None for i in range(len(rows))]
        for i in range(19,len(rows)-5,5): a.append(ma[i]); b.append(st.mean(rows[j]['h']-rows[j]['l'] for j in range(i+1,i+6))/rows[i]['atr'])
        cs.append(st.correlation(a,b))
        hi=q([m for m in ma if m is not None],2/3); last=-10**9
        for i in range(40,len(rows)-20):
            if ma[i] is None or ma[i]<hi or i-last<20: continue
            d=sgn(rows[i]['c']-rows[i-20]['c'])
            if d: last=i; xs.append(d*(rows[i+20]['c']-rows[i]['c'])/rows[i]['atr'])
    m,n,t=tstat(xs)
    print(f"  {name:12} 변동성 상관 {st.mean(cs):+.3f} | 상위 1/3 시기 모멘텀 20일 {m:+.3f} (t {t:+.1f}, n={n})")
