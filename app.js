const fundColor = v => v>0?"#6abb70":v<0?"#b32636":"#ffffff";
async function loadCoin(coin, tickerPromise) {
  const [ticker, premium, oi, klines] = await Promise.all([
    tickerPromise,
    getJSON(`${FUTURES}/fapi/v1/premiumIndex?symbol=${coin.symbol}`),
    getJSON(`${FUTURES}/fapi/v1/openInterest?symbol=${coin.symbol}`),
    getJSON(`${SPOT}/api/v3/klines?symbol=${coin.symbol}&interval=5m&limit=288`)
  ]);

  // A 24 órás, Binance spot gyertyákból becsült taker-flow:
  // 2 * taker buy quote volume - teljes quote volume.
  // Ez nem teljes piaci CVD, csak a Binance spot piac közelítése.
  const cvd = klines.reduce((sum, k) => {
    const totalQuote = Number(k[7]);
    const takerBuyQuote = Number(k[10]);
    return sum + (2 * takerBuyQuote - totalQuote);
  }, 0);

  const price = Number(ticker.lastPrice);
  const oiBase = Number(oi.openInterest);
  const markPrice = Number(premium.markPrice);
  const oiUsd = oiBase * markPrice;
  const funding = premium.lastFundingRate == null || premium.lastFundingRate === "" ? NaN : Number(premium.lastFundingRate) * 100;

  return {
    ...coin, price, change: Number(ticker.priceChangePercent),
    quoteVolume: Number(ticker.quoteVolume),
    oiBase, oiUsd, funding, cvd,
    nextFunding: Number(premium.nextFundingTime)
  };
}
function metric(label, value, note = "", cls = "") {
  return `<div class="metric"><div class="metric-label">${label}</div><div class="metric-value ${cls}">${value}</div><div class="metric-note">${note}</div></div>`;
}
function renderCoin(data) {
  const changeClass = signedClass(data.change);
  const cvdClass = signedClass(data.cvd);
  const fundingClass = signedClass(data.funding);
  return `<article class="coin-card">
    <section class="oi-chart" data-oi="${data.ticker}"></section>
    <div class="metrics">
      ${metric("Funding rate", fundPct(data.funding), "Aktuális periódus", fundingClass)}
      ${metric("Spot CVD · 24h", fmtMoney(data.cvd), "Binance spot becslés", cvdClass)}
      ${metric("Spot forgalom · 24h", fmtMoney(data.quoteVolume), "USDT-ben")}
    </div>
    <div class="metric-note" style="margin-top:10px">Következő funding: ${Number.isFinite(data.nextFunding) ? new Date(data.nextFunding).toLocaleString("hu-HU") : "—"}</div>
  </article>`;
}
const fundPct=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(4)+'%':'—';
let activeToken=COINS.some(c=>c.ticker===new URLSearchParams(location.search).get('symbol'))?new URLSearchParams(location.search).get('symbol'):'SOL', coinResults=new Map(), renderVersion=0;
const histories=new Map();
function showToken(){
 const version=++renderVersion;
 document.querySelectorAll('.oi-chart').forEach(el=>el._oiObserver?.disconnect());
 document.querySelectorAll('[data-token]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.token===activeToken)));
 const data=coinResults.get(activeToken);
 $('coinGrid').innerHTML=data?renderCoin(data):`<article class="coin-card"><div class="oi-periods">${COINS.map(c=>`<button data-token="${c.ticker}" aria-pressed="${c.ticker===activeToken}">${c.ticker}</button>`).join('')}</div><p class="muted">A piaci mutatók nem elérhetők vagy betöltés alatt állnak.</p></article>`;
 return data?initOI(data,version):Promise.resolve();
}
$('coinGrid').addEventListener('click',e=>{const b=e.target.closest('[data-token]');if(!b||b.dataset.token===activeToken)return;activeToken=b.dataset.token;showToken();});
async function refresh() {
 const button=$("refreshBtn"); if(button.disabled)return; button.disabled=true;
 $("connectionText").textContent="Adatok frissítése…"; $("connectionDot").className="dot";
 const tasks=COINS.map(coin=>{
   const ticker=getJSON(`${SPOT}/api/v3/ticker/24hr?symbol=${coin.symbol}`);
   ticker.then(t=>{const el=$("quote"+coin.ticker);el.querySelector('.price').textContent=fmtPrice(+t.lastPrice);const c=el.querySelector('.change');const raw=Number(t.priceChangePercent); const rounded=Number(raw.toFixed(2)); c.textContent=pct(rounded)+' · 24h';c.className='change '+signedClass(rounded);}).catch(()=>{$("quote"+coin.ticker).querySelector('.change').textContent='Adat nem elérhető'; $("quote"+coin.ticker).querySelector('.change').className='change';});
   return loadCoin(coin,ticker);
 });
 const fear=refreshFear();
 try {
 const results=await Promise.allSettled(tasks); const good=results.filter(r=>r.status==='fulfilled').map(r=>r.value);
 coinResults=new Map(good.map(d=>[d.ticker,d]));histories.clear();
 await showToken();
 await fear; $("lastUpdated").textContent=new Date().toLocaleString('hu-HU');
 $("connectionText").textContent=good.length===3&&!document.querySelector(".oi-error")?'Adatkapcsolat rendben':'Részleges adatkapcsolat'; $("connectionDot").className='dot '+(good.length===3&&!document.querySelector(".oi-error")?'good':'bad');
 } finally {button.disabled=false;}
}
async function refreshFear() {
  const el = $('fearCard');
  try {
    const response = await getJSON('https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest');
    const d = response.data;
    const v = Number(d.value);
    if (d.value == null || !Number.isFinite(v) || v < 0 || v > 100) throw Error('Érvénytelen index');
    el.querySelector('.fear-value').textContent = v + ' / 100';
    el.querySelector('.fear-label').textContent = d.value_classification || '—';
    el.querySelector('progress').value = v;
    const date = new Date(d.update_time || d.timestamp || '');
    el.querySelector('.fear-date').textContent = Number.isFinite(date.getTime()) ? date.toLocaleString('hu-HU') : '';
  } catch (error) {
    el.querySelector('.fear-value').textContent = '—';
    el.querySelector('.fear-label').textContent = 'CMC adat nem elérhető';
    el.querySelector('progress').removeAttribute('value');
    el.querySelector('.fear-date').textContent = '';
    console.warn('CoinMarketCap Fear & Greed:', error);
  }
}

const oiPeriods={"24h":{interval:"5m",ms:300000,count:289},"7d":{interval:"1h",ms:3600000,count:169},"30d":{interval:"4h",ms:14400000,count:180}};
oiPeriods["1Y"]={interval:"1d",ms:86400000,count:365};
oiPeriods["2Y"]={interval:"1d",ms:86400000,count:730};
const oiSelections={};
const compactOI=v=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v);
async function initOI(data,version){
 const el=document.querySelector(`[data-oi="${data.ticker}"]`);if(!el)return;
 let period=oiSelections.shared||(matchMedia('(max-width:700px)').matches?'7d':'30d'),request=0;
 const cache=histories; const alive=()=>el.isConnected&&version===renderVersion;
 el.innerHTML=`<div class="oi-header"><div class="oi-periods" aria-label="Token választása">${COINS.map(c=>`<button type="button" data-token="${c.ticker}" aria-pressed="${c.ticker===activeToken}">${c.ticker}</button>`).join('')}</div><div class="oi-periods">${Object.keys(oiPeriods).map(p=>`<button type="button" data-period="${p}">${p}</button>`).join('')}</div></div><div class="oi-values"><span class="oi-yellow">Árfolyam: <strong data-price>${fmtPrice(data.price)}</strong></span><span class="oi-blue">OI: <strong data-amount>${compactOI(data.oiBase)} ${data.ticker}</strong> <span data-notional>(${fmtMoney(data.oiUsd).replace(/^\+/, '')})</span></span><div class="oi-percentile" title="Gördülő 730 nap, napi minták"><span data-rank>Historikus OI betöltése…</span></div><span data-funding-label style="color:${fundColor(data.funding)}">Funding: <strong data-funding>${fundPct(data.funding)}</strong></span></div><div class="oi-status oi-note" role="status"></div><div class="fund-status oi-note" role="status"></div><svg class="oi-svg" role="img" aria-label="Open Interest, spot árfolyam és Funding Rate"></svg>`;
 const archive=getJSON(`data/${data.symbol}.json?v=${new Date().toISOString().slice(0,10)}`).then(a=>{if(!Array.isArray(a.rows))throw Error('Hiányzó archívum');return a;}).catch(()=>null);
 archive.then(a=>{if(!alive())return;const target=el.querySelector('.oi-percentile');const vals=(a?.rows||[]).filter(r=>r[0]>=Date.now()-730*86400000&&Number.isFinite(r[1])).map(r=>r[1]);if(vals.length<700){target.textContent=`Historikus OI: ${vals.length}/730 nap`;return;}const rank=100*vals.filter(v=>v<=data.oiBase).length/vals.length;target.title=`730 napos referencia, ${vals.length} napi minta; aktuális OI`;target.innerHTML=`<div class="rank-track"><span class="rank-marker" style="left:${rank}%">${rank.toFixed(1)}%<i></i></span></div><div class="rank-ticks">${[0,20,40,60,80,100].map(v=>`<span>${v}%</span>`).join('')}</div><div class="rank-extremes"><span>${compactOI(Math.min(...vals))}</span><span>${compactOI(Math.max(...vals))}</span></div>`;});
 const svg=el.querySelector('svg'),status=el.querySelector('.oi-status');let points=[],selected=-1,funding=[];const fundStatus=el.querySelector('.fund-status');
 function paint(){
  if(!alive()||points.length<2)return;
  const W=Math.max(280,Math.round(svg.clientWidth||el.clientWidth||600)),H=Math.max(200,Math.round(svg.clientHeight||260));
  const L=52,R=W-72,T=16,B=Math.round((H-40)*.70),FT=B+24,FB=H-30;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
  const min=Math.min(...points.map(p=>p.oi)),max=Math.max(...points.map(p=>p.oi)),pmin=Math.min(...points.map(p=>p.price)),pmax=Math.max(...points.map(p=>p.price));
  const pad=Math.max((max-min)*.08,max*.0001,1e-8),ppad=Math.max((pmax-pmin)*.08,pmax*.0001,1e-8);
  const low=Math.max(0,min-pad),high=max+pad,plow=Math.max(0,pmin-ppad),phigh=pmax+ppad;
  const first=points[0].t,last=points.at(-1).t,x=t=>L+(t-first)/(last-first)*(R-L),y=v=>B-(v-low)/(high-low)*(B-T),yp=v=>B-(v-plow)/(phigh-plow)*(B-T);
  const line=(x1,y1,x2,y2,c,extra='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" ${extra}/>`;
  const text=(x,y,v,c,anchor='start')=>`<text x="${x}" y="${y}" fill="${c}" text-anchor="${anchor}">${v}</text>`;
  let out='';for(let i=0;i<5;i++){const f=i/4,yy=T+f*(B-T);out+=line(L,yy,R,yy,'#34455b')+text(L-5,yy+4,compactOI(high-f*(high-low)),'#66ccff','end')+text(R+5,yy+4,compactOI(phigh-f*(phigh-plow))+'$','#ffdf00');}
  for(const v of [min,max])out+=line(L,y(v),R,y(v),'#66ccff','stroke-dasharray="4 4" opacity=".55"');
  for(const [key,fn,color] of [['oi',y,'#66ccff'],['price',yp,'#ffdf00']]){let path='';points.forEach((p,i)=>{path+=(i===0||p.t-points[i-1].t>oiPeriods[period].ms*1.5?'M':'L')+x(p.t)+' '+fn(p[key])+' ';});out+=`<path d="${path}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/>`;}
  const ticks=W<450?3:5;for(let i=0;i<ticks;i++){const f=i/(ticks-1),d=new Date(first+f*(last-first));out+=text(L+f*(R-L),FB+20,period==='24h'?d.toLocaleTimeString('hu-HU',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('hu-HU',period.endsWith('Y')?{year:'2-digit',month:'2-digit'}:{month:'2-digit',day:'2-digit'}),'#a2afbf',i===0?'start':i===ticks-1?'end':'middle');}
  const p=points[selected<0?points.length-1:selected];if(selected>=0){out+=line(x(p.t),T,x(p.t),B,'#b9c9dc','stroke-dasharray="3 3"');out+=`<circle cx="${x(p.t)}" cy="${y(p.oi)}" r="3" fill="#66ccff"/><circle cx="${x(p.t)}" cy="${yp(p.price)}" r="3" fill="#ffdf00"/>`;}
  out+=line(L,B+10,R,B+10,'#45566b')+text(L,FT-4,'Funding Rate','#a2afbf');
  for(let i=0;i<ticks;i++){const xx=L+i/(ticks-1)*(R-L);out+=line(xx,T,xx,FB,'#34455b','opacity=".45"');}
  const peak=Math.max(.0001,...funding.map(f=>Math.abs(f.rate)))*1.12,fy=v=>FT+(peak-v)/(2*peak)*(FB-FT),zero=fy(0);
  let fo='';
  for(const v of [peak,0,-peak])fo+=line(L,fy(v),R,fy(v),v===0?'#a2afbf':'#34455b',v===0?'stroke-dasharray="3 3"':'')+text(R+4,fy(v)+4,fundPct(v),'#a2afbf');
  const gaps=funding.slice(1).map((f,i)=>f.t-funding[i].t).filter(v=>v>0),bw=Math.max(1,Math.min(14,(R-L)*(gaps.length?Math.min(...gaps):last-first)/(last-first)*.65));
  for(const f of funding){const xx=x(f.t),yy=fy(f.rate),positive=f.rate>=0;fo+=`<rect x="${Math.max(L,xx-bw/2)}" y="${Math.min(zero,yy)}" width="${Math.min(bw,R-Math.max(L,xx-bw/2))}" height="${Math.max(1,Math.abs(yy-zero))}" fill="${positive?'#6abb70':'#b32636'}" stroke="${positive?'#ffeb55':'#ffa0a5'}" stroke-width=".5"/>`;}
  if(selected>=0)fo+=line(x(p.t),B,x(p.t),FB,'#b9c9dc','stroke-dasharray="3 3"');
  svg.innerHTML=out+(funding.length?fo:'');
  const f=funding.filter(f=>f.t<=p.t).at(-1);
  const rate=selected<0?data.funding:f?f.rate:NaN;
  el.querySelector('[data-funding]').textContent=fundPct(rate);
  el.querySelector('[data-funding-label]').style.color=fundColor(rate);
  el.querySelector('[data-amount]').textContent=compactOI(selected<0?data.oiBase:p.oi)+' '+data.ticker;
  el.querySelector('[data-notional]').textContent='('+fmtMoney(selected<0?data.oiUsd:p.value).replace(/^\+/, '')+')';
  el.querySelector('[data-price]').textContent=fmtPrice(selected<0?data.price:p.price);
 }
 async function load(p){
  period=p;oiSelections.shared=p;const id=++request;selected=-1;points=[];funding=[];svg.innerHTML='';fundStatus.textContent='Funding adatok betöltése…';fundStatus.classList.remove('oi-error');status.classList.remove('oi-error');status.textContent='Historikus adatok betöltése…';
  el.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===p)));
  try{const key=data.symbol+":"+p;let rows=cache.get(key);if(!rows&&p.endsWith('Y')){const a=await archive;if(!a)throw Error('Archívum még nincs');rows=a.rows.slice(-oiPeriods[p].count).map(r=>({t:r[0],oi:r[1],value:r[2],price:r[3]}));if(rows.length<2)throw Error('Kevés adat');cache.set(key,rows);}if(!rows){const cfg=oiPeriods[p];const [history,prices]=await Promise.all([getJSON(`${FUTURES}/futures/data/openInterestHist?symbol=${data.symbol}&period=${cfg.interval}&limit=${cfg.count}`),getJSON(`${SPOT}/api/v3/klines?symbol=${data.symbol}&interval=${cfg.interval}&limit=${cfg.count+2}`)]);const byTime=new Map(prices.filter(k=>Number(k[6])<Date.now()).map(k=>[Number(k[6])+1,Number(k[4])]));rows=history.map(h=>({t:Number(h.timestamp),oi:Number(h.sumOpenInterest),value:Number(h.sumOpenInterestValue),price:byTime.get(Number(h.timestamp))})).filter(r=>Number.isFinite(r.t)&&Number.isFinite(r.oi)&&r.oi>0&&Number.isFinite(r.value)&&r.value>0&&Number.isFinite(r.price)&&r.price>0).sort((a,b)=>a.t-b.t);rows=rows.filter((r,i)=>!i||r.t!==rows[i-1].t);if(rows.length<2)throw Error('Kevés összeilleszthető adat');cache.set(key,rows);}
   if(id!==request||!alive())return;points=rows;status.textContent=`${new Date(rows[0].t).toLocaleString('hu-HU')} – ${new Date(rows.at(-1).t).toLocaleString('hu-HU')} · ${oiPeriods[p].interval} mintavétel`;paint();
   try{const fk=key+':fund';let fr=cache.get(fk);if(!fr&&p.endsWith('Y')){const a=await archive;fr=(a?.funding||[]).map(r=>({t:r[0],rate:r[1]})).filter(f=>f.t>=rows[0].t&&f.t<=rows.at(-1).t);cache.set(fk,fr);}if(!fr){const start=rows[0].t,end=rows.at(-1).t;const raw=await getJSON(`${FUTURES}/fapi/v1/fundingRate?symbol=${data.symbol}&startTime=${start}&endTime=${end}&limit=1000`);fr=raw.filter(f=>f.fundingRate!=null&&f.fundingRate!=='').map(f=>({t:Number(f.fundingTime),rate:Number(f.fundingRate)*100})).filter(f=>Number.isFinite(f.t)&&Number.isFinite(f.rate)&&f.t>=start&&f.t<=end).sort((a,b)=>a.t-b.t);cache.set(fk,fr);}if(id!==request||!alive())return;funding=fr;fundStatus.textContent=fr.length?'Tényleges elszámolások · '+fr.length+' adatpont':'Nincs elszámolás ebben az időszakban.';paint();}catch(e){if(id!==request||!alive())return;fundStatus.textContent='A historikus funding adatok nem elérhetők.';fundStatus.classList.add('oi-error');console.warn('Funding history',e);}

  }catch(e){if(id!==request||!alive())return;status.textContent='Az OI grafikon adatai nem elérhetők. Próbálj másik időtávot vagy frissíts.';status.classList.add('oi-error');fundStatus.textContent='Az időtengely nem elérhető.';el.querySelector('[data-amount]').textContent='—';el.querySelector('[data-notional]').textContent='';el.querySelector('[data-price]').textContent='—';console.warn('OI history',data.symbol,e);}
 }
 el.querySelectorAll('[data-period]').forEach(b=>b.addEventListener('click',()=>load(b.dataset.period)));
 function inspect(e){if(points.length<2)return;const rect=e.currentTarget.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-rect.left-52)/(rect.width-124))),t=points[0].t+f*(points.at(-1).t-points[0].t);selected=points.reduce((best,p,i)=>Math.abs(p.t-t)<Math.abs(points[best].t-t)?i:best,0);paint();}
 for(const panel of [svg]){panel.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')inspect(e)});panel.addEventListener('pointerdown',inspect);panel.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){selected=-1;paint();}});}
 if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(()=>{if(!el.isConnected){observer.disconnect();return;}paint();});observer.observe(svg);el._oiObserver=observer;}
 await load(period);
}
$('refreshBtn').addEventListener('click',()=>{document.querySelectorAll('.oi-chart').forEach(el=>el._oiObserver?.disconnect());refresh();});refresh();
