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


// Shared preview-only flask, independent of page layout.
if (location.pathname.startsWith("/c-monitor/test/")) {
  const badge = document.createElement("span");
  badge.setAttribute("aria-label", "Fejlesztői verzió");
  badge.title = "v5.0-dev";
  badge.style.cssText = "position:absolute;top:8px;right:var(--header-inset,8px);display:inline-flex;align-items:center;justify-content:center;border:1px solid #ff5252;border-radius:6px;padding:5px;color:#ff5252;line-height:1;z-index:2";
  badge.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h6M10 3v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10"/></svg>';
  const favicon=document.querySelector('link[rel="icon"]')||document.createElement('link');
  favicon.rel='icon';favicon.type='image/svg+xml';favicon.href='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="4" fill="#101827"/><path d="M9 3h6M10 3v7L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-10V3M7 16h10" fill="none" stroke="#ff5252" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>');document.head.appendChild(favicon);
  const chartActions = document.querySelector(".chart-shell .chart-controls .chart-actions");
  if (chartActions) { badge.style.position="static"; chartActions.prepend(badge); }
  const host = chartActions ? null : document.querySelector(".overview-header") || document.querySelector(".topbar") || document.querySelector(".chart-shell");
  if (host) {host.style.position="relative";host.appendChild(badge);if(!host.classList.contains("overview-header")){host.style.paddingTop="38px";}}
}
