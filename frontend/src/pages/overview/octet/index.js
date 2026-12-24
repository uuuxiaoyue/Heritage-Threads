import { images } from '../../../resources/images.ts'

import { overlay } from './overlay.js'
import { matrix, percent, start, nearest } from './data.js'
import { groups } from '../orbit.js'
import { W,H,Y,museums,path,ease } from './geometry.js'
import { prepare, draw, surface } from './patterns.js'
const url = new URL('./brocade.webp',import.meta.url).href

export function createOctet(canvas, hint, buttons, select) {
  const ctx = canvas.getContext('2d')
  let scene, frame, loading, id, last, time, running, active
  let source, data, locked, shown, current, previous, since, events
  const cache=new Map()
  let pending, timer, lastDraw
  function cancelPreview() {
    clearTimeout(timer)
    pending=null
  }
  function preview(a,b) {
    if (locked.some(v=>v>=0) || time<3.6) return
    if (pending && pending[0]===a && pending[1]===b) return
    cancelPreview()
    if (shown && shown[0]===a && shown[1]===b) return
    pending=[a,b]
    timer=setTimeout(()=>{
      pending=null
      if(active) show(a,b)
    }, a<0 && b<0 ? 175 : 90)
  }
  const number=n=>n.toLocaleString('en-US')
  function show(a,b) {
    if (!scene || (shown && shown[0]===a && shown[1]===b)) return
    shown=[a,b]
    if (a>=0 || b>=0) time=Math.max(time,3.6)
    if (!current || time!==lastDraw) draw(frame, scene, time)
    previous=running && current && (current.a!==a || current.b!==b) ? current:null
    const key=[a,b,matchMedia('(max-width:960px)').matches].join('/')
    current=cache.get(key) ?? overlay(scene,data,a,b)
    cache.delete(key)
    cache.set(key,current)
    if(cache.size>4) cache.delete(cache.keys().next().value)
    since=performance.now()
    for (const [el,j,i] of buttons) {
      const label=(j?groups:museums)[i]
      const total=j?data.grouped[a]:data.materials[b]
      const n=j ? (a<0?data.materials[i]:data.cells[a][i].length)
                : (b<0?data.totals[i]:data.cells[i][b].length)
      const value=number(n)+(total===undefined?'':' · '+percent(n,total))
      el.firstChild.nodeValue=label
      el.lastChild.textContent=value
      el.setAttribute('aria-label',label+' '+value)
      el.setAttribute('aria-pressed',String(locked[j]===i))
      el.dataset.lit=String(shown[j]===i)
      el.style.top=(Y(i)-28)/H*100+'%'
    }
    paint(false)
  }
  function choose(j,i) {
    if (locked[j]===i) select(-1,-1)
    else select(j?-1:i,j?i:-1)
  }
  function leave() {
    cancelPreview()
    hint.hidden=true
    if (active) show(...locked)
  }
  function inspect(ev,click) {
    if (!current || (!click && (ev.pointerType==='touch' || time<3.6))) return
    const x=ev.offsetX*W/canvas.clientWidth, y=ev.offsetY*H/canvas.clientHeight
    hint.hidden=true
    if (x>=start && x<1350) {
      cancelPreview()
      const tolerance=(ev.pointerType==='touch'?8:3)*W/canvas.clientWidth
      const r=nearest(current.links,x,y,tolerance)
      if (r) {
        if (click) return select(r.i,r.j)
        const base=shown[0]>=0?'馆内已分组':'该材质'
        hint.textContent=museums[r.i]+' × '+groups[r.j]+'　'+r.ids.length+' 件\n占'+base+' '+r.total+' 件的 '+percent(r.ids.length,r.total)
        hint.hidden=false
        hint.style.left=Math.max(0,Math.min(canvas.clientWidth-hint.offsetWidth,ev.offsetX+6))+'px'
        hint.style.top=Math.max(0,ev.offsetY-hint.offsetHeight-8)+'px'
        return
      }
    }
    if(x<210 || x>=1350) {
      const j=Number(x>=1350), i=Math.round((y-122)/80)
      if(i>=0 && i<8 && Math.abs(Y(i)-y)<28 && x>27 && x<W-27) {
        if(click) choose(j,i)
        else preview(j?-1:i,j?i:-1)
        return
      }
    }
    const hits=x<210||x>=start?[]:museums.map((_,i)=>i).filter(i=>
      Math.abs(path(i,x)-y)<28*Math.hypot(1,(path(i,x+1)-path(i,x-1))/2))
    const i=hits.length===2?hits[(hits[0]+hits[1])%2]:hits[0]
    if(click) return i===undefined?select(-1,-1):choose(0,i)
    if(x<start) preview(i??-1,-1)
  }
  function bind() {
    events=new AbortController()
    const opts={signal:events.signal}
    for(const [el,j,i] of buttons) {
      const name=el.firstChild.nodeValue
      events.signal.addEventListener('abort',()=>{
        el.firstChild.nodeValue=name
        el.removeAttribute('aria-label')
        el.removeAttribute('aria-pressed')
        delete el.dataset.lit
      })
      el.addEventListener('pointerenter',e=>{
        hint.hidden=true
        if(e.pointerType!=='touch') preview(j?-1:i,j?i:-1)
      },opts)
    }
    canvas.parentElement.addEventListener('pointerleave',leave,opts)
    canvas.parentElement.addEventListener('keydown',e=>{
      if(e.key==='Escape') select(-1,-1)
    },opts)
  }
  function paint(update=true) {
    if(update) draw(frame, scene, time)
    lastDraw=time
    ctx.save()
    ctx.resetTransform()
    ctx.drawImage(frame.canvas, 0, 0, canvas.width, canvas.height)
    const mix=previous?ease((performance.now()-since)/300):1
    if (mix<1) {
      ctx.globalAlpha=1-mix
      ctx.drawImage(previous.layer,0,0,canvas.width,canvas.height)
    } else previous=null
    ctx.globalAlpha=mix
    ctx.drawImage(current.layer,0,0,canvas.width,canvas.height)
    ctx.restore()
  }
  function tick(now) {
    if (now-last >= 30) {
      time += Math.min(100,now-last)/1000
      if (time>=13.6) time-=10
      last=now
      paint()
    }
    id=requestAnimationFrame(tick)
  }
  function play(value) {
    running=value
    if(!running && previous) { previous=null; paint(false) }
    cancelAnimationFrame(id)
    last=performance.now()
    if (running && active && scene) id=requestAnimationFrame(tick)
  }
  async function render(rows,a,b,run) {
    cancelPreview()
    if (!active) time=run ? 0 : 3.6
    if (!active) bind()
    if (rows!==source) { source=rows; data=matrix(rows); cache.clear() }
    locked=[a,b]
    shown=null
    active=true
    running=run
    if (!scene) {
      if (loading) return
      const request=loading=new AbortController()
      try {
        const bitmap=await createImageBitmap(await images.load(url,request.signal))
        if (!request.signal.aborted) {
          frame=surface(W,H)
          scene=prepare(bitmap)
        }
        bitmap.close()
        if (request.signal.aborted) return
      } catch(error) {
        if (!request.signal.aborted) {
          hint.hidden=false
          hint.textContent='织锦图集加载失败，请重新进入'
          console.error(error)
        }
        return
      } finally {
        if (request===loading) loading=null
      }
    }
    show(...locked)
    play(running)
  }
  function stop() {
    cancelPreview()
    cache.clear()
    events?.abort()
    events=null
    current=previous=shown=null
    active=false
    loading?.abort()
    loading=null
    cancelAnimationFrame(id)
  }
  return { render, play, stop, choose, inspect }
}
