type Entry = {
  controller: AbortController;
  promise: Promise<Blob>;
  users: number;
};
/** Bounded blob cache and shared request queue. Each caller can cancel independently. */
export class ImageResources {
  private cache = new Map<string, Blob>();
  private pending = new Map<string, Entry>();
  private queue: (() => void)[] = [];
  private active = 0;
  private capacity: number;
  private concurrency: number;
  constructor(capacity = 64, concurrency = 6) {
    if (capacity < 0 || concurrency < 1) throw Error("Invalid image resource limits");
    this.capacity = capacity;
    this.concurrency = concurrency;
  }
  private drain() {
    while (this.active < this.concurrency && this.queue.length) {
      this.active++;
      this.queue.shift()!();
    }
  }
  load(url: string, signal?: AbortSignal): Promise<Blob> {
    if (signal?.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
    const cached = this.cache.get(url);
    if (cached) {
      this.cache.delete(url); this.cache.set(url, cached);
      return Promise.resolve(cached);
    }
    let entry = this.pending.get(url);
    if (!entry) {
      const controller = new AbortController();
      const promise = new Promise<Blob>((resolve, reject) => {
        this.queue.push(() => {
          (async () => {
            try {
              const response = await fetch(url, { signal: controller.signal });
              if (!response.ok) throw Error("图片加载失败");
              const blob = await response.blob();
              if (!controller.signal.aborted && this.capacity) {
                this.cache.set(url, blob);
                while (this.cache.size > this.capacity) this.cache.delete(this.cache.keys().next().value!);
              }
              resolve(blob);
            } catch (e) { reject(e); }
            finally { this.active--; this.drain(); }
          })();
        });
      });
      entry = { controller, promise, users: 0 };
      this.pending.set(url, entry);
      const current = entry;
      void promise.then(() => this.remove(url, current), () => this.remove(url, current));
      this.drain();
    }
    const current = entry;
    current.users++;
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = () => {
        if (done) return false;
        done = true; current.users--; signal?.removeEventListener("abort", abort);
        return true;
      };
      const abort = () => {
        if (!finish()) return;
        if (!current.users) {
          current.controller.abort();
          this.remove(url, current);
        }
        reject(new DOMException("Aborted", "AbortError"));
      };
      signal?.addEventListener("abort", abort, { once: true });
      void current.promise.then(blob => { if (finish()) resolve(blob); }, e => { if (finish()) reject(e); });
    });
  }
  private remove(url: string, entry: Entry) {
    if (this.pending.get(url) === entry) this.pending.delete(url);
  }
  preload(urls: string[], signal?: AbortSignal) {
    return Promise.allSettled([...new Set(urls)].map(url => this.load(url, signal)));
  }
  clear() { this.cache.clear(); }
}
export const images = new ImageResources();
