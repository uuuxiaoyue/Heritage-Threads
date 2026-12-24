<script setup lang="ts">
import { ref, watch } from "vue";
import { formatYear, formatYears, parseYear, type Years } from "./dimensions";
const props = defineProps<{ range: Years | null }>();
const emit = defineEmits<{ apply: [range: Years | null] }>();
const from = ref(""), to = ref(""), error = ref("");
watch(() => props.range, range => {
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
      <label>起年<input v-model="from" type="text" placeholder="如公元前1年" @input="error = ''"></label>
      <label>止年<input v-model="to" type="text" placeholder="如1900" @input="error = ''"></label>
      <button type="submit">应用年代</button>
      <button type="button" :disabled="!range && !from && !to" @click="clear">清除年代</button>
    </form>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else>{{ range ? formatYears(range) + " · 与闭合区间相交，排除未知年代" : "区间相交即可命中 · 未启用时保留未知年代" }}</p>
  </section>
</template>
<style scoped>
.date-range { color: var(--muted); font-size: 11px; padding: 0 0 9px; }
form { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 9px; }
strong { color: var(--color-text); font-size: 12px; }
label { display: flex; align-items: center; gap: 3px; }
input, button { font: inherit; color: var(--color-text); border: 1px solid #526055; background: #222c25; padding: 3px 5px; }
input { width: 100px; }
button { cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
p { margin: 4px 0 0; }
[role="alert"] { color: #f2b79d; }
@media(max-width:680px) { input { width: 78px; } }
</style>
