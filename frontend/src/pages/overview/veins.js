import { TAU, clamp01, ease, timing } from './orbit.js'

const step=TAU/8, span=step-.04


// One angular partition for both the arc and all of its brush endpoints.
export function sectors(rows) {
  const counts=Array.from({length:8},()=>Array(8).fill(0))
  for(const [museum,k] of rows) if(k>=0) counts[museum][k]++
  return counts.map((bins,i)=>{
    const total=bins.reduce((a,b)=>a+b,0)
    let offset=0
    return bins.flatMap((count,k)=>{
      if(!count)return []
      const lo=span*(offset/total-.5)
      offset+=count
      const hi=span*(offset/total-.5)
      const n=Math.max(1,Math.round(150*count/total))
      const tips=Array.from({length:n},(_,j)=>lo+(hi-lo)*(j+.5)/n)
      return [{i,k,count,lo,hi,tips}]
    })
  })
}

function hue(color,saturation,light) {
  const rgb=color.slice(1).match(/../g).map(v=>parseInt(v,16))
  const gray=rgb[0]*.26+rgb[1]*.62+rgb[2]*.12
  return 'rgb('+rgb.map(v=>Math.round((gray+(v-gray)*saturation)*light)).join(' ')+')'
}

// Exact leading subcurve of a cubic Bézier. The brush slows at the silk border.
function stroke(c,a,t) {
  const x=.255*Math.cos(a), y=.255*Math.sin(a)
  const u=1-t, p=u*u*u, q=3*u*u*t, r=3*u*t*t, s=t*t*t
  const ex=.802*Math.cos(a), ey=.802*Math.sin(a)
  c.beginPath()
  c.moveTo(x,y)
  c.bezierCurveTo(u*x+t*.37,u*y+t*a*1.14,
    u*u*x+2*u*t*.37+t*t*.61,u*u*y+2*u*t*a*1.14+t*t*a*.94,
    p*x+q*.37+r*.61+s*ex,p*y+q*a*1.14+r*a*.94+s*ey)
  c.stroke()
}

export function createVeins(){
  let target=-1, start=0, duration=0, ink=0, fromInk=0, breath=0
  const lanes=Array.from({length:8},()=>({alpha:0,growth:0,from:0,base:0}))
  function choose(next,reduced){
    if(target===next)return
    duration=reduced?0:next<0?310:target<0?timing.first:timing.short
    target=next
    start=performance.now()
    fromInk=ink
    breath=0
    lanes.forEach(l=>{
      if(l.alpha===0) l.growth=0
      l.base=l.growth
      l.from=l.alpha
    })
  }
  function update(now,running){
    const t=duration?clamp01((now-start)/duration):1
    const fade=ease(clamp01(t/(target<0?1:.38)))
    ink=fromInk+((target<0?0:1)-fromInk)*fade
    lanes.forEach((l,k)=>{
      const active=k===target
      l.alpha=l.from+((active?1:0)-l.from)*fade
      if(active) l.growth=l.base+(1-l.base)*clamp01((t-.19)/.81)
    })
    const rest=start+duration+(duration===timing.first?930:timing.bloom)
    if(running && duration && now>rest)breath=.038*Math.sin((now-rest)*TAU/5000)
    return ink
  }
  function draw(c,parts,colors,museum){
    c.save()
    c.lineCap='round'
    for(const group of parts){
      for(const {i,k,lo,hi,tips} of group){
        const l=lanes[k]
        if(!l.alpha) continue
        c.save()
        c.rotate(i*step-Math.PI/2)
        const alpha=l.alpha*(museum<0||museum===i?1:.17)
        const color=hue(k===0?'#edc786':colors[k],1,(k===0?1:1.28)*(1+(k===target?breath:0)))
        c.strokeStyle=color
        const width=Math.min(.0045,(hi-lo)*.8/tips.length)
        let arrival=0
        tips.forEach((a,j)=>{
          const delay=.105*i/7+.135*j/tips.length+.025*Math.sin(j*1.7+i)**2
          const t=ease(clamp01((l.growth-delay)/.735))
          if(t<=0)return
          arrival=Math.max(arrival,t)
          c.globalAlpha=alpha*(.64+.13*Math.cos(j*1.34))
          c.lineWidth=width*(.75+.25*Math.sin(Math.PI*t))
          stroke(c,a,t)
        })
        if(arrival>.94){
          c.globalAlpha=alpha*ease((arrival-.94)/.06)
          c.lineCap='butt'
          c.lineWidth=.024
          c.beginPath();c.arc(0,0,.802,lo,hi);c.stroke()
        }
        c.restore()
      }
    }
    c.restore()
  }
  return {choose,update,draw}
}

export function muted(color){return hue(color,.42,.74)}

// Keep the folded, translucent return stroke inside each leaf.
export function drawUnderlay(c,parts,colors){
  c.save()
  c.globalAlpha*=.29
  for(const {lo,hi,k,tips} of parts){
    c.strokeStyle=muted(colors[k])
    c.lineWidth=Math.min(.0027,(hi-lo)*.8/tips.length)
    for(const a of tips){
      stroke(c,a,1)
      c.beginPath()
      c.moveTo(.802*Math.cos(a),.802*Math.sin(a))
      c.bezierCurveTo(.68,-a*.18,.5,-a*.41,.255,a*.19)
      c.stroke()
    }
  }
  c.restore()
}
