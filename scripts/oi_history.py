import csv, io, json, zipfile, urllib.request, datetime as dt, pathlib, concurrent.futures, time
ROOT=pathlib.Path('data'); ROOT.mkdir(exist_ok=True)
UTC=dt.timezone.utc; today=dt.datetime.now(UTC).date(); days=[today-dt.timedelta(days=i) for i in range(1,731)]
BASE='https://data.binance.vision/data/'
def csvzip(path):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(BASE+path,timeout=25) as r: raw=r.read()
            with zipfile.ZipFile(io.BytesIO(raw)) as z: return list(csv.reader(io.StringIO(z.read(z.namelist()[0]).decode('utf-8-sig'))))
        except Exception:
            if attempt==2: raise
            time.sleep(2**attempt)
def stamp(s): return int(dt.datetime.fromisoformat(s).replace(tzinfo=UTC).timestamp()*1000)
def metric(symbol,d):
    day=str(d); rows=csvzip(f'futures/um/daily/metrics/{symbol}/{symbol}-metrics-{day}.zip'); header=rows[0]; r=max(rows[1:],key=lambda r:r[header.index('create_time')]); return [stamp(r[header.index('create_time')]),float(r[header.index('sum_open_interest')]),float(r[header.index('sum_open_interest_value')])]
def ms(s):
    n=int(s); return n//1000 if n>10**14 else n
for symbol in ['BTCUSDT','BNBUSDT','SOLUSDT']:
    path=ROOT/f'{symbol}.json'; old=json.loads(path.read_text()) if path.exists() else {}; metrics={dt.datetime.fromtimestamp(r[0]/1000,UTC).date():r[:3] for r in old.get('rows',[])}
    missing=[d for d in days if d not in metrics]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        jobs={pool.submit(metric,symbol,d):d for d in missing}
        for job in concurrent.futures.as_completed(jobs):
            try: metrics[jobs[job]]=job.result()
            except Exception as e: print(symbol,jobs[job],e)
    prices={}; funding=[]
    months=sorted({str(d)[:7] for d in days})
    for month in months:
        try:
            for r in csvzip(f'spot/monthly/klines/{symbol}/1d/{symbol}-1d-{month}.zip'):
                if r[0].isdigit(): prices[dt.datetime.fromtimestamp(ms(r[0])/1000,UTC).date()]=float(r[4])
        except Exception: pass
        try:
            for r in csvzip(f'futures/um/monthly/fundingRate/{symbol}/{symbol}-fundingRate-{month}.zip'):
                if r[0].isdigit(): funding.append([ms(r[0]),float(r[2])*100])
        except Exception: pass
    for d in days:
        if d not in prices:
            try:
                r=next(r for r in csvzip(f'spot/daily/klines/{symbol}/1d/{symbol}-1d-{d}.zip') if r[0].isdigit()); prices[d]=float(r[4])
            except Exception: pass
    # Preserve previously collected funding; current month from public futures API if available.
    funding+=old.get('funding',[])
    try:
        url=f'https://fapi.binance.com/fapi/v1/fundingRate?symbol={symbol}&limit=1000'
        with urllib.request.urlopen(url,timeout=25) as r: funding += [[int(x['fundingTime']),float(x['fundingRate'])*100] for x in json.load(r)]
    except Exception as e: print('Funding API:',e)
    rows=[metrics[d]+[prices[d]] for d in sorted(days) if d in metrics and d in prices]
    if not rows: raise RuntimeError(f'{symbol}: no history')
    start=int(dt.datetime.combine(min(days),dt.time(),UTC).timestamp()*1000)
    path.write_text(json.dumps({'rows':rows,'funding':sorted({t:v for t,v in funding if t>=start}.items()),'expected':730},separators=(',',':')))
