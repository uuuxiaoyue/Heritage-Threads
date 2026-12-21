<script setup lang="ts">
import { useRoute } from "vue-router";
import ExhibitionPage from "../../components/ExhibitionPage.vue";
import Study from "../../components/Study.vue";
const route = useRoute();
</script>
<template>
  <ExhibitionPage v-if="!route.meta.workbench" />
  <Study v-else label="文明互鉴">
    <p>案例与跨文化关系需结合馆藏记录和证据核验。</p>
  </Study>
</template>
