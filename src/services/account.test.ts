import { AxiosError, type AxiosResponse } from "axios";
import { beforeEach, expect, it, vi } from "vitest";
import { deleteMyData } from "./account";
import { deletePlayer, getCurrentRoom, leaveRoom } from "./api";

vi.mock("./api", () => ({ deletePlayer: vi.fn(), getCurrentRoom: vi.fn(), leaveRoom: vi.fn(), linkSession: vi.fn() }));
vi.mock("./session", () => ({ clearSession: vi.fn(), storeSession: vi.fn() }));
vi.mock("./statsCache", () => ({ clearStatsCache: vi.fn() }));
vi.mock("../offline/storage", () => ({ stopSaving: vi.fn() }));
vi.mock("../offline/sync", () => ({ syncGames: vi.fn() }));

const refusal = new AxiosError("in a room", undefined, undefined, undefined, { status: 409 } as AxiosResponse);
const inRoom = (has_active_game: boolean) =>
    vi.mocked(getCurrentRoom).mockResolvedValue({ room: { id: "r" }, has_active_game } as never);

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("localStorage", { clear: vi.fn() });
    vi.stubGlobal("sessionStorage", { clear: vi.fn() });
    vi.stubGlobal("window", { location: { replace: vi.fn() } });
    vi.mocked(leaveRoom).mockResolvedValue(true);
});

it("leaves a room whose game is over and deletes again", async () => {
    vi.mocked(deletePlayer).mockRejectedValueOnce(refusal);
    inRoom(false);
    await deleteMyData();
    expect(leaveRoom).toHaveBeenCalledWith("r");
    expect(deletePlayer).toHaveBeenCalledTimes(2);
});

it("does not leave a game that is still going", async () => {
    vi.mocked(deletePlayer).mockRejectedValue(refusal);
    inRoom(true);
    await expect(deleteMyData()).rejects.toBe(refusal);
    expect(leaveRoom).not.toHaveBeenCalled();
    expect(localStorage.clear).not.toHaveBeenCalled();
});

it("does not leave a room for any other failure", async () => {
    vi.mocked(deletePlayer).mockRejectedValue(new Error("offline"));
    await expect(deleteMyData()).rejects.toThrow("offline");
    expect(getCurrentRoom).not.toHaveBeenCalled();
});
