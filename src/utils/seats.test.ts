import { describe, expect, it } from "vitest";
import { arrangeSeats } from "./seats";

const none = new Set<string>();

describe("arrangeSeats", () => {
    it("puts a bot in the seat it was added to", () => {
        const pending = [{ seat: 3, level: "expert" }];
        expect(arrangeSeats(["me"], ["me", "bot"], new Set(["bot"]), pending)).toEqual(["me", null, null, "bot"]);
    });

    it("keeps a bot's seat once it is no longer pending", () => {
        expect(arrangeSeats(["me", null, null, "bot"], ["me", "bot"], new Set(["bot"]), [])).toEqual(["me", null, null, "bot"]);
    });

    it("seats bots asked for in a row where each was asked for", () => {
        const pending = [{ seat: 3, level: "ai", uuid: "a" }, { seat: 1, level: "easy" }];
        expect(arrangeSeats(["me"], ["me", "a", "b"], new Set(["a", "b"]), pending)).toEqual(["me", "b", null, "a"]);
    });

    it("keeps a person out of a seat that waits for a bot", () => {
        expect(arrangeSeats(["me"], ["me", "ann"], none, [{ seat: 1, level: "easy" }])).toEqual(["me", null, "ann", null]);
    });

    it("keeps everyone's place when someone leaves, and gives it to the next one", () => {
        const seats = arrangeSeats(["me", "a", "b", "c"], ["me", "b", "c"], none, []);
        expect(seats).toEqual(["me", null, "b", "c"]);
        expect(arrangeSeats(seats, ["me", "b", "c", "d"], none, [])).toEqual(["me", "d", "b", "c"]);
    });

    it("seats a bot elsewhere when a person got to its seat first", () => {
        const pending = [{ seat: 1, level: "easy", uuid: "bot" }];
        expect(arrangeSeats(["me", "ann"], ["me", "ann", "bot"], new Set(["bot"]), pending)).toEqual(["me", "ann", "bot", null]);
    });
});
