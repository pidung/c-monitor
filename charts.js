(() => {
const periods={'5m':['5m',168],'15m':['15m',168],'1H':['1h',168],'4H':['4h',168],'1D':['1d',168],'1W':['1w',168]};
const averages=[[8,'#ffffff'],[13,'#ffdf00'],[21,'#ff4040'],[50,'#66ccff'],[200,'#2455d6']];
const candleColors={up:{body:'#6abb70',edge:'#ffeb55'},down:{body:'#b32636',edge:'#ffa0a5'}};
let selected='1H', token=COINS.some(c=>c.ticker===new URLSearchParams(location.search).get('symbol'))?new URLSearchParams(location.search).get('symbol'):'SOL', generation=0;
const levels=[42,84,168,336], mobile=matchMedia('(max-width: 600px) and (orientation: portrait)');
const readOnly=matchMedia("(max-width: 700px), (pointer: coarse)");
let deferred=null, previewBusy=false, previewCleanup=()=>{};
function busy(){return !readOnly.matches&&(editing||pending!==null||previewBusy);}
function flush(){if(!busy()&&deferred){cached=deferred;deferred=null;redraw();}}
let vertical=0, offset=0, suppressClickUntil=0, editing=false;
let zoom=mobile.matches?0:2, cached=null, zoomChosen=false;
const zin=document.getElementById('zoomIn'),zout=document.getElementById('zoomOut');
function syncZoom(){zin.disabled=zoom===0;zout.disabled=zoom===levels.length-1;}
function redraw(){previewCleanup();previewBusy=false;syncZoom();if(cached)draw(cached,Math.min(levels[zoom],cached.length),periods[selected][0]);}
function changeZoom(delta){zoomChosen=true;zoom=Math.max(0,Math.min(levels.length-1,zoom+delta));redraw();}
zin.onclick=()=>changeZoom(-1);zout.onclick=()=>changeZoom(1);syncZoom();
const root=document.getElementById('priceCharts');
function buttons(id,keys,choose){const el=document.getElementById(id);for(const key of keys){const b=document.createElement('button');b.type='button';b.textContent=key;b.onclick=()=>{if(editing)return;pending=null;previewBusy=false;deferred=null;choose(key);update(true);};el.append(b);}return el;}
const tc=buttons('tokens',COINS.map(c=>c.ticker),k=>{token=k;offset=0;vertical=0;}), pc=buttons('periods',Object.keys(periods),k=>{selected=k;offset=0;vertical=0;});
let emaVisible=true;
try{emaVisible=localStorage.getItem('cm-ema-visible')!=='false';}catch(e){}
const emaButton=document.createElement('button');emaButton.type='button';emaButton.textContent='EMA';emaButton.title='EMA-vonalak ki- és bekapcsolása';
function syncEMA(){emaButton.setAttribute('aria-pressed',String(emaVisible));}
emaButton.onclick=()=>{if(editing)return;emaVisible=!emaVisible;try{localStorage.setItem('cm-ema-visible',String(emaVisible));}catch(e){}syncEMA();redraw();};
pc.append(emaButton);syncEMA();
const time=t=>new Date(t).toLocaleString('hu-HU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
let mode='select', pending=null, chosen=null, drawingToken=token, drawings=[], storageWarning='';
const tools=document.getElementById('drawingTools'), status=document.getElementById('drawingStatus'), del=document.getElementById('deleteDrawing');
function loadDrawings(){drawingToken=token;pending=null;chosen=null;try{const a=JSON.parse(localStorage.getItem('cm-drawings-'+token)||'[]');drawings=Array.isArray(a)?a.filter(d=>d&&['trend','horizontal','ray'].includes(d.type)&&[d.t1,d.p1,d.t2,d.p2].every(Number.isFinite)):[];}catch(e){drawings=[];storageWarning=' A helyi tároló nem elérhető.';}}
function saveDrawings(){try{localStorage.setItem('cm-drawings-'+token,JSON.stringify(drawings));}catch(e){storageWarning=' A mentés nem sikerült.';}}
const palette=['#ffffff','#ffdf00','#66ccff'];
let defaultColor='#ffffff',defaultStyle='solid';
const lineColor=d=>palette.includes(d?.color)?d.color:'#66ccff';
const lineStyle=d=>d?.style==='dashed'?'dashed':'solid';
function toolState(){const d=chosen===null?null:drawings[chosen];for(const b of tools.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',String(b.dataset.color===(d?lineColor(d):defaultColor)));for(const b of tools.querySelectorAll('[data-style]'))b.setAttribute('aria-pressed',String(b.dataset.style===(d?lineStyle(d):defaultStyle)));for(const b of tools.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));del.disabled=chosen===null;status.textContent=(mode==='trend'?(pending?'Jelöld ki a végpontot.':'Jelöld ki a kezdőpontot.') :mode==='ray'?'Jelöld ki a kezdőpontot.':mode==='horizontal'?'Koppints a kívánt árszintre.':'Koppints egy vonalra a kijelöléshez.')+` (${drawings.length} vonal)`+storageWarning;}
loadDrawings();toolState();
for(const b of tools.querySelectorAll('[data-color],[data-style]'))b.onclick=()=>{if(readOnly.matches||editing)return;const key=b.dataset.color?'color':'style',value=b.dataset[key];if(key==='color')defaultColor=value;else defaultStyle=value;if(chosen!==null){drawings[chosen][key]=value;saveDrawings();}toolState();redraw();flush();};
for(const b of tools.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;pending=null;chosen=null;toolState();redraw();flush();};
del.onclick=()=>{if(chosen!==null){drawings.splice(chosen,1);chosen=null;saveDrawings();toolState();redraw();}};
document.getElementById('clearDrawings').onclick=()=>{if(drawings.length&&confirm('Törlöd a token összes vonalát?')){drawings=[];chosen=null;pending=null;saveDrawings();toolState();redraw();}};
function draw(rows,count,interval){
 if(readOnly.matches){offset=0;vertical=0;}
 if(drawingToken!==token){loadDrawings();toolState();}
 const all=rows.map(k=>({t:+k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[7]}));
 if(all.length<count||all.some(p=>Object.values(p).some(v=>!Number.isFinite(v))||p.l<=0||p.h<Math.max(p.o,p.c)||p.l>Math.min(p.o,p.c)))throw Error('Hiányos gyertyaadatok');
 // Seed each EMA with the first n closes, then apply exponential weighting.
 const ema=averages.map(()=>null);
 for(let i=0;i<all.length;i++)all[i].ma=averages.map(([n],j)=>{
  if(i<n-1)return null;
  if(i===n-1)ema[j]=all.slice(0,n).reduce((sum,p)=>sum+p.c,0)/n;
  else ema[j]+=(2/(n+1))*(all[i].c-ema[j]);
  return ema[j];
 });
 // MACD: SMA-seeded EMAs; RSI: Wilder smoothing.
 function emaSeries(values,n){let e=null,seed=[];return values.map(v=>{if(v===null)return null;if(e===null){seed.push(v);if(seed.length<n)return null;e=seed.reduce((a,b)=>a+b,0)/n;}else e+=(v-e)*2/(n+1);return e;});}
 const closes=all.map(p=>p.c), fast=emaSeries(closes,12),slow=emaSeries(closes,26);
 const macd=fast.map((v,i)=>v===null||slow[i]===null?null:v-slow[i]), signal=emaSeries(macd,9);
 let gain=0,loss=0;
 all.forEach((p,i)=>{p.macd=macd[i];p.signal=signal[i];p.hist=p.signal===null?null:p.macd-p.signal;p.rsi=null;if(!i)return;const d=p.c-all[i-1].c,g=Math.max(d,0),l=Math.max(-d,0);if(i<=14){gain+=g/14;loss+=l/14;}else{gain=(13*gain+g)/14;loss=(13*loss+l)/14;}if(i>=14)p.rsi=loss===0?(gain===0?50:100):100-100/(1+gain/loss);});
 offset=Math.max(-Math.floor(count*.8),Math.min(all.length-count,offset));
 const start=all.length-count-offset, points=all.slice(start,Math.min(all.length,start+count)), first=points[0],last=points.at(-1),change=(last.c/first.o-1)*100;
 const latest=all.at(-1);
 const minutesPerCandle={'5m':5,'15m':15,'1h':60,'4h':240,'1d':1440,'1w':10080};
 const minutes=count*minutesPerCandle[interval];
 const duration=minutes>=10080&&interval==='1w'?`${minutes/10080} hét`:minutes>=1440?`${(minutes/1440).toLocaleString('hu-HU',{maximumFractionDigits:2})} nap`: `${(minutes/60).toLocaleString('hu-HU',{maximumFractionDigits:2})} óra`;
 const rounded=Number(change.toFixed(2)), changeColor=rounded>0?'#00e676':rounded<0?'#ff5252':'#ffffff';
 const vals=points.flatMap(p=>[p.l,p.h]),lo=Math.min(...vals),hi=Math.max(...vals),pad=Math.max((hi-lo)*.03,hi===lo?hi*.0001:0),range=hi-lo+2*pad;
 const verticalLimit=Math.max(0,(hi-lo)*.9/range+pad/range);
 vertical=Math.max(-verticalLimit,Math.min(verticalLimit,vertical));
 const min=lo-pad+vertical*range,max=hi+pad+vertical*range;
 const W=matchMedia("(max-width: 600px) and (orientation: portrait)").matches?420:1100,detailH=readOnly.matches?88:26,extraH=readOnly.matches?0:120,H=760+detailH+extraH,L=2,R=W-Math.max(32,Math.ceil(Math.max(...[min,max].map(v=>v.toLocaleString("en-US",{maximumFractionDigits:2}).length))*7.5)+5),T=20,B=320+extraH,step=(R-L)/count,x=i=>L+(i+.5)*step,y=v=>T+(max-v)/(max-min)*(B-T),bw=Math.max(.4,step*.65);
 const legend=emaVisible?averages.map(([n,c])=>`<span><i style="background:${c}"></i>EMA ${n}</span>`).join(''):'';
 const grid=Array.from({length:6},(_,i)=>{const v=max-(max-min)*i/5,yy=y(v);return `<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="var(--line)"/><text x="${W-2}" y="${yy+4}" text-anchor="end">${v.toLocaleString('en-US',{maximumFractionDigits:2})}</text>`;}).join('');
 const candles=points.map((p,i)=>{const c=p.c>=p.o?candleColors.up:candleColors.down;return `<line x1="${x(i)}" x2="${x(i)}" y1="${y(p.h)}" y2="${y(p.l)}" stroke="${c.edge}"/><rect x="${x(i)-bw/2}" y="${Math.min(y(p.o),y(p.c))}" width="${bw}" height="${Math.max(1,Math.abs(y(p.o)-y(p.c)))}" fill="${c.body}" stroke="${c.edge}" stroke-width="0.8"/>`;}).join('');
 const vmax=Math.max(1,...points.map(p=>p.v));
 const volumes=points.map((p,i)=>`<rect x="${x(i)-bw/2}" y="${400+extraH-60*p.v/vmax}" width="${bw}" height="${60*p.v/vmax}" fill="${p.c>=p.o?candleColors.up.body:candleColors.down.body}"/>`).join('');
 const lines=emaVisible?averages.map(([n,c],j)=>`<polyline points="${points.map((p,i)=>p.ma[j]===null?null:`${x(i)},${y(p.ma[j])}`).filter(Boolean).join(' ')}" fill="none" stroke="${c}" stroke-width="${n<=21?1:1.5}" vector-effect="non-scaling-stroke"/>`).join(''):'';
 const indFmt=v=>v===null?'—':v.toLocaleString("en-US",{maximumFractionDigits:2});
 const mvals=points.flatMap(p=>[p.macd,p.signal,p.hist]).filter(v=>v!==null), mmax=Math.max(1e-10,...mvals.map(Math.abs))*1.1;
 const my=v=>495+detailH+extraH-v/mmax*55, ry=v=>730+detailH+extraH-v*1.1;
 const guide=(yy,label,dash='')=>`<line x1="${L}" x2="${R}" y1="${yy}" y2="${yy}" stroke="var(--line)" ${dash?'stroke-dasharray="4 4"':''}/><text x="${W-2}" y="${yy+4}" text-anchor="end">${label}</text>`;
 const curve=(key,scale,color)=>`<polyline points="${points.map((p,i)=>p[key]===null?null:`${x(i)},${scale(p[key])}`).filter(Boolean).join(' ')}" fill="none" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
 const histogram=points.map((p,i)=>p.hist===null?'':`<rect x="${x(i)-bw/2}" y="${Math.min(my(0),my(p.hist))}" width="${bw}" height="${Math.abs(my(p.hist)-my(0))}" fill="${p.hist>=0?candleColors.up.body:candleColors.down.body}"/>`).join('');
 const indicators=`<text x="${L}" y="${420+detailH+extraH}">MACD (12, 26, 9)</text><text x="${R}" y="${420+detailH+extraH}" text-anchor="end"><tspan style="fill:#66ccff">MACD</tspan> / <tspan style="fill:#ffdf00">Signal</tspan></text>${guide(my(mmax),indFmt(mmax))}${guide(my(0),'0')}${guide(my(-mmax),indFmt(-mmax))}<g clip-path="url(#macdClip)"><g class="pan-series">${histogram}${curve('macd',my,'#66ccff')}${curve('signal',my,'#ffdf00')}</g></g><text x="${L}" y="${595+detailH+extraH}">RSI (14)</text><rect x="${L}" y="${ry(70)}" width="${R-L}" height="${ry(30)-ry(70)}" fill="#8b7bd8" opacity=".09"/>${[100,70,50,30,0].map(v=>guide(ry(v),v,v===70||v===30||v===50?'dash':'')).join('')}<g clip-path="url(#rsiClip)"><g class="pan-series">${curve('rsi',ry,'#c4a7ff')}</g></g>`;
 const ticks=Array.from({length:W<600?3:5},(_,i)=>{const j=Math.round(i*(count-1)/(W<600?2:4));return `<text x="${x(j)}" y="${750+detailH+extraH}" text-anchor="${i===0?'start':i===(W<600?2:4)?'end':'middle'}">${time(first.t+j*minutesPerCandle[interval]*60000)}</text>`;}).join('');
 root.innerHTML=`<article class="chart-card"><div style="display:flex;align-items:center;justify-content:flex-end;gap:12px;flex-wrap:wrap;margin-bottom:12px"><div class="chart-value" style="margin:0;white-space:nowrap">${fmtPrice(latest.c)} <span style="color:${changeColor}">${pct(rounded===0?0:rounded)}</span><span style="color:var(--muted);font-weight:400" title="A megjelenített gyertyák névleges időtartama">(${duration})</span></div></div><svg class="price-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${token} gyertyagrafikon"><defs><clipPath id="pricePlotClip"><rect x="${L}" y="${T}" width="${R-L}" height="${B-T}"/></clipPath><clipPath id="volumeClip"><rect x="${L}" y="${340+extraH}" width="${R-L}" height="60"/></clipPath><clipPath id="macdClip"><rect x="${L}" y="${440+detailH+extraH}" width="${R-L}" height="110"/></clipPath><clipPath id="rsiClip"><rect x="${L}" y="${620+detailH+extraH}" width="${R-L}" height="110"/></clipPath></defs><rect x="${L}" y="${T}" width="${R-L}" height="${B-T}" fill="transparent" pointer-events="all"/><g class="price-grid">${grid}</g><g clip-path="url(#pricePlotClip)"><g class="pan-series price-series">${candles}${lines}<g class="drawings"></g><g class="drawing-preview" pointer-events="none"></g></g></g><line x1="${L}" x2="${R}" y1="${330+extraH}" y2="${330+extraH}" stroke="var(--line)"/><text x="${L}" y="${335+extraH}">Volume (USDT)</text><g clip-path="url(#volumeClip)"><g class="pan-series">${volumes}</g></g><foreignObject x="${L}" y="${405+extraH}" width="${W-L-2}" height="${detailH}" pointer-events="none"><div xmlns="http://www.w3.org/1999/xhtml" class="chart-detail chart-detail-inline"></div></foreignObject>${indicators}${ticks}<line class="cursor" y1="${T}" y2="${730+detailH+extraH}" stroke="var(--muted)" stroke-dasharray="4 4" visibility="hidden"/><g class="price-crosshair" pointer-events="none" visibility="hidden"><line x1="${L}" x2="${R}" stroke="#b9c9dc" stroke-width="1" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/><rect x="${R}" width="${W-R}" height="18" rx="2" fill="#dbe5ef"/><text x="${W-2}" text-anchor="end" style="fill:#152234"></text></g></svg><div class="ma-legend" ${emaVisible?'':'hidden'} style="margin:5px 0 0;justify-content:flex-end;flex-wrap:wrap">${legend}</div></article>`;
 const svg=root.querySelector('svg'),cursor=svg.querySelector('.cursor'),detail=root.querySelector('.chart-detail');
 const layer=svg.querySelector('.drawings'), dt=minutesPerCandle[interval]*60000;
 const tx=t=>x((t-first.t)/dt);
 function coords(d){return d.type==='horizontal'?[L,y(d.p1),R,y(d.p1)]:d.type==='ray'?[tx(d.t1),y(d.p1),R,y(d.p1)]:[tx(d.t1),y(d.p1),tx(d.t2),y(d.p2)];}
 function paint(){if(readOnly.matches){layer.innerHTML="";return;}layer.innerHTML=drawings.map((d,i)=>{const [a,b,c,f]=coords(d);if(d.type==='ray'&&a>R)return '';return `<line x1="${a}" y1="${b}" x2="${c}" y2="${f}" stroke="${lineColor(d)}" stroke-width="1" stroke-dasharray="${lineStyle(d)==='dashed'?'7 5':'none'}" vector-effect="non-scaling-stroke"/>`+(i===chosen?(d.type==='ray'?[[a,b]]:[[a,b],[c,f]]).map(([xx,yy])=>`<circle cx="${xx}" cy="${yy}" r="5" fill="#101827" stroke="#ffffff" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join(''):'');}).join('')+(pending?`<circle cx="${tx(pending.t)}" cy="${y(pending.p)}" r="4" fill="#ffdf00"/>`:'');}
 function locate(e){const m=svg.getScreenCTM();if(!m)return null;return new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());}
 const preview=svg.querySelector('.drawing-preview');
 const cross=svg.querySelector('.price-crosshair');
 function crossAt(q,snap=false){if(readOnly.matches||!q||q.x<L||q.x>R||q.y<T||q.y>B){cross.setAttribute('visibility','hidden');return;}const p=pointAt(q,snap).p, yy=y(p);if(yy<T||yy>B){cross.setAttribute('visibility','hidden');return;}const line=cross.querySelector('line'),rect=cross.querySelector('rect'),text=cross.querySelector('text');line.setAttribute('y1',yy);line.setAttribute('y2',yy);rect.setAttribute('y',yy-9);text.setAttribute('y',yy+4);text.textContent=p.toLocaleString('en-US',{maximumFractionDigits:2});cross.setAttribute('visibility','visible');}

 let lastPointer=null,ctrl=false;
 function previewAt(){if(!svg.isConnected||readOnly.matches)return;const q=lastPointer;const valid=q&&q.x>=L&&q.x<=R&&q.y>=T&&q.y<=B;const drawing=mode!=='select';const active=valid&&drawing&&ctrl;previewBusy=!!active;crossAt(q,ctrl&&drawing);preview.innerHTML='';if(valid&&drawing){const pt=pointAt(q,ctrl),xx=tx(pt.t),yy=y(pt.p);if(mode==='trend'&&pending)preview.innerHTML=`<line x1="${tx(pending.t)}" y1="${y(pending.p)}" x2="${xx}" y2="${yy}" stroke="${defaultColor}" stroke-width="1" stroke-dasharray="${defaultStyle==='dashed'?'7 5':'none'}" vector-effect="non-scaling-stroke"/>`;if(active&&points[Math.floor((q.x-L)/step)])preview.innerHTML+=`<circle cx="${xx}" cy="${yy}" r="5" fill="#101827" stroke="${defaultColor}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;}flush();}
 function key(e){if(e.key==='Control'){ctrl=e.type==='keydown';previewAt();}if(e.key==='Escape'&&e.type==='keydown'&&!editing){pending=null;lastPointer=null;previewBusy=false;preview.innerHTML='';paint();toolState();flush();}}
 function leave(){crossAt(null);lastPointer=null;ctrl=false;previewBusy=false;preview.innerHTML='';flush();}
 window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',leave);previewCleanup=()=>{window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',leave);};
 svg.addEventListener('pointermove',e=>{lastPointer=locate(e);ctrl=e.ctrlKey;previewAt();});svg.addEventListener('pointerleave',leave);
 function distance(q,d){if(d.type==='ray'&&tx(d.t1)>R)return Infinity;const [a,b,c,f]=coords(d),dx=c-a,dy=f-b,k=Math.max(0,Math.min(1,((q.x-a)*dx+(q.y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(q.x-a-k*dx,q.y-b-k*dy);}
 function pointAt(q,snap){const i=Math.floor((q.x-L)/step),c=points[i];let t=first.t+(q.x-x(0))/step*dt,p=max-(q.y-T)/(B-T)*(max-min);const raw=p;if(snap&&c){p=[c.o,c.h,c.l,c.c].reduce((a,b)=>Math.abs(b-raw)<Math.abs(a-raw)?b:a);t=c.t;}return {t,p};}
 svg.addEventListener('click',e=>{if(readOnly.matches||performance.now()<suppressClickUntil)return;const q=locate(e);if(!q||q.x<L||q.x>R||q.y<T||q.y>B)return;const {t,p}=pointAt(q,e.ctrlKey&&mode!=='select');
if(mode==='trend'){if(!pending)pending={t,p};else{drawings.push({type:'trend',color:defaultColor,style:defaultStyle,t1:pending.t,p1:pending.p,t2:t,p2:p});pending=null;chosen=null;mode='select';saveDrawings();}}else if(mode==='horizontal'||mode==='ray'){drawings.push({type:mode,color:defaultColor,style:defaultStyle,t1:t,p1:p,t2:t,p2:p});chosen=null;mode='select';saveDrawings();}else{let best=12*W/svg.getBoundingClientRect().width;chosen=null;drawings.forEach((d,i)=>{const v=distance(q,d);if(v<best){best=v;chosen=i;}});}paint();toolState();previewAt();if(!pending){previewBusy=false;flush();}if(mode==='select')svg.style.touchAction=chosen===null?'pan-y':'none';},true);paint();
 function show(i){const p=points[i];detail.innerHTML=`<span>${time(p.t)}</span><span class="detail-separator"> · </span><span>Nyitó: ${fmtPrice(p.o)} · Max: ${fmtPrice(p.h)} · Min: ${fmtPrice(p.l)} · Záró: ${fmtPrice(p.c)}</span><span class="detail-separator"> · </span><span>Volume: ${p.v.toLocaleString('en-US',{maximumFractionDigits:0})} USDT</span>`;}
 function inspect(e){const q=locate(e);if(!q)return;const xx=q.x,i=Math.floor((xx-L)/step);if(i<0||i>=points.length){cursor.setAttribute('visibility','hidden');return;}cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));cursor.setAttribute('visibility','visible');show(i);}
 // Pan on release; preview all plotted series during the gesture.
 svg.style.touchAction=readOnly.matches?'pan-y':mode==='select'?(chosen===null?'pan-y':'none'):'manipulation';
 svg.style.cursor=readOnly.matches?'default':mode==='select'?'grab':'crosshair';
 let drag=null;
 svg.addEventListener('pointerdown',e=>{if(readOnly.matches||mode!=='select'||e.button!==0)return;const q=locate(e);if(!q||q.x<L||q.x>R||q.y<T||q.y>730+extraH+detailH)return;if(chosen!==null&&q.y<=B){const d=drawings[chosen], [a,b,c,f]=coords(d),tol=14*W/svg.getBoundingClientRect().width;let end=0;if(d.type==='trend'){const da=Math.hypot(q.x-a,q.y-b),db=Math.hypot(q.x-c,q.y-f);if(Math.min(da,db)<=tol)end=da<=db?1:2;}else if(d.type==='ray'){if(Math.hypot(q.x-a,q.y-b)<=tol)end=1;}else if(distance(q,d)<=tol)end=3;if(end){drag={id:e.pointerId,end,index:chosen,original:{...d},x:e.clientX,y:e.clientY,active:false};editing=true;svg.setPointerCapture(e.pointerId);e.preventDefault();return;}}editing=true;drag={id:e.pointerId,x:e.clientX,y:e.clientY,unit:step*svg.getBoundingClientRect().width/W,verticalAllowed:q.y<=B,active:false};svg.setPointerCapture(e.pointerId);});
 svg.addEventListener('pointermove',e=>{if(readOnly.matches||!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(drag.end){if(!drag.active&&Math.hypot(dx,dy)<3)return;drag.active=true;moveEndpoint(e,drag);return;}if(!drag.active&&(drag.verticalAllowed?Math.hypot(dx,dy)>6:Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy))){drag.active=true;editing=true;svg.style.cursor='grabbing';}if(drag.active){crossAt(null);cursor.setAttribute('visibility','hidden');const next=Math.max(-Math.floor(count*.8),Math.min(all.length-count,offset+Math.round(dx/drag.unit)));const shift=(next-offset)*step;const nv=verticalNext(drag,dy), sy=(nv-vertical)*(B-T);svg.querySelectorAll('.pan-series').forEach(g=>g.setAttribute('transform',`translate(${shift} ${g.classList.contains('price-series')?sy:0})`));svg.querySelectorAll('.price-grid text').forEach((el,i)=>{el.textContent=(max-(max-min)*i/5+(nv-vertical)*range).toLocaleString('en-US',{maximumFractionDigits:2});});}});
 function verticalNext(d,dy){if(!d.verticalAllowed)return vertical;const fraction=dy/d.unit*step/(B-T);const limit=verticalLimit;return Math.max(-limit,Math.min(limit,vertical+fraction));}
 function moveEndpoint(e,d){const q=locate(e);if(!q)return;const {t,p}=pointAt({x:Math.max(L,Math.min(R,q.x)),y:Math.max(T,Math.min(B,q.y))},e.ctrlKey);const line=drawings[d.index];if(d.end===3){line.p1=p;line.p2=p;}else{line['t'+d.end]=t;line['p'+d.end]=p;if(line.type==='ray'){line.t2=t;line.p2=p;}}cursor.setAttribute('visibility','hidden');crossAt(q,e.ctrlKey);paint();}
 function finish(e,cancel=false){if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;editing=false;if(d.end){editing=false;suppressClickUntil=performance.now()+350;if(cancel)drawings[d.index]=d.original;else if(d.active){moveEndpoint(e,d);saveDrawings();}paint();flush();return;}if(d.active){editing=false;suppressClickUntil=performance.now()+350;if(!cancel){vertical=verticalNext(d,e.clientY-d.y);offset=Math.max(-Math.floor(count*.8),Math.min(all.length-count,offset+Math.round((e.clientX-d.x)/d.unit)));}redraw();}else svg.style.cursor='grab';flush();}
 svg.addEventListener('pointerup',e=>finish(e));svg.addEventListener('pointercancel',e=>finish(e,true));
 svg.addEventListener('pointermove',e=>{if(!drag?.active)inspect(e);});svg.addEventListener('pointerdown',inspect);
 svg.addEventListener('pointerleave',()=>{cursor.setAttribute('visibility','hidden');show(points.length-1);});show(points.length-1);
}
let titleToken=null;
async function update(force=false){if(titleToken!==token){titleToken=token;document.title=`CM - ${token} —`;}if(drawingToken!==token){loadDrawings();toolState();}if(force===true){cached=null;deferred=null;previewCleanup();root.textContent='Betöltés…';}const id=++generation,[interval]=periods[selected],symbol=COINS.find(c=>c.ticker===token).symbol;for(const [el,key] of [[tc,token],[pc,selected]])for(const b of el.children)b.setAttribute('aria-pressed',String(b.textContent===key));syncEMA();try{const rows=await getJSON(`${SPOT}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000`);if(id===generation){const price=Number(rows[rows.length-1]?.[4]);if(Number.isFinite(price))document.title=`CM - ${token} ${fmtPrice(price)}`;if(busy())deferred=rows;else{deferred=null;cached=rows;redraw();}}}catch(e){if(id===generation&&!cached)root.textContent='Az árfolyamadatok nem elérhetők. '+e.message;}}
document.getElementById('resetPan').onclick=()=>{if(readOnly.matches)return;offset=0;vertical=0;redraw();};
readOnly.addEventListener('change',()=>{offset=0;vertical=0;pending=null;chosen=null;mode='select';editing=false;previewBusy=false;loadDrawings();toolState();redraw();});
document.getElementById('refreshBtn').addEventListener('click',update);update();scheduleAlignedRefresh(update);mobile.addEventListener("change",()=>{if(!zoomChosen)zoom=mobile.matches?0:2;redraw();});
})();
