<script setup lang="ts">
import { useCatalog } from "../stores/catalog";
import { title, display } from "../api";
import Picture from "./Picture.vue";
import Lookup from "./Lookup.vue";
import ResourceImage from "./ResourceImage.vue";
import "../styles/study.css";
import { watch } from "vue";
import { images } from "../resources/images";
const s = useCatalog();
watch(() => [s.id, s.visibleSamples] as const, ([id, samples], _, cleanup) => {
  const i = samples.findIndex(x => x.main_id === id);
  if (i < 0) return;
  const controller = new AbortController();
  cleanup(() => controller.abort());
  void images.preload(samples.slice(i + 1, i + 3).flatMap(x => x.thumb ? [x.thumb] : []), controller.signal);
});
defineProps<{ label: string }>();
</script>
<template>
  <main class="study">
    <header>
      <div class="label">
        {{ label
        }}<span v-if="s.data"
          >馆藏索引　{{ s.data.total.toLocaleString() }} 件</span
        >
      </div>
      <Lookup />
    </header>
    <div class="stage" v-if="s.detail">
      <Picture :item="s.detail" />
      <article>
        <div class="eyebrow">
          {{ s.detail.source_id }}　/　{{ display(s.detail.museum_ref) }}
        </div>
        <h1>{{ title(s.detail) }}</h1>
        <dl>
          <dt>年代</dt>
          <dd>{{ display(s.detail.raw["年代"]) }}</dd>
          <dt>来源地</dt>
          <dd>{{ display(s.detail.raw["来源地"]) }}</dd>
          <dt>Main_ID</dt>
          <dd>{{ s.id }}</dd>
        </dl>
        <slot :item="s.detail" />
        <button class="action" @click="s.open = true">
          查看器物详情 <span>→</span>
        </button>
      </article>
    </div>
    <div v-else role="status">
      {{ s.error || (s.loading ? "正在读取馆藏…" : "暂无展图，请检索器物") }}
      <button v-if="s.error" @click="s.load">重试</button>
    </div>
    <footer>
      <div>
        展图样本 <small>显示 {{ s.visibleSamples.length }} / {{ s.samples.length }} 件</small>
      </div>
      <button
        v-for="x in s.visibleSamples"
        :key="x.main_id" :data-id="x.main_id"
        :title="title(x) || ''"
        :aria-pressed="s.id === x.main_id"
        @click="s.select(x.main_id)"
      >
        <ResourceImage :src="x.thumb!" :alt="title(x) || ''" />
      </button>
      <small class="local">课程研究 · 本地阅览</small>
    </footer>
  </main>
</template>
