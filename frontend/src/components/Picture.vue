<script setup lang="ts">
import { ref, watch } from "vue";
import { imageUrl, type Detail, title } from "../api";
const props = defineProps<{ item: Detail }>();
const dialog = ref<HTMLDialogElement>();
const state = ref("载入图片…");
watch(
  () => props.item,
  () => {
    state.value = "载入图片…";
    dialog.value?.close();
  },
);
</script>
<template>
  <div v-if="item.image_id" class="picture">
    <button
      class="photo"
      aria-label="放大查看器物"
      @click="dialog?.showModal()"
      :disabled="!!state"
    >
      <img
        :key="item.image_id"
        :src="imageUrl(item.image_id, 'preview')"
        :alt="title(item) || ''"
        @load="state = ''"
        @error="state = '图片暂不可用'"
      />
      <span v-if="state">{{ state }}</span><span v-else class="magnify">⤢</span>
    </button>
    <small>{{ item.images[0]?.credit_line }}</small>
    <dialog
      ref="dialog"
      class="zoom"
      @click="dialog?.close()"
      aria-label="图片预览"
    >
      <button autofocus aria-label="关闭图片">×</button
      ><img
        :src="imageUrl(item.image_id, 'preview')"
        :alt="title(item) || ''"
      />
    </dialog>
  </div>
  <div class="missing" v-else>暂无已核验的可展示图片</div>
</template>
