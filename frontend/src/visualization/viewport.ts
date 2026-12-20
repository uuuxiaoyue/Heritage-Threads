import { onMounted, onUnmounted, shallowRef, type Ref } from "vue";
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
export interface Bounds { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
export interface ViewOptions {
  minZoom?: number;
  maxZoom?: number;
  bounds?: Bounds;
}
/** Keep the viewport inside world bounds, centering axes smaller than the viewport. */
export function constrain(c: Camera, size: Size, options: ViewOptions = {}): Camera {
  const k = Math.max(options.minZoom ?? 0.1, Math.min(options.maxZoom ?? 8, c.k));
  const b = options.bounds;
  if (!b) return { ...c, k };
  function axis(offset: number, length: number, start: number, extent: number) {
    const span = extent * k;
    const value = span <= length ? (length - span) / 2 - start * k
      : Math.max(length - (start + extent) * k, Math.min(-start * k, offset));
    return value === 0 ? 0 : value;
  }
  return { k, x: axis(c.x, size.width, b.x, b.width), y: axis(c.y, size.height, b.y, b.height) };
}
export function zoomAt(c: Camera, factor: number, x: number, y: number, size: Size, options: ViewOptions = {}) {
  const k = Math.max(options.minZoom ?? 0.1, Math.min(options.maxZoom ?? 8, c.k * factor));
  const [wx, wy] = world(x, y, c);
  return constrain({ k, x: x - wx * k, y: y - wy * k }, size, options);
}
export function fitBounds(b: Bounds, size: Size, options: ViewOptions = {}, padding = 20): Camera {
  const k = Math.max(options.minZoom ?? 0.1, Math.min(options.maxZoom ?? 8,
    Math.max(1, size.width - padding * 2) / Math.max(1, b.width),
    Math.max(1, size.height - padding * 2) / Math.max(1, b.height)));
  return constrain({ k, x: size.width / 2 - (b.x + b.width / 2) * k,
    y: size.height / 2 - (b.y + b.height / 2) * k }, size, options);
}
export function clientPoint(el: Element, clientX: number, clientY: number): [number, number] {
  const r = el.getBoundingClientRect();
  return [clientX - r.left, clientY - r.top];
}
/** Attach pointer pan and wheel zoom to a page-owned element. Interactive descendants are ignored. */
export function useViewport(el: Ref<HTMLElement | null>, options: ViewOptions = {}) {
  const camera = shallowRef<Camera>({ x: 0, y: 0, k: 1 });
  const size = shallowRef<Size>({ width: 0, height: 0 });
  let drag: { id: number; x: number; y: number } | undefined;
  const resize = () => {
    if (!el.value) return;
    size.value = { width: el.value.clientWidth, height: el.value.clientHeight };
    camera.value = constrain(camera.value, size.value, options);
  };
  const setCamera = (c: Camera) => { camera.value = constrain(c, size.value, options); };
  const wheel = (e: WheelEvent) => {
    if (!el.value) return;
    e.preventDefault();
    const [x, y] = clientPoint(el.value, e.clientX, e.clientY);
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? size.value.height : 1);
    camera.value = zoomAt(camera.value, Math.exp(-Math.max(-100, Math.min(100, delta)) * 0.002), x, y, size.value, options);
  };
  const down = (e: PointerEvent) => {
    if (!el.value || e.button !== 0 || (e.target as Element).closest("button,a,input,select,textarea,[data-no-pan]")) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    el.value.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    setCamera({ ...camera.value, x: camera.value.x + e.clientX - drag.x, y: camera.value.y + e.clientY - drag.y });
    drag.x = e.clientX; drag.y = e.clientY;
  };
  const up = (e: PointerEvent) => { if (drag?.id === e.pointerId) drag = undefined; };
  let observer: ResizeObserver | undefined;
  onMounted(() => {
    const node = el.value;
    if (!node) return;
    resize();
    observer = new ResizeObserver(resize); observer.observe(node);
    node.addEventListener("wheel", wheel, { passive: false });
    node.addEventListener("pointerdown", down); node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up); node.addEventListener("pointercancel", up);
    node.addEventListener("lostpointercapture", up);
  });
  let node: HTMLElement | null = null;
  onMounted(() => { node = el.value; });
  onUnmounted(() => {
    observer?.disconnect();
    node?.removeEventListener("wheel", wheel);
    node?.removeEventListener("pointerdown", down); node?.removeEventListener("pointermove", move);
    node?.removeEventListener("pointerup", up); node?.removeEventListener("pointercancel", up);
    node?.removeEventListener("lostpointercapture", up);
    drag = undefined;
  });
  return { camera, size, setCamera,
    fit: (b: Bounds, padding?: number) => setCamera(fitBounds(b, size.value, options, padding)),
    reset: () => setCamera({ x: 0, y: 0, k: 1 }) };
}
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
