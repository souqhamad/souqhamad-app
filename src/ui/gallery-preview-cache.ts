export type PreviewResource = { width: number; height: number; release(): void };
export type PreviewSnapshot<T> = Readonly<{
  status: "loading" | "loaded" | "stalled" | "error";
  resource?: T;
}>;
type LoadTask = {
  controller: AbortController;
  timer?: ReturnType<typeof setTimeout>;
};
type Entry<T> = {
  snapshot: PreviewSnapshot<T>;
  listeners: Map<() => void, number>;
  task?: LoadTask;
  cacheProbe?: AbortController;
  checkedCache?: boolean;
  failures: number;
  touched: number;
  retryTimer?: ReturnType<typeof setTimeout>;
  recoverOnSubscribe: boolean;
};
type CacheOptions = { concurrency: number; retained: number; timeoutMs: number; automaticRetries?: number; retryDelayMs?: number };
type ReadCached<T> = (url: string, signal: AbortSignal) => Promise<T | null>;

/** Shared decoded images and abortable transfers. Disk reads bypass network slots.
 * The loader must honor abort during remote I/O. Late results are released.
 */
export class GalleryPreviewCache<T extends PreviewResource> {
  private entries = new Map<string, Entry<T>>();
  private running = new Set<LoadTask>();
  private clock = 0;
  private disposed = false;
  private load: (url: string, signal: AbortSignal) => Promise<T>;
  private options: CacheOptions;
  private readonly readCached?: ReadCached<T>;
  constructor(load: (url: string, signal: AbortSignal) => Promise<T>,
    options: CacheOptions = { concurrency: 2, retained: 12, timeoutMs: 15000 },
    readCached?: ReadCached<T>) {
    this.load = load;
    this.options = options;
    this.readCached = readCached;
  }

  snapshot(url: string): PreviewSnapshot<T> {
    let entry = this.entries.get(url);
    if (!entry) {
      entry = { snapshot: { status: "loading" }, listeners: new Map(), failures: 0, touched: ++this.clock, recoverOnSubscribe: true };
      this.entries.set(url, entry);
    }
    return entry.snapshot;
  }

  subscribe(url: string, listener: () => void, priority = 0) {
    this.snapshot(url);
    const entry = this.entries.get(url)!;
    const recover = priority >= 0 && entry.recoverOnSubscribe && !entry.task && !entry.retryTimer && ["error", "stalled"].includes(entry.snapshot.status);
    if (priority >= 0) entry.recoverOnSubscribe = false;
    entry.listeners.set(listener, priority);
    entry.touched = ++this.clock;
    if (recover) this.restart(entry);
    this.pump();
    return () => {
      entry.listeners.delete(listener);
      // Priority changes can unsubscribe and resubscribe in the same commit.
      void Promise.resolve().then(() => {
        if (this.disposed || this.entries.get(url) !== entry) return;
        if (!this.needed(entry)) {
          entry.recoverOnSubscribe = true;
          this.cancelWork(entry);
        }
        this.trim();
        this.pump();
      });
    };
  }

  /** Finish thumbnails the user has already passed even when their rows unmount. */
  keepLoading(url: string, onSettled: () => void) {
    if (this.snapshot(url).status !== "loading") return;
    const entry = this.entries.get(url)!;
    const release = this.subscribe(url, () => {
      if (entry.snapshot.status !== "loading" && !entry.retryTimer) {
        release();
        onSettled();
      }
    }, -1);
    return release;
  }

  retry(url: string) {
    const entry = this.entries.get(url);
    if (!entry || !["error", "stalled"].includes(entry.snapshot.status) || this.disposed) return;
    this.restart(entry);
    this.pump();
  }

  dispose() {
    this.disposed = true;
    for (const entry of this.entries.values()) {
      this.cancelWork(entry);
      entry.snapshot.resource?.release();
    }
    this.entries.clear();
  }

