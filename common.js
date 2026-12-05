const COINS = [
  { symbol: "BTCUSDT", name: "BTC", ticker: "BTC" },
  { symbol: "BNBUSDT", name: "BNB", ticker: "BNB" },
  { symbol: "SOLUSDT", name: "SOL", ticker: "SOL" }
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

// Align automatic refresh to wall-clock five-minute boundaries + 2 seconds.
function scheduleAlignedRefresh(callback) {
  const offset = 2000;
  let timer;
  function arm() {
    clearTimeout(timer);
    const now = Date.now();
    const next = (Math.floor((now - offset) / REFRESH_MS) + 1) * REFRESH_MS + offset;
    timer = setTimeout(() => { arm(); callback(); }, next - now);
  }
  arm();
}
