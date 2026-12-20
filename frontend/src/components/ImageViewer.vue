<script setup lang="ts">
import { ref } from "vue";
import { useViewport } from "../visualization/viewport";
import ResourceImage from "./ResourceImage.vue";
defineProps<{ src: string; alt: string }>();
const host = ref<HTMLElement | null>(null);
const view = useViewport(host, { minZoom: 0.5, maxZoom: 8 });
function zoom(factor: number) {
  const c = view.camera.value, x = view.size.value.width / 2, y = view.size.value.height / 2;
  const k = Math.max(0.5, Math.min(8, c.k * factor));
  view.setCamera({ k, x: x - (x - c.x) * k / c.k, y: y - (y - c.y) * k / c.k });
}
</script>
<template>
  <div class="viewer">
    <div ref="host" class="surface">
      <div class="image" :style="{ transform: `translate(${view.camera.value.x}px,${view.camera.value.y}px) scale(${view.camera.value.k})` }">
        <ResourceImage :src="src" :alt="alt" eager />
      </div>
    </div>
    <div class="controls" data-no-pan>
      <button @click="zoom(1 / 1.5)" aria-label="缩小">−</button>
      <span>{{ Math.round(view.camera.value.k * 100) }}%</span>
      <button @click="zoom(1.5)" aria-label="放大">＋</button>
      <button @click="view.reset">重置</button>
    </div>
  </div>
</template>
<style scoped>
.viewer { width: min(86vw, 1400px); }
.surface { position: relative; height: 75vh; overflow: hidden; touch-action: none; cursor: grab; }
.image { position: absolute; inset: 0; transform-origin: 0 0; pointer-events: none; }
.controls { display: flex; gap: 16px; align-items: center; justify-content: center; padding: 12px; }
.controls button { padding: 5px 12px; border: 1px solid var(--color-border); }
</style>
