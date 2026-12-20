<script setup lang="ts">
import overview from "../assets/icons/overview.svg?raw";
import explore from "../assets/icons/explore.svg?raw";
import { useCatalog } from "../stores/catalog";
import Drawer from "../components/Drawer.vue";
import ResearchCompare from "../components/ResearchCompare.vue";
import { useRoute } from "vue-router";
import { watch } from "vue";
const route = useRoute();
const links = [
  ["overview", "总览", overview],
  ["explore", "探索", explore],
];
const s = useCatalog();
watch(() => route.meta.workbench, enabled => { if (enabled) void s.load(); }, { immediate: true });
</script>
<template>
  <nav v-if="route.meta.workbench" class="app-nav" aria-label="研究视图">
    <RouterLink
      v-for="[path, label, svg] in links"
      :key="path"
      :to="{ path: '/workbench/' + path, query: s.id ? { object: s.id } : {} }"
      :aria-label="label"
      ><span v-html="svg" />{{ label }}</RouterLink
    >
  </nav>
  <RouterView />
  <Drawer v-if="s.open" @close="s.open = false" />
  <ResearchCompare v-if="s.comparing" @close="s.comparing = false" />
</template>
