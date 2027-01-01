/** The last stats and recent games that loaded, shown when there is no connection. */
import type { PlayerProfileStatsResponse, PlayerRecentGamesResponse, ProfileStatsGameFilter } from "../types.profile";

const KEY = "bigtwo.stats";

interface Loaded {
    stats: PlayerProfileStatsResponse;
    recentGames: PlayerRecentGamesResponse;
}

interface Cache {
    player: string;
    filters: Partial<Record<ProfileStatsGameFilter, Loaded>>;
}

const read = (player: string): Cache => {
    try {
        const cache: Cache | null = JSON.parse(localStorage.getItem(KEY) ?? "null");
        if (cache?.player === player) return cache;
    } catch {
        // Unreadable storage is the same as none.
    }
    return { player, filters: {} };
};

export const cachedStats = (player: string, filter: ProfileStatsGameFilter): Loaded | null =>
    read(player).filters[filter] ?? null;

export const cacheStats = (player: string, filter: ProfileStatsGameFilter, loaded: Loaded) => {
    const cache = read(player);
    cache.filters[filter] = loaded;
    try {
        localStorage.setItem(KEY, JSON.stringify(cache));
    } catch {
        // Full or blocked storage: nothing to show offline.
    }
};

export const clearStatsCache = () => localStorage.removeItem(KEY);
