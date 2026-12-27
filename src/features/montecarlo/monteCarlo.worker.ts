import {
  compileSimulationContext,
  createAccumulator,
  runMonteCarloBatch,
  type MonteCarloConfig,
  type MonteCarloInput,
  type MonteCarloResult,
} from './simulator';

export type WorkerInboundMessage =
  | { type: 'start'; id: number; input: MonteCarloInput; config: MonteCarloConfig }
  | { type: 'cancel'; id: number };

export type WorkerOutboundMessage =
  | { type: 'progress'; id: number; result: MonteCarloResult }
  | { type: 'done'; id: number; result: MonteCarloResult }
  | { type: 'error'; id: number; message: string };

let activeId = 0;

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    if (msg.id === activeId) activeId = 0;
    return;
  }

  const runId = msg.id;
  activeId = runId;

  try {
    const compiled = compileSimulationContext(msg.input, msg.config);
    const acc = createAccumulator(msg.config);
    const batchSize = msg.config.runs >= 10000 ? 400 : 250;

    const step = () => {
      if (activeId !== runId) return;
      const result = runMonteCarloBatch(compiled, msg.input.mods, acc, batchSize);
      if (acc.completedRuns < acc.totalRuns) {
        self.postMessage({ type: 'progress', id: runId, result } satisfies WorkerOutboundMessage);
        setTimeout(step, 0);
      } else {
        self.postMessage({ type: 'done', id: runId, result } satisfies WorkerOutboundMessage);
      }
    };

    step();
  } catch (err) {
    self.postMessage({
      type: 'error',
      id: runId,
      message: err instanceof Error ? err.message : String(err),
    } satisfies WorkerOutboundMessage);
  }
};
