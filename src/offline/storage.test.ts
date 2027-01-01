import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameRecord } from "./engine/record";
import { addGames, loadGames, markSynced, saveGame } from "./storage";
import { memoryStorage } from "./testing";

const EMPTY = { current: null, finished: [] };
const record = (id: string, finishedAt: number | null = null): GameRecord => ({
    id,
    level: "easy",
    hands: [0, 1, 2, 3].map((seat) => Array.from({ length: 13 }, (_, i) => seat * 13 + i)),
    // Seat 0 holds 3 to 6 and can win with five-card hands while the others pass.
    moves: finishedAt ? [[0, 1, 2, 3, 4], [], [], [], [5, 6, 7, 8, 9], [], [], [], [10, 11], [], [], [], [12]] : [[0]],
    finishedAt,
});

beforeEach(() => vi.stubGlobal("localStorage", memoryStorage()));

describe("saved games", () => {
    it("keeps the unfinished game until it is finished", () => {
        saveGame(record("a"));
        expect(loadGames()).toEqual({ current: record("a"), finished: [] });
        saveGame(record("a", 1));
        expect(loadGames()).toEqual({ current: null, finished: [record("a", 1)] });
    });

    it("keeps the last 50 the server has answered for, newest first", () => {
        for (let i = 0; i < 55; i++) saveGame(record(`${i}`, i + 1));
        expect(loadGames().finished).toHaveLength(55);
        markSynced(Array.from({ length: 55 }, (_, i) => ({ id: `${i}`, status: "saved" })));
        const { finished } = loadGames();
        expect(finished).toHaveLength(50);
        expect(finished[0].id).toBe("54");
    });

    it("never drops a waiting game to make room, up to 500", () => {
        saveGame(record("waiting", 1));
        for (let i = 0; i < 60; i++) saveGame({ ...record(`${i}`, i + 2), sync: i % 2 ? "saved" : "rejected" });
        expect(loadGames().finished).toHaveLength(50);
        expect(loadGames().finished.at(-1)!.id).toBe("waiting");
        for (let i = 0; i < 510; i++) saveGame(record(`new-${i}`, i + 100));
        const { finished } = loadGames();
        expect(finished).toHaveLength(500);
        expect(finished.every((game) => !game.sync)).toBe(true);
    });

    it("adds missing games in order of when they finished", () => {
        saveGame(record("b", 20));
        saveGame(record("current"));
        addGames([record("c", 30), record("a", 10), record("b", 99), record("current", 5), record("broken")]);
        expect(loadGames().finished.map(({ id, finishedAt }) => [id, finishedAt])).toEqual([
            ["c", 30],
            ["b", 20],
            ["a", 10],
        ]);
    });

    it.each(["not json", "null", "7", "[]", '{"current":{},"finished":{}}', '{"finished":[null,1,{"moves":[]}]}'])(
        "reads %s as no games",
        (stored) => {
            localStorage.setItem("bigtwo.offline", stored);
            expect(loadGames()).toEqual(EMPTY);
            saveGame(record("a"));
            expect(loadGames().current).toEqual(record("a"));
        }
    );

    it("drops records that do not replay", () => {
        const broken = { ...record("b", 2), moves: [[13]] };
        const unfinished = { ...record("c"), finishedAt: 3 };
        localStorage.setItem("bigtwo.offline", JSON.stringify({ finished: [broken, unfinished, record("a", 1)] }));
        expect(loadGames().finished).toEqual([record("a", 1)]);
    });

    it("carries on when storage is full or blocked", () => {
        vi.spyOn(console, "warn").mockImplementation(() => {});
        const fail = () => {
            throw new Error("quota");
        };
        vi.stubGlobal("localStorage", { getItem: fail, setItem: fail });
        expect(() => saveGame(record("a"))).not.toThrow();
        expect(loadGames()).toEqual(EMPTY);
    });
});
