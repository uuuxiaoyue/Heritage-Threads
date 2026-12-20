<script setup lang="ts">
import { ref, watch } from "vue";
import { getPictureCandidates, type PictureCandidate } from "../api";
import ResourceImage from "./ResourceImage.vue";
import ImageViewer from "./ImageViewer.vue";
const props = defineProps<{ mainId: string }>();
const items = ref<PictureCandidate[]>([]), selected = ref<PictureCandidate | null>(null);
const dialog = ref<HTMLDialogElement | null>(null);
watch(() => props.mainId, async (id, _, cleanup) => {
  const c = new AbortController();
  cleanup(() => c.abort());
  items.value = []; selected.value = null; dialog.value?.close();
  try {
    const result = await getPictureCandidates(id, c.signal);
    if (!c.signal.aborted) items.value = result;
  } catch { /* The optional image enrichment may not be installed. */ }
}, { immediate: true });
function open(item: PictureCandidate) {
  selected.value = item;
  dialog.value?.showModal();
}
</script>
<template>
  <section v-if="items.length" class="candidates">
    <small>待核验图片 · 文件名匹配仅供参考</small>
    <div class="strip">
      <button v-for="item in items.slice(0, 8)" :key="item.filename" @click="open(item)" :title="item.filename">
        <ResourceImage :src="item.thumb" :alt="item.filename" />
      </button>
    </div>
    <small v-if="items.length > 8">显示前 8 张，共 {{ items.length }} 张候选</small>
  </section>
  <dialog ref="dialog" class="candidate-dialog" @click.self="dialog?.close()">
    <button @click="dialog?.close()">关闭</button>
    <ImageViewer v-if="selected" :src="selected.preview" :alt="selected.filename" />
  </dialog>
</template>
<style scoped>
.strip { display: flex; flex-wrap: wrap; gap: 8px; }
.strip button { width: 64px; height: 64px; padding: 0; border: 1px solid var(--color-border); background: var(--color-bg); }
.candidate-dialog { max-width: 95vw; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); }
</style>
