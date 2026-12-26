import { fullLayout, type Job } from "./full-layout";

self.addEventListener("message", (event: MessageEvent<Job>) => {
  const start = performance.now();
  try {
    const { tiles, ...scene } = fullLayout(event.data);
    self.postMessage({
      scene: { ...scene, tiles: tiles.map(({ artifact, ...tile }) => ({ ...tile, id: artifact.id })) },
      milliseconds: performance.now() - start,
    });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "无法计算布局" });
  }
});

