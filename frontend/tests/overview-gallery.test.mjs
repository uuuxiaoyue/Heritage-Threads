import test from "node:test"
import assert from "node:assert/strict"
import { arrange,matches } from "../src/pages/overview/gallery.ts"
import { periodIndex,scrollCursor } from "../src/pages/overview/landscape.js"

test("藏品拾遗以字符串身份排序，跳过无图记录，按馆、材质和年代取交集",()=>{
  const sample={museum:1,group:2,era:periodIndex(200),image:"/preview"}
  const rows=[{...sample,id:"01"},{...sample,id:"131396"},{...sample,id:"1",image:null}]
  assert.deepEqual(arrange(rows).map(r=>r.id),["131396","01"])
  const filter={museum:1,material:2,era:periodIndex(399)}
  assert.ok(matches(sample,filter))
  for (const change of [{museum:0},{group:-1},{era:periodIndex(400)},{era:periodIndex(null)}]) {
    assert.equal(matches({...sample,...change},filter),false)
  }
  assert.ok(matches({...sample,group:-1,era:-1},{museum:-1,material:-1,era:-1}))
})
test("只有年代锁定联动展柜，移出和失焦保留，键盘换段及解除同步",()=>{
  const changes=[],canvas={clientWidth:624,clientHeight:400,setAttribute(){}}
  const cursor=scrollCursor(canvas,{clearRect(){}},{style:{}},i=>changes.push(i))
  cursor.set(x=>["",Math.round((x-32)/20)])
  cursor.inspect({offsetX:412},false)
  assert.deepEqual(changes,[])
  cursor.inspect({offsetX:412},true)
  cursor.leave()
  canvas.onblur()
  canvas.onkeydown({key:"ArrowRight",preventDefault(){}})
  canvas.onkeydown({key:"Escape"})
  assert.deepEqual(changes,[periodIndex(200),periodIndex(400),-1])
})
