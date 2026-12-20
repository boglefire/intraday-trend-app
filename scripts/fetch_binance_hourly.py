import json,time,urllib.request,sys
S=sys.argv[1]
start=int(time.mktime((2019,12,1,0,0,0,0,0,0))*1000)
for sym in ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT']:
    out=[]; t=start; calls=0
    while True:
        u=f"https://data-api.binance.vision/api/v3/klines?symbol={sym}&interval=1h&startTime={t}&limit=1000"
        for k in range(3):
            try:
                d=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'research-script'}),timeout=30)); break
            except Exception as e:
                print(sym,'retry',e); time.sleep(3*(k+1))
        else: raise SystemExit(sym+' failed')
        calls+=1
        if not d: break
        out+= [[r[0],float(r[1]),float(r[2]),float(r[3]),float(r[4])] for r in d]
        t=d[-1][0]+3600_000
        if len(d)<1000: break
        time.sleep(0.25)
    json.dump(out,open(f"{S}/hourly/{sym}.json",'w'))
    print(sym,len(out),'candles',calls,'calls', time.strftime('%Y-%m-%d',time.gmtime(out[0][0]/1000)),'~',time.strftime('%Y-%m-%d %H:%M',time.gmtime(out[-1][0]/1000)))
