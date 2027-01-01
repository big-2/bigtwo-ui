import { compareMoves, type Move, rankOf } from "./rules";

/**
 * The Easy bot, as in bigtwo-svc (`basic_strategy.rs`): the move with the lowest average rank,
 * picking a size at random when several tie. Passes only when nothing else is legal.
 */
export const easyMove = (legal: readonly Move[], random = Math.random): Move => {
    const total = (move: Move) => move.reduce((sum, card) => sum + rankOf(card), 0);
    // Below zero when `a` has the lower average. Avoids fractions.
    const byAverage = (a: Move, b: Move) => total(a) * b.length - total(b) * a.length;
    const best = new Map<number, Move>();
    for (const move of legal) {
        if (!move.length) continue;
        const current = best.get(move.length);
        if (!current || (byAverage(move, current) || compareMoves(move, current)) < 0) best.set(move.length, move);
    }
    const lowest = [...best.values()].sort((a, b) => byAverage(a, b) || a.length - b.length);
    const tied = lowest.filter((move) => !byAverage(move, lowest[0]));
    return tied[Math.floor(random() * tied.length)] ?? [];
};
