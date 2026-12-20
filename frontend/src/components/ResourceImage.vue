<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "vue";
import { images } from "../resources/images";
const props = withDefaults(defineProps<{ src: string; alt: string; eager?: boolean }>(), { eager: false });
const emit = defineEmits<{ ready: []; failed: [] }>();
const host = ref<HTMLElement | null>(null), local = ref(""), failed = ref(false);
const visible = ref(false);
let observer: IntersectionObserver | undefined;
onMounted(() => {
  if (props.eager || !("IntersectionObserver" in window)) { visible.value = true; return; }
  observer = new IntersectionObserver(entries => {
    visible.value = entries.some(e => e.isIntersecting);
  }, { rootMargin: "160px" });
  if (host.value) observer.observe(host.value);
});
watch([() => props.src, visible], async ([src, show], _, cleanup) => {
  const controller = new AbortController();
  let url = "";
  cleanup(() => { controller.abort(); if (url) URL.revokeObjectURL(url); });
  local.value = ""; failed.value = false;
  if (!show || !src) return;
  try {
    const blob = await images.load(src, controller.signal);
    if (!controller.signal.aborted) { url = URL.createObjectURL(blob); local.value = url; }
  } catch { if (!controller.signal.aborted) { failed.value = true; emit("failed"); } }
}, { immediate: true });
onUnmounted(() => observer?.disconnect());
</script>
<template>
  <span ref="host" class="resource-image">
    <img v-if="local && !failed" :src="local" :alt="alt" decoding="async" @load="emit('ready')" @error="failed = true; emit('failed')" />
    <span v-else class="resource-placeholder" :aria-label="alt">{{ failed ? "图片暂不可用" : "…" }}</span>
  </span>
</template>
<style scoped>
.resource-image { display: block; width: 100%; height: 100%; }
img { display: block; width: 100%; height: 100%; object-fit: contain; }
.resource-placeholder { display: grid; width: 100%; height: 100%; place-items: center; font-size: 10px; }
</style>
