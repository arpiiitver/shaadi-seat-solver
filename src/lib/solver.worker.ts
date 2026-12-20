/// <reference lib="webworker" />
import { runLocal } from '../solver/pipeline';

self.onmessage = (e: MessageEvent) => {
  try {
    const out = runLocal(e.data);
    (self as unknown as Worker).postMessage({ ok: true, plan: out.plan, trace: out.trace });
  } catch (err) {
    (self as unknown as Worker).postMessage({ ok: false, message: (err as Error).message });
  }
};
