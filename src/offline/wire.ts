/** A finished game as the server takes and returns it. */
import { fromCodes, toCodes } from "./engine/cards";
import type { GameRecord, Level } from "./engine/record";

export interface OfflineGame {
    id: string;
    level: Level;
    hands: string[][];
    moves: string[][];
    finished_at: string;
}

export const toWire = ({ id, level, hands, moves, finishedAt }: GameRecord): OfflineGame => ({
    id,
    level,
    hands: hands.map(toCodes),
    moves: moves.map(toCodes),
    finished_at: new Date(finishedAt!).toISOString(),
});

/** Null if a card is not one. Whether the moves replay is for the caller to check. */
export const fromWire = ({ id, level, hands, moves, finished_at }: OfflineGame): GameRecord | null => {
    const cards = [...hands, ...moves].map(fromCodes);
    if (cards.some((value) => value === null)) return null;
    return {
        id,
        level,
        hands: cards.slice(0, hands.length) as number[][],
        moves: cards.slice(hands.length) as number[][],
        finishedAt: Date.parse(finished_at),
    };
};
