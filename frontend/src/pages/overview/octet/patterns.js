// Canvas texture sampling, stitches and ten-second cycle from Interlace-Octet.
import { W,H,X,R,Y,museums,path,crossing,clamp,ease } from './geometry.js'

const { sin,cos,PI } = Math
export { prepare, draw, surface, plaque, text }
const muted=true
const pigments=[
[[22,38,43],[81,113,114],[224,214,181]],
[[60,40,39],[147,87,74],[226,206,169]],
[[30,51,56],[69,111,107],[203,187,143]],
[[22,32,53],[75,98,127],[187,199,197]],
[[21,23,24],[142,112,65],[223,194,131]],
[[36,58,53],[86,120,104],[193,202,168]],
[[87,45,28],[182,88,44],[243,197,126]],
[[48,37,52],[121,96,110],[207,177,163]]]
function surface(w=W,h=H){let v=document.createElement('canvas');v.width=w;v.height=h;return v.getContext('2d')}
function text(c,t,x,y,size,color){c.fillStyle=color;c.font=size+'px Georgia,"Noto Serif CJK SC",SimSun,serif';c.textAlign='center';c.fillText(t,x,y)}
function grad(c,y,h,arr){let g=c.createLinearGradient(0,y,0,y+h);arr.forEach((v,i)=>g.addColorStop(i/(arr.length-1),v));return g}

