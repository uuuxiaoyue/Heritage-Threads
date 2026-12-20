<script setup lang="ts">
import { computed, ref } from "vue";
import { useViewport, type ViewOptions } from "../visualization/viewport";
const props = defineProps<{ options?: ViewOptions }>();
const host = ref<HTMLElement | null>(null);
const view = useViewport(host, props.options);
const transform = computed(() => {
  const { x, y, k } = view.camera.value;
  return `translate(${x}px, ${y}px) scale(${k})`;
});
defineExpose({ ...view, host });
</script>
<template>
  <div ref="host" class="visual-layers">
    <div class="visual-canvas"><slot name="canvas" :camera="view.camera.value" :size="view.size.value" /></div>
    <svg class="visual-svg" :width="view.size.value.width" :height="view.size.value.height">
      <g :transform="`translate(${view.camera.value.x} ${view.camera.value.y}) scale(${view.camera.value.k})`">
        <slot name="svg" :camera="view.camera.value" />
      </g>
    </svg>
    <div class="visual-world" :style="{ transform }"><slot name="world" /></div>
    <div class="visual-ui" data-no-pan><slot name="ui" :camera="view.camera.value" /></div>
  </div>
</template>
<style scoped>
.visual-layers { position: relative; overflow: hidden; min-width: 0; min-height: 0; touch-action: none; isolation: isolate; }
.visual-canvas, .visual-svg, .visual-world, .visual-ui { position: absolute; inset: 0; }
.visual-canvas { z-index: 0; }
.visual-svg { z-index: 1; overflow: hidden; }
.visual-world { z-index: 2; transform-origin: 0 0; pointer-events: none; }
.visual-world :deep(*) { pointer-events: auto; }
.visual-ui { z-index: 3; pointer-events: none; }
.visual-ui :deep(*) { pointer-events: auto; }
</style>
