def tstat(xs):
    xs=[x for x in xs if x==x]
    if len(xs)<3: return float('nan'),len(xs),float('nan')
    m=st.mean(xs); sd=st.stdev(xs); return m,len(xs),(m/(sd/math.sqrt(len(xs))) if sd>0 else float('nan'))
def load(S):
    raw=json.load(open(S+'/alt-series.json',encoding='utf-8'))
    out={}
    for sym,d in raw.items():
        if any(not isinstance(d.get(b),list) for b in ['original','body','gap','wick','trendday']): continue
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
                br=(abs(body)/rng if rng==rng and rng>0 else float('nan')),td=(1 if td>0 else -1 if td<0 else 0),wk=wk,orig=o['signed']))
        if len(rows)>400: out[sym]=rows
    return out
