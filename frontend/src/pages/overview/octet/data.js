import { museums, Y, ease } from './geometry.js'
import { groups } from '../orbit.js'

// Rows have already been validated and deduplicated by overviewRows.
export function matrix(rows) {
  const cells=museums.map(()=>groups.map(()=>[]))
  const totals=museums.map(()=>0), grouped=totals.slice(), materials=groups.map(()=>0)
  for (const [i,j,id] of rows) {
    totals[i]++
    if (j<0) continue
    cells[i][j].push(String(id))
    grouped[i]++
    materials[j]++
  }
  return { cells, totals, grouped, materials }
}
export const start=1150, end=1360
export const percent=(n,total)=>total ? (100*n/total).toFixed(1)+'%' : '—'

// Pack branches in destination order. Keep a hairline for very small collections.
export function branches(data,a,b) {
  if (a<0 && b<0) return []
  const total=a>=0 ? data.grouped[a] : data.materials[b]
  const list=[]
  for (let k=0;k<8;k++) {
    const i=a>=0?a:(k+4)%8, j=a>=0?k:b
    const ids=data.cells[i][j]
    if (!ids.length || (b>=0 && j!==b)) continue
    const width=2+36*ids.length/total
    list.push({i,j,ids,width,total})
  }
  let offset=-list.reduce((n,r)=>n+r.width,0)/2
  for (const r of list) {
    const center=offset+r.width/2
    r.from=Y((r.i+4)%8)+(a>=0?center:0)
    r.to=Y(r.j)+(a<0?center:0)
    offset+=r.width
  }
  return list
}
export function middle(r,x) {
  return r.from+(r.to-r.from)*ease((x-start)/(end-start))
}

// Distance normal to the curve keeps steep strands as easy to pick as horizontal ones.
export function stretch(r,x) {
  const t=(x-start)/(end-start)
  return Math.hypot(1,6*t*(1-t)*(r.to-r.from)/(end-start))
}
export function nearest(links,x,y,tolerance) {
  let best, distance=Infinity
  for(const r of links) {
    const delta=Math.abs(y-middle(r,x))/stretch(r,x)
    const gap=delta-r.width/2
    // Inside the weave prefer the closest centre, outside prefer the closest edge.
    const score=gap<=0 ? delta/r.width-.5 : gap
    if(gap<=tolerance && score<distance) {
      best=r
      distance=score
    }
  }
  return best
}
