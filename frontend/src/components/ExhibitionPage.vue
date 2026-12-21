<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
const route = useRoute(), router = useRouter();
const frame = ref<HTMLIFrameElement | null>(null);
const page = computed(() => String(route.name || "overview").replace("curated-", ""));
const src = computed(() => "/legacy/index.html?" + new URLSearchParams({
  view: page.value,
  ...(String(route.name).startsWith("curated-")
    ? { source: "curated" }
    : typeof route.query.source === "string" ? { source: route.query.source } : {}),
}).toString());
function navigate(event: MessageEvent) {
  if (event.origin !== location.origin || event.source !== frame.value?.contentWindow) return;
  if (event.data?.type === "heritage:navigate" && ["overview", "explore", "exchange"].includes(event.data.page))
    void router.push({ name: event.data.page, query: route.query.source ? { source: route.query.source } : {} });
}
onMounted(() => window.addEventListener("message", navigate));
onUnmounted(() => window.removeEventListener("message", navigate));
</script>
<template>
  <iframe ref="frame" :src="src" :title="'器物有声 · ' + page" class="exhibition" />
</template>
<style scoped>
.exhibition { display: block; width: calc(100% - max(118px, 12vw)); margin-left: max(118px, 12vw); height: 100dvh; border: 0; }
@media (max-width: 880px) {
  .exhibition { width: calc(100% - 96px); margin-left: 96px; }
}
</style>
