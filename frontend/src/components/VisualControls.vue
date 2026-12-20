<script setup lang="ts">
defineProps<{
  tooltip?: string;
  legend?: { label: string; color: string }[];
  filters?: { key: string; label: string; active: boolean }[];
}>();
defineEmits<{ filter: [key: string] }>();
</script>
<template>
  <div class="controls">
    <div v-if="tooltip" role="tooltip" class="tip">{{ tooltip }}</div>
    <ul v-if="legend?.length" aria-label="图例">
      <li v-for="entry in legend" :key="entry.label"><i :style="{ background: entry.color }" />{{ entry.label }}</li>
    </ul>
    <div v-if="filters?.length" class="filters" aria-label="筛选标签">
      <button v-for="f in filters" :key="f.key" :aria-pressed="f.active" @click="$emit('filter', f.key)">{{ f.label }}</button>
    </div>
    <slot />
  </div>
</template>
<style scoped>
.controls, ul, .filters { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: center; gap: 6px; }
i { width: 12px; height: 12px; border-radius: 2px; }
button, .tip { color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); padding: 6px 12px; }
button { cursor: pointer; font: inherit; }
button[aria-pressed="true"] { border-color: var(--color-accent); color: var(--color-accent); }
</style>
