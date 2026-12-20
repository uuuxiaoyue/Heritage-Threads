<script setup lang="ts">
import { ref } from "vue";
import ResourceImage from "./ResourceImage.vue";
import { useViewport } from "../visualization/viewport";
defineProps<{ first: string; second: string }>();
const host = ref<HTMLElement | null>(null);
const view = useViewport(host, { minZoom: 0.5, maxZoom: 8 });
const mode = ref<"split" | "overlay">("split"), amount = ref(50);
</script>
<template>
  <div class="compare">
    <div ref="host" class="surface">
      <div class="layers" :style="{ transform: `translate(${view.camera.value.x}px,${view.camera.value.y}px) scale(${view.camera.value.k})` }">
        <ResourceImage :src="first" alt="第一件器物" eager />
        <div class="second" :style="mode === 'split' ? { clipPath: `inset(0 0 0 ${amount}%)` } : { opacity: amount / 100 }">
          <ResourceImage :src="second" alt="第二件器物" eager />
        </div>
      </div>
    </div>
    <div class="controls">
      <button :aria-pressed="mode === 'split'" @click="mode = 'split'">滑动分割</button>
      <button :aria-pressed="mode === 'overlay'" @click="mode = 'overlay'">透明叠加</button>
      <input type="range" min="0" max="100" v-model.number="amount" aria-label="分割或透明度" />
      <button @click="view.reset">重置视图</button>
    </div>
  </div>
</template>
<style scoped>
.surface { position: relative; height: 65vh; overflow: hidden; background: #141716; touch-action: none; }
.layers, .second { position: absolute; inset: 0; }
.layers { transform-origin: 0 0; pointer-events: none; }
.controls { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 12px; }
button { color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); padding: 6px 12px; }
button[aria-pressed="true"] { color: var(--color-accent); }
</style>
