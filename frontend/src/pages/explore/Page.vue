<script setup lang="ts">
import Study from "../../components/Study.vue";
import ExhibitionPage from "../../components/ExhibitionPage.vue";
import { useRoute } from "vue-router";
const route = useRoute();
</script>
<template>
  <ExhibitionPage v-if="!route.meta.workbench" />
  <Study v-else label="文明嵌合"
    ><p>当前仅展示器物原始资料，纹样组合尚待核验。</p></Study
  >
</template>
