/** The unfinished game and the last finished ones, in localStorage. */
import { type GameRecord, replayRecord } from "./engine/record";

const KEY = "bigtwo.offline";
/** Past this many finished games, the oldest the server has answered for are dropped. */
const MAX_FINISHED = 50;
/** A limit even for games still waiting to be sent. */
const MAX_WAITING = 500;

export interface SavedGames {
    current: GameRecord | null;
    /** Newest first. */
    finished: GameRecord[];
}

/** Whether a stored value is a game that replays and is finished exactly when it says so. */
export const isRecord = (value: unknown): value is GameRecord => {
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

const trim = (finished: GameRecord[]) => {
    let excess = finished.length - MAX_FINISHED;
    // From the oldest end.
    const kept = [...finished].reverse().filter((record) => !(excess > 0 && record?.sync && excess--));
    return kept.reverse().slice(0, MAX_WAITING);
};

let isClosed = false;
/** For when the player's data has been deleted and the page is about to reload. */
export const stopSaving = () => {
    isClosed = true;
};

/** Reads storage and writes it back in one go, so that nothing saved in between is lost. */
const update = (change: (games: SavedGames) => SavedGames) => {
    if (isClosed) return;
    // Not checked here: checking replays every game, and this runs after every move.
    const { current = null, finished } = read();
    const games = change({ current, finished: Array.isArray(finished) ? finished : [] });
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...games, finished: trim(games.finished) }));
    } catch (error) {
        // Full or blocked storage: the game goes on, unsaved.
        console.warn("Could not save the game:", error);
    }
};

export const saveGame = (record: GameRecord) =>
    update(({ current, finished }) =>
        record.finishedAt === null
            ? { current: record, finished }
            : {
                  current: current?.id === record.id ? null : current,
                  finished: [record, ...finished.filter((other) => other?.id !== record.id)],
              }
    );

export const markSynced = (results: { id: string; status: string }[]) => {
    const statuses = new Map(results.map(({ id, status }) => [id, status]));
    update(({ current, finished }) => ({
        current,
        finished: finished.map((record) => {
            const status = statuses.get(record?.id);
            return status === "saved" || status === "rejected" ? { ...record, sync: status } : record;
        }),
    }));
};

/** Adds the finished games that are not here yet, such as those of a linked device. */
export const addGames = (records: GameRecord[]) =>
    update(({ current, finished }) => {
        const known = new Set([current?.id, ...finished.map((record) => record?.id)]);
        const added = records.filter((record) => !known.has(record.id) && isRecord(record));
        return {
            current,
            finished: [...finished, ...added].sort((a, b) => (b?.finishedAt ?? 0) - (a?.finishedAt ?? 0)),
        };
    });
