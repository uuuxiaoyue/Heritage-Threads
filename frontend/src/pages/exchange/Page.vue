<script setup lang="ts">
import Study from "../../components/Study.vue";
</script>
<template>
  <Study label="跨文化再创造" v-slot="{ item }"
    ><p>
      {{
        item.caption
          ? "本件收录于首批研究样本，证据与出处待整理。"
          : "当前研究样本未覆盖本件，可继续查看馆藏档案。"
      }}
    </p></Study
  >
</template>
