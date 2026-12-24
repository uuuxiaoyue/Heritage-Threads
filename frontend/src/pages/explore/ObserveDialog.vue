<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import { images } from "../../resources/images";
import ImageViewer from "../../components/ImageViewer.vue";
import { pictureLabels, type TilePicture } from "./pictures";
import { objectName, type Artifact } from "./records";
import { byTerm } from "./motifs";

const props = defineProps<{ artifact: Artifact; picture: TilePicture }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const display = ref("");
const level = ref("正在读取原图…");
const controller = new AbortController();

async function load() {
  const levels = [
    [props.picture.original, "原图"],
    [props.picture.preview, "预览图 · 原图不可用"],
    [props.picture.url ?? props.picture.thumb, "缩略图 · 高清资源不可用"],
  ] as const;
  for (const [url, label] of levels) {
    if (!url) continue;
    try {
      const image = await images.load(url, controller.signal);
      const bitmap = await createImageBitmap(image);
      bitmap.close();
      controller.signal.throwIfAborted();
      display.value = url;
      level.value = label;
      return;
    } catch {
      if (controller.signal.aborted) return;
    }
  }
  level.value = "图像暂不可用，关闭后可继续浏览";
}
onMounted(() => { dialog.value?.showModal(); void load(); });
onUnmounted(() => controller.abort());
</script>
<template>
  <dialog ref="dialog" class="observation" aria-label="图像观察" @close="emit('close')">
    <header><div><h2>{{ objectName(artifact) }}</h2><p>{{ pictureLabels[picture.state] }} · {{ level }}</p></div>
      <button type="button" autofocus aria-label="关闭图像观察" @click="dialog?.close()">×</button></header>
    <p class="observation-note">该图尚无核验纹样位置，可自由放大和拖动观察整图。</p>
    <div class="observation-body">
      <ImageViewer v-if="display" :src="display" :alt="objectName(artifact)" />
      <p v-else class="observation-status" role="status">{{ level }}</p>
      <aside v-if="artifact.terms.length" class="observation-evidence" aria-label="纹样词与依据">
        <h3>纹样词与依据</h3>
        <dl><div v-for="term in artifact.terms" :key="term">
          <dt :style="{ color: byTerm.get(term)?.family.color }">{{ term }}</dt>
          <dd>{{ artifact.row.纹样证据字段[term]?.join(" / ") || "无证据字段" }}</dd>
        </div></dl>
      </aside>
    </div>
  </dialog>
</template>
<style scoped>
.observation { margin: auto; padding: 14px 20px; width: min(91vw, 1350px); max-height: 94dvh;
  background: var(--color-surface); border: 1px solid var(--color-border); color: var(--color-text); }
.observation::backdrop { background: #111b; }
header { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
h2, p { margin: 0; }
h2 { font-size: 17px; }
header p, .observation-note { font-size: 12px; color: var(--color-text-secondary); }
.observation-note { margin: 5px 0 10px; }
.observation-status { min-width: min(640px, 80vw); padding: 60px 10px; text-align: center; }
header button { background: transparent; color: inherit; min-width: 34px; height: 34px; border: 1px solid var(--color-border); font-size: 18px; }
.observation-body { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px; }
.observation-evidence { width: 176px; padding-left: 13px; border-left: 1px solid var(--color-border); font-size: 12px; }
.observation-evidence h3, .observation-evidence dl, .observation-evidence dd { margin: 0; }
.observation-evidence dl > div { border-top: 1px solid var(--color-border); padding: 6px 0; }
.observation-evidence dd { color: var(--color-text-secondary); }
:deep(.viewer) { width: 100%; }
:deep(.surface) { height: min(67dvh, 700px); }
@media (max-width: 660px) {
  .observation { padding: 12px; }
  .observation-body { grid-template-columns: 1fr; }
  .observation-status { min-width: 0; }
  .observation-evidence { width: auto; padding-left: 0; border: 0; }
  :deep(.surface) { height: 53dvh; }
}
</style>
