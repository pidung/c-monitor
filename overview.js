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


const icons={BTC:'<circle cx="20" cy="20" r="20" fill="#f7931a"/><text x="20" y="29" text-anchor="middle" fill="white" font-size="27" font-weight="bold">₿</text>',BNB:'<circle cx="20" cy="20" r="20" fill="#202630"/><path fill="#f3ba2f" d="M20 6 29 15 25 19 20 14 15 19 11 15ZM6 20 10 16 14 20 10 24ZM26 20 30 16 34 20 30 24ZM20 16 24 20 20 24 16 20ZM11 25 15 21 20 26 25 21 29 25 20 34Z"/>',SOL:'<circle cx="20" cy="20" r="20" fill="#15151c"/><path fill="#80f6c4" d="M12 10H32L27 15H7ZM7 18H27L32 23H12ZM12 26H32L27 31H7Z"/>'};
const compact=v=>Number.isFinite(v)?new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v):'—';
const signed=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+'%':'—';
const tone=(v,digits=2)=>Number.isFinite(v)?(Number(v.toFixed(digits))>0?'up':Number(v.toFixed(digits))<0?'down':'zero'):'';
const metric=(label,value,cls='')=>`<div class="summary-metric"><span>${label}</span><strong class="${cls}">${value}</strong></div>`;
function card(c,d,extra={}){
 const {rank,oiChange,ratio}=extra;
 return `<article class="coin-card summary-card"><div class="coin-title"><svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">${icons[c.ticker]}</svg><h2>${c.ticker}</h2></div><div class="summary-price">${fmtPrice(d?.price)}</div><div class="${tone(d?.change)}">${signed(d?.change)} · 24h</div>
 ${metric('Open Interest',d?compact(d.oiBase)+' '+c.ticker:'—')}
 ${metric('OI névérték',d?compact(d.oiUsd)+' USDT':'—')}
 ${metric('OI változás · ~24h',signed(oiChange),tone(oiChange))}
 <div class="summary-rank"><span>OI percentilis · 730 nap</span><strong>${Number.isFinite(rank)?rank.toFixed(1)+'%':'—'}</strong><div class="rank-track">${Number.isFinite(rank)?`<i style="left:${rank}%"></i>`:''}</div><div class="rank-labels"><span>0%</span><span>100%</span></div></div>
 ${metric('Funding',Number.isFinite(d?.funding)?(d.funding>0?'+':'')+d.funding.toFixed(4)+'%':'—',tone(d?.funding,4))}
 ${metric('Spot volume · 24h',d?compact(d.quoteVolume)+' USDT':'—')}
 ${metric('30 napos napi átlaghoz',Number.isFinite(ratio)?ratio.toFixed(2)+'×':'—')}
 ${metric('Spot CVD · 24h',d?fmtMoney(d.cvd):'—',tone(d?.cvd))}
 <nav class="summary-links"><a href="chart.html?symbol=${c.ticker}">Árfolyam ↗</a><a href="oi.html?symbol=${c.ticker}">OI / Funding ↗</a></nav></article>`;
}
async function extras(c,d){
 const [a,h,k]=await Promise.allSettled([getJSON('data/'+c.symbol+'.json?v='+new Date().toISOString().slice(0,10)),getJSON(FUTURES+'/futures/data/openInterestHist?symbol='+c.symbol+'&period=5m&limit=289'),getJSON(SPOT+'/api/v3/klines?symbol='+c.symbol+'&interval=1d&limit=31')]);
 const vals=(a.value?.rows||[]).filter(r=>r[0]>=Date.now()-730*86400000&&Number.isFinite(r[1])).map(r=>r[1]);
 const old=h.value?.[0];const baseline=Number(old?.sumOpenInterest);const days=(k.value||[]).filter(x=>Number(x[6])<Date.now()).slice(-30);const avg=days.reduce((s,x)=>s+Number(x[7]),0)/days.length;
 return {rank:vals.length>=700?100*vals.filter(v=>v<=d.oiBase).length/vals.length:NaN,oiChange:baseline>0&&Math.abs(Date.now()-Number(old.timestamp)-86400000)<900000?100*(d.oiBase/baseline-1):NaN,ratio:days.length===30&&avg>0?d.quoteVolume/avg:NaN};
}
async function refresh(){
 const b=$('refreshBtn');if(b.disabled)return;b.disabled=true;$('connectionText').textContent='Frissítés…';
 try{const results=await Promise.all(COINS.map(async c=>{try{const d=await loadCoin(c,getJSON(SPOT+'/api/v3/ticker/24hr?symbol='+c.symbol));return {c,d,extra:await extras(c,d)};}catch(e){return {c};}}));$('coinGrid').innerHTML=results.map(x=>card(x.c,x.d,x.extra)).join('');$('connectionText').textContent=results.every(x=>x.d&&Object.values(x.extra).every(Number.isFinite))?'Adatkapcsolat rendben':'Részleges adatkapcsolat';$('lastUpdated').textContent=new Date().toLocaleString('hu-HU');await refreshFear();}finally{b.disabled=false;}
}
$('coinGrid').innerHTML=COINS.map(c=>card(c)).join('');$('refreshBtn').addEventListener('click',refresh);refresh();scheduleAlignedRefresh(refresh);
