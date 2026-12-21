import { defineStore } from "pinia";
import { ref, shallowRef, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { get, type Catalog, type Detail } from "../api";

export const useCatalog = defineStore("catalog", () => {
  const route = useRoute(),
    router = useRouter();
  const data = shallowRef<Catalog>(),
    detail = shallowRef<Detail>();
  const error = ref(""),
    loading = ref(false),
    open = ref(false),
    compare = ref<string[]>([]);
  const comparing = ref(false);
  function toggleCompare(key: string) {
    if (compare.value.includes(key)) compare.value = compare.value.filter(id => id !== key);
    else compare.value = [...compare.value.slice(-1), key];
  }
  const index = computed(
    () => new Map(data.value?.items.map((r) => [r.main_id, r])),
  );
  const samples = computed(
    () => data.value?.items.filter((x) => x.thumb) ?? [],
  );
  // The temporary study strip is deliberately bounded independently of the catalog.
  const visibleSamples = computed(() => {
    const first = samples.value.slice(0, 12);
    const selected = samples.value.find((x) => x.main_id === id.value);
    return selected && !first.some((x) => x.main_id === selected.main_id)
      ? [...first.slice(0, 11), selected] : first;
  });
  const id = computed(() =>
    String(
      route.query.object ??
        samples.value.find((r) => r.main_id === "59802")?.main_id ??
        samples.value[0]?.main_id ??
        "",
    ),
  );
  const retry = ref(0);
  async function load() {
    if (data.value) {
      retry.value++;
      return;
    }
    loading.value = true;
    error.value = "";
    try {
      data.value = await get<Catalog>("objects");
    } catch (e) {
      error.value = e instanceof TypeError ? "无法连接馆藏服务" : String(e);
    } finally {
      loading.value = false;
    }
  }
  function select(main_id: string) {
    return router.push({ query: { ...route.query, object: main_id } });
  }
  watch(
    [id, retry, data],
    async ([key, , catalog], _, cleanup) => {
      if (!catalog) return;
      detail.value = undefined;
      error.value = "";
      loading.value = false;
      if (!key) return;
      if (!index.value.has(key)) {
        error.value = "未找到器物 " + key;
        return;
      }
      const c = new AbortController();
      cleanup(() => c.abort());
      loading.value = true;
      try {
        const item = await get<Detail>(
          "objects/" + encodeURIComponent(key),
          c.signal,
        );
        if (!c.signal.aborted) detail.value = item;
      } catch (e) {
        if (!c.signal.aborted)
          error.value = e instanceof TypeError ? "无法连接馆藏服务" : String(e);
      } finally {
        if (!c.signal.aborted) loading.value = false;
      }
    },
    { immediate: true },
  );
  return {
    data,
    detail,
    error,
    loading,
    open,
    compare,
    comparing,
    toggleCompare,
    index,
    samples,
    visibleSamples,
    id,
    load,
    select,
  };
});
