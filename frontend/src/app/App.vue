<script setup lang="ts">
import overview from "../assets/icons/overview.svg?raw";
import explore from "../assets/icons/explore.svg?raw";
import exchange from "../assets/icons/exchange.svg?raw";
import { useCatalog } from "../stores/catalog";
import Drawer from "../components/Drawer.vue";
const links = [
  ["overview", "总览", overview],
  ["explore", "探索", explore],
  ["exchange", "互鉴", exchange],
];
const s = useCatalog();
s.load();
</script>
<template>
  <nav aria-label="研究视图">
    <RouterLink
      v-for="[path, label, svg] in links"
      :key="path"
      :to="{ path: '/' + path, query: s.id ? { object: s.id } : {} }"
      :aria-label="label"
      ><span v-html="svg" />{{ label }}</RouterLink
    >
  </nav>
  <RouterView />
  <Drawer v-if="s.open" @close="s.open = false" />
</template>
