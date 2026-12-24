<script setup lang="ts">
import { ref, watch } from "vue";
import { useCanvas, type Camera } from "../../visualization/viewport";
import type { Tile } from "./layout";
import type { TilePicture } from "./pictures";

type Swatch = { label: string; color: string };
const props = defineProps<{ camera: Camera; tiles: Tile[]; shades: Map<string, readonly Swatch[]>;
  photos: Map<string,TilePicture>; emphasis: Set<string>; highlighted: boolean; selected?: string; tint: boolean;
}>();
const canvas = ref<HTMLCanvasElement|null>(null);
const redraw = useCanvas(canvas,(ctx,w,h)=>{
  const {x,y,k}=props.camera;
  const x0=-x/k, y0=-y/k, x1=(w-x)/k, y1=(h-y)/k;
  const seam=Math.min(3,0.6/k);
  ctx.translate(x,y);ctx.scale(k,k);
  for (const tile of props.tiles) {
    if (tile.x>=x1 || tile.y>=y1 || tile.x+tile.width<=x0 || tile.y+tile.height<=y0) continue;
    const id=tile.artifact.id;
    const p=props.photos.get(id);
    const chosen=id===props.selected, match=props.emphasis.has(id);
    const width=tile.width-seam, height=tile.height-seam;
    const swatches=props.shades.get(id)??[];
    const opacity = props.highlighted && !match && !chosen ? 0.24 : 1;
    const hasPicture = p?.state === "candidate" || p?.state === "verified";
    ctx.globalAlpha = opacity;
    ctx.fillStyle = props.tint ? (hasPicture ? "#38423e" : "#282f2c") : (hasPicture ? "#526659" : "#303b35");
    ctx.fillRect(tile.x,tile.y,width,height);
    if (swatches.length) {
      const band = props.tint
        ? Math.min(height * .32, Math.max(3, 2 / k))
        : Math.min(height / 2, Math.max(2, 1.4 / k));
      const tint = props.tint ? Math.max(0, Math.min(1, (37 - Math.min(width,height) * k) / 24)) : 0;
      const segment = width / swatches.length;
      for(const [i,swatch] of swatches.entries()) {
        const start = tile.x + i * segment;
        ctx.fillStyle = swatch.color;
        if (tint > 0) {
          ctx.globalAlpha = opacity * tint * (hasPicture ? .33 : .18);
          ctx.fillRect(start, tile.y, segment, height - band);
        }
        ctx.globalAlpha = opacity;
        ctx.fillRect(start, tile.y + height - band, segment, band);
      }
    }
    if(chosen || match){
      ctx.lineWidth=(chosen?2:1)/k;
      ctx.strokeStyle=chosen?"#f6d396":"#c5af81";
      ctx.strokeRect(tile.x,tile.y,width,height);
    }
  }
  ctx.globalAlpha=1;
});
watch(()=>[props.camera,props.tiles,props.shades,props.photos,props.emphasis,props.highlighted,props.selected,props.tint],redraw,{flush:"post"});
</script>
<template><canvas ref="canvas" class="full-overview" aria-hidden="true"/></template>
<style scoped>.full-overview { display:block;width:100%;height:100%;pointer-events:none; }</style>

