import { AsyncLocalStorage } from "node:async_hooks";

export type TimingEvent = {
  stage: string;
  ms: number;
  /** Milliseconds from the start of the scan when this stage finished. */
  at: number;
  ok: boolean;
  detail?: string;
};

type Store = {
  started: number;
  events: TimingEvent[];
};

const storage = new AsyncLocalStorage<Store>();

export function recordTiming(event: {
  stage: string;
  ms: number;
  ok?: boolean;
  detail?: string;
}): void {
  const store = storage.getStore();
  if (!store) return;
  const detail = event.detail?.replace(/\s+/g, " ").trim().slice(0, 80);
  store.events.push({
    stage: event.stage,
    ms: event.ms,
    at: Math.round(performance.now() - store.started),
    ok: event.ok ?? true,
    ...(detail ? { detail } : {}),
  });
}

export async function timeStage<T>(
  stage: string,
  fn: () => Promise<T>,
  detail?: string
): Promise<T> {
  if (!storage.getStore()) return fn();
  const start = performance.now();
  try {
    const value = await fn();
    recordTiming({ stage, ms: Math.round(performance.now() - start), detail });
    return value;
  } catch (error) {
    recordTiming({ stage, ms: Math.round(performance.now() - start), ok: false, detail });
    throw error;
  }
}

export async function runWithScanTiming<T>(
  meta: { input: string },
  fn: () => Promise<T>
): Promise<T> {
  const store: Store = { started: performance.now(), events: [] };
  try {
    return await storage.run(store, fn);
  } finally {
    const totalMs = Math.round(performance.now() - store.started);
    const model = store.events.find((event) => event.stage === "model.haiku" || event.stage === "model.openai");
    const enrich = store.events.find((event) => event.stage === "enrich");
    console.info(
      `[scan-summary] ${JSON.stringify({
        input: meta.input,
        totalMs,
        modelMs: model?.ms ?? null,
        modelAt: model?.at ?? null,
        enrichMs: enrich?.ms ?? null,
        detail: model?.detail ?? null,
      })}`
    );
    console.info(
      `[scan-timing] ${JSON.stringify({ input: meta.input, totalMs, events: store.events })}`
    );
  }
}
