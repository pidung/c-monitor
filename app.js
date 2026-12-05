const COINS = [
  { symbol: "BTCUSDT", name: "Bitcoin", ticker: "BTC" },
  { symbol: "BNBUSDT", name: "BNB", ticker: "BNB" },
  { symbol: "SOLUSDT", name: "Solana", ticker: "SOL" }
];
const SPOT = "https://api.binance.com";
const FUTURES = "https://fapi.binance.com";
const REFRESH_MS = 5 * 60 * 1000;
const $ = (id) => document.getElementById(id);

function fmtPrice(value) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 1 ? 4 : 2 }).format(value) + " $";
}
function fmtMoney(value) {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const suffix = abs >= 1e9 ? "B" : abs >= 1e6 ? "M" : abs >= 1e3 ? "K" : "";
  const divisor = suffix === "B" ? 1e9 : suffix === "M" ? 1e6 : suffix === "K" ? 1e3 : 1;
  return (value < 0 ? "−" : value > 0 ? "+" : "") + (abs / divisor).toFixed(2) + " " + suffix + " $";
}
function pct(value) { return Number.isFinite(value) ? (value > 0 ? "+" : "") + value.toFixed(2) + "%" : "—"; }
function signedClass(value) { return value > 0 ? "positive" : value < 0 ? "negative" : "neutral"; }
async function getJSON(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
async function loadCoin(coin) {
  const [ticker, premium, oi, klines] = await Promise.all([
    getJSON(`${SPOT}/api/v3/ticker/24hr?symbol=${coin.symbol}`),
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
    <div class="coin-head"><div><span class="coin-name">${data.name}</span><span class="symbol">${data.ticker}/USDT</span></div><span class="pill">Binance</span></div>
    <div class="price">${fmtPrice(data.price)}</div>
    <div class="change ${changeClass}">${pct(data.change)} · 24 óra</div>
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
  const button = $("refreshBtn");
  button.disabled = true;
  $("connectionText").textContent = "Adatok frissítése…";
  $("connectionDot").className = "dot";
  try {
    const results = await Promise.all(COINS.map(loadCoin));
    $("coinGrid").innerHTML = results.map(renderCoin).join("");
    $("marketSummary").innerHTML = makeSummary(results);
    $("lastUpdated").textContent = new Date().toLocaleString("hu-HU");
    $("connectionText").textContent = "Adatkapcsolat rendben";
    $("connectionDot").className = "dot good";
    $("coinGrid").querySelectorAll(".error").forEach(e => e.remove());
  } catch (error) {
    console.error(error);
    $("connectionText").textContent = "Adatlekérési hiba";
    $("connectionDot").className = "dot bad";
    const note = document.createElement("div");
    note.className = "error";
    note.textContent = "Nem sikerült minden adatot lekérni. Próbáld újra később. Részlet: " + error.message;
    $("coinGrid").appendChild(note);
    if ($("lastUpdated").textContent === "—") {
      $("marketSummary").innerHTML = `<div class="summary-item">Az API jelenleg nem elérhető. Ellenőrizd a kapcsolatot, vagy próbáld újra.</div>`;
    }
  } finally {
    button.disabled = false;
  }
}
$("refreshBtn").addEventListener("click", refresh);
refresh();
setInterval(refresh, REFRESH_MS);
