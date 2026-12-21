<script setup lang="ts">
import overview from "../assets/icons/overview.svg?raw";
import explore from "../assets/icons/explore.svg?raw";
import exchange from "../assets/icons/exchange.svg?raw";
import { useCatalog } from "../stores/catalog";
import Drawer from "../components/Drawer.vue";
import ResearchCompare from "../components/ResearchCompare.vue";
import { useRoute } from "vue-router";
import { watch } from "vue";
const route = useRoute();
const links = [
  ["overview", "总览", overview],
  ["explore", "探索", explore],
  ["exchange", "互鉴", exchange],
];
const s = useCatalog();
watch(() => route.meta.workbench, enabled => { if (enabled) void s.load(); }, { immediate: true });
</script>
<template>
  <nav class="app-nav" aria-label="研究视图">
    <RouterLink
      v-for="[path, label, svg] in links"
      :key="path"
      :to="{ path: (route.meta.workbench ? '/workbench/' : '/') + path, query: route.meta.workbench && s.id ? { object: s.id } : {} }"
      :aria-label="label"
      ><span v-html="svg" />{{ label }}</RouterLink
    >
  </nav>
  <RouterView />
  <Drawer v-if="s.open" @close="s.open = false" />
  <ResearchCompare v-if="s.comparing" @close="s.comparing = false" />
</template>
<style scoped>
.app-nav {
  position: fixed;
  z-index: 100;
  left: 1.4vw;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  width: 72px;
  gap: clamp(22px, 5vh, 50px);
}
.app-nav a {
  position: relative;
  display: block;
  text-decoration: none;
  color: #948b77;
  font-size: 13px;
  letter-spacing: 0.16em;
  text-align: center;
}
.app-nav a :deep(svg) { display: block; width: 44px; margin: 0 auto 6px; }
.app-nav .router-link-active { color: #e0c89a; }
.app-nav a:hover { color: #f2ddba; }
.app-nav .router-link-active::before {
  content: "";
  position: absolute;
  left: 0;
  top: 20px;
  background: currentColor;
  width: 5px;
  height: 5px;
  transform: rotate(45deg);
}
@media (max-width: 880px) {
  .app-nav { width: 56px; }
}
</style>
