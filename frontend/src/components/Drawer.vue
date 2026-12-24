<script setup lang="ts">
import { useRoute } from "vue-router";
import { overviewData } from "../pages/overview/data";
import { ref, onMounted } from "vue";
import { useCatalog } from "../stores/catalog";
import { display, title } from "../api";
import Picture from "./Picture.vue";
import CandidatePictures from "./CandidatePictures.vue";
defineEmits(["close"]);
const route = useRoute();
const s = useCatalog(),
  panel = ref<HTMLDialogElement>();
onMounted(() => panel.value?.showModal());
</script>
<template>
  <dialog
    class="drawer"
    ref="panel"
    aria-label="器物详情"
    @close="$emit('close')"
    @click.self="panel?.close()"
  >
    <section v-if="s.detail" :key="s.id">
      <header>
        器物档案 · {{ s.id
        }}<button aria-label="关闭详情" autofocus @click="panel?.close()">
          ×
        </button>
      </header>
      <template v-if="route.name === 'overview' && overviewData.display_names?.[s.detail.main_id]">
        <h2>{{ overviewData.display_names[s.detail.main_id] }}</h2>
        <small>描述性补名 · 非馆方定名</small>
      </template>
      <h2 v-else>{{ title(s.detail) }}</h2>
      <Picture :item="s.detail" />
      <CandidatePictures :main-id="s.id" />
      <dl>
        <template
          v-for="k in [
            '藏品名称_ZN',
            '藏品名称_EN',
            '博物馆',
            '博物馆索引号',
            '作者',
            '年代',
            '材质_ZN',
            '材质_EN',
            '技法_ZN',
            '技法_EN',
            '来源地',
            '描述_ZN',
            '描述_EN',
            '版权声明',
            'Credit Line',
          ]"
          :key="k"
        >
          <dt>{{ k.replace("_ZN", " · 中").replace("_EN", " · 英") }}</dt>
          <dd>{{ display(s.detail.raw[k]) }}</dd>
        </template>
      </dl>
      <a
        v-if="s.detail.images[0]"
        :href="s.detail.images[0].source_url"
        target="_blank"
        rel="noopener"
        >馆方记录 ↗</a
      >
      <p>原表第 {{ s.detail.excel_row }} 行 · 双语字段含机翻</p>
      <div class="compare-actions">
        <button @click="s.toggleCompare(s.id)">{{ s.compare.includes(s.id) ? "移出对照" : "加入对照" }}</button>
        <button v-if="s.compare.length === 2" @click="panel?.close(); s.comparing = true">打开双器对照</button>
      </div>
    </section>
    <button v-else @click="panel?.close()">
      {{ s.error || "正在读取" }} · 关闭
    </button>
  </dialog>
</template>
