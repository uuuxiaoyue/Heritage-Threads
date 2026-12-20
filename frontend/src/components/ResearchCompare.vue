<script setup lang="ts">
import { ref, watch, onMounted } from "vue";
import { get, imageUrl, title, type Detail } from "../api";
import { useCatalog } from "../stores/catalog";
import CompareViewer from "./CompareViewer.vue";
const s = useCatalog(), dialog = ref<HTMLDialogElement | null>(null);
const pair = ref<Detail[]>([]), error = ref("");
defineEmits<{ close: [] }>();
onMounted(() => dialog.value?.showModal());
watch(() => [...s.compare], async (ids, _, cleanup) => {
  const c = new AbortController();
  cleanup(() => c.abort());
  pair.value = []; error.value = "";
  try {
    const result = await Promise.all(ids.map(id => get<Detail>("objects/" + encodeURIComponent(id), c.signal)));
    if (!c.signal.aborted) pair.value = result;
  } catch { if (!c.signal.aborted) error.value = "无法读取对照器物"; }
}, { immediate: true });
</script>
<template>
  <dialog ref="dialog" class="research-compare" aria-label="双器对照" @close="$emit('close')">
    <header><h2>双器对照</h2><button autofocus @click="dialog?.close()" aria-label="关闭对照">×</button></header>
    <template v-if="pair.length === 2">
      <p>{{ title(pair[0]) }}　/　{{ title(pair[1]) }}</p>
      <CompareViewer v-if="pair[0].image_id && pair[1].image_id"
        :first="imageUrl(pair[0].image_id, 'preview')" :second="imageUrl(pair[1].image_id, 'preview')" />
      <p v-else>两件器物均需有已核验展图才能进行图像对照。</p>
    </template>
    <p v-else>{{ error || "正在读取…" }}</p>
  </dialog>
</template>
<style scoped>
.research-compare { width: min(1100px, 94vw); max-height: 94vh; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); padding: 20px; }
header { display: flex; justify-content: space-between; align-items: center; }
button { color: inherit; background: transparent; border: 1px solid var(--color-border); padding: 4px 14px; font-size: 24px; }
</style>
