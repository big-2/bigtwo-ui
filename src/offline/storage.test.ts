import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameRecord } from "./engine/record";
import { loadGames, saveGame } from "./storage";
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

    it("keeps the last 50, newest first", () => {
        for (let i = 0; i < 55; i++) saveGame(record(`${i}`, i + 1));
        const { finished } = loadGames();
        expect(finished).toHaveLength(50);
        expect(finished[0].id).toBe("54");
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