function plaque(c,x,y,label,on){
 const side=x<W/2?1:-1
 c.save();c.translate(x,y)
 c.beginPath();for(const [u,v] of [[-89,-28],[70,-28],[96,-12],[96,12],[70,28],[-89,28]])c.lineTo(side*u,v)
 c.closePath();c.fillStyle=on?'#993f31':muted?'#d7c9ae':'#e3cea4';c.fill()
 c.save();c.clip()
 for(let k=-30;k<32;k+=3){
 c.fillStyle='#80513312';c.fillRect(-90,k,180,.6)
 }
 for(let j=0;j<3;j++){
 c.beginPath();c.moveTo((58+6*j)*side,-28);c.lineTo((82+6*j)*side,0);c.lineTo((58+6*j)*side,28);c.strokeStyle=on?'#f1dfae':'#9f663a';c.lineWidth=j===1?1.8:.6;c.stroke()
 }
 c.restore()
 c.fillStyle=on?'#f4e1b9':'#9b5036';c.fillRect(-side*81,-21,side*2.4,42)
 text(c,label,-side*6,8,label==='V&A'?25:21,on?'#f6e6c8':'#322b28');c.restore()
}
function ground(){
 const c=surface(),img=c.createImageData(W,H)
 let seed=42
 for(let i=0;i<W*H;i++){
  const x=i%W,y=Math.floor(i/W),v=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const l=(v-.5)*10+sin(y*2.6)*1.6+cos(x*2.1)*1.4+11*sin(x/W*PI)*sin(y/H*PI)
  img.data.set([22+l,29+l,32+l,255],i*4)
 }
 c.putImageData(img,0,0)
 text(c,'八 馆 织 珍',780,58,39,'#ebd1a3')
 text(c,'收 藏 机 构',116,55,16,'#c9ad82');text(c,'材 质 分 组',1444,55,16,'#c9ad82')
 for(const x of [602,958]){
  c.fillStyle='#aa8252';c.fillRect(x-54,43,108,.85);c.save();c.translate(x,43);c.rotate(PI/4);c.fillRect(-3,-3,6,6);c.restore()
 }
 return c.canvas
}
let depth,along
const radii=[3,6.5,10,13.5,17.5]
let periodSun,tile
function ribbon(i,src){
 const c=surface(),img=c.createImageData(W,H),d=img.data
 const [u,v]=cuts[i],th=(v-u)*src.height,sw=src.width,ys=[],m=[],arc=[0]
 for(let x=0;x<W;x++){ys.push(path(i,x));m.push((path(i,x+1)-path(i,x-1))/2);if(x)arc.push(arc[x-1]+Math.hypot(1,m[x]))}
 for(let x=X;x<=R;x++)for(let y=Math.floor(ys[x]-46);y<ys[x]+46;y++){
  let t=x
  for(let j=0;j<5;j++){
   const a=Math.round(t),s=m[a];t+=((x-t)+(y-ys[a]-(t-a)*s)*s)/(1+s*s)
  }
  const a=Math.round(t),s=m[a],z=((y-ys[a])-(x-a)*s)/Math.hypot(1,s),b=Math.abs(z)
  if(b>28)continue
  const l=arc[a]+(t-a)*Math.hypot(1,s)
  const tx=Math.floor((l*th/52)%sw),ty=Math.floor(src.height*u+clamp(z/52+.5)*th),idx=(ty*sw+tx)*4
  let k=(y*W+x)*4
  {const offset=(i<4?0:1)*W*H+(k>>2);depth[offset]=z;along[offset]=l;}if(i===6)tile=periodSun=sw*52/th/8;const shade=.97+.018*cos(l*.023+i)+.014*sin(3*z)-.055*Math.abs(s)
  const edge=b>26.7?[44,37,29]:b>25.5?[210,178,121]:b>24.8?[119,84,51]:null
  for(let j=0;j<3;j++)d[k+j]=(edge?edge[j]:src.data[idx+j])*shade
  if(i===4&&!edge){
   let bright=0
   for(let row=-1;row<=3;row++){
    const dx=((l+18*(row%2)+540)%36)-18,dy=z+22-row*15
    if(dy>0)continue
    const rad=Math.hypot(dx,dy)
    if(rad>19)continue
    bright=0
    for(const radius of [3,6.5,10,13.5,17.5])bright=Math.max(bright,clamp(1.16-Math.abs(rad-radius)))
   }
   for(let ch=0;ch<3;ch++)d[k+ch]=[24,24,23][ch]+bright*[199,151,74][ch]
  }
  if(!edge&&i!==4){
   const u=tx/src.width*1200,v=ty/src.height*600-75*i
   const x0=(u+600)%150-75
   const high=d[k]+d[k+1]+d[k+2]>425
   const rad=Math.hypot(x0,v-40)
   const a=Math.atan2(v-40,x0)
   let b0=0
   if(i===0){
    if(high&&v<48)b0=Math.abs(sin((u+.52*v)*.38))<.31?.41:0
    if(!high&&Math.abs(sin(v*.22+u*.025))<.12)b0=.29
   }
   if(i===1){
    if(high&&v<31)b0=Math.abs(sin(a*16))<.34?.8:0
    if(!high&&v>21&&Math.abs(x0)<42){
     const r=Math.hypot(x0,v-47),f=Math.atan2(v-47,x0)
     b0=Math.abs(r-13)<1||r<3||r<18&&Math.abs(sin(6*f))<.19?.82:0
    }
   }
   if(i===2)b0=high?((u+v)%6<1.5?.42:0):Math.abs(sin(u*.51)*cos(v*.5))>.93?.43:0
   if(i===3)b0=high&&u%6<2&&v%8<4?.73:!high&&Math.abs(sin(.22*u)*cos(.26*v))>.96?.95:0
   if(i===5)b0=high?Math.abs(sin(.52*u+v*.44))<.3?.41:0:Math.abs(sin(u*.14)*cos(v*.17))>.96?.65:0
   if(i===6){
    const r=Math.hypot(x0-10,v-18)
    b0=r>13&&r<22&&Math.abs(sin(12*Math.atan2(v-18,x0-10)))<.23?.83:v>44&&Math.abs(sin(v*.65+6*sin(u*.042)))<.29?.48:0
   }
   if(i===7){
    const e=Math.abs((u+1)%75-37.5)/37.5+Math.abs(v-33)/35
    b0=Math.abs(e-.73)<.046||Math.abs(e-.46)<.05||e<.13?.83:high&&(u+v)%5<1?.26:0
   }
   for(let j=0;j<3;j++)d[k+j]=d[k+j]*(1-b0)+b0*(high?[60,41,36]:[247,206,128])[j]
  }
  if(b>22.3&&b<24.6&&!edge&&l%7<3){d[k]=230;d[k+1]=201;d[k+2]=144}
  if(muted){
   const luma=(d[k]*.26+d[k+1]*.62+d[k+2]*.12)/255
   const ramp=pigments[i], t=Math.min(1,Math.max(0,(luma-.045)*1.11))*2
   const ix=t>=1?1:0,r=t-ix
   const amount=[.72,.36,.74,.83,.18,.75,.58,.84][i]
   for(let j=0;j<3;j++)d[k+j]=d[k+j]*(1-amount)+amount*(ramp[ix][j]*(1-r)+ramp[ix+1][j]*r)
  }
  if(muted){
    const lum=.26*d[k]+.62*d[k+1]+.12*d[k+2]
    const sat=[.74,.97,.77,.7,.93,.72,.94,.7][i]
    for(let j=0;j<3;j++)d[k+j]=lum+(d[k+j]-lum)*sat
   }
   d[k+3]=255*clamp(28-b)
 }
 c.putImageData(img,0,0)
 const layer=surface()
 layer.shadowColor='#070504d9';layer.shadowBlur=6;layer.shadowOffsetY=4;layer.drawImage(c.canvas,0,0)
 return layer.canvas
}
function prepare(atlas){
 depth??=new Float32Array(W*H*2)
 along??=new Float32Array(W*H*2)
 const c=surface(atlas.width,atlas.height);c.drawImage(atlas,0,0)
 const src=c.getImageData(0,0,atlas.width,atlas.height)
 return {bg:ground(),layers:museums.map((_,i)=>ribbon(i,src))}
}
function weave(c,s,time,focus=-1){
 c.drawImage(s.bg,0,0)
 const paint=i=>{
  const w=Math.floor(X+(R-X)*ease((time-.11*i)/2.8))
  c.save();c.globalAlpha=focus<0||focus===i?1:.21
  c.drawImage(s.layers[i],0,0,w,H,0,0,w,H);c.restore()
 }
 for(let i=0;i<8;i++)paint(i)
 for(let i=0;i<4;i++)for(let j=0;j<4;j++)if((i+j)%2===0){
  const [x,y]=crossing(i,j);c.save();c.translate(x,y);c.rotate(PI/4)
  c.beginPath();c.rect(-54,-53,108,106);c.clip();c.rotate(-PI/4);c.translate(-x,-y)
  paint(i);c.restore()
 }
 if(focus>=0)paint(focus)
 for(let i=0;i<8;i++){
  plaque(c,116,Y(i),'' ,false)
  plaque(c,W-116,Y(i),'' ,false)
 }
}

