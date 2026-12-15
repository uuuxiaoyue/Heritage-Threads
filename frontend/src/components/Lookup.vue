<script setup lang="ts">
import { ref, computed } from "vue";
import { useCatalog } from "../stores/catalog";
import { title } from "../api";
const s = useCatalog(),
  q = ref(""),
  show = ref(false);
const hits = computed(() => {
  const key = q.value.trim().toLowerCase();
  if (!key) return [];
  const exact = s.index.get(key);
  const matches =
    s.data?.items
      .filter(
        (x) =>
          x !== exact &&
          [x.main_id, x.name, x.caption, x.museum_ref].some((v) =>
            v?.toLowerCase().includes(key),
          ),
      )
      .slice(0, 8) ?? [];
  return exact ? [exact, ...matches] : matches;
});
function choose(id?: string) {
  if (id) {
    s.select(id);
    q.value = "";
    show.value = false;
  }
}
</script>
<template>
  <form
    @submit.prevent="choose(hits[0]?.main_id)"
    @keydown.esc="show = false"
    @focusout="
      !($event.currentTarget as HTMLElement).contains(
        $event.relatedTarget as Node,
      ) && (show = false)
    "
  >
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="m12 12 6 6" />
    </svg>
    <input
      type="search"
      v-model="q"
      placeholder="名称、馆藏号或 Main_ID"
      aria-label="检索器物"
      @input="show = true"
      @focus="show = true"
    />
    <div v-if="show && q.trim()" class="results">
      <button
        type="button"
        v-for="r in hits"
        :key="r.main_id"
        @click="choose(r.main_id)"
      >
        {{ title(r) }} · {{ r.main_id }}
      </button>
      <p v-if="!hits.length">未找到匹配器物</p>
    </div>
  </form>
</template>
