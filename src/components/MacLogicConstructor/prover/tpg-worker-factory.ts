export function createTpgWorker(): Worker {
  return new Worker(new URL('./tpg.worker.ts', import.meta.url));
}
