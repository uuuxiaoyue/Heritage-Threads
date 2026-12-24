import test from 'node:test'
import assert from 'node:assert/strict'
import { matrix, branches, percent, middle, start, end } from '../src/pages/overview/octet/data.js'

const rows=[[0,0,'01'],[0,0,'1'],[0,-1,'2'],[0,3,'3'],[7,0,'4']]
const data=matrix(rows)
test('织锦保留字符串身份，缺材质仅计馆藏',()=>{
  assert.equal(data.totals[0],4)
  assert.equal(data.grouped[0],3)
  assert.deepEqual(branches(data,0,-1).flatMap(r=>r.ids),['01','1','3'])
  assert.deepEqual(branches(data,0,0)[0].ids,['01','1'])
  assert.deepEqual(branches(data,7,3),[])
  assert.deepEqual(branches(data,-1,-1),[])
})
test('反查按材质总数计算，保留小馆并按交织出口排序',()=>{
  const links=branches(data,-1,0)
  assert.deepEqual(links.map(r=>r.i),[7,0])
  assert.ok(links[0].width>0 && links[0].width<links[1].width)
  assert.equal(percent(links[0].ids.length,links[0].total),'33.3%')
  for(const r of links){
    assert.equal(middle(r,start),r.from)
    assert.equal(middle(r,end),r.to)
  }
})

test('紧邻的细丝按距离命中，空白不吸附',async()=>{
  const {nearest}=await import('../src/pages/overview/octet/data.js')
  const links=branches(matrix([[0,1,'a'],[0,2,'b'],[0,3,'c']]),0,-1)
  for(const r of links) assert.equal(nearest(links,start,r.from,15),r)
  assert.equal(nearest(links,end,0,8),undefined)
})
