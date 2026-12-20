<script setup lang="ts">
defineProps<{ label: string; pressed?: boolean }>();
defineEmits<{ click: [] }>();
</script>
<template>
  <button type="button" :aria-label="label" :title="label" :aria-pressed="pressed" @click="$emit('click')"><slot /></button>
</template>
<style scoped>
button { display: inline-grid; place-items: center; width: 36px; height: 36px; color: var(--color-text); background: var(--color-surface); border: 1px solid var(--color-border); cursor: pointer; }
button[aria-pressed="true"] { color: var(--color-accent); border-color: var(--color-accent); }
</style>
