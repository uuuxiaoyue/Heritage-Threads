<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { formatYear, formatYears, parseYear, type Years } from "./dimensions";
const props = defineProps<{ range: Years | null; reset: number }>();
const emit = defineEmits<{ apply: [range: Years | null]; dirty: [dirty: boolean] }>();
const from = ref(""), to = ref(""), error = ref("");
const dirty = computed(() => from.value !== (props.range ? formatYear(props.range.start) : "") ||
  to.value !== (props.range ? formatYear(props.range.end) : ""));
watch(dirty, value => emit("dirty", value));
watch([() => props.range, () => props.reset], ([range]) => {
  from.value = range ? formatYear(range.start) : "";
  to.value = range ? formatYear(range.end) : "";
  error.value = "";
}, { immediate: true });

function apply() {
  const start = parseYear(from.value), end = parseYear(to.value);
  if (start == null || end == null || start > end) {
    error.value = "请填写有效的起止年，起年须早于或等于止年。";
    return;
  }
  emit("apply", { start, end });
}
function clear() {
  from.value = ""; to.value = ""; error.value = "";
  emit("apply", null);
}
</script>
<template>
  <section class="date-range" aria-label="跨维年代范围">
    <form @submit.prevent="apply">
      <strong>年代范围</strong>
      <input v-model="from" type="text" aria-label="起年" placeholder="起始年份" @input="error = ''">
      <span aria-hidden="true">—</span>
      <input v-model="to" type="text" aria-label="止年" placeholder="结束年份" @input="error = ''">
      <button type="submit">应用年代</button>
      <button type="button" :disabled="!range && !from && !to" @click="clear">清除年代</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="range">{{ formatYears(range) }} · 按区间相交筛选</p>
  </section>
</template>
<style scoped>
.date-range { color: var(--muted); font-size: 13px; }
form { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 10px; }
strong { color: var(--color-text); font-weight: 500; margin-right: 12px; }
input, button { font: inherit; color: var(--color-text); border: 1px solid var(--line); border-radius: 5px; padding: 7px 10px; }
input { background: var(--color-surface); width: clamp(94px, 10vw, 142px); }
button { cursor: pointer; background: transparent; }
button:hover:not(:disabled) { background: var(--selection); }
button:last-child { border-color: transparent; color: var(--muted); }
button:disabled { opacity: .55; cursor: default; }
p { margin: 4px 0 0; font-size: 12px; }
[role="alert"] { color: #f2b79d; }
</style>
