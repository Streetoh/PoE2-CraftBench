import {
  compileSimulationContext,
  createAccumulator,
  runMonteCarloBatch,
  type MonteCarloConfig,
  type MonteCarloInput,
  type MonteCarloResult,
} from './simulator';
import type { WorkerInboundMessage, WorkerOutboundMessage } from './monteCarlo.worker';

let runSeq = 1;

export interface AsyncSimulationHandle {
  cancel: () => void;
}

/**
 * Runs Monte Carlo simulations asynchronously inside a dedicated module Web Worker
 * (with automatic batched requestAnimationFrame fallback when Worker is unavailable)
 * so the main UI thread stays locked at 60 FPS.
 */
export function startMonteCarloAsync(
  input: MonteCarloInput,
  config: MonteCarloConfig,
  callbacks: {
    onProgress: (result: MonteCarloResult) => void;
    onDone: (result: MonteCarloResult) => void;
    onError?: (message: string) => void;
  },
): AsyncSimulationHandle {
  const id = runSeq++;

  if (typeof Worker !== 'undefined') {
    try {
      const worker = new Worker(new URL('./monteCarlo.worker.ts', import.meta.url), {
        type: 'module',
      });
      let closed = false;

      const terminate = () => {
        if (closed) return;
        closed = true;
        try {
          worker.postMessage({ type: 'cancel', id } satisfies WorkerInboundMessage);
        } catch {
          // ignore
        }
        worker.terminate();
      };

      worker.onmessage = (ev: MessageEvent<WorkerOutboundMessage>) => {
        if (closed || ev.data.id !== id) return;
        if (ev.data.type === 'progress') {
          callbacks.onProgress(ev.data.result);
        } else if (ev.data.type === 'done') {
          callbacks.onDone(ev.data.result);
          terminate();
        } else if (ev.data.type === 'error') {
          callbacks.onError?.(ev.data.message);
          terminate();
        }
      };

      worker.onerror = (err) => {
        if (closed) return;
        terminate();
        callbacks.onError?.(err.message || 'Worker error');
      };

      worker.postMessage({
        type: 'start',
        id,
        input,
        config,
      } satisfies WorkerInboundMessage);

      return { cancel: terminate };
    } catch {
      // Fall through to rAF batched execution
    }
  }

  // Batched rAF fallback (keeps 60 FPS even without Web Worker support)
  let cancelled = false;
  let rafId = 0;
  const compiled = compileSimulationContext(input, config);
  const acc = createAccumulator(config);
  const batchSize = 200;

  const tick = () => {
    if (cancelled) return;
    const result = runMonteCarloBatch(compiled, input.mods, acc, batchSize);
    if (acc.completedRuns < acc.totalRuns) {
      callbacks.onProgress(result);
      rafId = requestAnimationFrame(tick);
    } else {
      callbacks.onDone(result);
    }
  };

  rafId = requestAnimationFrame(tick);
  return {
    cancel: () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    },
  };
}
