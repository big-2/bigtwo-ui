/** Promises around the engine workers. A failure rejects, and the next call starts a new worker. */
import type { TurnReviewResponse } from "../types.profile";
import type { PlayerView } from "./engine/net";
import type { GameRecord } from "./engine/record";
import type { Request, Response, Tasks } from "./worker";

type Result<T extends keyof Tasks> = ReturnType<Tasks[T]>;

const createEngine = () => {
    const pending = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();
    let worker: Worker | null = null;
    let nextId = 0;

    const stop = (reason: string) => {
        worker?.terminate();
        worker = null;
        pending.forEach(({ reject }) => reject(new Error(reason)));
        pending.clear();
    };

    const start = () => {
        const started = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        started.onmessage = ({ data }: MessageEvent<Response>) => {
            const waiting = pending.get(data.id);
            pending.delete(data.id);
            if ("error" in data) waiting?.reject(new Error(data.error));
            else waiting?.resolve(data.result as never);
        };
        started.onerror = () => stop("The engine stopped");
        return started;
    };

    const call = <T extends keyof Tasks>(task: T, ...args: unknown[]) =>
        new Promise<Result<T>>((resolve, reject) => {
            worker ??= start();
            const id = nextId++;
            pending.set(id, { resolve, reject });
            worker.postMessage({ id, task, args } satisfies Request);
        });

    /** Drops the work asked for and not yet done. */
    const cancel = () => {
        if (pending.size) stop("No longer wanted");
    };

    return { call, cancel };
};

const play = createEngine();
// Win chances take long enough to hold up the bots, so they have a worker of their own.
const reviews = createEngine();

export const chooseExpert = (view: PlayerView) => play.call("choose", view);
export const reviewGame = (record: GameRecord) => play.call("reviewGame", record);

/** The turns of one game, worked out or being worked out. */
let turns = new Map<number, Promise<TurnReviewResponse>>();
let turnsOf = "";

/** Asked for once per turn: while the game is played, and again by the review. */
export const reviewTurn = (record: GameRecord, sequence: number) => {
    if (record.id !== turnsOf) {
        reviews.cancel();
        turns = new Map();
        turnsOf = record.id;
    }
    const known = turns;
    let result = known.get(sequence);
    if (!result) {
        result = reviews.call("reviewTurn", record, sequence);
        known.set(sequence, result);
        // So that it can be tried again.
        result.catch(() => known.delete(sequence));
    }
    return result;
};