  private emit(entry: Entry<T>) { for (const listener of entry.listeners.keys()) listener(); }
  private needed(entry: Entry<T>) { return entry.listeners.size > 0; }
  private priority(entry: Entry<T>) { return Math.max(-100, ...entry.listeners.values()); }
  private current(url: string, entry: Entry<T>, task: LoadTask) {
    return !this.disposed && this.entries.get(url) === entry && entry.task === task;
  }
  private finishTask(entry: Entry<T>, task: LoadTask, abort = false) {
    clearTimeout(task.timer);
    this.running.delete(task);
    if (entry.task === task) entry.task = undefined;
    if (abort) task.controller.abort();
  }
  private cancelWork(entry: Entry<T>) {
    entry.cacheProbe?.abort();
    entry.cacheProbe = undefined;
    clearTimeout(entry.retryTimer);
    entry.retryTimer = undefined;
    if (entry.task) this.finishTask(entry, entry.task, true);
  }
  private restart(entry: Entry<T>) {
    clearTimeout(entry.retryTimer);
    entry.retryTimer = undefined;
    if (entry.task) this.finishTask(entry, entry.task, true);
    entry.failures = 0;
    entry.recoverOnSubscribe = false;
    entry.snapshot = { status: "loading" };
    this.emit(entry);
  }
  private failed(url: string, entry: Entry<T>, task: LoadTask, stalled: boolean) {
    if (!this.current(url, entry, task)) return;
    this.finishTask(entry, task, true);
    entry.failures++;
    const retry = entry.failures <= (this.options.automaticRetries ?? 2) && this.needed(entry);
    entry.snapshot = { status: stalled ? "stalled" : retry ? "loading" : "error" };
    if (retry) entry.retryTimer = setTimeout(() => {
      entry.retryTimer = undefined;
      if (this.disposed || this.entries.get(url) !== entry || !this.needed(entry)) return;
      entry.snapshot = { status: "loading" };
      this.emit(entry);
      this.pump();
    }, (this.options.retryDelayMs ?? 600) * entry.failures);
    this.emit(entry);
    this.trim();
    this.pump();
  }

  private pump() {
    if (this.disposed) return;
    const queued = [...this.entries.entries()].filter(([, entry]) => this.needed(entry) &&
      entry.snapshot.status === "loading" && !entry.task && !entry.retryTimer)
      .sort((a, b) => this.priority(b[1]) - this.priority(a[1]));
    for (const [url, entry] of queued) {
      if (this.readCached && !entry.checkedCache) {
        if (!entry.cacheProbe) this.probe(url, entry, this.readCached);
        continue;
      }
      if (this.running.size >= this.options.concurrency) {
        const priority = this.priority(entry);
        const lower = [...this.entries.values()].filter(candidate => candidate.task && this.priority(candidate) < priority)
          .sort((a, b) => this.priority(a) - this.priority(b))[0];
        if (!lower?.task) continue;
        this.finishTask(lower, lower.task, true);
      }
      const task: LoadTask = { controller: new AbortController() };
      entry.task = task;
      this.running.add(task);
      // Queueing is not a network timeout. Start this clock only once this
      // request actually owns a slot, and abort remote I/O at the deadline.
      task.timer = setTimeout(() => this.failed(url, entry, task, true), this.options.timeoutMs);
      void Promise.resolve().then(() => {
        if (task.controller.signal.aborted) throw new Error("Image request aborted");
        return this.load(url, task.controller.signal);
      }).then(resource => {
        if (!this.current(url, entry, task)) { resource.release(); return; }
        if (!(resource.width > 0 && resource.height > 0)) {
          resource.release();
          this.failed(url, entry, task, false);
          return;
        }
        this.finishTask(entry, task);
        this.complete(entry, resource);
        this.trim();
        this.pump();
      }).catch(() => this.failed(url, entry, task, false));
    }
  }

  private probe(url: string, entry: Entry<T>, readCached: ReadCached<T>) {
    const controller = new AbortController();
    entry.cacheProbe = controller;
    void readCached(url, controller.signal).catch(() => null).then(resource => {
      if (controller.signal.aborted || this.disposed || this.entries.get(url) !== entry) {
        resource?.release();
        return;
      }
      entry.cacheProbe = undefined;
      entry.checkedCache = true;
      if (resource) this.complete(entry, resource);
      this.pump();
    });
  }

  private complete(entry: Entry<T>, resource: T) {
    entry.snapshot = { status: "loaded", resource };
    entry.failures = 0;
    entry.touched = ++this.clock;
    this.emit(entry);
  }

  private trim() {
    const unused = [...this.entries.entries()].filter(([, entry]) => !entry.listeners.size)
      .sort((a, b) => b[1].touched - a[1].touched);
    for (const [url, entry] of unused.slice(this.options.retained)) {
      this.cancelWork(entry);
      entry.snapshot.resource?.release();
      this.entries.delete(url);
    }
  }
}
