<script setup lang="ts">
import Study from "../../components/Study.vue";
import ExhibitionPage from "../../components/ExhibitionPage.vue";
import { useRoute } from "vue-router";
const route = useRoute();
</script>
<template>
  <ExhibitionPage v-if="!route.meta.workbench" />
  <Study v-else label="馆藏总览"
    ><p>原始记录覆盖 8 个来源名称。下方可切换已核对展图的器物。</p></Study
  >
</template>
