/** The unfinished game and the last finished ones, in localStorage. */
import { type GameRecord, replayRecord } from "./engine/record";

const KEY = "bigtwo.offline";
const MAX_FINISHED = 50;

export interface SavedGames {
    current: GameRecord | null;
    /** Newest first. */
    finished: GameRecord[];
}

/** Whether a stored value is a game that replays and is finished exactly when it says so. */
const isRecord = (value: unknown): value is GameRecord => {
    const record = value as GameRecord;
    try {
        const isDeck = new Set(record.hands.flat()).size === 52 && record.hands.every((hand) => hand.length === 13);
        const isFinished = replayRecord(record).winner !== null;
        return (
            isDeck &&
            record.hands.flat().every((card) => Number.isInteger(card) && card >= 0 && card < 52) &&
            typeof record.id === "string" &&
            (record.level === "easy" || record.level === "expert") &&
            isFinished === (typeof record.finishedAt === "number")
        );
    } catch {
        return false;
    }
};

const read = (): Partial<SavedGames> => {
    try {
        return JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
    } catch {
        // Unreadable or blocked storage is the same as none.
        return {};
    }
};

export const loadGames = (): SavedGames => {
    const stored = read();
    const finished = Array.isArray(stored.finished) ? stored.finished : [];
    return {
        current: isRecord(stored.current) && stored.current.finishedAt === null ? stored.current : null,
        finished: finished.filter((record) => isRecord(record) && record.finishedAt !== null),
    };
};

export const saveGame = (record: GameRecord) => {
    // Not checked here: checking replays every game, and this runs after every move.
    const { current = null, finished: stored } = read();
    const finished = Array.isArray(stored) ? stored : [];
    const others = finished.filter((other) => other?.id !== record.id);
    const games: SavedGames =
        record.finishedAt === null
            ? { current: record, finished }
            : {
                  current: current?.id === record.id ? null : current,
                  finished: [record, ...others].slice(0, MAX_FINISHED),
              };
    try {
        localStorage.setItem(KEY, JSON.stringify(games));
    } catch (error) {
        // Full or blocked storage: the game goes on, unsaved.
        console.warn("Could not save the game:", error);
    }
};