const cuts=Array.from({length:8},(_,i)=>[(75*i+1)/600,(75*i+74)/600])
function draw(c,s,time,focus=-1){
 if(time<3.6){weave(c,s,time,focus);return}
 if(s.focus!==focus){
  s.focus=focus
  weave(c,s,4,focus)
  s.base=c.getImageData(0,0,W,H)
  s.out=c.createImageData(W,H)
  s.rows=[]
  for(let x=210;x<1350;x++){
   const arr=[]
   for(let i=0;i<8;i++){
    if(focus>=0&&focus!==i)continue
    const y=path(i,x),m=(path(i,x+1)-path(i,x-1))/2,scale=Math.hypot(1,m),pts=[]
    for(let v=Math.ceil(y-26*scale);v<y+26*scale;v++){
     if(focus<0){
      let hidden=false
      for(let j=i<4?4:0;j<(i<4?8:4);j++){
       if((i+j)%2!==(i<4?1:0))continue
       if(Math.abs(path(j,x)-v)<29*Math.hypot(1,(path(j,x+1)-path(j,x-1))/2)){hidden=true;break}
      }
      if(hidden)continue
     }
     pts.push((v*W+x)*4)
    }
    arr.push([i,pts])
   }
   s.rows.push(arr)
  }
 }
 const d=s.out.data,b=s.base.data;d.set(b)
 const order=[3,6,0,4,1,7,5,2]
 const t=time-3.6
 const phase=t*PI/5
 for(let u=0;u<s.rows.length;u++)for(const [i,pts] of s.rows[u]){
  const at=focus<0?((t-order[i]*1.25+10)%10)/3.3:((t*3)%10)/3.3
  const dx=u-(-180+1500*at)
  const f=ease(1-Math.abs(dx)/180),glow=Math.exp(-dx*dx/1650)

  const tide=sin(phase*2-u*.022)*2.7
  for(const p of pts){
   let rr=b[p],gg=b[p+1],bb=b[p+2]
   const idx=(i<4?0:1)*W*H+(p>>2),z=depth[idx],l=along[idx]
   if(i===0&&Math.abs(z)<22){
    // A delayed fold travels through the flock. Anchor each beak and the hems.
    const x=l%tile, n=Math.floor(l/tile),beat=phase*5-n*.86
    const fold=(.5-.5*cos(beat))**2*ease((x-28)/17)*ease((92-x)/26)
    const q=z+z*fold*.38*clamp((22-Math.abs(z))/10)-1.7*sin(beat)*ease((22-Math.abs(z))/10)
    const col=Math.round(2*tile+x),row=Math.floor(q),a=q-row
    const k=((122+row)*W+col)*4
    const blend=ease((22-Math.abs(z))/3)*ease((l-210)/16)*ease((1350-u-210)/16)
    rr+=(b[k]*(1-a)+b[k+4*W]*a-rr)*blend
    gg+=(b[k+1]*(1-a)+b[k+4*W+1]*a-gg)*blend
    bb+=(b[k+2]*(1-a)+b[k+4*W+2]*a-bb)*blend
   }
   if(i===1&&Math.abs(z)<22){
    const x=l%tile-tile/2, y=z-6.76, a=phase*2-Math.floor(l/tile)*1.21
    const arc=ease(1-Math.abs(x-48*sin(a))/19)*ease((6-z)/10)*clamp((gg-95)/67)
    const r=Math.sqrt(x*x+y*y),sun=ease(1-r/18)*(.5+.5*cos(a))
    const ray=clamp(1-Math.abs(r-9.25)/1.55)*(.5+.5*cos(6*Math.atan2(y,x)-phase*4))
    const h=arc*.7+sun+ray*.65
    rr+=h*86;gg+=h*67;bb+=h*34
   }
   if(i===2&&Math.abs(z)<21){
    // Follow successive right angles of the key fret.
    const x=l%tile, j=Math.floor(l/tile)
    const dist=x<12?x:x<36?12+Math.abs(z-4)+x-12:x<51?42+x-36+Math.abs(z+5):57+x-51+Math.abs(z-9)
    const h=ease((cos((dist+j*136)*PI/204-phase*3)-.76)/.24)*clamp((rr-98)/62)
    rr+=h*90;gg+=h*79;bb+=h*45
   }
   if(i===5&&Math.abs(z)<21){
    const index=Math.round(l*2/tile),x=l-index*tile/2,y=z-.5
    const a=phase*2+index*.83,sign=index%2?1:-1
    const dx=x-24*cos(a),dy=y-sign*18*sin(a)
    const h=ease(1-(dx*dx+dy*dy)/240)*clamp((gg-82)/54)
    rr+=h*76;gg+=h*83;bb+=h*77
   }
   if(i===4&&Math.abs(z)<21){
    const q=z-tide*clamp((21-Math.abs(z))/6)
    let v=0
    for(let row=-1;row<=3;row++){
     const x=((l+18*(row%2)+540)%36)-18,y=q+22-row*15
     if(y>0)continue
     const rad=Math.sqrt(x*x+y*y)
     if(rad>19)continue
     v=0
     for(const r of radii)v=Math.max(v,clamp(1.16-Math.abs(rad-r)))
    }
    const h=.88+.17*cos(phase*2-u*.022+q*.15)
    rr=24+v*197*h;gg=24+v*151*h;bb=22+v*75*h
   }
   if(i===6&&z<3){
    const x=(l/periodSun%1-.568)*periodSun
    const h=.5+.5*sin(phase*2-Math.floor(l/periodSun)*.9)
    const r=Math.hypot(x,z+13)
    const halo=clamp(1-r/20)*h, ring=clamp(1-Math.abs(r-8-10*h))*sin(h*PI)
    rr+=halo*103+ring*66;gg+=halo*68+ring*49;bb+=halo*23+ring*29
   }
   if(i===3&&Math.abs(z)<21&&bb>80){
    const v=clamp(1.6*sin(phase*2+Math.floor(l/5)*8.3+Math.floor(z/6)*3.2)-.63)
    rr+=v*97;gg+=v*65;bb+=v*16
   }
   if(i===7&&Math.abs(z)<21){
    const v=clamp(1.7*cos(phase*3-l*.039)-.75)*clamp((rr-92)/65)
    rr+=v*42;gg+=v*30;bb+=v*12
   }
   const lum=rr*.28+gg*.6+bb*.12
   d[p]=rr+(rr-lum)*f*.58+rr*f*.17+glow*17
   d[p+1]=gg+(gg-lum)*f*.58+gg*f*.17+glow*17
   d[p+2]=bb+(bb-lum)*f*.58+bb*f*.17+glow*9
  }
 }
 c.putImageData(s.out,0,0)
}
