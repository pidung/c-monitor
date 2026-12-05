(() => {
const periods = { '1H':['5m',12], '4H':['5m',48], '24H':['5m',288], '7D':['1h',168], '30D':['4h',180] };
let selected='24H', generation=0;
const controls=document.getElementById('periods'), root=document.getElementById('priceCharts');
for(const key of Object.keys(periods)) { const b=document.createElement('button'); b.textContent=key; b.onclick=()=>{selected=key; update();}; controls.append(b); }
const cards=COINS.map(c=>{const el=document.createElement('article');el.className='chart-card';el.innerHTML=`<h3>${c.ticker}/USDT</h3><div class="chart-result" aria-live="polite">Betöltés…</div>`;root.append(el);return el.querySelector('.chart-result');});
function draw(el, rows){
 const points=rows.map(k=>({t:Math.min(Number(k[6])+1,Date.now()),v:Number(k[4])}));
 if(points.length<2 || points.some(p=>!Number.isFinite(p.v)||p.v<=0||!Number.isFinite(p.t))) throw Error('Hiányos adatok');
 const first=points[0],last=points.at(-1), change=(last.v/first.v-1)*100;
 const lo=Math.min(...points.map(p=>p.v)),hi=Math.max(...points.map(p=>p.v)),pad=Math.max((hi-lo)*.08,hi*.0001), min=lo-pad,max=hi+pad;
 const x=p=>70+ (p.t-first.t)/Math.max(1,last.t-first.t)*610, y=p=>16+(max-p.v)/(max-min)*160;
 const color=change>=0?'var(--green)':'var(--red)';
 const time=t=>new Date(t).toLocaleString('hu-HU',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
 el.innerHTML=`<div class="chart-value">${fmtPrice(last.v)} <span class="${signedClass(change)}">${pct(change)}</span></div><svg viewBox="0 0 700 210" role="img" aria-label="Árfolyam időgrafikon" class="price-svg">${[0,1,2,3,4].map(i=>{const v=max-(max-min)*i/4, yy=16+i*40;return `<line x1="70" x2="680" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="64" y="${yy+4}" text-anchor="end">${v.toLocaleString('en-US',{maximumFractionDigits:2})}</text>`;}).join('')}<polyline points="${points.map(p=>`${x(p)},${y(p)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/><text x="70" y="200">${time(first.t)}</text><text x="680" y="200" text-anchor="end">${time(last.t)}</text><line class="cursor" y1="16" y2="176" stroke="var(--muted)" visibility="hidden"/><circle class="marker" r="4" fill="${color}" visibility="hidden"/></svg><div class="chart-detail">${time(last.t)} · ${fmtPrice(last.v)}</div>`;
 const svg=el.querySelector('svg'), cursor=svg.querySelector('.cursor'),marker=svg.querySelector('.marker'),detail=el.querySelector('.chart-detail');
 svg.addEventListener('pointermove',e=>{const rect=svg.getBoundingClientRect();const xx=(e.clientX-rect.left)*700/rect.width;const p=points.reduce((a,b)=>Math.abs(x(a)-xx)<Math.abs(x(b)-xx)?a:b);cursor.setAttribute('x1',x(p));cursor.setAttribute('x2',x(p));marker.setAttribute('cx',x(p));marker.setAttribute('cy',y(p));cursor.setAttribute('visibility','visible');marker.setAttribute('visibility','visible');detail.textContent=time(p.t)+' · '+fmtPrice(p.v);});
 svg.addEventListener('pointerleave',()=>{cursor.setAttribute('visibility','hidden');marker.setAttribute('visibility','hidden');detail.textContent=time(last.t)+' · '+fmtPrice(last.v);});
}
async function update(){const id=++generation;const [interval,count]=periods[selected];for(const b of controls.children)b.setAttribute('aria-pressed',String(b.textContent===selected));await Promise.all(COINS.map(async(c,i)=>{const el=cards[i];el.textContent='Betöltés…';try{const rows=await getJSON(`${SPOT}/api/v3/klines?symbol=${c.symbol}&interval=${interval}&limit=${count+1}`);if(id!==generation)return;draw(el,rows);}catch(e){if(id===generation)el.textContent='Az árfolyamadatok nem elérhetők. '+e.message;}}));}
document.getElementById('refreshBtn').addEventListener('click',update);update();setInterval(update,REFRESH_MS);
})();
