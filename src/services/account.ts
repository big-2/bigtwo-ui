/** Moving this device to another player, and deleting one. Both end with a fresh page load. */
import { isAxiosError } from "axios";
import { stopSaving } from "../offline/storage";
import { syncGames } from "../offline/sync";
import { deletePlayer, getCurrentRoom, leaveRoom, linkSession } from "./api";
import { clearSession, storeSession } from "./session";
import { clearStatsCache } from "./statsCache";

export const AVATAR_STORAGE_KEY = "bigtwo.avatar";

/**
 * The server refuses (409) anyone in a room, and the home page does not list one whose game is over.
 * So leaves such a room and tries again. A game still going has to be left by hand.
 */
const leavingRoom = async <T>(request: () => Promise<T>): Promise<T> => {
    try {
        return await request();
    } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 409) throw error;
        const current = await getCurrentRoom();
        if (!current || current.has_active_game || !(await leaveRoom(current.room.id))) throw error;
        return request();
    }
};

/** Joins the player who made the code. */
export const linkDevice = async (code: string) => {
    // While this device is still the player who played them.
    await syncGames();
    const { session_id, avatar } = await leavingRoom(() => linkSession(code));
    // The app sends the local avatar to the server, so it has to be theirs first.
    if (avatar) localStorage.setItem(AVATAR_STORAGE_KEY, avatar);
    else localStorage.removeItem(AVATAR_STORAGE_KEY);
    clearStatsCache();
    await storeSession(session_id);
    window.location.replace("/");
};

export const deleteMyData = async () => {
    await leavingRoom(deletePlayer);
    stopSaving();
    await clearSession();
    localStorage.clear();
    sessionStorage.clear();
    window.location.replace("/");
};
