# 公共工具使用

## 视口与图层

VisualLayers 的父级须提供明确高度。canvas、svg 和 world 使用同一个相机，ui 保持屏幕坐标。交互区域支持滚轮缩放和拖动。可用 ref 调用 fit、reset、setCamera。图层内交互控件会跳过拖动，其他区域可加 data-no-pan。

```vue
<script setup lang="ts">
import VisualLayers from "../components/VisualLayers.vue";
import CanvasLayer from "../components/CanvasLayer.vue";
const marks = [{ id: "a", shape: { kind: "circle" as const, x: 80, y: 60, radius: 12 } }];
function draw(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#c4ae83";
  for (const { shape } of marks) {
    ctx.beginPath(); ctx.arc(shape.x, shape.y, shape.radius, 0, Math.PI * 2); ctx.fill();
  }
}
</script>
<template>
  <VisualLayers style="height: 60vh" :options="{ bounds: { x: 0, y: 0, width: 800, height: 600 } }">
    <template #canvas="{ camera }">
      <CanvasLayer :camera="camera" :draw="draw" />
    </template>
    <template #svg><circle cx="80" cy="60" r="18" fill="none" stroke="currentColor" /></template>
    <template #ui="{ camera }"><span>缩放 {{ Math.round(camera.k * 100) }}%</span></template>
  </VisualLayers>
</template>
```

命中场景时将指针监听绑定到覆盖画布的页面元素，使用 clientPoint 获取相对该元素的坐标，再用 world 和 hitTest。屏幕坐标单位为 CSS 像素。CanvasLayer 自动处理设备像素比。useAnimation 提供 start、stop、reset，卸载时停止帧调度。

## 图片和研究

ResourceImage 默认在接近视口时加载，eager 用于详情。images.load(url, signal) 支持请求共享、取消与有界缓存，preload 可预取少量邻近图。图像规格通过 imageUrl 选择 thumb、preview 或 original。详情中可放大观察，加入两件后可打开滑动分割和透明叠加对照。器物选择通过 URL 跨页保留。

## 数据与组件

data/tools.ts 提供 filterBy、groupBy、countValues、overlaps 和 splitRaw。countValues 按传入的器物 ID 去重。日期比较前须统一纪年。VisualControls 提供图例、提示和筛选标签，IconButton 提供带可访问名称的按钮。

接口中的 date_raw、category_raw、technique_raw、location_raw 保留原表文本。规范词、地点角色和纹样证据需由数据负责人确认后再加入正式契约。临时样本栏最多显示 12 张，检索仍覆盖全量器物。

## 环境验收

数据负责人通过团队批准渠道共享运行包和版本清单。每位成员核对清单，执行 README 的检查命令，启动两个服务，检查三页切换、搜索、详情、图片放大和双器对照。记录系统、Node/Python 版本、数据版本、测试结果和失败信息。没有实际验收的成员状态保留待确认。
