import { shallowRef, ref } from 'vue';
import { get, type CleanedRecord } from '../api';

export interface AtlasRecord extends CleanedRecord {
  缩略图: string | null;
  预览图: string | null;
}
const records = shallowRef<AtlasRecord[]>([]);
const loading = ref(false);
const error = ref('');
let pending: Promise<void> | undefined;
export function useAtlas() {
  function load() {
    if (records.value.length) return Promise.resolve();
    if (pending) return pending;
    loading.value = true;
    error.value = '';
    pending = get<AtlasRecord[]>('collection/atlas?source=all')
      .then(rows => { records.value = rows; })
      .catch(e => { error.value = e instanceof Error ? e.message : '无法读取馆藏'; })
      .finally(() => { loading.value = false; pending = undefined; });
    return pending;
  }
  return { records, loading, error, load };
}
export const tones = ['#f4ae65','#e98086','#57d5c8','#f6dc88','#87b3f8','#ac92ec','#83939f'];
export const materials = ['丝织','其他纤维','陶瓷','金属','玻璃玉石等','其他','未标明'];
export function materialGroup(row: AtlasRecord) {
  const text = (row.材质 ?? []).join(' ').toLowerCase();
  const rules = [/丝|silk/, /棉|麻|毛|纤维|cotton|linen|wool|fiber|fibre/, /陶|瓷|ceramic|porcelain|earthenware/, /金|银|铜|铁|metal|bronze|gold|silver|iron|copper/, /玻璃|玉|石|glass|jade|stone|amber/];
  const i = rules.findIndex(r => r.test(text));
  return i >= 0 ? i : text.trim() && !/未知|未记录|未标明|——/.test(text) ? 5 : 6;
}
export function recordName(row: AtlasRecord) { return row.名称 || `器物 ${row.Main_ID}`; }
export function placeName(row: AtlasRecord) {
  return row.来源地?.map(x => x.地点).filter(Boolean).join('、') || row.来源地原文 || '未知';
}
export function dateName(row: AtlasRecord) { return row.年代原文 || (row.起始年 != null ? `${row.起始年}–${row.终止年 ?? row.起始年}` : '未知'); }
