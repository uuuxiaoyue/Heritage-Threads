<script setup lang="ts">
import { computed, ref, watch } from "vue";
import ResourceImage from "../../components/ResourceImage.vue";
import type { Tile } from "./layout";
import { objectName } from "./records";
import { pictureLabels, type TilePicture } from "./pictures";
import { byTerm } from "./motifs";

const props = defineProps<{
  tile: Tile; picture?: TilePicture; scale: number; inView: boolean;
  selected: boolean; emphasis: "none" | "match" | "dim"; compared: boolean;
  swatches?: readonly { label: string; color: string }[];
}>();
const emit = defineEmits<{ select: []; inspect: []; focusTile: [event: FocusEvent]; thumbFailed: [] }>();
const item = computed(() => props.tile.artifact);
const near = computed(() => props.tile.width * props.scale >= 102 && props.tile.height * props.scale >= 80);
const canUpgrade = computed(() => props.inView && Math.min(props.tile.width, props.tile.height) * props.scale >= 112);
const previewReady = ref(false), previewFailed = ref(false);
watch(canUpgrade, () => { previewReady.value = false; });
watch(() => props.picture?.preview, () => { previewReady.value = false; previewFailed.value = false; });
const canShowImage = computed(() => props.picture?.state !== "failed" && !!(props.picture?.thumb || props.picture?.preview));
const upgrading = computed(() => canShowImage.value && !!props.picture?.preview && canUpgrade.value && !previewFailed.value);
function patternColor(term: string) {
  const group = byTerm.get(term);
  return group ? "color-mix(in srgb, " + group.family.color + ", #343b38 " + group.shade / 2 + "%)" : "#929a92";
}
const name = computed(() => objectName(item.value));
const colors = computed(() => props.swatches ?? item.value.terms.map(term => ({ label: term, color: patternColor(term) })));
const description = computed(() => [name.value, colors.value.map(c => c.label).join("、") || "本视角未归类",
  pictureLabels[props.picture?.state ?? "unknown"]].join(" · "));
</script>
<template>
  <button type="button" class="artifact-tile"
    :class="{ chosen: selected, near, matched: emphasis === 'match', dimmed: emphasis === 'dim' }"
    :style="{ left: tile.x + 'px', top: tile.y + 'px', width: tile.width + 'px', height: tile.height + 'px',
      '--name-size': (12 / scale) + 'px' }"
    :data-main-id="item.id" :data-picture-state="picture?.state" :data-emphasis="emphasis"
    :data-families="item.families.join(',')" :data-terms="item.terms.join('、')"
    :data-attributes="colors.map(c => c.label).join('、')"
    :data-image-level="upgrading && previewReady ? 'preview' : picture?.url || canShowImage ? 'thumb' : 'none'"
    :aria-label="description" :aria-pressed="selected" :title="description"
    @dragstart.prevent @click="emit('select')" @dblclick="emit('inspect')" @focus="emit('focusTile', $event)">
    <span class="tile-window">
      <img v-if="picture?.url" :src="picture.url" alt="" draggable="false">
      <ResourceImage v-else-if="canShowImage && picture" :src="picture.thumb ?? picture.preview!" alt=""
        eager @failed="emit('thumbFailed')" />
      <span v-else class="tile-placeholder" aria-hidden="true">
        <i class="state-mark" :class="picture?.state"></i>
      </span>
      <ResourceImage v-if="upgrading && picture?.preview" class="tile-preview"
        :class="{ 'preview-visible': previewReady }" :src="picture.preview" alt="" eager
        @ready="previewReady = true" @failed="previewFailed = true" />
    </span>
    <i v-if="picture && (picture.url || canShowImage)" class="image-sign candidate-mark" aria-hidden="true" :class="picture.state"></i>
    <span v-if="compared" class="compared-sign" aria-hidden="true">对照</span>
    <span v-if="near" class="tile-name" aria-hidden="true">{{ name }}</span>
    <span v-if="colors.length" class="tile-terms" aria-hidden="true">
      <i v-for="color in colors" :key="color.label" :data-term="color.label" :style="{ background: color.color }"></i>
    </span>
  </button>
</template>

<style scoped>
.tile-preview { position: absolute; inset: 0; visibility: hidden; }
.tile-preview.preview-visible { visibility: visible; }


.artifact-tile { position: absolute; display: block; padding: 0; background: #232a25;
  border: 0.9px solid var(--ink); overflow: hidden; text-align: left; color: #b5bdb3; cursor: pointer; }
.artifact-tile:hover, .artifact-tile:focus-visible, .artifact-tile.chosen { z-index: 2; outline: 1.4px solid #e3c78e; outline-offset: -1px; }
.artifact-tile.dimmed { opacity: 0.32; }
.artifact-tile.dimmed:hover, .artifact-tile.dimmed:focus-visible, .artifact-tile.dimmed.chosen { opacity: 0.8; }
.artifact-tile.matched { border-color: #a4936b; }
.tile-window { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); position: absolute;
  inset: 0 0 4px; overflow: hidden; place-items: center; background: #232a25; }
.artifact-tile:not(:has(.tile-terms)) .tile-window { bottom: 0; }
.tile-window img { display: block; width: 100%; height: 100%; min-width: 0; min-height: 0; object-fit: contain; user-select: none; }
.tile-window > :deep(.resource-image) { min-width: 0; min-height: 0; }
.tile-placeholder .state-mark { display: block; width: 13px; height: 13px; border: 1px solid #93a095; }
.tile-placeholder .ambiguous { border-color: #d6b383; border-style: dashed; transform: rotate(45deg); }
.image-sign { position: absolute; right: 5px; top: 5px; background: #1a211ede;
  width: 7px; height: 7px; border-radius: 50%; border: 1px solid #dfc28b; box-shadow: 0 0 0 1px #1a211eaa; }
.image-sign.verified { border-color: #b6e7c4; background: #b6e7c4; }
.tile-terms { position: absolute; display: flex; inset: auto 0 0; height: 4px; gap: 1px; }
.tile-terms i { flex: 1; }
.tile-name, .compared-sign {
  position: absolute; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: #151b18e8; color: #f2e7d3;
  padding: 1px 4px; font-size: var(--name-size);
}
.tile-name { bottom: 4px; right: 0; left: 0; }
.compared-sign { color: #e9c687; top: 4px; left: 4px; }


</style>
