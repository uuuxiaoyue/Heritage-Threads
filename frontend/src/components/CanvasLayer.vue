<script setup lang="ts">
import { ref, watch } from "vue";
import { useCanvas, type Camera } from "../visualization/viewport";
const props = defineProps<{
  camera: Camera;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}>();
const canvas = ref<HTMLCanvasElement | null>(null);
const update = useCanvas(canvas, (ctx, w, h) => {
  ctx.save();
  ctx.translate(props.camera.x, props.camera.y);
  ctx.scale(props.camera.k, props.camera.k);
  props.draw(ctx, w, h);
  ctx.restore();
});
watch(() => props.camera, update);
</script>
<template><canvas ref="canvas" class="canvas-layer" /></template>
<style scoped>
.canvas-layer { display: block; width: 100%; height: 100%; pointer-events: none; }
</style>
