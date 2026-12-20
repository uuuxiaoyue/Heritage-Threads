import { onUnmounted } from "vue";

export type Shape =
  | { kind: "rect"; x: number; y: number; width: number; height: number }
  | { kind: "circle"; x: number; y: number; radius: number }
  | { kind: "polygon"; points: [number, number][] };

export function contains(shape: Shape, x: number, y: number): boolean {
  if (shape.kind === "rect")
    return x >= shape.x && y >= shape.y && x <= shape.x + shape.width && y <= shape.y + shape.height;
  if (shape.kind === "circle")
    return (x - shape.x) ** 2 + (y - shape.y) ** 2 <= shape.radius ** 2;
  let inside = false;
  const p = shape.points;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Last drawn shape is tested first. Coordinates are in world space. */
export function hitTest<T extends { shape: Shape }>(items: T[], x: number, y: number): T | undefined {
  for (let i = items.length - 1; i >= 0; i--) if (contains(items[i].shape, x, y)) return items[i];
}
/** One animation loop per owner, with explicit pause and automatic disposal. */
export function useAnimation(step: (elapsed: number, delta: number) => void) {
  let frame = 0, previous: number | undefined, elapsed = 0, running = false;
  function tick(time: number) {
    if (!running) return;
    const delta = previous === undefined ? 0 : Math.min(100, time - previous);
    previous = time; elapsed += delta;
    step(elapsed, delta);
    if (running) frame = requestAnimationFrame(tick);
  }
  function start() {
    if (running) return;
    running = true; previous = undefined; frame = requestAnimationFrame(tick);
  }
  function stop() { running = false; cancelAnimationFrame(frame); previous = undefined; }
  function reset() { stop(); elapsed = 0; }
  onUnmounted(stop);
  return { start, stop, reset };
}
