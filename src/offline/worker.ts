/** Runs the Expert and the review off the main thread. */
import kernelUrl from "./engine/kernel.wasm?url";
import { ValueNet, type PlayerView } from "./engine/net";
import { reviewGame, reviewTurn } from "./engine/review";
import { MODEL_URL } from "./model";

// A dead network must not leave the bots waiting.
const LOAD_TIMEOUT_MS = 30_000;

const download = async (url: string) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
    return response.arrayBuffer();
};

let loading: Promise<ValueNet> | null = null;

const loadNet = () => {
    loading ??= Promise.all([download(kernelUrl), download(MODEL_URL)])
        .then(([kernel, model]) => ValueNet.load(kernel, model))
        .catch((error) => {
            loading = null;
            throw error;
        });
    return loading;
};

const tasks = {
    choose: (net: ValueNet, view: PlayerView) => net.choose(view),
    reviewGame,
    reviewTurn,
};

export type Tasks = typeof tasks;
export interface Request {
    id: number;
    task: keyof Tasks;
    args: unknown[];
}
export type Response = { id: number; result: unknown } | { id: number; error: string };

self.onmessage = async ({ data: { id, task, args } }: MessageEvent<Request>) => {
    try {
        const run = tasks[task] as (net: ValueNet, ...args: unknown[]) => unknown;
        self.postMessage({ id, result: run(await loadNet(), ...args) } satisfies Response);
    } catch (error) {
        self.postMessage({ id, error: String(error) } satisfies Response);
    }
};
