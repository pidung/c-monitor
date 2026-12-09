async function loadCoin(coin,tickerPromise){
 const [ticker,premium,oi]=await Promise.all([tickerPromise,getJSON(FUTURES+'/fapi/v1/premiumIndex?symbol='+coin.symbol),getJSON(FUTURES+'/fapi/v1/openInterest?symbol='+coin.symbol)]);
 return {...coin,price:Number(ticker.lastPrice),change:Number(ticker.priceChangePercent),oiBase:Number(oi.openInterest),funding:premium.lastFundingRate==null||premium.lastFundingRate===''?NaN:Number(premium.lastFundingRate)*100};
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
function card(c,d,extra={}){
 const {rank}=extra;
 const oi='oi.html?symbol='+c.ticker;
 return `<article class="coin-card summary-card"><a class="summary-top summary-field" href="chart.html?symbol=${c.ticker}"><div class="coin-title"><svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">${icons[c.ticker]}</svg><h2>${c.ticker}</h2></div>
 <div class="summary-quote"><div class="summary-price">${fmtPrice(d?.price)}</div><div class="${tone(d?.change)}">${signed(d?.change)} · 24h</div></div></a>
 <a class="summary-field summary-oi-funding" href="${oi}"><div class="summary-rank" title="730 napos OI-percentilis"><div class="summary-metric"><span>Open Interest</span><strong>${Number.isFinite(rank)?rank.toFixed(1)+'%':'—'}</strong></div><div class="rank-track">${Number.isFinite(rank)?`<i style="left:${rank}%"></i>`:''}</div></div>
 <div class="summary-metric summary-funding"><span>Funding</span><strong class="${tone(d?.funding,4)}">${Number.isFinite(d?.funding)?(d.funding>0?'+':'')+d.funding.toFixed(4)+'%':'—'}</strong></div></a></article>`;
}
async function extras(c,d){
 const a=await getJSON('data/'+c.symbol+'.json?v='+new Date().toISOString().slice(0,10)).catch(()=>null);
 const vals=(a?.rows||[]).filter(r=>r[0]>=Date.now()-730*86400000&&Number.isFinite(r[1])).map(r=>r[1]);
 return {rank:vals.length>=700&&Number.isFinite(d.oiBase)?100*vals.filter(v=>v<=d.oiBase).length/vals.length:NaN};
}
async function refresh(){
 const b=$('refreshBtn');if(b.disabled)return;b.disabled=true;$('connectionText').textContent='Frissítés…';
 try{const results=await Promise.all(COINS.map(async c=>{try{const d=await loadCoin(c,getJSON(SPOT+'/api/v3/ticker/24hr?symbol='+c.symbol));return {c,d,extra:await extras(c,d)};}catch(e){return {c};}}));$('coinGrid').innerHTML=results.map(x=>card(x.c,x.d,x.extra)).join('');const healthy=results.every(x=>x.d&&Object.values(x.extra).every(Number.isFinite));$('connectionText').textContent=healthy?'':'Részleges adatkapcsolat';$('connectionStatus').hidden=healthy;$('lastUpdated').textContent=new Date().toLocaleString('hu-HU');await refreshFear();}finally{b.disabled=false;}
}
$('coinGrid').innerHTML=COINS.map(c=>card(c)).join('');$('refreshBtn').addEventListener('click',refresh);refresh();scheduleAlignedRefresh(refresh);
