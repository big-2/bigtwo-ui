/**
 * Sends finished games to the server and fetches those of linked devices.
 *
 * Plain fetch, not the shared axios instance: that one reloads the page when the session is
 * refused, which would end a game in play.
 */
import { getSessionId, hasStoredSession } from "../services/session";
import { getNormalizedApiUrl } from "../utils/config";
import { addGames, loadGames, markSynced } from "./storage";
import { fromWire, type OfflineGame, toWire } from "./wire";

const BATCH = 20;
const TIMEOUT_MS = 30_000;

const listeners = new Set<() => void>();
let changes = 0;
/** For screens that show the saved games. */
export const subscribeToSync = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
};
export const syncCount = () => changes;

const send = async () => {
    const token = getSessionId();
    if (!token || !hasStoredSession()) return;
    const request = async <T>(body?: object): Promise<T> => {
        const response = await fetch(`${getNormalizedApiUrl()}/player/me/offline-games`, {
            method: body ? "POST" : "GET",
            headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
            body: body && JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Sync failed: ${response.status}`);
        return response.json();
    };
    // The player may link or delete while a request is out. Its reply is then for someone else.
    const isSamePlayer = () => getSessionId() === token;

    const waiting = loadGames().finished.filter((record) => !record.sync);
    for (let start = 0; start < waiting.length; start += BATCH) {
        const games = waiting.slice(start, start + BATCH).map(toWire);
        const { results } = await request<{ results: { id: string; status: string }[] }>({ games });
        if (!isSamePlayer()) return;
        markSynced(results);
    }

    // The newest page is as many as this device keeps.
    const { games } = await request<{ games: OfflineGame[] }>();
    if (!isSamePlayer()) return;
    addGames(games.flatMap((game) => fromWire(game) ?? []).map((record) => ({ ...record, sync: "saved" })));
};

let running: Promise<void> | null = null;
let isAskedAgain = false;

/** One run at a time. A call during a run causes one more, and resolves with it. Never rejects. */
export const syncGames = (): Promise<void> => {
    if (running) {
        isAskedAgain = true;
        return running;
    }
    const run = async () => {
        do {
            isAskedAgain = false;
            try {
                await send();
            } catch (error) {
                // The games stay waiting for the next run.
                console.warn("Could not sync offline games:", error);
            }
            changes++;
            listeners.forEach((listener) => listener());
        } while (isAskedAgain);
        running = null;
    };
    running = Promise.resolve().then(run);
    return running;
};
