import type { Move } from "./rules";
import { applyMove, startTable } from "./table";

export type Level = "easy" | "expert";

/** A game on this device: the deal and what was done with it. Seat 0 is the person. */
export interface GameRecord {
    id: string;
    level: Level;
    hands: number[][];
    moves: Move[];
    /** Milliseconds since the epoch, or null while the game is on. */
    finishedAt: number | null;
    /** What the server said to a finished game. Missing while it waits to be sent. */
    sync?: "saved" | "rejected";
}

/** The table after the recorded moves. Throws if they do not replay. */
export const replayRecord = ({ hands, moves }: GameRecord) => {
    const table = startTable(hands);
    for (const move of moves) {
        if (!applyMove(table, move)) throw new Error("The saved moves do not replay");
    }
    return table;
};
