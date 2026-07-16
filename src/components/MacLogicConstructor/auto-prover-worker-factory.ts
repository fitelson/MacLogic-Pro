export function createAutoProverWorker(): Worker {
    return new Worker(new URL('./auto-prover.worker.ts', import.meta.url))
}
