import { W,H,Y,ease,museums } from './geometry.js'
import { surface,plaque,text } from './patterns.js'
import { groups } from '../orbit.js'
import { branches,start,end,middle,stretch } from './data.js'

function bundle(c,scene,r) {
  const {from,to,width,ids,i}=r
  const curve=(p,d)=>{
    p.moveTo(start,from+d)
    p.bezierCurveTo(start+(end-start)/3,from+d,end-(end-start)/3,to+d,end,to+d)
  }
  c.save()
  c.lineWidth=width+1.5
  c.strokeStyle='#cba467'
  c.beginPath()
  curve(c,0)
  c.stroke()
  // Warp the actual museum textile to fit this bundle, including its two hems.
  const sy=Y((i+4)%8)-26
  for(let x=start;x<end;x++){
    const y=middle(r,x), dy=middle(r,x+1)-y
    c.setTransform(1,dy,0,stretch(r,x),x,y)
    c.drawImage(scene.layers[i],x,sy,1,52,0,-width/2,1.25,width)
  }
  c.resetTransform()
  // Each grouped Main_ID contributes one ordered subpixel thread.
  const pitch=width/ids.length
  c.lineWidth=Math.min(.7,pitch*.65)
  c.strokeStyle='#ffe2a622'
  c.beginPath()
  ids.forEach((_,k)=>curve(c,(k+.5)*pitch-width/2))
  c.stroke()
  c.restore()
}

export function overlay(scene,data,a,b) {
  const c=surface(), links=branches(data,a,b)
  if(a>=0 || b>=0){
    // Follow the visible surface at each over/under crossing.
    const lit=new Set(a>=0?[a]:links.map(r=>r.i))
    const shade=c.createImageData(W,H)
    const pixels=new Uint32Array(shade.data.buffer)
    for (let u=0;u<890;u++) for (const [i,pts] of scene.rows[u]) {
      if(!lit.has(i)) for(const p of pts) pixels[p>>2]=0xac17100b
    }
    c.putImageData(shade,0,0)
    c.drawImage(scene.bg,1100,80,285,644,1100,80,285,644)
    // Gather the full-width warp into the packed threads before they fan out.
    for(let i=0;i<8;i++){
      const y=Y((i+4)%8)
      const width=links.filter(r=>r.i===i).reduce((sum,r)=>sum+r.width,0)
      c.globalAlpha=lit.has(i)?1:.24
      for(let x=1100;x<start;x++){
        const h=56+(width-56)*ease((x-1100)/(start-1100))
        c.drawImage(scene.layers[i],x,y-28,1,56,x,y-h/2,1,h)
      }
    }
    c.globalAlpha=1
    links.forEach(r=>bundle(c,scene,r))
  } else {
    // A shared warp separates the decorative crossings from the material totals.
    c.fillStyle='#1d2728'
    c.fillRect(1310,86,44,632)
    for(let x=1311;x<1354;x+=3){
      c.fillStyle=x%2?'#ccac78aa':'#98754966'
      c.fillRect(x,86,1,632)
    }
    // Interleave one short weft per grouped object at the shared junction.
    // No individual decorative ribbon is paired with a material.
    for(let j=0;j<8;j++){
      const pitch=48/Math.max(1,data.materials[j])
      c.lineWidth=Math.min(.8,pitch*.7)
      c.strokeStyle='#edcf9255'
      c.beginPath()
      let k=0
      for(const row of data.cells) for(let n=0;n<row[j].length;n++){
        const y=Y(j)-24+(k++ + .5)*pitch
        c.moveTo(1310,y)
        c.lineTo(1354,y)
      }
      c.stroke()
      c.fillStyle='#d2ac74'
      for(let y=-24;y<=24;y+=6)c.fillRect(1310,Y(j)+y,48,.9)
    }
  }
  for(let i=0;i<8;i++) {
    if(i===a)plaque(c,116,Y(i),'',true)
    plaque(c,W-116,Y(i),'',i===b)
  }
  if(matchMedia('(max-width:960px)').matches) {
    for(let i=0;i<8;i++){
      text(c,museums[i],107,Y(i)+11,29,i===a?'#fff2d1':'#30271e')
      text(c,groups[i],1453,Y(i)+11,27,i===b?'#fff2d1':'#30271e')
    }
  }
  const note=a>=0 ? museums[a]+' · 占馆内已分组的 '+data.grouped[a]+' 件　｜　未分组 '+(data.totals[a]-data.grouped[a])+' 件'
    : b>=0 ? groups[b]+' · 占该材质全部 '+data.materials[b]+' 件'
    : '织带交错仅作装饰　·　选馆或材质查看真实分布'
  text(c,note,780,774,20,'#d5bd98')
  return {layer:c.canvas,links,a,b}
}
