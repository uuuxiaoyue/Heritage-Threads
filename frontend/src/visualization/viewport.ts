import { onMounted, onUnmounted, type Ref } from "vue";
export interface Camera {
  x: number;
  y: number;
  k: number;
}
export const world = (x: number, y: number, c: Camera) => [
  (x - c.x) / c.k,
  (y - c.y) / c.k,
];
export const screen = (x: number, y: number, c: Camera) => [
  x * c.k + c.x,
  y * c.k + c.y,
];
/** Canvas CSS size is controlled by the page. Pass a draw callback in CSS pixels. */
export function useCanvas(
  el: Ref<HTMLCanvasElement | null>,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  let frame = 0;
  function update() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const canvas = el.value,
        ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, w, h);
    });
  }
  const observer = new ResizeObserver(update);
  onMounted(() => {
    if (el.value) observer.observe(el.value);
    window.addEventListener("resize", update);
  });
  onUnmounted(() => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", update);
  });
  return update;
}
