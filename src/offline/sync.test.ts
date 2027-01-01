import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameRecord } from "./engine/record";
import { loadGames, saveGame } from "./storage";
import { syncCount, syncGames } from "./sync";
import { memoryStorage } from "./testing";
import { toWire } from "./wire";

const record = (id: string, finishedAt = 1_700_000_000_000): GameRecord => ({
    id,
    level: "easy",
    hands: [0, 1, 2, 3].map((seat) => Array.from({ length: 13 }, (_, i) => seat * 13 + i)),
    moves: [[0, 1, 2, 3, 4], [], [], [], [5, 6, 7, 8, 9], [], [], [], [10, 11], [], [], [], [12]],
    finishedAt,
});

const TOKEN = `x.${btoa(JSON.stringify({ exp: 4e9, username: "me" }))}.x`;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let posted: string[][];
let remote: GameRecord[];
const server = vi.fn(async (_url: string, init: RequestInit) => {
    if (init.method === "GET") return reply({ games: remote.map(toWire) });
    const ids: string[] = JSON.parse(init.body as string).games.map((game: { id: string }) => game.id);
    posted.push(ids);
    return reply({ results: ids.map((id) => ({ id, status: id === "bad" ? "rejected" : "saved" })) });
});

beforeEach(() => {
    posted = [];
    remote = [];
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("fetch", server);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    localStorage.setItem("session_id", TOKEN);
});
afterEach(() => {
    server.mockClear();
    vi.restoreAllMocks();
});

describe("sync", () => {
    it("sends waiting games in batches of 20 and adds those of other devices", async () => {
        for (let i = 0; i < 44; i++) saveGame(record(`${i}`));
        saveGame(record("bad"));
        remote = [record("elsewhere")];
        await syncGames();
        expect(posted.map((ids) => ids.length)).toEqual([20, 20, 5]);
        const { finished } = loadGames();
        expect(finished.find((game) => game.id === "bad")!.sync).toBe("rejected");
        expect(finished.find((game) => game.id === "elsewhere")).toEqual({ ...record("elsewhere"), sync: "saved" });
        expect(finished.filter((game) => !game.sync)).toEqual([]);

        posted = [];
        await syncGames();
        expect(posted).toEqual([]);
    });

    it.each([401, 404, 500])("leaves games waiting and the session alone after a %i", async (status) => {
        saveGame(record("a"));
        server.mockResolvedValueOnce(reply({}, status));
        const before = syncCount();
        await syncGames();
        expect(loadGames().finished[0].sync).toBeUndefined();
        expect(localStorage.getItem("session_id")).toBe(TOKEN);
        expect(syncCount()).toBe(before + 1);
    });

    it("does nothing without a session", async () => {
        localStorage.removeItem("session_id");
        saveGame(record("a"));
        await syncGames();
        expect(server).not.toHaveBeenCalled();
    });

    it("runs once more when asked during a run, keeping games saved meanwhile", async () => {
        saveGame(record("a"));
        let second: Promise<void> | undefined;
        server.mockImplementationOnce(async () => {
            saveGame(record("b"));
            second = syncGames();
            return reply({ results: [{ id: "a", status: "saved" }] });
        });
        const first = syncGames();
        await first;
        expect(second).toBe(first);
        expect(posted).toEqual([["b"]]);
        expect(loadGames().finished.map((game) => game.sync)).toEqual(["saved", "saved"]);
    });

    it("writes nothing when the player changed while a request was out", async () => {
        saveGame(record("a"));
        server.mockImplementationOnce(async () => {
            localStorage.setItem("session_id", "another");
            return reply({ results: [{ id: "a", status: "saved" }] });
        });
        await syncGames();
        expect(loadGames().finished[0].sync).toBeUndefined();
    });
});
