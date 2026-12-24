import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { groups, museums, overviewRows } from "../src/pages/overview/rows.js";

test("未分组藏品仍保留，补名按字符串编号匹配，年代零值不丢失", () => {
  const rows = [{Main_ID: 10, 博物馆:museums[2], 名称:"未知"}, {Main_ID:"20", 博物馆:museums[0], 名称:"茶碗"}];
  const data = {material_groups:{"10":null,"20":"陶瓷"},display_names:{"10":"测试名称"},
    details:{"10":[0,1,[],""],"20":[300,400,["瓷"],"材质"]}};
  const [a,b] = overviewRows(rows,data);
  assert.equal(a.group,-1);
  assert.equal(a.起始年,0);
  assert.equal(a.名称,"测试名称");
  assert.equal(b.名称,"茶碗");
  assert.equal(groups[b.group],"陶瓷");
  assert.equal(rows[0].名称,"未知");
  assert.throws(()=>overviewRows([rows[0],rows[0]],data));
  assert.throws(()=>overviewRows([{...rows[0],博物馆:"无效馆名"}],data));
});

const dir = new URL("../../data/overview/",import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name+".json",dir),"utf8"));
test("本地运行包的馆藏量、分组、年代与展示名称逐件核对", {
  skip: !existsSync(new URL("named/records.json",dir))
}, () => {
  const reference=read("named/records");
  const rows=overviewRows(reference,{material_groups:read("material_groups"),display_names:read("display_names"),details:read("details")});
  for(const [name,stats] of Object.entries(read("museum_stats"))){
    const subset=rows.filter(x=>museums[x.museum]===name);
    assert.equal(subset.length,stats.馆藏);
    assert.equal(subset.filter(x=>x.group<0).length,stats.未纳入);
    groups.forEach((group,k)=>assert.equal(subset.filter(x=>x.group===k).length,stats.分组[group]));
  }
  rows.forEach((r,i)=>{
    assert.equal(r.名称,reference[i].展示名称);
    assert.equal(r.起始年,reference[i].起始年);
    assert.equal(groups[r.group]??null,reference[i].overview.分组);
    assert.deepEqual(r.tags,reference[i].overview.标签);
  });
});
