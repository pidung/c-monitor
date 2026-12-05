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
  const funding = Number(premium.lastFundingRate) * 100;

  return {
    ...coin, price, change: Number(ticker.priceChangePercent),
    quoteVolume: Number(ticker.quoteVolume),
    oiUsd, funding, cvd,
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
    <div class="coin-head"><div><span class="coin-name">${data.name}</span></div><span class="pill">Binance</span></div>
    <div class="metrics">
      ${metric("Open Interest", fmtMoney(data.oiUsd), "Futures névérték")}
      ${metric("Funding rate", pct(data.funding), "Aktuális periódus", fundingClass)}
      ${metric("Spot CVD · 24h", fmtMoney(data.cvd), "Binance spot becslés", cvdClass)}
      ${metric("Spot forgalom · 24h", fmtMoney(data.quoteVolume), "USDT-ben")}
    </div>
    <div class="metric-note" style="margin-top:10px">Következő funding: ${Number.isFinite(data.nextFunding) ? new Date(data.nextFunding).toLocaleString("hu-HU") : "—"}</div>
  </article>`;
}
function makeSummary(items) {
  return items.map(d => {
    const oiText = "Open Interest: " + fmtMoney(d.oiUsd) + ".";
    let cvdText = d.cvd > 0 ? "A Binance spoton a taker vevők voltak aktívabbak." :
      d.cvd < 0 ? "A Binance spoton a taker eladók voltak aktívabbak." :
      "A spot taker-flow közel semleges.";
    let fundText = d.funding > 0.01 ? "A funding pozitív, a long oldal fizet a short oldalnak." :
      d.funding < -0.01 ? "A funding negatív, a short oldal fizet a long oldalnak." :
      "A funding közel semleges.";
    return `<div class="summary-item"><strong>${d.ticker}</strong>${cvdText}<br>${fundText}<br>${oiText}</div>`;
  }).join("");
}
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
 $("coinGrid").innerHTML=results.map((r,i)=>r.status==='fulfilled'?renderCoin(r.value):`<article class="coin-card"><strong>${COINS[i].ticker}</strong><p class="muted">A piaci mutatók nem elérhetők.</p></article>`).join('');
 $("marketSummary").innerHTML=good.length?makeSummary(good):'A mutatók nem elérhetők.';
 await fear; $("lastUpdated").textContent=new Date().toLocaleString('hu-HU');
 $("connectionText").textContent=good.length===3?'Adatkapcsolat rendben':'Részleges adatkapcsolat'; $("connectionDot").className='dot '+(good.length===3?'good':'bad');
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
$("refreshBtn").addEventListener("click",refresh);refresh();
