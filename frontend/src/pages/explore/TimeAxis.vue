<script setup lang="ts">
import { computed } from "vue";
import { formatYear, midpoint, type Years } from "./dimensions";
import { timeX, type Plot } from "./view-layouts";
const props = defineProps<{ plot: Plot; range: Years | null; selected: Years | null; scale: number }>();
const right = computed(() => timeX(props.plot, props.plot.end));
const ticks = computed(() => [...props.plot.bins.map(x => x.start), props.plot.end]);
const tickStride = computed(() => Math.max(1,Math.ceil(42/(props.plot.binWidth*props.scale))));
const font = computed(() => Math.max(17,11/props.scale));
const span = computed(() => {
  if (!props.range) return null;
  const start = Math.max(props.plot.start, props.range.start), end = Math.min(props.plot.end, props.range.end);
  return start <= end ? { left: timeX(props.plot, start), width: Math.max(1, timeX(props.plot, end) - timeX(props.plot, start)) } : null;
});
</script>
<template>
  <g aria-label="横向年代坐标">
    <rect v-if="span" :x="span.left" y="14" :width="span.width" :height="plot.axisY - 14" fill="#c8ad7829"/>
    <g v-for="year in ticks" :key="year">
      <line :x1="timeX(plot, year)" y1="14" :x2="timeX(plot, year)" :y2="plot.axisY + 6" stroke="#536357" stroke-opacity=".5"/>
      <text v-if="ticks.indexOf(year) % tickStride === 0 || year === 0"
        :x="timeX(plot, year)" :y="plot.axisY + font + 5" text-anchor="middle" fill="#cbd6c9" :font-size="font">{{ formatYear(year, false) }}</text>
    </g>
    <line x1="0" :y1="plot.axisY" :x2="right" :y2="plot.axisY" stroke="#879789" stroke-width="1.5"/>
    <text v-for="bin in plot.bins.filter(x => x.count)" :key="bin.start" :x="timeX(plot, bin.start) + plot.binWidth / 2"
      :y="bin.top - 7" fill="#d2bc8d" text-anchor="middle" :font-size="font">{{ bin.count }} 件</text>
    <g v-if="selected" aria-label="所选器物的起止区间">
      <line :x1="timeX(plot, selected.start)" :x2="timeX(plot, selected.end)"
        :y1="plot.axisY + 2.1*font + 10" :y2="plot.axisY + 2.1*font + 10" stroke="#e7c48a" :stroke-width="Math.max(4,2/scale)"/>
      <circle :cx="timeX(plot, midpoint(selected))" :cy="plot.axisY + 2.1*font + 10" :r="Math.max(5,2.5/scale)" fill="#e7c48a"/>
    </g>
  </g>
</template>
