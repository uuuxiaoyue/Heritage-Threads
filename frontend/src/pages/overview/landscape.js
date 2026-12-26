import {groups} from "./orbit.js";


const sum=row=>row.reduce((a,b)=>a+b,0);
const year=y=>y<=0?"前"+(1-y):String(y);
export const period=i=>year(i*200-3600)+" – "+year(i*200-3401)+" 年";
export function periodIndex(start) {
  if(start==null)return -1
  const index=Math.floor((start+3600)/200)
  return index>=0 && index<29 ? index : -1
}
export function chronology(records,museum){
  const rows=Array.from({length:29},()=>tones.map(()=>0));
  let missing=0,unknown=0;
  for(const r of records){
    if(museum>=0 && museum!==r[0])continue;
    const i=periodIndex(r[6]);
    if(r[6]==null || !rows[i]){missing++;continue;}
    if(r[1]<0)unknown++;
    rows[i][r[1]<0?groups.length:r[1]]++;
  }
  const totals=rows.map(sum);
  return {rows,totals,missing,unknown,dated:sum(totals),peak:totals.indexOf(Math.max(...totals))};
}

// Shared interpolation weights preserve the order of every pair of boundaries.
export function profiles({rows,totals},height){
  const max=Math.max(1,...totals);
  return rows.map((row,i)=>{
    const step=totals[i]?height/Math.sqrt(max*totals[i]):0;
    let value=0;
    return [0,...row.map(n=>value+=n*step)];
  });
}
export function sample(lines,p,k){
  const i=Math.min(27,Math.floor(p)),t=p-i;
  // Common interpolation parameter keeps every boundary ordered.
  const last=lines[0].length-1,delta=j=>lines[j+1][last]-lines[j][last]
  const v=delta(i),tangent=j=>j<0||j>27||v*delta(j)<=0?0:2*delta(j)/(v+delta(j))
  const s=t*t*(3-2*t)+t*(1-t)*((1-t)*tangent(i-1)-t*tangent(i+1));
  return lines[i][k]*(1-s)+lines[i+1][k]*s;
}
export const tones=['#b9aa83','#829eaa','#547e73','#a4b4a0','#42617b','#777d98','#a28d80','#708b91','#555e68']
const clamp01=t=>Math.max(0,Math.min(1,t)),ease=t=>clamp01(t)**2*(3-2*clamp01(t))
export {tones as landscapePalette}
let brush
function loadBrush(){
 if(brush)return
 brush=new Image()
 brush.src=new URL('./cliff.webp',import.meta.url).href
}
function sheet(w,h,d){
 const a=document.createElement('canvas')
 a.width=Math.round(w*d); a.height=Math.round(h*d)
 const c=a.getContext('2d');c.scale(a.width/w,a.height/h)
 return c
}
function random(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function stroke(c,col,width,...p){
 c.beginPath();c.moveTo(p[0],p[1])
 if(p.length===8)c.bezierCurveTo(...p.slice(2));else c.lineTo(...p.slice(2))
 c.strokeStyle=col;c.lineWidth=width;c.stroke()
}
function sky(c,w,h,B,M){
 const r=random(125),X=w*.312,Y=B*.43,R=Math.min(35,w*.036,B*.088)
 const wash=c.createLinearGradient(0,0,0,h)
 ;['#101e25','#172932','#25404a','#526762','#193139','#101f26'].forEach((v,i)=>wash.addColorStop([0,.32,.57,B/h,(B+19)/h,1][i],v))
 c.fillStyle=wash;c.fillRect(0,0,w,h)
 const moon=c.createRadialGradient(X,Y,0,X,Y,R*7)
 moon.addColorStop(0,'#e3cfa447');moon.addColorStop(1,'#efd9aa00')
 c.fillStyle=moon;c.fillRect(0,0,w,B)
 c.fillStyle='#e8d3a3';c.beginPath();c.arc(X,Y,R,0,7);c.fill()
 for(let i=0;i<1800;i++){
  const a=r()*6.28,rad=Math.sqrt(r())*R;c.fillStyle=r()<.55?'#a5744026':'#fffbce70';c.fillRect(X+Math.cos(a)*rad,Y+Math.sin(a)*rad,r()*2,r())
 }
 // Long broken cloud banks with soft edges.
 for(let i=0;i<108;i++){
  const x=r()*w,y=i<14?Y+R*.73+r()*8:B*(.61+r()*.38)
  c.save();c.translate(x,y);c.scale(w*(.025+r()*.19),.7+r()**3*15)
  const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,i<14?'#17293049':'#dddcb217');g.addColorStop(1,'#adcabe00')
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 for(const [u,v,s] of [[1,1,1],[1.6,.7,.8],[2.5,.42,.6],[.44,1.53,.66],[1.5,1.68,.46]]){
  const x=X+R*(2.6+u),y=Y+R*v,l=R*.26*s
  c.fillStyle='#141e23';c.beginPath();c.moveTo(x-l,y-l*.42);c.quadraticCurveTo(x-l*.32,y-l*.52,x,y);c.quadraticCurveTo(x+l*.36,y-l*.68,x+l,y-l*.77);c.quadraticCurveTo(x+l*.4,y-l*.42,x,y+l*.22);c.fill()
 }
 const a=c.getImageData(0,0,c.canvas.width,c.canvas.height),p=a.data
 for(let i=0;i<p.length;i+=4){let n=(r()-.5)*9;for(let j=0;j<3;j++)p[i+j]+=n}
 c.putImageData(a,0,0)
 for(let i=0;i<w*.82;i++){
  const y=B+1+r()**1.3*26,x=r()*w,L=1+r()**3*53
  stroke(c,Math.abs(x-X)<R*(.7+r())?'#e1c48d85':'#a9c0af3a',.2+r()*.65,x,y,x+L,y+.25)
 }
 }
function animateWater(c,s,sec){
 const {w,B}=s
 c.save()
 for(let i=0;i<68;i++){
  const q=sec*1.8+i*13.4,x=w*.312+Math.sin(i*123)*(.014*w+15)+6*Math.cos(q*.53),y=B+2+i*17%23
  c.globalAlpha=.07+.34*(.5+.5*Math.sin(q))
  stroke(c,'#ffe6ad',.65,x,y,x+8+6*Math.sin(q),y+.15)
 }
 c.restore()
 // A fishing boat on the unencoded water strip.
 if(w>610){
  c.save();c.translate(w*(.412+.086*Math.sin(sec*.13)),B+13+.8*Math.sin(sec*2));c.rotate(.022*Math.sin(sec*2));c.fillStyle='#101f21'
  c.fill(new Path2D('M-27 -3 Q0 1 26 -4 L17 1 Q1 3 -19 1 Z M-12 -1 Q-11 -12 4 -7 L7 -1 Z'))
  stroke(c,'#142021',1,12,-1,11,-9);stroke(c,'#142021',.8,9,-8,24,3)
  stroke(c,'#e1c18d',.9,8,-9,14,-10);stroke(c,'#d2aa6d',2,1,-5,1,-2);c.restore()
 }
}
function build(data,w,h,d){
 const M=w<600?18:32,S=w-2*M,B=h-Math.min(76,h*.24),H=(B-28)*.84
 const f=profiles(data,H),x=i=>M+S*i/28,y=(i,k)=>B-sample(f,i,k)
 const bg=sheet(w,h,d);sky(bg,w,h,B,M)
 bg.textAlign='center';bg.font='14px Georgia, "Noto Serif CJK SC",serif';bg.fillStyle='#eee7d3'
 for(let i=0;i<=28;i++){
  const major=i%(w<600?7:4)===0
  stroke(bg,major?'#cfb784':'#95a49599',.7,x(i),B+31,x(i),B+(major?39:34))
  if(major)bg.fillText(year(i*200-3600),Math.max(28,Math.min(w-26,x(i))),B+59)
 }
 const layers=[],N=Math.ceil(S*1.4)
 for(let k=0;k<9;k++){
  const height=Math.max(...f.map(row=>row[k+1]))
  if(!f.some(row=>row[k+1]>row[k]))continue
  const top=Math.floor(B-height-2),a=sheet(w,B-top+2,d)
  a.translate(0,-top)
  const path=new Path2D()
  for(let i=0;i<=N;i++)path.lineTo(x(i*28/N),y(i*28/N,k+1))
  for(let i=N;i>=0;i--)path.lineTo(x(i*28/N),y(i*28/N,k))
  path.closePath();a.clip(path)
  a.fillStyle=tones[k];a.fillRect(0,0,w,B)
  if(brush.naturalWidth){
   const size=Math.max(290,H*1.34)
   a.globalCompositeOperation='luminosity';a.globalAlpha=.79
   for(let i=0;i*size<w+size*.35;i++){
    a.save();a.translate((i-.35)*size+(i%2?size:0),B-size);a.scale(i%2?-1:1,1)
    a.drawImage(brush,0,0,size+.5,size);a.restore()
   }
   a.globalCompositeOperation='soft-light';a.globalAlpha=.65
   a.drawImage(brush,0,0,w,B)
  }
  if(brush.naturalWidth){
   a.globalCompositeOperation='overlay';a.globalAlpha=.57
   a.drawImage(brush,0,0,w,B)
  }
  a.globalAlpha=1;a.globalCompositeOperation='source-over'
  const haze=a.createLinearGradient(0,0,0,B)
  haze.addColorStop(0,'#a4dfe825');haze.addColorStop(.7,'#16334618');haze.addColorStop(1,'#0b222b84')
  a.fillStyle=haze;a.fillRect(0,0,w,B)
  const edge=new Path2D()
  let pen=false
  for(let i=0;i<=N;i++){
   const u=i*28/N,v=y(u,k+1)
   if(y(u,k)-v<.8||v-y(u,9)<.65){pen=false;continue}
   edge[pen?'lineTo':'moveTo'](x(u),v);pen=true
  }
  layers.push({img:a.canvas,top,k,edge})
 }
 // Break the mountain reflection into horizontal glints only within water.
 const water=sheet(w,26,1),rand=random(24),bank=sheet(w,80,1)
 for(const l of layers)bank.drawImage(l.img,0,80+l.top-B,w,B-l.top+2)
 for(let j=0;j<24;j++){
  const drift=(rand()-.5)*(5+j*.95)
  water.globalAlpha=(1-j/24)*.36
  water.drawImage(bank.canvas,0,79-j*3,w,1,drift,j,w,1)

 }
 const ridge=new Path2D()
 for(let i=0;i<=N;i++){
  const p=i*28/N,v=y(p,9)
  ridge[B-v<1?'moveTo':'lineTo'](x(p),v)
 }
 return {water:water.canvas,bg:bg.canvas,layers,ridge,w,h,B,M,S,x,y,data}
}
export function progress(t,k){
 return {pigment:ease((t-192*k)/1680),contour:ease((t-192*k-100)/1680)}
}
const lengthMs=3740
function labels(c,s,t,active){
 const {w,x,y,data,h}=s
 if(h<295||!data.dated)return
 const indices=data.totals.map((v,i)=>i).filter(i=>data.totals[i]>0&&data.totals[i]>=(data.totals[i-1]||0)&&data.totals[i]>(data.totals[i+1]||0)).sort((i,j)=>data.totals[j]-data.totals[i])
 const placed=[]
 for(const i of indices){
  const u=Math.max(w<600?77:110,Math.min(w-77,x(i))),v=y(i,9)
  if(placed.some(([a,b])=>Math.abs(a-u)<153&&Math.abs(b-v)<92))continue
  if(placed.length>0&&(data.totals[i]<data.totals[data.peak]*.08||w<620))continue
  if(placed.length>=3)break
  const top=Math.max(19,v-55)
  c.save();c.globalAlpha=ease((t-2940-placed.length*155)/460)
  c.textAlign='center';c.shadowColor='#09181e';c.shadowBlur=5
  c.font='14px Georgia, "Noto Serif CJK SC", serif';c.fillStyle='#f6f2de';c.fillText(period(i),u,top)
  c.font='bold 19px Georgia, "Noto Serif CJK SC", serif';c.fillStyle='#ffe1a1'
  c.fillText(data.totals[i].toLocaleString()+' 件',u,top+23)
  stroke(c,'#f4daa9',.65,u,top+30,x(i),v-5)
  c.beginPath();c.arc(x(i),v,2.25,0,7);c.fill();c.restore();placed.push([u,v])
 }
}
function draw(c,s,t,active){
 if(t>=lengthMs){
  if(!s.still||s.still.active!==active){
   const tmp=sheet(s.w,s.h,s.d||1)
   compose(tmp,s,lengthMs,active);s.still={img:tmp.canvas,active}
  }
  c.drawImage(s.still.img,0,0,s.w,s.h)
 }else compose(c,s,t,active)
 animateWater(c,s,t/1000)
}
function compose(c,s,t,active){
 const {w,h,B,bg,layers,M,S,ridge}=s
 c.drawImage(bg,0,0,w,h)
 for(const {top,img,k} of layers){
  const p=progress(t,k).pigment
  if(!p)continue
  c.save()
  c.globalAlpha=active<0||active===k?1:.21
  c.beginPath();c.rect(0,0,M+S*p+1,B+1);c.clip()
  c.drawImage(img,0,top,w,B-top+2);c.restore()
 }
 for(const {edge,k} of layers){
  c.save();c.beginPath();c.rect(0,0,M+S*progress(t,k).contour,B);c.clip()
  c.strokeStyle=active<0?'#fff0c9df':active===k||k===active-1?'#fff5d5':'#deceb13d'
  c.lineWidth=.52;c.stroke(edge);c.restore()
 }
 c.save();c.globalAlpha=active<0?ease((t-2360)/820):0;c.drawImage(s.water,0,B,w,26);c.restore()
 c.save();c.beginPath();c.rect(0,0,M+S*ease((t-1120)/2100),B);c.clip()
 c.strokeStyle=active<0?'#ffe4a8':'#e4c98b55';c.lineWidth=.68;c.stroke(ridge);c.restore();labels(c,s,t,active)
}
export function createScroll(){
 const media=matchMedia('(prefers-reduced-motion: reduce)')
 let s,frame,prev,records,museum,active,ctx,time,last,running,blend=0
 function paint(){
  draw(ctx,s,time,active)
  if(prev){
   ctx.save();ctx.globalAlpha=1-ease(blend/520);ctx.drawImage(prev,0,0,s.w,s.h);ctx.restore()
   if(blend>=520)prev=null
  }
 }
 function tick(now){
  if(document.hidden){last=now;frame=requestAnimationFrame(tick);return}
  const dt=Math.max(0,now-last)
  if(time<lengthMs||prev||dt>=32){last=now;time+=Math.min(dt,80);blend+=dt;paint()}
  if(running)frame=requestAnimationFrame(tick)
 }
 function play(run){
  cancelAnimationFrame(frame);running=run
  if(!s)return
  if(media.matches){time=lengthMs;prev=null;paint();return}
  if(run){last=performance.now();frame=requestAnimationFrame(tick)}
 }
 function reduce(){play(running)}
 function stop(){running=false;cancelAnimationFrame(frame);s=prev=ctx=records=null;media.removeEventListener?.('change',reduce)}
 function render(c,overlay,w,h,rows,m,a,run,scope){
  if(w<70||h<150){stop();return null}
  loadBrush()
  const d=Math.min(2,c.canvas.width/w),changed=s&&(museum!==m||records!==rows)
  if(!s){media.addEventListener('change',reduce);time=run&&!media.matches?0:lengthMs}
  if(changed){
   if(run&&!media.matches){
    const tmp=sheet(w,h,d);draw(tmp,s,time,active);prev=tmp.canvas;blend=0
   }else prev=null
   time=lengthMs
  }
  if(!s||changed||w!==s.w||h!==s.h||s.d!==d){
   s=build(chronology(rows,m),w,h,d);s.d=d
   if(!brush.naturalWidth){
    const current=s
    brush.decode().then(()=>{if(current===s){s=build(s.data,w,h,d);s.d=d;paint()}}).catch(()=>{})
   }
  }
  ctx=c;records=rows;museum=m;active=a
  const {data,M,S,x,y,B}=s
  scope.textContent=(a>=0?'高亮'+groups[a]+'，峰值仍计所选馆全部材质 · ':'')+(m<0?'全馆':'单馆')+' · 年代可用 '+data.dated+' 件，缺失或超界 '+data.missing+' 件 · 灰层为材质缺失 '+data.unknown+' 件 · 山高按件数平方根自适应，色层按当期占比分配'
  overlay.clearRect(0,0,w,h);paint();play(run)
  return px=>{
   overlay.clearRect(0,0,w,h)
   const i=Math.round((px-M)*28/S)
   if(i<0||i>28)return
   stroke(overlay,'#ecd6a2bb',.85,x(i),16,x(i),B+39)
   overlay.fillStyle='#ffe3a9';overlay.beginPath();overlay.arc(x(i),y(i,9),3,0,7);overlay.fill()
   return [period(i)+' · '+data.totals[i]+' 件'+data.rows[i].map((n,k)=>n?'\n'+(groups[k]??'材质缺失')+'　'+n+' 件  '+(100*n/data.totals[i]).toFixed(1)+'%':'').join(''),i]
  }
 }
 return {stop,render,play}
}

// Keep the query cursor separate from the animation and the filtered records.
export function scrollCursor(canvas,overlay,hint,onLock=()=>{}){
 let probe,locked=false,index=0
 function clear(){
  if(locked)onLock(-1)
  locked=false;hint.hidden=true
  overlay.clearRect(0,0,canvas.width,canvas.height)
 }
 function show(x){
  const hit=probe?.(x)
  if(!hit)return clear()
  index=hit[1];hint.hidden=false
  if(locked)onLock(index)
  hint.textContent=hit[0]+(locked?'\n已锁定 · 再点一次解除':'')
  const width=canvas.clientWidth
  hint.style.left=Math.max(0,x+hint.offsetWidth+15>width?x-hint.offsetWidth-12:x+12)+'px'
  hint.style.top=Math.max(0,Math.min(34,canvas.clientHeight-hint.offsetHeight))+'px'
 }
 function key(e){
  if(e.key==='Escape')return clear()
  if(!['ArrowLeft','ArrowRight','Enter'].includes(e.key))return
  e.preventDefault()
  if(e.key==='Enter'){locked=!locked;if(!locked)onLock(-1)}
  const w=canvas.clientWidth,m=w<600?18:32
  index=Math.min(28,Math.max(0,index+(e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0)))
  show(m+(w-2*m)*index/28)
 }
 function set(next,selected=-1){
  probe=next;locked=false
  canvas.onkeydown=next?key:null
  canvas.onblur=next?()=>{if(!locked)clear()}:null
  if(next){
   canvas.tabIndex=0
   if(selected>=0){
     const w=canvas.clientWidth,m=w<600?18:32
     locked=true
     show(m+(w-2*m)*selected/28)
   }
   canvas.setAttribute('aria-label','年代山水图，左右方向键查年代，回车锁定，Escape 解除')
  }else{
   canvas.removeAttribute('tabindex');canvas.removeAttribute('aria-label')
  }
 }
 return {set,leave(){if(!locked)clear()},inspect(e,click){
  if(click && locked)return clear()
  if(locked || (!click && e.pointerType==='touch'))return
  locked=click;show(e.offsetX)
 }}
}
