import json,math,statistics as st,sys
S=sys.argv[1]
raw=json.load(open(S+'/alt-series.json',encoding='utf-8'))
def tstat(xs):
    xs=[x for x in xs if x==x]
    if len(xs)<3: return float('nan'),len(xs),float('nan')
    m=st.mean(xs); sd=st.stdev(xs); return m,len(xs),(m/(sd/math.sqrt(len(xs))) if sd>0 else float('nan'))
def mk(sym):
    d=raw[sym]
    if any(not isinstance(d.get(b),list) for b in ['original','body','gap','wick','trendday']): return None
    by={b:{p['time']:p for p in d[b]} for b in ['original','body','gap','wick','trendday']}
    rows=[]
    for t in sorted(by['original']):
        o=by['original'][t]
        if o['atr'] is None or o['signed'] is None: continue
        atr=o['atr']; body=o['signed']*atr
        bs=by['body'].get(t,{}).get('signed')
        rng=body/bs if bs not in (None,0) and body!=0 else float('nan')
        cc=by['gap'].get(t,{}).get('signed'); cc=cc*atr if cc is not None else float('nan')
        td=by['trendday'].get(t,{}).get('signed') or 0
        wk=by['wick'].get(t,{}).get('signed') or 0
        rows.append(dict(t=t,c=o['close'],atr=atr,body=body,rng=rng,cc=cc,dir=(1 if body>0 else -1 if body<0 else 0),
            br=(abs(body)/rng if rng==rng and rng>0 else float('nan')), td=(1 if td>0 else -1 if td<0 else 0), wk=wk, orig=o['signed']))
    return rows
syms={k:v for k in raw if (v:=mk(k)) and len(v)>400}
print('종목',len(syms),'일수 합',sum(len(v) for v in syms.values()))
def q(vals,p): s=sorted(x for x in vals if x==x); return s[int(p*(len(s)-1))]
pool=lambda: {}
# ---------- A: cleanliness buckets ----------
print('\n[A] 오늘 몸통 비율(깔끔함) 5분위별 다음 날 (방향 있는 날만, ATR 단위)')
print(' 분위  다음날 시가→종가 따라감(t)  종가→종가 따라감(t)  같은방향%  다음날 범위/ATR  5일 종가 따라감(t, 겹침 없이)')
for k in range(5):
    a=[];b=[];h=[];v=[];f5=[]
    for rows in syms.values():
        brs=[r['br'] for r in rows]; lo=q(brs,k/5); hi=q(brs,(k+1)/5)
        for i in range(len(rows)-5):
            r=rows[i]; n=rows[i+1]
            if r['dir']==0 or not(r['br']==r['br'] and lo<=r['br']<=hi): continue
            a.append(r['dir']*n['body']/r['atr']); b.append(r['dir']*n['cc']/r['atr']); h.append(1 if r['dir']*n['body']>0 else 0); v.append(n['rng']/r['atr'])
            if i%5==0: f5.append(r['dir']*(rows[i+5]['c']-r['c'])/r['atr'])
    ma,_,ta=tstat(a); mb,_,tb=tstat(b); mf,nf,tf=tstat(f5)
    print(f"  Q{k+1}   {ma:+.3f} ({ta:+.1f})          {mb:+.3f} ({tb:+.1f})         {100*st.mean(h):.1f}     {st.mean([x for x in v if x==x]):.2f}          {mf:+.3f} ({tf:+.1f}, n={nf})")
# ---------- B: strength x cleanliness ----------
print('\n[B] 강도(원래 NITI) × 깔끔함(몸통 비율) 2×2, 종목 안에서 중앙값 기준')
print(' 칸                  n      다음날 종가 따라감(t)  같은방향%  다음날 범위/ATR  5일 종가 따라감(t)  양(t≥2)/음(t≤-2) 종목수(다음날)')
for sname,sf in [('강함',lambda r,m:abs(r['orig'])>=m[0]),('약함',lambda r,m:abs(r['orig'])<m[0])]:
  for cname,cf in [('깔끔',lambda r,m:r['br']>=m[1]),('휩쏘',lambda r,m:r['br']<m[1])]:
    b=[];h=[];v=[];f5=[];pos=neg=0
    for rows in syms.values():
        m=(q([abs(r['orig']) for r in rows],.5),q([r['br'] for r in rows],.5)); bs=[]
        for i in range(len(rows)-5):
            r=rows[i];n=rows[i+1]
            if r['dir']==0 or r['br']!=r['br'] or not sf(r,m) or not cf(r,m): continue
            x=r['dir']*n['cc']/r['atr']; b.append(x); bs.append(x); h.append(1 if r['dir']*n['cc']>0 else 0); v.append(n['rng']/r['atr'])
            if i%5==0: f5.append(r['dir']*(rows[i+5]['c']-r['c'])/r['atr'])
        _,_,ts=tstat(bs); pos+=ts>=2; neg+=ts<=-2
    mb,nb,tb=tstat(b); mf,_,tf=tstat(f5)
    print(f"  {sname}+{cname:4}      {nb:6}   {mb:+.3f} ({tb:+.1f})        {100*st.mean(h):.1f}     {st.mean([x for x in v if x==x]):.2f}           {mf:+.3f} ({tf:+.1f})        {pos}/{neg}")
