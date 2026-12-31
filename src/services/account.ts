/** Moving this device to another player, and deleting one. Both end with a fresh page load. */
import { stopSaving } from "../offline/storage";
import { syncGames } from "../offline/sync";
import { deletePlayer, linkSession } from "./api";
import { clearSession, storeSession } from "./session";
import { clearStatsCache } from "./statsCache";

export const AVATAR_STORAGE_KEY = "bigtwo.avatar";

/** Joins the player who made the code. */
export const linkDevice = async (code: string) => {
    // While this device is still the player who played them.
    await syncGames();
    const { session_id, avatar } = await linkSession(code);
    // The app sends the local avatar to the server, so it has to be theirs first.
    if (avatar) localStorage.setItem(AVATAR_STORAGE_KEY, avatar);
    else localStorage.removeItem(AVATAR_STORAGE_KEY);
    clearStatsCache();
    await storeSession(session_id);
    window.location.replace("/");
};

export const deleteMyData = async () => {
    await deletePlayer();
    stopSaving();
    await clearSession();
    localStorage.clear();
    sessionStorage.clear();
    window.location.replace("/");
};