# ---------- C: extremes ----------
print('\n[C] 극단: 큰 범위(범위/ATR 상위 20%) 중 휩쏘(몸통 비율 하위 20%) vs 깔끔(상위 20%)')
for name,fn in [('큰 휩쏘',lambda r,m:r['rng']/r['atr']>=m[0] and r['br']<=m[1]),('큰 깔끔',lambda r,m:r['rng']/r['atr']>=m[0] and r['br']>=m[2]),('보통 날',lambda r,m:r['rng']/r['atr']<m[0])]:
    b=[];v=[];f5=[];absn=[]
    for rows in syms.values():
        m=(q([r['rng']/r['atr'] for r in rows],.8),q([r['br'] for r in rows],.2),q([r['br'] for r in rows],.8))
        for i in range(len(rows)-5):
            r=rows[i];n=rows[i+1]
            if r['dir']==0 or r['rng']!=r['rng'] or not fn(r,m): continue
            b.append(r['dir']*n['cc']/r['atr']); v.append(n['rng']/r['atr']); absn.append(abs(n['cc'])/r['atr'])
            if i%5==0: f5.append(r['dir']*(rows[i+5]['c']-r['c'])/r['atr'])
    mb,nb,tb=tstat(b); mf,_,tf=tstat(f5)
    print(f"  {name}: n={nb}  다음날 종가 따라감 {mb:+.3f} (t {tb:+.1f})  다음날 범위/ATR {st.mean([x for x in v if x==x]):.2f}  다음날 |종가 변화|/ATR {st.mean(absn):.2f}  5일 따라감 {mf:+.3f} (t {tf:+.1f})")
# ---------- D: trend days ----------
print('\n[D] 추세일(시가·종가가 범위 양 끝) 다음 1·5·20일, 오늘 방향으로 (종가 기준, 겹침 없이)')
for name,fn in [('추세일',lambda r:r['td']!=0),('그 밖의 날',lambda r:r['td']==0 and r['dir']!=0)]:
    out=[]
    for H in (1,5,20):
        xs=[];pos=neg=0
        for rows in syms.values():
            ys=[]; last=-10**9
            for i in range(len(rows)-H):
                r=rows[i]
                if not fn(r) or i-last<H: continue
                last=i; d=r['td'] if r['td'] else r['dir']; y=d*(rows[i+H]['c']-r['c'])/r['atr']; xs.append(y); ys.append(y)
            _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
        m,n,t=tstat(xs); out.append(f"{H}일 {m:+.3f} (t {t:+.1f}, n={n}, 종목 +{pos}/-{neg})")
    print(' ',name+':',' | '.join(out))
# ---------- E: trend-following by MA of each basis ----------
print('\n[E] 20일 이동평균 부호를 추세 방향으로 볼 때, 그 방향으로 앞으로 1·5·20일 (종가, ATR 단위, 겹침 없이)')
def sig_series(rows,kind):
    if kind=='가격 모멘텀(20일 종가 변화)': return [ (rows[i]['c']-rows[i-20]['c']) if i>=20 else None for i in range(len(rows))]
    f={'원래':lambda r:r['orig'],'갭 포함':lambda r:r['cc']/r['atr'],'몸통 비율':lambda r:(r['body']/r['rng'] if r['rng']==r['rng'] and r['rng']>0 else 0),
       '강도×깔끔함':lambda r:r['orig']*(r['br'] if r['br']==r['br'] else 0),'꼬리 차감':lambda r:r['wk'],'추세일만':lambda r:r['td']*abs(r['orig'])}[kind]
    v=[f(r) for r in rows]; return [sum(v[i-19:i+1])/20 if i>=19 else None for i in range(len(rows))]
kinds=['원래','갭 포함','몸통 비율','강도×깔끔함','꼬리 차감','추세일만','가격 모멘텀(20일 종가 변화)']
for kind in kinds:
    out=[]
    for H in (1,5,20):
        xs=[];pos=neg=0
        for rows in syms.values():
            s=sig_series(rows,kind); ys=[]
            for i in range(20,len(rows)-H,H):
                if s[i] is None or s[i]==0: continue
                y=(1 if s[i]>0 else -1)*(rows[i+H]['c']-rows[i]['c'])/rows[i]['atr']; xs.append(y); ys.append(y)
            _,_,ts=tstat(ys); pos+=ts>=2; neg+=ts<=-2
        m,n,t=tstat(xs); out.append(f"{H}일 {m:+.3f} (t {t:+.1f}, 종목 +{pos}/-{neg})")
    print(f"  {kind:22}",' | '.join(out))
# ---------- F: volatility forecasting ----------
print('\n[F] 변동성 예측: 20일 평균값 vs 다음 5일 평균 범위÷오늘 ATR (종목별 상관의 평균, 양수 종목 수)')
for kind,f in [('원래',lambda r:abs(r['orig'])),('몸통 비율',lambda r:r['br'] if r['br']==r['br'] else None),('강도×깔끔함',lambda r:abs(r['orig'])*r['br'] if r['br']==r['br'] else None),('꼬리 차감',lambda r:abs(r['wk'])),('추세일만',lambda r:abs(r['td'])*abs(r['orig'])),('범위/ATR 20일 평균',lambda r:r['rng']/r['atr'] if r['rng']==r['rng'] else None)]:
    cs=[]
    for rows in syms.values():
        v=[f(r) for r in rows]; xs=[];ys=[]
        for i in range(19,len(rows)-5,5):
            w=[x for x in v[i-19:i+1] if x is not None]
            fut=[rows[j]['rng'] for j in range(i+1,i+6) if rows[j]['rng']==rows[j]['rng']]
            if len(w)<15 or not fut: continue
            xs.append(sum(w)/len(w)); ys.append(st.mean(fut)/rows[i]['atr'])
        if len(xs)>30 and st.pstdev(xs)>0 and st.pstdev(ys)>0: cs.append(st.correlation(xs,ys))
    print(f"  {kind:16} 평균 상관 {st.mean(cs):+.3f}  양수 {sum(c>0 for c in cs)}/{len(cs)}")
